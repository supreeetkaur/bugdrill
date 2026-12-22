// Every request to the Python server goes through here.

let user = JSON.parse(localStorage.getItem('user'))

export const currentUser = () => user

export function setUser(next) {
  user = next
  if (next) localStorage.setItem('user', JSON.stringify(next))
  else localStorage.removeItem('user')
}

async function call(method, path, body) {
  const headers = { 'Content-Type': 'application/json' }
  if (user) headers.Authorization = `Bearer ${user.token}`

  let reply
  try {
    reply = await fetch(`/api${path}`, { method, headers, body: body && JSON.stringify(body) })
  } catch {
    throw new Error('The server cannot be reached. Check your internet connection.')
  }

  const data = await reply.json().catch(() => null)
  if (reply.ok) return data
  if (reply.status === 401 && user) {
    setUser(null) // the login is too old, so start again
    location.reload()
  }
  // FastAPI sends a list when a field is wrong, and a sentence for everything else.
  const detail = Array.isArray(data?.detail) ? data.detail[0].msg : data?.detail
  throw new Error(detail ?? 'Something went wrong on the server.')
}

export const api = {
  register: (username, password) => call('POST', '/register', { username, password }),
  login: (username, password) => call('POST', '/login', { username, password }),
  drills: () => call('GET', '/drills'),
  stats: () => call('GET', '/stats'),
  startDrill: (project, kind, complaint) => call('POST', '/drills', { project, kind, complaint }),
  endDrill: (id, status, hints_used, note = '') => call('PATCH', `/drills/${id}`, { status, hints_used, note }),
  course: () => call('GET', '/course'),
  finishLesson: (id) => call('POST', `/course/${id}`),
}
