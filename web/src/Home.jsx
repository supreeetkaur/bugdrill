import { ArrowRight, Check } from 'lucide-react'
import { useState } from 'react'
import { LANGUAGE_NAMES, guessLanguage, languageOf } from './names'
import { fromText, problemsIn, samplesIn } from './projects'

const PYTHON = `def total(prices):
    result = 0
    for price in prices:
        result += price
    return result


def with_discount(amount):
    if amount >= 500:
        return amount - 50
    return amount


print(total([120, 30, 180]))
print(with_discount(500))
`

const TYPESCRIPT = `function total(prices: number[]): number {
  let result = 0
  for (const price of prices) {
    result += price
  }
  return result
}

function withDiscount(amount: number): number {
  if (amount >= 500) {
    return amount - 50
  }
  return amount
}

console.log(total([120, 30, 180]))
console.log(withDiscount(500))
`

// How we find out what the code does.
const WATCH = { react: 'We press its buttons', node: 'We send it requests' }

// SQL needs a database, so it only works in a project.
const PASTE = Object.keys(LANGUAGE_NAMES).filter((language) => language !== 'sql')

function exampleIn(language) {
  if (language === 'python') return PYTHON
  if (language === 'typescript') return TYPESCRIPT
  if (language === 'javascript') return TYPESCRIPT.replace(/: number(\[\])?/g, '')
  const { files } = samplesIn(language)[0]
  return Object.entries(files).find(([path]) => languageOf(path))[1]
}

export default function Home({ drill, isDone, ready, opening, error, onStart }) {
  const [code, setCode] = useState(drill?.pasted ? drill.original[drill.path] : '')
  const [language, setLanguage] = useState(guessLanguage(code) || 'python')

  function change(text) {
    setCode(text)
    setLanguage(guessLanguage(text) || language)
  }

  function submit(event) {
    event.preventDefault()
    onStart('pasted', () => fromText(code, language))
  }

  return (
    <div className="page">
      <h1>Paste code that works</h1>
      <p className="soft">We break one line and nothing else. You find it and fix it.</p>

      {drill?.status === 'open' && (
        <a className="continue" href="#problem">
          <span>
            Continue: <strong>{drill.title}</strong>
          </span>
          <ArrowRight size={18} />
        </a>
      )}

      <form className="paste" onSubmit={submit}>
        <div className="bar">
          <select aria-label="Language" value={language} onChange={(event) => setLanguage(event.target.value)}>
            {PASTE.map((name) => (
              <option key={name} value={name}>
                {LANGUAGE_NAMES[name]}
              </option>
            ))}
          </select>
          <button type="button" className="quiet" onClick={() => setCode(exampleIn(language))}>
            Fill in an example
          </button>
        </div>
        <textarea
          aria-label="Your code"
          placeholder={WATCH[language] ? 'Paste one file here.' : 'Paste your code here. It has to print its answers.'}
          value={code}
          onChange={(event) => change(event.target.value)}
          rows={14}
          spellCheck={false}
          required
        />
        {error && (
          <pre className="error" role="alert">
            {error}
          </pre>
        )}
        <div className="bar">
          <ul>
            <li>
              <Check size={16} className="good" /> Works right now
            </li>
            <li>
              <Check size={16} className="good" /> {WATCH[language] ?? 'Prints its answers'}
            </li>
            <li>
              <Check size={16} className="good" /> Stays in this browser
            </li>
          </ul>
          <button className="primary" disabled={opening !== ''}>
            {!opening ? 'Break my code' : ready ? 'Breaking it…' : 'Getting ready, one moment…'}
          </button>
        </div>
      </form>
      <p className="soft">
        A whole project with tests? <a href="#add">Use GitHub or a folder</a>
      </p>

      <section>
        <h2>No code with you? Practise on ours</h2>
        <div className="tiles">
          {Object.entries(LANGUAGE_NAMES).map(([name, title]) => {
            const problems = problemsIn(name)
            return (
              <a key={name} className="tile" href={`#${name}`}>
                <strong>{title}</strong>
                <span className="soft">
                  {problems.filter(isDone).length} of {problems.length} fixed
                </span>
              </a>
            )
          })}
        </div>
      </section>
    </div>
  )
}
