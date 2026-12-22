import { ArrowLeft, Lightbulb, LoaderCircle, Play, RotateCcw } from 'lucide-react'
import { useRef, useState } from 'react'
import { api } from './api'
import {
  changedLines,
  checkFix,
  formatTime,
  onlyCode,
  plain,
  rememberAsGuest,
  sayOnce,
  whatYouChanged,
  whyItStopped,
} from './drill'
import Editor from './Editor'
import { Difference } from './Front'
import { LANGUAGE_NAMES, languageOf } from './names'
import { isTest, languageOfProject, problemsIn } from './projects'

export default function Problem({ drill, update, done, opening, error, onOpen, onAgain }) {
  const paths = Object.keys(onlyCode(drill.files)).filter((path) => !isTest(path))
  const [open, setOpen] = useState(drill.problem || drill.pasted ? drill.path : paths[0])
  const [point, setPoint] = useState(null) // the place in the code that is lit up
  const [running, setRunning] = useState(false)
  const [problem, setProblem] = useState('')
  const over = drill.status !== 'open'
  const finished = drill.status === 'solved' || drill.typed
  const language = languageOfProject(drill.project) ?? languageOf(drill.path)

  const isPage = languageOf(drill.path) === 'react' // one mistake changes every step after it, so show the first

  // Running takes a moment. When it finishes, we need the newest drill and not the one from before.
  const latest = useRef(drill)
  latest.current = drill

  async function run() {
    setRunning(true)
    setProblem('')
    try {
      const result = await checkFix(drill)
      update({ last: result })
      if (result.ok && over) update({ typed: true })
      else if (result.ok) end('solved')
      if (result.ok) setPoint(null)
    } catch (failure) {
      setProblem(failure.message)
    }
    setRunning(false)
  }

  function end(status) {
    const { id, startedAt, hintsUsed, complaint } = drill
    if (!id) rememberAsGuest(complaint, status)
    else api.endDrill(id, status, hintsUsed).catch((failure) => setProblem(failure.message))
    update({ status, seconds: Math.round((Date.now() - startedAt) / 1000) })
    setOpen(drill.path)
  }

  function edit(text) {
    update({ files: { ...latest.current.files, [open]: text }, last: null })
  }

  function showHint() {
    const number = Math.min(drill.hintsUsed, drill.hints.length - 1)
    const hint = drill.hints[number]
    setPoint({ ...hint, id: Math.random(), more: number < drill.hints.length - 1 })
    setOpen(hint.path)
    update({ hintsUsed: number + 1 })
  }

  function startAgain() {
    setPoint(null)
    update({ files: drill.broken, last: null })
  }

  function giveUp() {
    if (!confirm('Show the answer? It counts as not fixed.')) return
    end('gave_up')
    const place = drill.hints.at(-1)
    setPoint({ ...place, id: Math.random(), text: 'Type the right line here, then press Run.' })
  }

  // The next one in the list that is not fixed yet.
  const all = problemsIn(language)
  const position = all.findIndex((item) => item.id === drill.problem)
  const next = [...all.slice(position + 1), ...all].find(
    (item) => item.id !== drill.problem && done[item.complaint] !== 'solved',
  )

  return (
    <main className="problem">
      <section className="brief" aria-label="The problem">
        <a className="back" href={drill.problem ? `#${language}` : '#code'}>
          <ArrowLeft size={18} /> {drill.problem ? `${LANGUAGE_NAMES[language]} problems` : 'Your code'}
        </a>
        <h1>{drill.title}</h1>
        <p>{drill.complaint}</p>

        {drill.about && (
          <>
            <h2>What this code does</h2>
            <p>{drill.about}</p>
          </>
        )}

        <h2>What goes wrong</h2>
        <Failures result={drill.result} most={isPage ? 1 : 3} />
        {isPage && <p className="soft">[Add] is a button, [ ] is an empty box, and [x] is a ticked box.</p>}
        {drill.tried && (
          <details>
            <summary className="soft">What we tried</summary>
            <pre className="output">{drill.tried}</pre>
          </details>
        )}

        {!over && (
          <div className="row">
            <button onClick={showHint}>
              <Lightbulb size={16} /> {drill.hintsUsed ? 'Another hint' : 'Give me a hint'}
            </button>
            <button className="link" onClick={giveUp}>
              Show the answer
            </button>
          </div>
        )}
      </section>

      <section className="code" aria-label="Code">
        <div className="toolbar">
          <div className="tabs">
            {paths.map((path) => (
              <button key={path} aria-pressed={path === open} onClick={() => setOpen(path)}>
                {path}
              </button>
            ))}
          </div>
          {!finished && (
            <>
              <button className="quiet" onClick={startAgain} disabled={drill.files === drill.broken}>
                <RotateCcw size={16} /> Undo all
              </button>
              <button className="primary run" onClick={run} disabled={running}>
                {running ? <LoaderCircle size={16} className="turning" /> : <Play size={16} />} Run
              </button>
            </>
          )}
        </div>

        <div className="outcome" role="status">
          {problem || error ? (
            <p className="bad">{problem || error}</p>
          ) : over ? (
            <Answer drill={drill} finished={finished}>
              {drill.problem ? (
                next && (
                  <button className={finished ? 'primary' : 'link'} disabled={opening !== ''} onClick={() => onOpen(next)}>
                    {opening ? 'Opening…' : 'Next problem'}
                  </button>
                )
              ) : (
                <button className={finished ? 'primary' : 'link'} disabled={opening !== ''} onClick={onAgain}>
                  {opening ? 'Breaking it…' : 'Break it again'}
                </button>
              )}
            </Answer>
          ) : drill.last ? (
            <NotYet drill={drill} />
          ) : (
            <p className="soft">Find the wrong line, change it here, and press Run.</p>
          )}
        </div>

        <Editor
          path={open}
          text={drill.files[open]}
          before={drill.broken[open]}
          readOnly={finished}
          point={point}
          onChange={edit}
          onMore={showHint}
        />
      </section>
    </main>
  )
}

function Failures({ result, most }) {
  const failing = result.checks.filter((check) => !check.ok)
  return (
    <ul className="failures">
      {failing.slice(0, most).map((check) => {
        const { title, pair } = sayOnce(check)
        return (
          <li key={check.name}>
            {title}
            {/* Two boxes when we know both sides, and a sentence when we do not. */}
            {pair ? <Difference got={pair[0]} wanted={pair[1]} /> : <small>{plain(check.message)}</small>}
          </li>
        )
      })}
      {failing.length > most && <li>and {failing.length - most} more</li>}
    </ul>
  )
}

function NotYet({ drill }) {
  if (drill.last.broken) {
    return (
      <>
        <strong className="bad">The code cannot run now</strong>
        <p>{whyItStopped(drill.last.output)}</p>
      </>
    )
  }
  const check = drill.last.checks.find((one) => !one.ok)
  const { title, pair } = check ? sayOnce(check) : {}
  return (
    <>
      <strong className="bad">Not fixed yet</strong>
      {check && <p>{pair ? `${title}: it gives ${pair[0]}, and it should give ${pair[1]}.` : plain(check.message)}</p>}
      <p>{whatYouChanged(drill)}</p>
    </>
  )
}

function Answer({ drill, finished, children }) {
  const [message, setMessage] = useState('')
  const change = changedLines(drill)
  const hints = ['no hints', '1 hint'][drill.hintsUsed] ?? `${drill.hintsUsed} hints`
  const title = drill.typed
    ? 'It works again, and you typed the fix yourself'
    : finished
      ? `Fixed in ${formatTime(drill.seconds)} with ${hints}`
      : 'The answer. Now type it into the code yourself, and press Run.'

  async function saveNote(event) {
    event.preventDefault()
    const note = new FormData(event.target).get('note')
    try {
      await api.endDrill(drill.id, drill.status, drill.hintsUsed, note)
      setMessage('Saved in your progress.')
    } catch (failure) {
      setMessage(failure.message)
    }
  }

  return (
    <>
      <strong className={finished ? 'good' : ''}>{title}</strong>
      {!finished && drill.last && <NotYet drill={drill} />}
      <p>
        Line {change.line + 1} in {drill.path} was wrong. {drill.why}
      </p>
      <figure className="change">
        {change.broken.map((line, i) => (
          <del key={i}>{line}</del>
        ))}
        {change.working.map((line, i) => (
          <ins key={i}>{line}</ins>
        ))}
      </figure>
      {drill.id && finished && (
        <form onSubmit={saveNote}>
          <label htmlFor="note">Explain it in your own words</label>
          <div className="row">
            <input id="note" name="note" maxLength={2000} required />
            <button>Save</button>
          </div>
          <span role="status">{message}</span>
        </form>
      )}
      {children}
    </>
  )
}
