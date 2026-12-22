"""The bugdrill command."""

import argparse
import sys

from bugdrill import drill


def main():
    parser = argparse.ArgumentParser(prog="bugdrill", description="Practise finding bugs in your own code.")
    parser.add_argument("command", choices=["start", "check", "hint", "answer"])
    parser.add_argument("project", nargs="?", default=".", help="the folder to use, only for start")
    args = parser.parse_args()

    try:
        if args.command == "start":
            start(args.project)
        elif args.command == "check":
            check()
        elif args.command == "hint":
            print(drill.next_hint(drill.load()))
        else:
            current = drill.load()
            print(drill.answer(current))
            print(current["why"])
    except drill.DrillError as problem:
        sys.exit(str(problem))


def start(project):
    print("Checking your tests, then breaking a copy...")
    new = drill.start(project)
    print(f"\nA message came in:\n\n  {new['complaint']}\n")
    print(f"Open this folder and fix it:\n  {new['folder']}\n")
    print("Then run: bugdrill check")


def check():
    current = drill.load()
    result = drill.check(current)
    if not result["ok"]:
        sys.exit(f"{result['output']}\nNot fixed yet.")
    print(f"Fixed in {result['minutes']} minutes. Hints used: {current['hints_used']}.")
    print(f"What it was: {current['why']}")


if __name__ == "__main__":
    main()
