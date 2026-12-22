import { Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from './api'

export default function Course() {
  const [course, setCourse] = useState(null)
  const [error, setError] = useState('')
  const [place, setPlace] = useState(JSON.parse(localStorage.getItem('place')) ?? { lesson: '', step: 0 })
  const top = useRef(null)

  useEffect(() => {
    api.course().then(setCourse).catch((problem) => setError(problem.message))
  }, [])

  if (error) return <p className="error">{error}</p>
  if (!course) return <p className="soft">Loading…</p>

  const lessons = course.chapters.flatMap((chapter) => chapter.lessons)
  const firstOpen = lessons.find((lesson) => !course.done.includes(lesson.id)) ?? lessons[0]
  const lesson = lessons.find((item) => item.id === place.lesson) ?? firstOpen
  const number = Math.min(lesson.id === place.lesson ? place.step : 0, lesson.steps.length - 1)
  const step = lesson.steps[number]
  const position = lessons.indexOf(lesson)

  function go(lesson, step) {
    const next = { lesson: lesson.id, step }
    localStorage.setItem('place', JSON.stringify(next))
    setPlace(next)
    top.current.scrollTop = 0
    top.current.scrollIntoView()
  }

  async function next() {
    if (number < lesson.steps.length - 1) return go(lesson, number + 1)
    try {
      await api.finishLesson(lesson.id)
      setCourse({ ...course, done: [...new Set([...course.done, lesson.id])] })
      setError('')
      if (lessons[position + 1]) go(lessons[position + 1], 0)
    } catch (problem) {
      setError(problem.message)
    }
  }

  function back() {
    if (number > 0) return go(lesson, number - 1)
    const before = lessons[position - 1]
    go(before, before.steps.length - 1)
  }

  // Quiz answers are plain buttons inside the lesson, so one listener handles all of them.
  function answerQuiz(event) {
    const button = event.target.closest('.quiz button')
    if (button) button.className = button.dataset.right === 'True' ? 'right' : 'wrong'
  }

  return (
    <div className="course">
      <details className="outline" open={innerWidth > 900}>
        <summary>
          Course <span className="soft">{course.done.length} of {lessons.length} done</span>
        </summary>
        <progress value={course.done.length} max={lessons.length} aria-label="Course progress" />
        {course.chapters.map((chapter, i) => (
          <section key={chapter.title}>
            <h3>
              {i + 1}. {chapter.title}
            </h3>
            {chapter.lessons.map((item) => (
              <button key={item.id} aria-current={item === lesson ? 'step' : undefined} onClick={() => go(item, 0)}>
                <span>{item.title}</span>
                {course.done.includes(item.id) && <Check size={16} aria-label="Done" />}
              </button>
            ))}
          </section>
        ))}
      </details>

      <article className="lesson" ref={top}>
        <p className="soft">
          Lesson {lesson.id}: {lesson.title}. Step {number + 1} of {lesson.steps.length}
        </p>
        <span className={`level ${step.kind}`}>{step.kind === 'Do' ? 'Your turn' : step.kind}</span>
        <h1>{step.title}</h1>
        <div key={lesson.id + number} onClick={answerQuiz} dangerouslySetInnerHTML={{ __html: step.html }} />
        <footer>
          <button onClick={back} disabled={position === 0 && number === 0}>
            Back
          </button>
          <button className="primary" onClick={next}>
            {number < lesson.steps.length - 1 ? 'Next' : 'Finish this lesson'}
          </button>
          {error && <span className="error">{error}</span>}
        </footer>
      </article>
    </div>
  )
}
