import { Bug, Check, X } from 'lucide-react'
import { useState } from 'react'

const STEPS = [
  ['Paste code that works', 'Your own code, or code that AI wrote for you. We run it once and remember what it prints.'],
  ['We break one line', 'Only one, and in a small way: a > becomes a <, or an await is gone. Everything else stays as it was.'],
  ['You find it and fix it', 'You see what it prints now and what it should print. Change the line and press Run.'],
  ['Stuck? Type the answer', 'Look at the right line, then type it into the code yourself and run it. Typing it is how you remember it.'],
]

const WORKS = [
  'It works right now, so the only mistake in it is ours',
  'It prints its answers, for example print(total([120, 30]))',
  'A React component. We type in it and press its buttons',
  'A Node server with Express and MongoDB. We send it requests',
  'It prints the same every time you run it',
  'Or any Python, Java, Go, PHP, Ruby, JavaScript or TypeScript',
  'Or a whole Python, JavaScript or TypeScript project with tests',
]

const DOES_NOT = [
  'Code that already has a bug. We cannot tell your mistake from ours',
  'Code that waits for someone to type, such as input()',
  'Random numbers or the time of day',
  'Code that needs the internet, or a framework such as Next.js, Django or Spring',
]

const QUESTIONS = [
  [
    'Can I use one part of a big app?',
    'Yes. Copy the whole function, not only one line, and what it needs. Then print an answer from it. Without an answer, nobody can tell if a line is right.',
  ],
  [
    'How does it test React and Node code?',
    'It draws your component on a pretend page, types in the boxes and presses every button. For a server, it visits every GET address. To test a POST, add a line at the end: request(\'POST\', \'/orders\', { total: 50 }). MongoDB is a small copy in memory, so your real data is never touched.',
  ],
  ['Does it find the bugs I already have?', 'No. It does the opposite: it breaks code that works, so you can check if you understand it.'],
  ['Where does my code go?', 'Nowhere. It runs inside this browser tab. Our server never sees it.'],
  ['Why is there no AI in it?', 'Because AI would fix it for you, and then you learn nothing.'],
  ['Do I need an account?', 'No. An account only saves your progress and your notes.'],
]

export default function Front({ user }) {
  return (
    <div className="front">
      <header>
        <a className="logo" href="#">
          <Bug size={20} /> BugDrill
        </a>
        {!user && <a href="#login">Log in</a>}
        <a className="button primary" href="#code">
          Break my code
        </a>
      </header>

      <main>
        <section className="hero">
          <div>
            <h1>
              You built it with AI.
              <br />
              Can you explain it?
            </h1>
            <p>BugDrill breaks one line of your working code. You find it and fix it, so you know your code before anyone asks.</p>
            <a className="button primary" href="#code">
              Start breaking your code
            </a>
            <p className="soft">Free. No account needed.</p>
          </div>
          <TryIt />
        </section>

        <section>
          <h2>Why it exists</h2>
          <p>
            <strong>Vibe coding</strong> means you tell AI what you want, and it writes the code. It is fast, and it often
            works. Then someone in an interview, a viva or a meeting points at one part and asks: “What does this do?”
          </p>
          <p>
            Reading the code again feels like understanding it. Fixing it when it breaks shows that you really do.
          </p>
        </section>

        <section>
          <h2>How it works</h2>
          <ol className="how">
            {STEPS.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2>What code can I use?</h2>
          <div className="can">
            <Rules title="This works" Icon={Check} color="good" rules={WORKS} />
            <Rules title="This does not" Icon={X} color="bad" rules={DOES_NOT} />
          </div>
          <p>
            No code with you? <a href="#python">Practise on ours</a>
          </p>
        </section>

        <section>
          <h2>Questions</h2>
          {QUESTIONS.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </section>
      </main>

      <footer className="soft">© 2026 BugDrill. All rights reserved.</footer>
    </div>
  )
}

function Rules({ title, Icon, color, rules }) {
  return (
    <div>
      <h3>{title}</h3>
      <ul>
        {rules.map((rule) => (
          <li key={rule}>
            <Icon size={18} className={color} /> {rule}
          </li>
        ))}
      </ul>
    </div>
  )
}

// A tiny problem on the front page: press the line that is wrong.
const LINES = [
  'def discount(amount):',
  '    # 50 off from 500',
  '    if amount > 500:',
  '        return amount - 50',
  '    return amount',
  '',
  'print(discount(500))',
]
const WRONG = 2

function TryIt() {
  const [picked, setPicked] = useState(null)
  const found = picked === WRONG

  return (
    <div className="try">
      <p>
        <strong>Try it. Which line is wrong?</strong>
      </p>
      <Difference got={found ? '450' : '500'} wanted="450" />
      <div className="lines">
        {LINES.map((line, i) => (
          <button key={i} className={i !== picked ? '' : found ? 'right' : 'wrong'} disabled={found || !line} onClick={() => setPicked(i)}>
            <span>{i + 1}</span>
            {found && i === WRONG ? line.replace('>', '>=') : line}
          </button>
        ))}
      </div>
      <p role="status" className={found ? 'good' : 'soft'}>
        {found
          ? 'You found it. > leaves out exactly 500, so it has to be >=.'
          : picked === null
            ? 'Press the line.'
            : 'That line is fine. What happens when the amount is exactly 500?'}
      </p>
    </div>
  )
}

// What came out, next to what should come out.
export function Difference({ got, wanted }) {
  return (
    <dl className="difference">
      <div className={got === wanted ? 'same' : ''}>
        <dt>It gives</dt>
        <dd>{got}</dd>
      </div>
      <div className="same">
        <dt>It should give</dt>
        <dd>{wanted}</dd>
      </div>
    </dl>
  )
}
