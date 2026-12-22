# BugDrill

Paste code that works. BugDrill secretly breaks one line. You find it and fix it.

It works with your own **Python, Node.js (Express and MongoDB), React, JavaScript, TypeScript, Java, Go, PHP and Ruby**, or a whole project with tests. There are also 105 ready
problems, some of them in SQL. If you are stuck, it shows you where to look, one step at a time, right inside the code.

It does not find bugs you already have. It makes sure you know your own code well enough to fix it.

It is easy to build something with AI and not really know how it works. BugDrill is a way to check: if you can
fix it when it breaks, you understand it.

![A drill in the browser](docs/drill.jpg)

## Try it

**In the browser:** paste your code, or use a public GitHub link or a folder. All code runs inside the browser tab, so
there is nothing to install. You do not need an account.

**In the terminal**, on your own Python or SQL project (it needs pytest tests that pass):

```bash
pip install -e .
bugdrill start path/to/your/project
bugdrill hint
bugdrill check
```

Your real project is never changed. The broken copy goes in `~/.bugdrill/drills`.

**From an AI assistant:** `pip install -e ".[mcp]"` adds an MCP server, started with `bugdrill-mcp`. It has three
tools: `start_drill`, `get_hint` and `check_drill`.

## How it works

```mermaid
flowchart LR
  A[Your project] --> B[Do the tests pass?]
  B --> C[Plant one bug]
  C --> D{Does a test fail?}
  D -- no --> C
  D -- yes --> E[Complaint] --> F[You fix it] --> G[Original tests decide]
```

1. `engine.py` finds the functions and lists every small mistake that fits, such as `>=` turned into `>`, `&&` into
   `||`, or a `LEFT JOIN` into a `JOIN`. Each language has its own list.
2. It plants one and runs the tests. If no test notices, that bug would be unfair, so it tries another.
3. The test that failed becomes a complaint. It says what went wrong and never says where.
4. Your fix is checked with the original tests, so editing the tests does not help.
5. Pasted code has no tests. So BugDrill remembers what it prints, and it has to print the same again.
6. If you look at the answer, you still have to type it yourself and run it.
7. Each hint lights up a place in the code: first the function, then three lines, then the line.
8. With an account, you see which kinds of bugs you find hard.

## Choices I can explain

- **There is no AI in it.** The point is to find the bug yourself. It also means visitors need no key and I have no bill.
- **The customer always tells the truth.** One test can fail in many ways. Each problem says what the failing test must
  show, so the complaint fits the bug that was planted.
- **Visitors' code never runs on the server.** Running strangers' code safely is hard. Here it runs in the
  visitor's own browser, in a web worker with [Pyodide](https://pyodide.org). A loop that never ends is stopped by
  replacing the worker. JavaScript and TypeScript tests use a small runner I can explain line by line (`runjs.js`).
  React is drawn on a page in memory, and every button is pressed (`page.js`). Express and MongoDB are small versions I wrote
  myself (`express.js`, `mongo.js`), so no real server or database is needed.
  Java, Go, PHP and Ruby run through WebAssembly builds made by others, and `languages.js` makes them all answer in the same way.
- **One engine, three places.** The terminal, the server and the browser all use the same `engine.py`.
- **The login token is not in a cookie.** Code imported from GitHub runs in a worker on the same site. A cookie
  would be sent with its requests. A token in local storage cannot be read from a worker.
- **Measured, not guessed.** 118 of 147 possible bugs (80%) in the Python and SQL samples are noticed by the tests. The
  rest would be unfair, so they are never used. Run it with `python -m evals.run`.

## Run the whole thing

With Docker (app and Postgres):

```bash
cp .env.example .env   # then fill it in
docker compose up --build
```

Without Docker (uses SQLite):

```bash
pip install -e ".[mcp,dev]"
cd web && npm install && npm run build && cd ..
python -m uvicorn bugdrill.api:app --port 8000
```

Then open http://localhost:8000. Tests: `pytest`, and `npm test` in `web`.

## What is where

| File | Job |
|---|---|
| `bugdrill/engine.py` | finds and plants bugs |
| `bugdrill/drill.py`, `cli.py` | the terminal version |
| `bugdrill/api.py`, `auth.py`, `db.py` | accounts and history |
| `bugdrill/browser.py` | the part that runs in the visitor's browser |
| `course/`, `bugdrill/course.py` | 68 lessons that build this whole app, line by line (private, so `course/` is not in this repository) |
| `bugdrill/mcp_server.py` | tools for AI assistants |
| `web/src` | the React website |
| `evals/run.py` | the measurement above |

## Host it on Vercel

```bash
vercel link
vercel integration add neon   # a Postgres database
vercel --prod
```

Set `SECRET_KEY` to a long random value. Set `PRIVATE_COURSE=1` if only the first account may read the course.

## Limits

- Pasted code has to print its answers, and print the same every time. `input()` does not work.
- Your own project needs tests that pass: pytest for Python and SQL, Vitest or Jest for JavaScript and TypeScript.
- Java, Go, PHP and Ruby work for one pasted file, not for whole projects, and only with the libraries that come with the language.
- React and Node work for one pasted file. Other packages (axios, Next.js, Tailwind components) are not there, and there is no
  internet, so `fetch` needs your own data. The small Express and MongoDB know the common parts, not everything.
- Java, C++ and Go would need a server that runs strangers' code safely. That is not built.
- In the browser, a project can use only libraries that Pyodide has, and tests that read other files may fail.
  The terminal version does not have these limits.
- The server believes the browser when it says a problem is solved. It is a personal record, not an exam.
- There is no password reset, because no email is collected.

## Licence

All rights reserved. You may read this code, but not copy or reuse it. See [LICENSE](LICENSE).
