"""Finds places in code where a small bug fits, and plants one of them.

This file is used in three places: the terminal, the server and the browser.
"""

import random
import re

LANGUAGES = {
    ".py": "python",
    ".java": "java",
    ".go": "go",
    ".php": "php",
    ".rb": "ruby",
    ".js": "javascript",
    ".jsx": "javascript",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".sql": "sql",
}

# Each kind of bug: the question we ask as a hint, and the explanation at the end.
KINDS = {
    "boundary": (
        "What happens when the value is exactly on the limit?",
        "> means more than. >= means that number too. So the exact limit went the wrong way.",
    ),
    "wrong_side": (
        "Read the comparison out loud with real numbers. Which side should be bigger?",
        "The comparison points the wrong way.",
    ),
    "logic": (
        "Two things are checked together here. Must both be true, or is one enough?",
        "'And' needs both sides to be true. 'Or' needs only one. They were swapped here.",
    ),
    "negation": (
        "Say this condition out loud. When is it true, and when should it be?",
        "The check does the opposite: it says yes when it should say no.",
    ),
    "arithmetic": (
        "Do this sum by hand with the numbers from the check. Do you get the same?",
        "The sign in this sum is wrong, for example a plus where a minus should be.",
    ),
    "off_by_one": (
        "Look at each number here. Is every one of them exactly right?",
        "One number was changed by one, so everything that uses it is a little wrong.",
    ),
    "lost_total": (
        "What is in this total after the first round? And after the second?",
        "+= adds to the total. = throws the old total away, so only the last one was left.",
    ),
    "early_return": (
        "When does this return run? Follow the first round only.",
        "The return is inside the loop, so the function stops after the first round.",
    ),
    "wrong_builtin": (
        "What does this function give you for two different values? Is that the one you need?",
        "A function with a similar name was used, and it does something else.",
    ),
    "wrong_method": (
        "Read this line out loud. Does it put something in, or take something out?",
        "It adds where it should remove, or the other way round.",
    ),
    "wrong_join": (
        "Which rows disappear when there is nothing to match them with?",
        "The kind of JOIN is wrong, so rows without a match are lost.",
    ),
    "wrong_order": (
        "Which row comes first here, and which one should?",
        "The sorting goes the wrong way.",
    ),
    "no_await": (
        "Which line here takes time? Does the code wait for it?",
        "Without await, the code goes on before the answer is there.",
    ),
    "no_return": (
        "The answer is sent here. Does the function stop after that?",
        "Without return, the function goes on and does the rest too.",
    ),
    "lost_items": (
        "What was in this list before? Is it still in there after this line?",
        "The three dots copy the old things into the new one. Without them, the old things are gone.",
    ),
}

# kind, what to look for, what to put there
EVERYWHERE = [
    ("boundary", " >= ", " > "),
    ("boundary", " > ", " >= "),
    ("boundary", " <= ", " < "),
    ("boundary", " < ", " <= "),
    ("wrong_side", " > ", " < "),
    ("wrong_side", " < ", " > "),
    ("wrong_side", " >= ", " <= "),
    ("wrong_side", " <= ", " >= "),
    ("lost_total", " += ", " = "),
    ("arithmetic", " + ", " - "),
    ("arithmetic", " - ", " + "),
    ("arithmetic", " * ", " / "),
    ("arithmetic", " / ", " * "),
]
PYTHON = [
    ("negation", "True", "False"),
    ("negation", "False", "True"),
    ("negation", " == ", " != "),
    ("negation", " not ", " "),
    ("logic", " and ", " or "),
    ("logic", " or ", " and "),
    ("wrong_method", ".remove(", ".add("),
    ("wrong_method", ".add(", ".discard("),
    ("wrong_builtin", "min(", "max("),
    ("wrong_builtin", "max(", "min("),
    ("wrong_builtin", "any(", "all("),
    ("wrong_builtin", "all(", "any("),
]
JAVASCRIPT = [
    ("negation", "true", "false"),
    ("negation", "false", "true"),
    ("negation", " === ", " !== "),
    ("negation", " !== ", " === "),
    ("negation", "(!", "("),
    ("logic", " && ", " || "),
    ("logic", " || ", " && "),
    ("wrong_builtin", "Math.min(", "Math.max("),
    ("wrong_builtin", "Math.max(", "Math.min("),
    ("wrong_builtin", ".some(", ".every("),
    ("wrong_builtin", ".every(", ".some("),
]
# Mistakes that only happen in React, Express and MongoDB.
WEB = [
    ("no_await", "await ", ""),
    ("no_return", "return res.", "res."),
    ("boundary", "$gte", "$gt"),
    ("boundary", "$gt:", "$gte:"),
    ("boundary", "$lte", "$lt"),
    ("boundary", "$lt:", "$lte:"),
    ("lost_total", "$inc", "$set"),
    ("wrong_order", ": -1", ": 1"),
]
# Go, Java and PHP look a lot like JavaScript, so they use its list and a few more.
BACKEND = [
    ("negation", " == ", " != "),
    ("negation", " != ", " == "),
    ("negation", "if !", "if "),
    ("arithmetic", " -= ", " += "),
    ("wrong_builtin", "min(", "max("),
    ("wrong_builtin", "max(", "min("),
]
RUBY = [
    ("negation", "true", "false"),
    ("negation", "false", "true"),
    ("negation", " == ", " != "),
    ("negation", " != ", " == "),
    ("negation", " if ", " unless "),
    ("negation", " unless ", " if "),
    ("logic", " && ", " || "),
    ("logic", " || ", " && "),
    ("arithmetic", " -= ", " += "),
    ("wrong_builtin", ".min", ".max"),
    ("wrong_builtin", ".max", ".min"),
    ("wrong_builtin", ".any?", ".all?"),
    ("wrong_builtin", ".all?", ".any?"),
    ("wrong_builtin", ".first", ".last"),
    ("wrong_builtin", ".last", ".first"),
]
SQL = [
    ("negation", " IS NULL", " IS NOT NULL"),
    ("logic", " AND ", " OR "),
    ("wrong_builtin", "SUM(", "COUNT("),
    ("wrong_builtin", "MAX(", "MIN("),
    ("wrong_builtin", "MIN(", "MAX("),
    ("wrong_join", "LEFT JOIN", "JOIN"),
    ("wrong_order", " DESC", ""),
]
SWAPS = {
    "python": EVERYWHERE + PYTHON,
    "java": EVERYWHERE + JAVASCRIPT + BACKEND,
    "go": EVERYWHERE + JAVASCRIPT + BACKEND,
    "php": EVERYWHERE + JAVASCRIPT + BACKEND,
    "ruby": EVERYWHERE + RUBY,
    "javascript": EVERYWHERE + JAVASCRIPT + WEB,
    "typescript": EVERYWHERE + JAVASCRIPT + WEB,
    "sql": EVERYWHERE + SQL,
}

COMMENTS = ("#", "//", "*", "/*", "--")
NOT_FUNCTIONS = ["if", "for", "while", "switch", "catch", "function"]
ROUTE = re.compile(r"""\s*\w+\.(get|post|put|patch|delete)\(["'`](/.*?)["'`],""")
MAX_TRIES = 60


def language_of(path):
    for ending, language in LANGUAGES.items():
        if path.endswith(ending):
            return language
    return None


def is_test(path):
    *folders, name = path.split("/")
    if any(folder in ["tests", "test", "testing", "__tests__"] for folder in folders):
        return True
    if ".test." in name or ".spec." in name:
        return True
    return name.startswith("test_") or name.endswith("_test.py") or name == "conftest.py"


# ---------- reading code ----------


def indent(line):
    return len(line) - len(line.lstrip())


def end_of_block(lines, start):
    """The last line of the block that starts here. Lines inside a block are indented more."""
    last = start
    for number in range(start + 1, len(lines)):
        line = lines[number]
        if not line.strip() or (line.strip() == "{" and last == start):
            continue  # some people put the first bracket on its own line
        if indent(line) <= indent(lines[start]):
            if line.strip()[0] in "})" or line.strip() == "end":
                last = number  # the bracket or word that closes the block belongs to it
            break
        last = number
    return last


def function_name(line, language):
    """The name of the function that starts on this line, or None."""
    if language in ["python", "ruby"]:
        found = re.match(r"\s*(?:async )?def (?:self\.)?(\w+)", line)
    elif language == "go":
        found = re.match(r"func (?:\(.*?\) )?(\w+)", line)
    elif language == "java":
        found = re.match(r"\s+(?:[\w<>\[\], ?.]+ )?(\w+)\(.*\{$", line)
    else:
        route = ROUTE.match(line)  # app.get('/orders', ...) has no name, so call it GET /orders
        if route:
            return f"{route[1].upper()} {route[2]}"
        found = (
            re.search(r"\bfunction (\w+)", line)
            or re.search(r"\bconst (\w+)(?:: [^=]+)? = (?:async )?(?:\(.*|\w+ )=>", line)
            or re.match(r"\s+(?:async )?(\w+)\(.*\{$", line)
        )
    if found and found.group(1) not in NOT_FUNCTIONS:
        return found.group(1)
    return None


def find_functions(path, source):
    """Every function in a file, with its first and last line. Lines are counted from 0."""
    lines = source.splitlines()
    language = language_of(path)
    functions = []
    for number, line in enumerate(lines):
        name = function_name(line, language)
        if name:
            functions.append({"name": name, "first": number, "last": end_of_block(lines, number)})
    # `main` only starts the others, so leave it alone if there are others.
    functions = [function for function in functions if function["name"] != "main"] or functions
    # A query, or a small script without functions, is one single piece.
    return functions or [{"name": path.split("/")[-1], "first": 0, "last": len(lines) - 1}]


def function_at(path, source, line):
    """The function around this line. The last match is the innermost one."""
    around = [f for f in find_functions(path, source) if f["first"] <= line <= f["last"]]
    return around[-1] if around else {"name": path, "first": 0, "last": len(source.splitlines()) - 1}


# ---------- breaking code ----------


def find_bugs(path, source):
    """List every small bug that could be planted in one file."""
    language = language_of(path)
    lines = source.splitlines()
    bugs = []
    seen = set()
    for function in find_functions(path, source):
        for number in range(function["first"], function["last"] + 1):
            line = lines[number]
            only_line = function["first"] == function["last"]
            if number in seen or line.strip().startswith(COMMENTS):
                continue
            if function_name(line, language) == function["name"] and not only_line:
                continue  # the line with the name of the function stays as it is
            seen.add(number)
            before = lines[number - 1] if number else ""
            for kind, new_line in ways_to_break(line, before, language):
                bugs.append({"path": path, "line": number, "kind": kind, "new": new_line})
    return bugs


def ways_to_break(line, before, language):
    """Every broken version of one line. `before` is the line above it."""
    ways = []
    for kind, old, new in SWAPS[language]:
        if old in line:
            ways.append((kind, line.replace(old, new, 1)))

    if language in ["javascript", "typescript"]:
        for found in re.finditer(r"([\[{] ?)\.\.\.[\w.]+, ", line):  # [...list, item] becomes [item]
            ways.append(("lost_items", line[: found.start()] + found[1] + line[found.end() :]))

    for found in re.finditer(r"\b\d+\b", line):
        number = int(found.group())
        for wrong in [number + 1, number - 1]:
            if wrong >= 0:
                digits = str(wrong).zfill(len(found.group()))  # 01 becomes 02 and not 2
                new_line = line[: found.start()] + digits + line[found.end() :]
                ways.append(("off_by_one", new_line))

    # In Python, a return that comes right after a deeper line can be pushed in to that depth.
    if language == "python" and line.strip().startswith("return ") and indent(before) > indent(line):
        if not before.strip().startswith(("return", "raise")):
            ways.append(("early_return", " " * indent(before) + line.strip()))
    return ways


def plant(source, bug):
    """Return the source with one line replaced by the broken one."""
    lines = source.split("\n")
    lines[bug["line"]] = bug["new"]
    return "\n".join(lines)


# ---------- judging ----------


def read_results(code, output):
    """Turn what pytest prints into something the rest of the program can use."""
    checks = []
    for word, name, message in re.findall(r"^(PASSED|FAILED) \S+?::(.+?)(?: - (.*))?$", output, re.MULTILINE):
        checks.append(
            {"name": name, "ok": word == "PASSED", "message": message.removeprefix("AssertionError: ")}
        )
    return {
        "ok": code == 0,
        "broken": code > 1,  # 1 means some tests failed. More than 1 means they could not even run.
        "checks": checks,
        "failed": [check["name"] for check in checks if not check["ok"]],
        "output": re.sub(r"^PASSED .*\n?", "", output, flags=re.MULTILINE),
    }


def noticed(result):
    """A fair bug makes a test fail. It does not make the program crash."""
    return bool(result["failed"]) and not result["broken"]


def short_name(name):
    """Tests can be called Class::test_x[1] or group > test x. Keep only the last part."""
    return re.split("::| > ", name.split("[")[0])[-1]


def write_complaint(failed, known):
    """Say what went wrong, the way a customer would. Never say where."""
    for name in failed:
        if short_name(name) in known:
            return known[short_name(name)]["complaint"]
    words = short_name(failed[0]).removeprefix("test_").replace("_", " ")
    return f'Something is off. This is what should happen: "{words}". It does not any more.'


# ---------- the guide ----------


def find_test(files, name):
    """The code of the test with this name, so the person can see what was tried."""
    for path, source in files.items():
        if is_test(path):
            lines = source.splitlines()
            for number, line in enumerate(lines):
                if re.search(rf"\b{re.escape(short_name(name))}\b", line):
                    return "\n".join(lines[number : end_of_block(lines, number) + 1])
    return ""


def make_hints(files, path, line, texts):
    """Three hints, each one pointing at fewer lines: the function, three lines, and the line."""
    function = function_at(path, files[path], line)
    first, last = function["first"], function["last"]
    places = [(first, last), (max(line - 1, first), min(line + 1, last)), (line, line)]
    return [
        {"path": path, "first": first, "last": last, "text": text}
        for (first, last), text in zip(places, texts, strict=True)
    ]


async def make_drill(files, run_tests, known, wanted=""):
    """Break one thing. `run_tests` is a function, so each place can run tests in its own way.
    It is async, because in the browser some languages answer a little later.

    `wanted` is the name of a test. If it is given, only a bug that makes this test fail is good.
    A complaint can also say what the failing test `shows`, so the customer is always telling the truth,
    and `where` the bug should be: a few words from each broken line that fits. That also saves many tries.
    """
    bugs = []
    for path, source in files.items():
        if language_of(path) and not is_test(path) and not path.endswith("schema.sql"):
            bugs += find_bugs(path, source)
    where = known.get(wanted, {}).get("where")
    if where:
        bugs = [bug for bug in bugs if any(words in bug["new"] for words in where)]
    random.shuffle(bugs)

    for bug in bugs if wanted else bugs[:MAX_TRIES]:
        path, line = bug["path"], bug["line"]
        broken = {**files, path: plant(files[path], bug)}
        result = await run_tests(broken)
        failed = [check for check in result["checks"] if not check["ok"]]
        if wanted:
            shows = known.get(wanted, {}).get("shows", "")
            failed = [c for c in failed if short_name(c["name"]) == wanted and shows in c["message"]]
        if noticed(result) and failed:
            question, why = KINDS[bug["kind"]]
            function = function_at(path, files[path], line)["name"]
            texts = [
                f"The bug is somewhere in {function}. Say what each line does, one at a time.",
                question,
                f"It is this line. {why}",
            ]
            return {
                "path": path,
                "kind": bug["kind"],
                "complaint": write_complaint([check["name"] for check in failed], known),
                "hints": make_hints(broken, path, line, texts),
                "tried": find_test(files, failed[0]["name"]),
                "why": why,
                "broken": broken,
                "result": result,
            }
    return None
