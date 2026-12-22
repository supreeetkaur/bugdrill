"""The database: people, their drills and the lessons they finished."""

import os
from datetime import UTC, datetime

from sqlalchemy import DateTime, ForeignKey, String, Text, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

# Hosting services give links that start with postgres://. SQLAlchemy also wants the name of the driver.
url = os.getenv("DATABASE_URL", "sqlite:///bugdrill.db")
if url.startswith("postgres"):
    url = "postgresql+psycopg://" + url.split("://", 1)[1]

engine = create_engine(url, pool_pre_ping=True)


def now():
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(40), unique=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Drill(Base):
    __tablename__ = "drills"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    project: Mapped[str] = mapped_column(String(100))
    kind: Mapped[str] = mapped_column(String(30))
    complaint: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), default="open")  # open, solved or gave_up
    hints_used: Mapped[int] = mapped_column(default=0)
    seconds: Mapped[int] = mapped_column(default=0)
    note: Mapped[str] = mapped_column(Text, default="")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class LessonDone(Base):
    __tablename__ = "lessons_done"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    lesson: Mapped[str] = mapped_column(String(10), primary_key=True)  # for example "2.3"
    done_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


def create_tables():
    # ponytail: only creates missing tables. Use Alembic once a live table has to change shape.
    Base.metadata.create_all(engine)


def get_session():
    with Session(engine) as session:
        yield session
