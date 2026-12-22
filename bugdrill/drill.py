"""One drill on your own computer: copy a project, break the copy, check the fix."""

import asyncio
import difflib
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

from bugdrill import engine

HOME = Path.home() / ".bugdrill"
SKIP = [".git", ".venv", "venv", "node_modules", "__pycache__", ".env"]


class DrillError(Exception):
    """A problem the person can fix. The message is shown to them."""


def read_files(folder):
    """Every file with code in the folder, as {path: text}."""
    files = {}
    for path in sorted(Path(folder).rglob("*.*")):
        short = path.relative_to(folder)
        if engine.language_of(path.name) and not any(part in SKIP for part in short.parts):
            files[str(short)] = path.read_text()
    return files


def write_files(folder, files):
    for path, text in files.items():
        (Path(folder) / path).write_text(text)


def run_tests(folder, python=sys.executable, seconds=60):
    command = [
        python,
        "-B",
        "-m",
        "pytest",
        "-q",
        "--tb=short",
        "-rfp",
        "-p",
        "no:cacheprovider",
        "--color=no",
    ]
    # Look for code in the copy first, so an installed project does not load its original, unbroken code.
    # A wide page (COLUMNS), so pytest does not cut its messages short.
    env = {**os.environ, "PYTHONPATH": f"{folder}{os.pathsep}{folder}/src", "COLUMNS": "300"}
    try:
        done = subprocess.run(
            command, cwd=folder, env=env, capture_output=True, text=True, timeout=seconds, check=False
        )
    except subprocess.TimeoutExpired:
        message = f"The tests did not finish in {seconds} seconds. Look for a loop that never ends."
        return {"ok": False, "broken": True, "checks": [], "failed": [], "output": message}
    return engine.read_results(done.returncode, done.stdout + done.stderr)


def start(project):
    project = Path(project).expanduser().resolve()
    if not project.is_dir():
        raise DrillError(f"There is no folder at {project}")

    copy = HOME / "drills" / f"{project.name}-{time.time_ns()}"
    shutil.copytree(project, copy, ignore=shutil.ignore_patterns(*SKIP))
    original = read_files(copy)

    # If the project has its own Python with its own libraries, use that one.
    own_python = project / ".venv" / "bin" / "python"
    python = str(own_python) if own_python.exists() else sys.executable

    first = run_tests(copy, python)
    if not first["ok"]:
        shutil.rmtree(copy)
        raise DrillError(f"Your tests have to pass before I can break anything.\n\n{first['output'][-1500:]}")

    async def try_out(files):
        write_files(copy, files)
        return run_tests(copy, python, seconds=20)

    messages = copy / "complaints.json"
    known = json.loads(messages.read_text()) if messages.exists() else {}
    found = asyncio.run(engine.make_drill(original, try_out, known))
    if not found:
        shutil.rmtree(copy)
        raise DrillError("I could not plant a bug that your tests notice. More tests would help.")

    write_files(copy, found["broken"])
    drill = {**found, "folder": str(copy), "python": python, "original": original}
    drill["hints_used"] = 0
    drill["started"] = time.time()
    save(drill)
    return drill


def check(drill):
    """Put the original tests back, then run them on the person's fix."""
    tests = {path: text for path, text in drill["original"].items() if engine.is_test(path)}
    write_files(drill["folder"], tests)
    result = run_tests(drill["folder"], drill["python"])
    result["minutes"] = round((time.time() - drill["started"]) / 60, 1)
    return result


def next_hint(drill):
    if drill["hints_used"] == len(drill["hints"]):
        return "There are no hints left."
    hint = drill["hints"][drill["hints_used"]]
    drill["hints_used"] += 1
    save(drill)
    return f"{hint['path']}, lines {hint['first'] + 1} to {hint['last'] + 1}\n{hint['text']}"


def answer(drill):
    """Show the lines that are different from the working version."""
    now = (Path(drill["folder"]) / drill["path"]).read_text().splitlines()
    working = drill["original"][drill["path"]].splitlines()
    return "\n".join(difflib.unified_diff(now, working, "yours", "working", lineterm="", n=2))


def save(drill):
    HOME.mkdir(exist_ok=True)
    (HOME / "current.json").write_text(json.dumps(drill))


def load():
    path = HOME / "current.json"
    if not path.exists():
        raise DrillError("No drill is running. Start one with: bugdrill start path/to/project")
    return json.loads(path.read_text())
