"""The part that runs inside the browser. The web page sends a question, this sends back an answer."""

import contextlib
import importlib
import io
import itertools
import json
import os
import re
import sys
import traceback

import engine
import js  # the JavaScript side of the browser
import pytest

run_number = itertools.count()
sys.dont_write_bytecode = True
os.environ["COLUMNS"] = "300"  # a wide page, so pytest does not cut its messages short


async def run_tests(files):
    tests = [path for path in files if engine.is_test(path)]
    if any(engine.language_of(path) in ["javascript", "typescript"] for path in tests or files):
        result = json.loads(await js.runJavaScript(json.dumps(files)))
    elif tests:
        result = run_pytest(files)
    else:
        result = await run_script(files)
    if tests or result["broken"]:
        return result
    return compare(result["printed"], files.get(PRINTED, ""))


# ---------- one piece of code without tests ----------

PRINTED = "printed.txt"  # what the code printed before we broke it


def no_input(*_):
    raise RuntimeError("input() does not work here. Write the answer in the code, for example: age = 20")


async def run_script(files):
    """Run the only file with code in it. Python does its own code, and asks JavaScript for the rest."""
    path = next(path for path in files if engine.language_of(path))
    language = engine.language_of(path)
    if language == "python":
        printed, problem = run_python(files[path])
    else:
        answer = json.loads(await js.runLanguage(language, files[path]))
        printed, problem = answer["printed"], answer["problem"]
    return {
        "ok": False,
        "broken": bool(problem),
        "checks": [],
        "failed": [],
        "output": problem,
        "printed": printed,
    }


def run_python(code):
    """Run the code like `python code.py` would, and catch everything it prints."""
    printed = io.StringIO()
    problem = ""
    try:
        with contextlib.redirect_stdout(printed):
            exec(compile(code, "code.py", "exec"), {"__name__": "__main__", "input": no_input})  # noqa: S102
    except SyntaxError as error:
        problem = f"Line {error.lineno}: {error.msg}"
    except (Exception, SystemExit) as error:  # noqa: BLE001, people's code can fail in every way
        lines = [
            step.lineno for step in traceback.extract_tb(error.__traceback__) if step.filename == "code.py"
        ]
        problem = f"Line {lines[-1]}: {type(error).__name__}: {error}"
    return printed.getvalue(), problem


def compare(now, before):
    """Every line the code printed before is one check: does it still print the same?"""
    checks = []
    pairs = itertools.zip_longest(now.splitlines(), before.splitlines(), fillvalue="nothing")
    for number, (got, wanted) in enumerate(pairs, 1):
        message = f"Got {got}. It should be {wanted}."
        checks.append({"name": f"Line {number} of what it prints", "ok": got == wanted, "message": message})
    failed = [check["name"] for check in checks if not check["ok"]]
    return {"ok": not failed, "broken": False, "checks": checks, "failed": failed, "output": now}


async def prepare_script(files):
    """Remember what the code prints now. That is how we know later if it works."""
    first = await run_tests(files)
    if first["broken"]:
        return {"files": files, "result": first}
    files = {**files, PRINTED: first["output"]}
    result = await run_tests(files)
    if not first["output"].strip():
        problem = "Your code does not print anything. Add a line at the end that prints an answer."
        result = {**result, "ok": False, "output": problem}
    elif not result["ok"]:
        result["output"] = "Your code prints something different each time, so we cannot check it."
    return {"files": files, "result": result}


# ---------- a project with tests ----------


def run_pytest(files):
    """Write the files to the browser's own small disk and run pytest on them."""
    folder = f"/drill{next(run_number)}"
    for path, text in files.items():
        full = f"{folder}/{path}"
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w") as file:
            file.write(text)

    # Forget the code from the last run. Otherwise Python would use it again.
    for name, module in list(sys.modules.items()):
        if str(getattr(module, "__file__", "")).startswith("/drill"):
            del sys.modules[name]
    importlib.invalidate_caches()

    os.chdir(folder)
    old_path = list(sys.path)
    sys.path[:0] = [folder, f"{folder}/src"]
    printed = io.StringIO()
    with contextlib.redirect_stdout(printed), contextlib.redirect_stderr(printed):
        code = pytest.main(["-q", "--tb=short", "-rfp", "-p", "no:cacheprovider", "--color=no", "."])
    sys.path[:] = old_path
    return engine.read_results(int(code), printed.getvalue())


async def prepare(files):
    """Make sure the tests pass before anything is broken."""
    if not any(engine.is_test(path) for path in files):
        return await prepare_script(files)
    result = await run_tests(files)
    # Some test files need a library the browser does not have. Leave those out and try the rest.
    cannot_load = re.findall(r"ERROR collecting (\S+)", result["output"])
    if cannot_load:
        files = {path: text for path, text in files.items() if path not in cannot_load}
        result = await run_tests(files)
    return {"files": files, "result": result}


async def handle(text):
    ask = json.loads(text)
    if ask["do"] == "prepare":
        answer = await prepare(ask["files"])
    elif ask["do"] == "break":
        known = json.loads(ask["files"].get("complaints.json", "{}"))
        answer = await engine.make_drill(ask["files"], run_tests, known, ask["wanted"])
    else:
        answer = await run_tests(ask["files"])
    return json.dumps(answer)
