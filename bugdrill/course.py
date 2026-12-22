"""Turns the lesson files in course/ into something the website can show.

A lesson does not contain a copy of the code. It says where a piece starts:

    @code bugdrill/engine.py | def plant(

The piece goes on until the next lesson that uses the same file. So the lessons
together always contain the whole app, and they never go out of date.
"""

from functools import lru_cache
from html import escape
from pathlib import Path

from markdown import markdown

ROOT = Path(__file__).parent.parent


def code_piece(path, start, starts):
    """The lines from `start` up to the next start in the same file."""
    lines = (ROOT / path).read_text().splitlines()

    def find(text):
        if text == "top":
            return 0
        for number, line in enumerate(lines):
            if line.strip().startswith(text):
                return number
        raise ValueError(f"{path} has no line that starts with: {text}")

    after = starts.index(start) + 1
    end = find(starts[after]) if after < len(starts) else len(lines)
    text = "\n".join(lines[find(start) : end]).rstrip()
    what = "New file" if start == "top" else "Add below"
    return f"<figure><figcaption>{what}: {path}</figcaption><pre>{escape(text)}</pre></figure>"


def quiz(question, answers):
    """The first answer in the lesson file is the right one. Sorting them by letter hides that."""
    buttons = "".join(f'<button data-right="{a == answers[0]}">{escape(a)}</button>' for a in sorted(answers))
    return f'<p>{escape(question)}</p><div class="quiz">{buttons}</div>'


def read_course(folder=ROOT / "course"):
    text = "\n".join(path.read_text() for path in sorted(folder.glob("*.md")))

    # First collect where every piece starts, because a piece ends where the next one begins.
    starts = {}
    for line in text.splitlines():
        if line.startswith("@code "):
            path, start = line.removeprefix("@code ").split(" | ")
            starts.setdefault(path, []).append(start)

    chapters = []
    body = []
    answers = []

    def finish_step():
        if body:
            html = markdown("\n".join(body), extensions=["fenced_code", "tables"])
            chapters[-1]["lessons"][-1]["steps"][-1]["html"] = html
            body.clear()

    for line in text.splitlines():
        if in_code(body):
            body.append(line)
        elif line.startswith("# "):
            finish_step()
            title, about = line[2:].split(" | ")
            chapters.append({"title": title, "about": about, "lessons": []})
        elif line.startswith("## "):
            finish_step()
            lessons = chapters[-1]["lessons"]
            lessons.append({"id": f"{len(chapters)}.{len(lessons) + 1}", "title": line[3:], "steps": []})
        elif line.startswith("### "):
            finish_step()
            kind, title = line[4:].split(": ", 1)
            chapters[-1]["lessons"][-1]["steps"].append({"kind": kind, "title": title, "html": ""})
        elif line.startswith("@code "):
            path, start = line.removeprefix("@code ").split(" | ")
            body.append("\n" + code_piece(path, start, starts[path]) + "\n")
        elif line.startswith("@quiz "):
            answers = [line.removeprefix("@quiz ")]
        elif line.startswith("@answer "):
            answers.append(line.removeprefix("@answer "))
        elif line == "@end":
            body.append("\n" + quiz(answers[0], answers[1:]) + "\n")
        elif line or body:  # skip empty lines before the first text
            body.append(line)
    finish_step()
    return chapters


def in_code(body):
    """True between ``` and ```, where a # is a Python comment and not a chapter."""
    return sum(line.startswith("```") for line in body) % 2 == 1


@lru_cache(maxsize=1)
def all_chapters():
    return read_course()
