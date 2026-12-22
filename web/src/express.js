// A small Express. There is no real server: `ask` walks through the steps of the app like a request would.

const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'all']
const goOn = () => (req, res, next) => next()

function makeRouter() {
  const steps = []
  const router = { steps, set: () => router, listen: (port, ready) => ready?.() }

  router.use = (...parts) => {
    const path = typeof parts[0] === 'string' ? parts.shift() : ''
    steps.push({ path, handlers: parts.flat() })
    return router
  }
  for (const method of METHODS) {
    router[method] = (path, ...handlers) => {
      steps.push({ method, path, handlers: handlers.flat() })
      return router
    }
  }
  // app.route('/orders').get(...).post(...)
  router.route = (path) => {
    const route = {}
    for (const method of METHODS) {
      route[method] = (...handlers) => {
        router[method](path, ...handlers)
        return route
      }
    }
    return route
  }
  return router
}

export function makeExpress() {
  const apps = [] // so we can find the app that somebody's code made
  const express = () => {
    apps.push(makeRouter())
    return apps.at(-1)
  }
  express.Router = makeRouter
  express.json = () => (req, res, next) => {
    req.body = req.sent
    next()
  }
  express.urlencoded = goOn
  express.static = goOn
  return { express, apps }
}

// Packages that many servers use, and that change nothing in the answers.
// Passwords and login tokens are not really secret here. They only have to work in the same way.
const hide = (password) => `hidden ${password}`
const bcrypt = {
  genSalt: async () => 10,
  hash: async (password) => hide(password),
  hashSync: hide,
  compare: async (password, hidden) => hide(password) === hidden,
  compareSync: (password, hidden) => hide(password) === hidden,
}
const jsonwebtoken = {
  sign: (data, secret) => encodeURIComponent(JSON.stringify([data, String(secret)])),
  verify: (token, secret) => {
    const [data, signedWith] = token?.startsWith('%5B') ? JSON.parse(decodeURIComponent(token)) : []
    if (!data || signedWith !== String(secret)) throw new Error('invalid token')
    return data
  },
}
export const HELPERS = {
  cors: goOn,
  helmet: goOn,
  morgan: goOn,
  dotenv: { config: () => {} },
  'dotenv/config': {},
  bcrypt,
  bcryptjs: bcrypt,
  jsonwebtoken,
}

// '/orders/:id' and '/orders/7' give {id: '7'}. Paths that do not fit give null.
function matchPath(pattern, path) {
  if (pattern.includes('*')) return {}
  const [wanted, parts] = [pattern, path].map((text) => text.split('/').filter(Boolean))
  if (wanted.length !== parts.length) return null
  const params = {}
  for (const [i, part] of wanted.entries()) {
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(parts[i])
    else if (part !== parts[i]) return null
  }
  return params
}

// Every function this request has to go through, in order.
function findSteps(router, method, path) {
  return router.steps.flatMap((step) => {
    if (step.method) {
      const params = matchPath(step.path, path)
      const fits = params && [method, 'all'].includes(step.method)
      return fits ? step.handlers.map((run) => ({ run, params })) : []
    }
    const start = step.path.replace(/\/$/, '')
    if (path !== start && !path.startsWith(`${start}/`)) return []
    const rest = path.slice(start.length) || '/'
    return step.handlers.flatMap((run) => (run.steps ? findSteps(run, method, rest) : [{ run, params: {} }]))
  })
}

// Send one request to the app. The answer looks like this: 200 {"id":7}
export async function ask(app, settle, method, url, sent, headers = {}) {
  const [path, query] = url.split('?')
  const small = Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]))
  const req = {
    method,
    url,
    path,
    sent: sent && JSON.parse(JSON.stringify(sent)),
    headers: small,
    query: Object.fromEntries(new URLSearchParams(query)),
    params: {},
    get: (name) => small[name.toLowerCase()],
  }

  let status = 200
  let answer // the first answer counts, as in the real Express
  const finish = (body) => {
    answer ??= `${status} ${typeof body === 'string' ? body : (JSON.stringify(body) ?? '')}`.trim()
    return res
  }
  const res = {
    locals: {},
    status: (number) => {
      status = number
      return res
    },
    json: finish,
    send: finish,
    end: finish,
    sendStatus: (number) => res.status(number).send(''),
    redirect: (place) => res.status(302).send(`go to ${place}`),
    set: () => res,
    cookie: () => res,
  }

  const steps = findSteps(app, method.toLowerCase(), path)
  let position = 0
  async function next(problem) {
    const step = steps[position++]
    if (!step) return problem ? res.status(500).json({ error: problem.message }) : res.status(404).send('Not found')
    // A step with four values is only for problems, and the others are only for when all is well.
    if ((step.run.length === 4) !== Boolean(problem)) return next(problem)
    Object.assign(req.params, step.params)
    try {
      await (problem ? step.run(problem, req, res, next) : step.run(req, res, next))
    } catch (error) {
      await next(error)
    }
  }
  await next()
  if (answer === undefined) await settle()
  return answer ?? 'no answer'
}
