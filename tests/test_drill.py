import asyncio
from pathlib import Path

import pytest
from mcp import Client

from bugdrill import drill
from bugdrill.mcp_server import server

SAMPLES = Path(__file__).parent.parent / "samples"


@pytest.fixture(autouse=True)
def own_home(tmp_path, monkeypatch):
    monkeypatch.setattr(drill, "HOME", tmp_path / "home")


def test_a_whole_drill():
    before = drill.read_files(SAMPLES / "library")
    state = drill.start(SAMPLES / "library")
    assert drill.read_files(SAMPLES / "library") == before  # the real project is untouched

    assert not drill.check(state)["ok"]
    assert drill.answer(state)

    folder = Path(state["folder"])
    (folder / state["path"]).write_text(before[state["path"]])
    assert drill.check(state)["ok"]


def test_deleting_the_tests_does_not_count_as_a_fix():
    state = drill.start(SAMPLES / "cafe_bill")
    (Path(state["folder"]) / "test_bill.py").write_text("def test_nothing():\n    pass\n")
    assert not drill.check(state)["ok"]


def test_a_loop_that_never_ends_is_stopped(tmp_path):
    (tmp_path / "test_x.py").write_text("def test_x():\n    while True:\n        pass\n")
    assert "did not finish" in drill.run_tests(tmp_path, seconds=2)["output"]


def test_a_project_without_tests_is_refused(tmp_path):
    (tmp_path / "a.py").write_text("x = 1\n")
    with pytest.raises(drill.DrillError, match="tests have to pass"):
        drill.start(tmp_path)


def test_code_in_a_src_folder(tmp_path):
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "sums.py").write_text("def add(a, b):\n    return a + b\n")
    (tmp_path / "test_sums.py").write_text(
        "from sums import add\n\n\ndef test_add():\n    assert add(2, 3) == 5\n"
    )
    assert drill.start(tmp_path)["path"] == "src/sums.py"


def test_hints_run_out():
    state = drill.start(SAMPLES / "seats")
    hints = [drill.next_hint(state) for _ in range(4)]
    assert hints[0].startswith("seats.py, lines")
    assert hints[3] == "There are no hints left."


def test_a_drill_in_sql():
    assert drill.start(SAMPLES / "shop_reports")["path"].endswith(".sql")


def test_the_mcp_server():
    async def talk():
        async with Client(server) as client:
            started = await client.call_tool("start_drill", {"project_folder": str(SAMPLES / "library")})
            checked = await client.call_tool("check_drill", {})
            return started.content[0].text, checked.content[0].text

    started, checked = asyncio.run(talk())
    assert "Complaint:" in started
    assert "Not fixed yet" in checked
