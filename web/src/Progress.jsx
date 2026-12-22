import { useEffect, useState } from 'react'
import { api } from './api'
import { KIND_NAMES, formatTime } from './drill'
import { samples } from './projects'

const STATUS = { open: 'Not finished', solved: 'Fixed', gave_up: 'Gave up' }

const problems = samples.flatMap((project) => project.problems)
const titleOf = (drill) => problems.find((problem) => problem.complaint === drill.complaint)?.title ?? drill.complaint

export default function Progress({ user }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const course = user.course ? api.course() : null
    Promise.all([api.stats(), api.drills(), course])
      .then(([stats, drills, course]) => setData({ stats, drills, course }))
      .catch((problem) => setError(problem.message))
  }, [user])

  if (error) return <p className="error">{error}</p>
  if (!data) return <p className="soft">Loading…</p>

  const { stats, drills, course } = data
  const add = (field) => stats.reduce((sum, row) => sum + row[field], 0)
  const done = add('done')
  const notes = drills.filter((drill) => drill.note)

  return (
    <div className="page">
      <h1>Progress</h1>

      <dl className="numbers">
        <div>
          <dt>Fixed</dt>
          <dd>{add('solved')}</dd>
        </div>
        <div>
          <dt>Fixed without hints</dt>
          <dd>{add('without_hints')}</dd>
        </div>
        <div>
          <dt>Average time</dt>
          <dd>{done ? formatTime(Math.round(add('seconds') / done)) : 'None yet'}</dd>
        </div>
      </dl>

      {course && <CourseCard course={course} />}

      <section>
        <h2>Bugs you find hard</h2>
        <WeakSpots stats={stats} />
      </section>

      <section>
        <h2>Your problems</h2>
        <DrillTable drills={drills} />
      </section>

      {notes.length > 0 && (
        <section>
          <h2>In your own words</h2>
          <p className="soft">Read these before an interview.</p>
          {notes.map((drill) => (
            <blockquote key={drill.id}>
              <p>{drill.note}</p>
              <footer className="soft">
                {drill.project}: {titleOf(drill)}
              </footer>
            </blockquote>
          ))}
        </section>
      )}
    </div>
  )
}

function CourseCard({ course }) {
  const lessons = course.chapters.flatMap((chapter) => chapter.lessons)
  const next = lessons.find((lesson) => !course.done.includes(lesson.id))

  return (
    <section className="next">
      <div>
        <h2>{next ? `Next lesson: ${next.id} ${next.title}` : 'You finished the course.'}</h2>
        <progress value={course.done.length} max={lessons.length} aria-label="Course progress" />
        <p className="soft">
          {course.done.length} of {lessons.length} lessons done
        </p>
      </div>
      <a className="button" href="#course">
        {course.done.length ? 'Continue the course' : 'Start the course'}
      </a>
    </section>
  )
}

function WeakSpots({ stats }) {
  if (!stats.length) return <p className="soft">Finish a problem to see this.</p>
  return (
    <ul className="weak">
      {stats.map((row) => (
        <li key={row.kind}>
          <span>{KIND_NAMES[row.kind] ?? row.kind}</span>
          <progress value={row.without_hints} max={row.done} aria-label="Fixed without hints" />
          <span className="soft">
            {row.without_hints} of {row.done} without hints
          </span>
        </li>
      ))}
    </ul>
  )
}

function DrillTable({ drills }) {
  if (!drills.length) return <p className="soft">Your problems will show up here.</p>
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>Problem</th>
            <th>Project</th>
            <th>Result</th>
            <th>Hints</th>
            <th>Time</th>
          </tr>
        </thead>
        <tbody>
          {drills.map((drill) => (
            <tr key={drill.id}>
              <td>{titleOf(drill)}</td>
              <td>{drill.project}</td>
              <td className={drill.status === 'solved' ? 'good' : undefined}>{STATUS[drill.status]}</td>
              <td>{drill.status === 'open' ? '' : drill.hints_used}</td>
              <td>{drill.status === 'open' ? '' : formatTime(drill.seconds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
