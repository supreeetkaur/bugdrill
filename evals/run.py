"""How many of the planted bugs do the tests notice? Run it with: python -m evals.run"""

import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from bugdrill import engine
from bugdrill.drill import read_files, run_tests

SAMPLES = Path(__file__).parent.parent / "samples"


def is_noticed(files):
    with tempfile.TemporaryDirectory() as folder:
        for path, source in files.items():
            (Path(folder) / path).write_text(source)
        return engine.noticed(run_tests(folder, seconds=10))


def main():
    trials = []
    for test in SAMPLES.glob("*/test_*.py"):  # only the projects that pytest can run
        files = read_files(test.parent)
        for path, source in files.items():
            if not engine.is_test(path) and not path.endswith("schema.sql"):
                for bug in engine.find_bugs(path, source):
                    trials.append({**files, path: engine.plant(source, bug)})

    # Each trial is its own process, so a few can run at the same time.
    with ThreadPoolExecutor(6) as pool:
        noticed = sum(pool.map(is_noticed, trials))
    print(f"{noticed} of {len(trials)} bugs are noticed by the tests ({noticed / len(trials):.0%})")


if __name__ == "__main__":
    main()
