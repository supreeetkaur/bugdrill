import { BookOpen, Bug, ChartNoAxesColumn, Code, LogIn, LogOut } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, currentUser, setUser } from './api'
import AddProject from './AddProject'
import Course from './Course'
import { doneAsGuest, startDrill } from './drill'
import Front from './Front'
import Home from './Home'
import Login from './Login'
import { LANGUAGE_NAMES } from './names'
import Problem from './Problem'
import Problems from './Problems'
import Progress from './Progress'
import { problemsIn, samples } from './projects'
import { warmUp } from './python'

// The part of the address after # decides which page to show. /#python shows the Python problems.
const pageInAddress = () => location.hash.slice(1)

export default function App() {
  const [user, showUser] = useState(currentUser())
  const [drill, showDrill] = useState(JSON.parse(localStorage.getItem('current')))
  const [page, setPage] = useState(pageInAddress())
  const [done, setDone] = useState({}) // for example {"My bill is wrong": "solved"}
  const [opening, setOpening] = useState('') // the id of the problem that is being prepared
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false) // Python needs a few seconds to load

  useEffect(() => {
    warmUp().then(() => setReady(true), () => {}) // begin now, so it is ready when you need it
    const change = () => {
      setPage(pageInAddress())
      setError('')
    }
    addEventListener('hashchange', change)
    return () => removeEventListener('hashchange', change)
  }, [])

  useEffect(() => {
    localStorage.setItem('current', JSON.stringify(drill)) // so a refresh does not lose your work
  }, [drill])

  // Look again after each problem which ones are done.
  useEffect(() => {
    if (!user) return setDone(doneAsGuest())
    api
      .drills()
      .then((drills) => setDone(Object.fromEntries(drills.reverse().map((old) => [old.complaint, old.status]))))
      .catch((problem) => setError(problem.message))
  }, [user, drill?.status])

  // `getProject` is a function, because reading a project takes time and can go wrong.
  async function start(id, getProject, problem) {
    setError('')
    setOpening(id)
    try {
      showDrill(await startDrill(await getProject(), problem))
      location.hash = 'problem'
    } catch (failure) {
      setError(failure.message)
    }
    setOpening('')
  }

  const openProblem = (problem) =>
    start(problem.id, () => samples.find((project) => project.problems.includes(problem)), problem)

  // Break a different line in the same code.
  const breakAgain = () =>
    start('again', () => ({ name: drill.project, pasted: drill.pasted, files: drill.original }))

  // Change only a few things in the drill and keep the rest.
  const updateDrill = (changes) => showDrill((old) => ({ ...old, ...changes }))

  function logIn() {
    showUser(currentUser())
    location.hash = 'code'
  }

  function logOut() {
    setUser(null)
    showUser(null)
    showDrill(null)
    location.hash = ''
  }

  const list = { done, opening, error, onOpen: openProblem, onStart: start }
  if (page === 'problem' && drill) {
    return <Problem key={drill.startedAt} drill={drill} update={updateDrill} {...list} onAgain={breakAgain} />
  }

  if (page === '') return <Front user={user} />

  const isDone = (problem) => done[problem.complaint] === 'solved'
  const link = (name, title, Icon) => (
    <a href={`#${name}`} aria-current={name === page ? 'page' : undefined}>
      <Icon size={18} /> {title}
    </a>
  )

  return (
    <div className="app">
      <nav className="side" aria-label="Main">
        <a className="logo" href="#">
          <Bug size={20} /> BugDrill
        </a>
        {link('code', 'Your code', Code)}
        <div className="languages">
          <h2>Practise on ours</h2>
          {Object.entries(LANGUAGE_NAMES).map(([name, title]) => (
            <a key={name} href={`#${name}`} aria-current={name === page ? 'page' : undefined}>
              {title}
              <span className="count">
                {problemsIn(name).filter(isDone).length}/{problemsIn(name).length}
              </span>
            </a>
          ))}
        </div>
        {user && link('progress', 'Progress', ChartNoAxesColumn)}
        {user?.course && link('course', 'Course', BookOpen)}
        {user ? (
          <button className="last" onClick={logOut}>
            <LogOut size={18} /> Log out
          </button>
        ) : (
          <div className="last">{link('login', 'Log in', LogIn)}</div>
        )}
      </nav>
      <main>
        {page in LANGUAGE_NAMES ? (
          <Problems language={page} {...list} />
        ) : page === 'add' ? (
          <AddProject {...list} />
        ) : page === 'login' && !user ? (
          <Login onLogin={logIn} />
        ) : page === 'progress' && user ? (
          <Progress user={user} />
        ) : page === 'course' && user?.course ? (
          <Course />
        ) : (
          <Home drill={drill} isDone={isDone} ready={ready} {...list} />
        )}
      </main>
    </div>
  )
}
