"""browser.py runs inside the browser. Here we give it a pretend browser."""

import asyncio
import importlib
import json
import sys
import types

import pytest

from bugdrill import engine

WORKS = "def total(prices):\n    result = 0\n    for price in prices:\n        result += price\n    return result\n\n\nprint(total([10, 20]))\n"


@pytest.fixture
def ask(monkeypatch):
    monkeypatch.setitem(sys.modules, "js", types.SimpleNamespace())
    monkeypatch.setitem(sys.modules, "engine", engine)
    browser = importlib.import_module("bugdrill.browser")
    monkeypatch.setattr(browser, "js", types.SimpleNamespace(runLanguage=pretend_go))

    def ask(do, files, wanted=""):
        question = json.dumps({"do": do, "files": files, "wanted": wanted})
        return json.loads(asyncio.run(browser.handle(question)))

    return ask


async def pretend_go(language, code):
    """The real Go only runs in a browser. This one knows a single sum."""
    assert language == "go"
    return json.dumps({"printed": "Tea: 5\n" if "2 + 3" in code else "Tea: 9\n", "problem": ""})


def test_pasted_code_is_broken_and_can_be_fixed(ask):
    ready = ask("prepare", {"code.py": WORKS})
    assert ready["files"]["printed.txt"] == "30\n"
    drill = ask("break", ready["files"])
    assert drill["broken"]["code.py"] != WORKS
    assert "It should be 30." in drill["result"]["checks"][0]["message"]
    assert not ask("test", drill["broken"])["ok"]
    assert ask("test", {**drill["broken"], "code.py": WORKS})["ok"]


def test_a_break_that_crashes_is_skipped(ask):
    code = "a = [1, 2]\nprint(a[1])\n"  # a[2] does not exist
    ready = ask("prepare", {"code.py": code})
    for _ in range(8):
        assert "a[2]" not in ask("break", ready["files"])["broken"]["code.py"]


def test_other_languages_use_the_same_steps(ask):
    line = "Line 1 of what it prints"
    texts = json.dumps({line: {"complaint": "My tea is too expensive."}})
    files = {"tea.go": "func tea() int {\n\treturn 2 + 3\n}\n", "complaints.json": texts}
    ready = ask("prepare", files)
    drill = ask("break", ready["files"], wanted=line)
    assert drill["complaint"] == "My tea is too expensive."
    assert drill["result"]["checks"][0]["message"] == "Got Tea: 9. It should be Tea: 5."


@pytest.mark.parametrize(
    "code, message",
    [
        ("x = 1\n", "does not print anything"),
        ("import random\nprint(random.random())\n", "different each time"),
        ("name = input()\n", "Line 1: RuntimeError: input"),
        ("def f(:\n    pass\n", "Line 1: "),
        ("a = 1\nprint(b)\n", "Line 2: NameError"),
    ],
)
def test_code_we_cannot_use_gets_a_clear_message(ask, code, message):
    result = ask("prepare", {"code.py": code})["result"]
    assert not result["ok"]
    assert message in result["output"]
