// Send a question to the worker and wait for the answer. Stop it if it takes too long.

let worker = null
let ready = null

export function warmUp() {
  if (!ready) {
    ready = new Promise((resolve, reject) => {
      worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }) => {
        if (data.ready) resolve()
        else reject(new Error('Python could not be loaded. Check your internet connection and try again.'))
      }
    })
    ready.catch(() => (ready = null)) // the next try starts from zero
  }
  return ready
}

// First load what the code needs, for example Java. That can take a while, so it does not count as slow code.
export async function askPython(question, seconds) {
  await send({ do: 'load', files: question.files }, 90)
  return send(question, seconds)
}

async function send(question, seconds) {
  await warmUp()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      // Python cannot be stopped in the middle of a loop, so throw the whole worker away.
      worker.terminate()
      ready = null
      warmUp()
      reject(new Error('This took too long. Look for a loop that never ends.'))
    }, seconds * 1000)

    worker.onmessage = ({ data }) => {
      clearTimeout(timer)
      if (data.error) reject(new Error(data.error))
      else resolve(data.answer)
    }
    worker.postMessage(question)
  })
}
