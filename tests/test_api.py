import uuid

import pytest
from fastapi.testclient import TestClient

from bugdrill import api
from bugdrill.db import User

CODE = {"a.py": "def add(a, b):\n    return a + b\n", "test_a.py": "from a import add\n"}
DRILL = {"project": "cafe_bill", "kind": "boundary", "complaint": "My discount is missing"}


@pytest.fixture
def client():
    with TestClient(api.app) as c:
        yield c


def join(client):
    name = "u" + uuid.uuid4().hex[:10]
    reply = client.post("/api/register", json={"username": name, "password": "long-enough"})
    assert reply.status_code == 201
    return name, {"Authorization": f"Bearer {reply.json()['token']}"}


def test_login(client):
    name, _ = join(client)
    good = client.post("/api/login", json={"username": name.upper(), "password": "long-enough"})
    bad = client.post("/api/login", json={"username": name, "password": "wrong"})
    nobody = client.post("/api/login", json={"username": "nobody-here", "password": "wrong"})
    assert good.status_code == 200
    assert (bad.status_code, bad.json()) == (nobody.status_code, nobody.json()) == (401, bad.json())


def test_too_many_wrong_passwords(client):
    name, _ = join(client)
    codes = [
        client.post("/api/login", json={"username": name, "password": "wrong"}).status_code for _ in range(11)
    ]
    assert codes == [401] * 10 + [429]


def test_same_username_twice(client):
    name, _ = join(client)
    assert client.post("/api/register", json={"username": name, "password": "long-enough"}).status_code == 409


@pytest.mark.parametrize("token", [None, "Bearer nonsense", "Bearer "])
def test_pages_need_a_login(client, token):
    headers = {"Authorization": token} if token else {}
    assert client.get("/api/drills", headers=headers).status_code == 401


def test_history_and_stats(client):
    _, me = join(client)
    first = client.post("/api/drills", json=DRILL, headers=me).json()["id"]
    second = client.post("/api/drills", json={**DRILL, "kind": "logic"}, headers=me).json()["id"]
    client.patch(f"/api/drills/{first}", json={"status": "gave_up", "hints_used": 3}, headers=me)
    done = client.patch(
        f"/api/drills/{second}", json={"status": "solved", "hints_used": 0}, headers=me
    ).json()
    assert done["status"] == "solved" and done["seconds"] >= 0

    # A note can be added later, but the result cannot be changed.
    again = client.patch(
        f"/api/drills/{first}", json={"status": "solved", "hints_used": 0, "note": "It was >="}, headers=me
    ).json()
    assert (again["status"], again["note"]) == ("gave_up", "It was >=")

    stats = client.get("/api/stats", headers=me).json()
    assert [(s["kind"], s["without_hints"]) for s in stats] == [("boundary", 0), ("logic", 1)]


def test_other_people_cannot_see_or_change_my_drills(client):
    _, me = join(client)
    _, other = join(client)
    mine = client.post("/api/drills", json=DRILL, headers=me).json()["id"]
    reply = client.patch(f"/api/drills/{mine}", json={"status": "solved", "hints_used": 0}, headers=other)
    assert reply.status_code == 404
    assert client.get("/api/drills", headers=other).json() == []


def test_course_progress_is_saved_for_each_person(client):
    if not api.course.all_chapters():
        pytest.skip("the lessons are private, so they are not on GitHub")
    _, me = join(client)
    _, other = join(client)
    assert client.get("/api/course", headers=me).json()["done"] == []
    client.post("/api/course/1.1", headers=me)
    client.post("/api/course/1.1", headers=me)
    assert client.get("/api/course", headers=me).json()["done"] == ["1.1"]
    assert client.get("/api/course", headers=other).json()["done"] == []
    assert client.post("/api/course/99.9", headers=me).status_code == 404


def test_a_private_course_is_only_for_the_first_account(client, monkeypatch):
    join(client)  # makes sure that the next account is not the first one
    _, me = join(client)
    assert client.get("/api/course", headers=me).status_code == 200
    monkeypatch.setattr(api, "PRIVATE_COURSE", True)
    assert client.get("/api/course", headers=me).status_code == 403
    assert api.may_open_course(User(id=1))
