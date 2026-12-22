import { useState } from 'react'

// A to-do list. You can add a task, tick it when it is done, and delete it.

const START = [
  { id: 1, text: 'Pay rent', done: false },
  { id: 2, text: 'Call Mum', done: true },
]

function Task({ task, onTick, onDelete }) {
  return (
    <li>
      <input type="checkbox" checked={task.done} onChange={() => onTick(task.id)} />
      {task.text}
      <button aria-label={`Delete ${task.text}`} onClick={() => onDelete(task.id)}>
        ×
      </button>
    </li>
  )
}

export default function App() {
  const [tasks, setTasks] = useState(START)
  const [text, setText] = useState('')
  const left = tasks.filter((task) => !task.done).length

  function add(event) {
    event.preventDefault()
    const id = tasks.length + 1
    setTasks([...tasks, { id, text, done: false }])
    setText('')
  }

  function tick(id) {
    setTasks(tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)))
  }

  function remove(id) {
    setTasks(tasks.filter((task) => task.id !== id))
  }

  return (
    <main>
      <h1>{left} left to do</h1>
      <form onSubmit={add}>
        <input value={text} onChange={(event) => setText(event.target.value)} />
        <button disabled={text === ''}>Add</button>
      </form>
      <ul>
        {tasks.map((task) => (
          <Task key={task.id} task={task} onTick={tick} onDelete={remove} />
        ))}
      </ul>
      {tasks.length === 0 && <p>All done!</p>}
    </main>
  )
}
