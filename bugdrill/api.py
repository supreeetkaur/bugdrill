"""The web server: accounts, history and the course. It never runs anybody's code."""

import os
import time
from collections import defaultdict
from contextlib import asynccontextmanager
from datetime import UTC
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError

from bugdrill import course
from bugdrill.auth import Db, Me, hash_password, new_token, password_is_right
from bugdrill.db import Drill, LessonDone, User, create_tables, now

PRIVATE_COURSE = bool(os.getenv("PRIVATE_COURSE"))  # if set, only the first account can open the course


@asynccontextmanager
async def lifespan(app):
    create_tables()
    yield


app = FastAPI(title="BugDrill", lifespan=lifespan)


# ---------- accounts ----------


class NewAccount(BaseModel):
    username: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    password: str = Field(min_length=8, max_length=200)


class Login(BaseModel):
    username: str = Field(max_length=40)
    password: str = Field(max_length=200)


def may_open_course(user):
    return user.id == 1 or not PRIVATE_COURSE


def welcome(user):
    return {"token": new_token(user), "username": user.username, "course": may_open_course(user)}


@app.post("/api/register", status_code=201)
def register(body: NewAccount, db: Db):
    user = User(username=body.username.lower(), password_hash=hash_password(body.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "That username is taken.") from None
    return welcome(user)


# ponytail: kept in memory, so each server counts for itself. Move it to the database if that matters.
wrong_tries = defaultdict(list)


@app.post("/api/login")
def login(body: Login, db: Db):
    username = body.username.lower()
    recent = [moment for moment in wrong_tries[username] if moment > time.time() - 900]
    if len(recent) >= 10:
        raise HTTPException(429, "Too many wrong passwords. Try again in 15 minutes.")

    user = db.scalar(select(User).where(User.username == username))
    if not user or not password_is_right(user, body.password):
        wrong_tries[username] = [*recent, time.time()]
        raise HTTPException(401, "Wrong username or password.")
    wrong_tries.pop(username, None)
    return welcome(user)


# ---------- drills ----------


class NewDrill(BaseModel):
    project: str = Field(max_length=100)
    kind: str = Field(max_length=30)
    complaint: str = Field(max_length=2000)


class EndDrill(BaseModel):
    status: Literal["solved", "gave_up"]
    hints_used: int = Field(ge=0, le=100)
    note: str = Field("", max_length=2000)


class DrillOut(NewDrill):
    model_config = {"from_attributes": True}
    id: int
    status: str
    hints_used: int
    seconds: int
    note: str


@app.post("/api/drills", status_code=201)
def start_drill(body: NewDrill, me: Me, db: Db) -> DrillOut:
    drill = Drill(user_id=me.id, project=body.project, kind=body.kind, complaint=body.complaint)
    db.add(drill)
    db.commit()
    return drill


@app.patch("/api/drills/{drill_id}")
def end_drill(drill_id: int, body: EndDrill, me: Me, db: Db) -> DrillOut:
    # Look for the id and the owner together, so nobody can change another person's drill.
    drill = db.scalar(select(Drill).where(Drill.id == drill_id, Drill.user_id == me.id))
    if not drill:
        raise HTTPException(404, "No such drill.")
    if drill.status == "open":
        started = drill.started_at.replace(tzinfo=drill.started_at.tzinfo or UTC)
        drill.seconds = int((now() - started).total_seconds())
        drill.status = body.status
        drill.hints_used = body.hints_used
    if body.note:
        drill.note = body.note  # the explanation can be added after the drill has ended
    db.commit()
    return drill


@app.get("/api/drills")
def my_drills(me: Me, db: Db) -> list[DrillOut]:
    return db.scalars(select(Drill).where(Drill.user_id == me.id).order_by(Drill.id.desc()).limit(500))


@app.get("/api/stats")
def my_stats(me: Me, db: Db):
    """How this person does on each kind of bug, weakest first."""
    done = func.count()
    solved = func.sum(case((Drill.status == "solved", 1), else_=0))
    alone = func.sum(case(((Drill.status == "solved") & (Drill.hints_used == 0), 1), else_=0))
    rows = db.execute(
        select(Drill.kind, done, solved, alone, func.sum(Drill.seconds))
        .where(Drill.user_id == me.id, Drill.status != "open")
        .group_by(Drill.kind)
        .order_by(alone * 1.0 / done)
    )
    return [
        {"kind": kind, "done": n, "solved": s, "without_hints": a, "seconds": int(t)}
        for kind, n, s, a, t in rows
    ]


# ---------- course ----------


@app.get("/api/course")
def get_course(me: Me, db: Db):
    if not may_open_course(me):
        raise HTTPException(403, "The course is private.")
    done = db.scalars(select(LessonDone.lesson).where(LessonDone.user_id == me.id))
    return {"chapters": course.all_chapters(), "done": list(done)}


@app.post("/api/course/{lesson}")
def finish_lesson(lesson: str, me: Me, db: Db):
    known = [item["id"] for chapter in course.all_chapters() for item in chapter["lessons"]]
    if lesson not in known:
        raise HTTPException(404, "No such lesson.")
    db.merge(LessonDone(user_id=me.id, lesson=lesson))  # finishing it twice is fine
    db.commit()
    return {"ok": True}


# ---------- the website ----------

# This comes last, so it does not hide the addresses above.
site = Path(__file__).parent.parent / "web" / "dist"
if site.exists():
    app.mount("/", StaticFiles(directory=site, html=True))
