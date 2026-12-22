import asyncio
import json
from pathlib import Path

import pytest

from bugdrill import engine


def broken(source, kind):
    """Every version of the source with one bug of this kind."""
    return [engine.plant(source, bug) for bug in engine.find_bugs("a.py", source) if bug["kind"] == kind]


@pytest.mark.parametrize(
    "kind, line, expected",
    [
        ("boundary", "return a >= b", "return a > b"),
        ("boundary", "return a < b", "return a <= b"),
        ("negation", "return a == b", "return a != b"),
        ("negation", "return not a", "return a"),
        ("logic", "return a and b", "return a or b"),
        ("arithmetic", "return a - b", "return a + b"),
        ("off_by_one", "return a[0]", "return a[1]"),
        ("lost_total", "a += b", "a = b"),
        ("wrong_builtin", "return min(a, b)", "return max(a, b)"),
    ],
)
def test_each_kind_changes_one_line(kind, line, expected):
    source = "import x\n\n\ndef f(a, b):\n    {}\n"
    assert broken(source.format(line), kind) == [source.format(expected)]


def test_each_language_has_its_own_mistakes():
    code = "export function f(a, b) {\n  return a === 1 && b\n}\n"
    ways = [engine.plant(code, bug) for bug in engine.find_bugs("a.ts", code)]
    assert any("a !== 1" in way for way in ways)
    assert any("1 || b" in way for way in ways)
    query = "-- 5 newest\nSELECT name FROM a\nLEFT JOIN b ON a.id = b.id\nORDER BY day DESC"
    kinds = {bug["kind"] for bug in engine.find_bugs("newest.sql", query)}
    assert kinds == {"wrong_join", "wrong_order"}  # and the 5 in the comment is left alone


@pytest.mark.parametrize(
    "path, code, expected",
    [
        (
            "a.py",
            "class A:\n    def f(self):\n        return 1\n\n    def g(self):\n        pass\n",
            ("f", 1, 2),
        ),
        ("a.js", "const X = 1\n\nfunction f() {\n  if (X) {\n    return 1\n  }\n}\n", ("f", 2, 6)),
        ("a.ts", "class A {\n  f(x: number): number {\n    return x\n  }\n}\n", ("f", 1, 3)),
        ("a.js", "const f = (x) => x + 1\nconst y = 2\n", ("f", 0, 0)),
    ],
)
def test_finding_where_a_function_starts_and_ends(path, code, expected):
    first = engine.find_functions(path, code)[0]
    assert (first["name"], first["first"], first["last"]) == expected


def test_return_moves_into_the_loop():
    source = "def f(items):\n    t = 0\n    for i in items:\n        t += i\n    return t\n"
    assert broken(source, "early_return") == [source.replace("    return t", "        return t")]


def test_code_outside_functions_is_left_alone():
    assert engine.find_bugs("a.py", "LIMIT = 5\n\n\ndef f():\n    pass\n\n\nTOTAL = 5 + 1\n") == []


def test_the_word_def_in_a_text_is_not_a_function():
    source = 'def f(a):\n    return a\n\n\nprint(f("def g():"), 5)\n'
    assert engine.find_bugs("a.py", source) == []


def test_a_script_without_functions_can_be_broken_too():
    assert broken("a = 2\nb = 3\nprint(a + b)\n", "arithmetic") == ["a = 2\nb = 3\nprint(a - b)\n"]


@pytest.mark.parametrize(
    "path, source, name, line, wrong",
    [
        ("a.go", "func (b Bill) Total(a int) int {\n\treturn a + 1\n}\n", "Total", 1, "\treturn a - 1"),
        (
            "a.php",
            "function total(int $a): int\n{\n    return $a + 1;\n}\n",
            "total",
            2,
            "    return $a - 1;",
        ),
        ("a.rb", "class A\n  def paid?\n    @a == 1\n  end\nend\n", "paid", 2, "    @a != 1"),
        (
            "A.java",
            "class A {\n    static int f(int a) {\n        return a + 1;\n    }\n}\n",
            "f",
            2,
            "        return a - 1;",
        ),
    ],
)
def test_other_languages(path, source, name, line, wrong):
    assert [function["name"] for function in engine.find_functions(path, source)] == [name]
    assert wrong in [bug["new"] for bug in engine.find_bugs(path, source) if bug["line"] == line]


@pytest.mark.parametrize(
    "line, wrong",
    [
        ("const order = await Order.findById(id)", "const order = Order.findById(id)"),
        ("return res.status(a)", "res.status(a)"),
        ("setTasks([...tasks, task])", "setTasks([task])"),
        ("setTask({ ...task, done })", "setTask({ done })"),
        ("Order.find({ total: { $gte: least } })", "Order.find({ total: { $gt: least } })"),
    ],
)
def test_mistakes_in_react_and_node(line, wrong):
    source = "app.get('/orders/:id', async (req, res) => {{\n  {}\n}})\n"
    assert [function["name"] for function in engine.find_functions("a.js", source.format(line))] == [
        "GET /orders/:id"
    ]
    assert engine.language_of("App.jsx") == "javascript"
    assert source.format(wrong) in [
        engine.plant(source.format(line), bug) for bug in engine.find_bugs("a.js", source.format(line))
    ]


def test_main_is_left_alone_when_there_are_other_functions():
    source = "func add(a int) int {\n\treturn a + 1\n}\n\nfunc main() {\n\tfmt.Println(add(5))\n}\n"
    assert {bug["line"] for bug in engine.find_bugs("a.go", source)} == {1}


def test_what_counts_as_a_test_file():
    assert all(
        engine.is_test(p)
        for p in ["test_a.py", "a_test.py", "x/conftest.py", "tests/helper.py", "a.test.ts", "a.spec.js"]
    )
    assert not any(engine.is_test(p) for p in ["a.py", "contest.py", "src/latest.py", "contest.js"])


def test_complaint_never_says_where():
    assert engine.short_name("fees > stop at 200") == "stop at 200"
    assert (
        engine.write_complaint(["test_fee[2]"], {"test_fee": {"complaint": "My fee is wrong"}})
        == "My fee is wrong"
    )
    assert '"fee stops at 200"' in engine.write_complaint(["test_fee_stops_at_200"], {})


def test_reading_pytest_output():
    result = engine.read_results(
        1,
        "PASSED test_a.py::test_y\nFAILED test_a.py::test_x[A0] - assert 1 == 2\n1 failed, 1 passed in 0.02s",
    )
    assert [check["ok"] for check in result["checks"]] == [True, False]
    assert result["checks"][1]["message"] == "assert 1 == 2"
    assert result["failed"] == ["test_x[A0]"]
    assert engine.noticed(result)


def make_drill(files, answer, known, wanted=""):
    async def run_tests(files):
        return answer(files)

    return asyncio.run(engine.make_drill(files, run_tests, known, wanted))


def test_a_bug_that_no_test_notices_is_not_used():
    files = {"a.py": "def f(a):\n    return a + 1\n", "test_a.py": "def test_a():\n    pass\n"}
    assert make_drill(files, lambda files: engine.read_results(0, "1 passed"), {}) is None


def test_a_bug_that_crashes_is_not_used():
    files = {"a.py": "def f(a):\n    return a + 1\n"}
    assert make_drill(files, lambda files: engine.read_results(2, "1 error"), {}) is None


FILES = {
    "a.py": "def add(a, b):\n    return a + b\n\n\ndef twice(a):\n    return a * 2\n",
    "test_a.py": "def test_add():\n    assert add(1, 1) == 2\n\n\ndef test_twice():\n    assert twice(2) == 4\n",
}


def pretend(files):
    """Runs the two tests above without pytest."""
    code = {}
    exec(files["a.py"], code)  # noqa: S102, this is our own code from above
    answers = [("test_add", code["add"](1, 1), 2), ("test_twice", code["twice"](3), 6)]
    lines = [
        f"{'PASSED' if got == right else 'FAILED'} test_a.py::{name} - got {got}"
        for name, got, right in answers
    ]
    return engine.read_results(1 if "FAILED" in str(lines) else 0, "\n".join(lines))


def test_you_can_ask_for_a_bug_that_breaks_one_test():
    for _ in range(5):
        drill = make_drill(
            FILES, pretend, {"test_twice": {"complaint": "Double is wrong"}}, wanted="test_twice"
        )
        assert drill["complaint"] == "Double is wrong"
        assert "return a + b" in drill["broken"]["a.py"]


def test_hints_go_from_the_function_to_the_line():
    drill = make_drill(FILES, pretend, {}, wanted="test_twice")
    places = [(hint["path"], hint["first"], hint["last"]) for hint in drill["hints"]]
    assert places == [("a.py", 4, 5), ("a.py", 4, 5), ("a.py", 5, 5)]
    assert drill["tried"] == "def test_twice():\n    assert twice(2) == 4"


SAMPLES = Path(__file__).parent.parent / "samples"


@pytest.mark.parametrize("path", sorted(SAMPLES.glob("*/complaints.json")), ids=lambda path: path.parent.name)
def test_every_place_in_the_ready_problems_is_real(path):
    code = [file for file in path.parent.iterdir() if engine.language_of(file.name)]
    new_lines = [bug["new"] for file in code for bug in engine.find_bugs(file.name, file.read_text())]
    for texts in json.loads(path.read_text()).values():
        for words in texts.get("where", []):
            assert any(words in line for line in new_lines), words


def test_the_customer_tells_the_truth():
    # Three bugs break this test, but only one of them gives 9.
    known = {"test_twice": {"complaint": "Double of 3 is not 9", "shows": "got 9"}}
    for _ in range(5):
        drill = make_drill(FILES, pretend, known, wanted="test_twice")
        assert "return a * 3" in drill["broken"]["a.py"]
