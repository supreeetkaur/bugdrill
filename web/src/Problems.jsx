import { ArrowLeft, Circle, CircleCheck, CircleMinus, LoaderCircle } from 'lucide-react'
import { LANGUAGE_NAMES } from './names'
import { samplesIn } from './projects'

export default function Problems({ language, done, opening, error, onOpen }) {
  return (
    <div className="page">
      <a className="back" href="#code">
        <ArrowLeft size={18} /> Back
      </a>
      <h1>{LANGUAGE_NAMES[language]} problems</h1>
      {error && (
        <pre className="error" role="alert">
          {error}
        </pre>
      )}

      {samplesIn(language).map((project) => (
        <section key={project.name} className="group">
          <h2>
            {project.name} <span className={`level ${project.level}`}>{project.level}</span>
          </h2>
          <p className="soft">{project.about}</p>
          {project.problems.map((problem) => {
            const status = done[problem.complaint]
            return (
              <button key={problem.id} disabled={opening !== ''} onClick={() => onOpen(problem)}>
                {opening === problem.id ? (
                  <LoaderCircle size={18} className="turning" aria-label="Opening" />
                ) : status === 'solved' ? (
                  <CircleCheck size={18} className="good" aria-label="Fixed" />
                ) : status === 'gave_up' ? (
                  <CircleMinus size={18} className="bad" aria-label="Gave up" />
                ) : (
                  <Circle size={18} className="empty" aria-label="To do" />
                )}
                {problem.title}
              </button>
            )
          })}
        </section>
      ))}
    </div>
  )
}
