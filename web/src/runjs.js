// Runs JavaScript, TypeScript, React and Node. It understands the common parts of Vitest and Jest.
import { transform } from 'sucrase'
import { HELPERS, ask, makeExpress } from './express.js'
import { makeMongo } from './mongo.js'
import { loadReact, usePage } from './page.js'

const AsyncFunction = (async () => {}).constructor
// function App() or const App = (...) =>
const COMPONENT = /^(?:export )?(?:function |const (?=\w+(?:: [^=]+)? = (?:\(|memo|React\.memo)))([A-Z]\w*)/gm
const tick = () => new Promise((resolve) => setTimeout(resolve))

const NO_INTERNET = `There is no internet here, so fetch has nothing to get. Put this line at the top, with your own data:
const fetch = async () => ({ ok: true, json: async () => [{ id: 1, name: 'Mira' }] })`

// A promise that failed, and nobody was waiting for it.
let lost = null
globalThis.addEventListener?.('unhandledrejection', (event) => {
  event.preventDefault()
  lost ??= event.reason
})

export async function runJavaScript(files) {
  const loaded = {}
  const tests = [] // {name, setUps, body}
  const checks = []
  const printed = []
  let setUps = [] // the functions given to beforeEach
  let group = ''
  lost = null

  const test = (name, body) => tests.push({ name: group + name, setUps, body })

  function describe(name, body) {
    const before = [group, setUps]
    group += `${name} > `
    setUps = [...setUps]
    body()
    ;[group, setUps] = before
  }

  // Catch what the code prints.
  const words = (value) => (typeof value === 'object' ? show(value) : String(value))
  const print = (...values) => printed.push(values.map(words).join(' '))

  const code = Object.keys(files).filter((path) => /\.(js|ts|jsx|tsx|mjs)$/.test(path))
  const testFiles = code.filter((path) => /\.(test|spec)\./.test(path))
  const alone = testFiles.length === 0
  const needsReact = code.some((path) => /\.(jsx|tsx)$/.test(path))
  const react = needsReact ? await loadReact() : {}

  const tools = { test, it: test, describe, expect, beforeEach: (setUp) => setUps.push(setUp), console: { ...console, log: print } }
  const { express, apps } = makeExpress()
  const { mongoose, mongodb } = makeMongo()
  let drawing = null // what the code gave to render()
  const client = { createRoot: () => ({ render: (element) => (drawing = element) }) }
  const packages = {
    vitest: tools,
    '@jest/globals': tools,
    react: react.react,
    'react/jsx-runtime': react.jsx,
    'react-dom': react.dom,
    'react-dom/client': client,
    express,
    mongoose,
    mongodb,
    ...HELPERS,
  }

  // ---------- things that code without tests can use ----------

  const waiting = new Set()
  let finished = false // stops a timer that starts itself again and again

  // Nobody wants to wait here, so every second is 50 times shorter.
  function later(run, ms = 0, ...values) {
    if (finished) return
    const id = setTimeout(() => {
      waiting.delete(id)
      run(...values)
    }, Math.min(ms, 5000) / 50)
    waiting.add(id)
    return id
  }
  function never(id) {
    waiting.delete(id)
    clearTimeout(id)
  }
  async function settle() {
    for (let i = 0; i < 300 && (i < 2 || waiting.size); i++) await tick()
  }

  // The clock stands still, and a dice throws the same numbers every time. Otherwise the code would print something else each time.
  const now = Date.parse('2026-01-01T12:00:00Z')
  class StillDate extends Date {
    constructor(...values) {
      super(...(values.length ? values : [now]))
    }
    static now = () => now
  }

  let seed = 1
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

  let line = Promise.resolve() // requests wait in line, one after the other
  function request(method, url, body, headers) {
    line = line.then(async () => print(`${method} ${url}: ${await ask(apps.at(-1), settle, method, url, body, headers)}`))
    return line
  }

  const kept = new Map()
  const extras = {
    request,
    render: (element) => (drawing = element),
    setTimeout: later,
    clearTimeout: never,
    setInterval: later, // it runs once, that is enough to see what it does
    clearInterval: never,
    Date: StillDate,
    Math: Object.create(Math, { random: { value: random } }),
    React: react.react,
    ReactDOM: client,
    alert: (text) => print(`Message: ${text}`),
    process: { env: {}, on: () => {}, exit: () => {} },
    localStorage: {
      getItem: (name) => kept.get(name) ?? null,
      setItem: (name, value) => kept.set(name, String(value)),
      removeItem: (name) => kept.delete(name),
    },
    fetch: async () => {
      throw new Error(NO_INTERNET)
    },
  }

  // ---------- running the files ----------

  const names = ['require', 'module', 'exports', ...Object.keys(tools), ...(alone ? Object.keys(extras) : [])]
  const values = [...Object.values(tools), ...(alone ? Object.values(extras) : [])]

  function prepare(path, Kind) {
    const module = (loaded[path] = { exports: {} })
    const jsx = /\.(jsx|tsx)$/.test(path)
    let { code } = transform(files[path], {
      transforms: ['typescript', 'imports', ...(jsx ? ['jsx'] : [])],
      jsxRuntime: 'automatic',
      production: true,
      filePath: path,
    })
    // Without `export default`, the last component in the file is the one we draw.
    const component = [...files[path].matchAll(COMPONENT)].at(-1)
    if (jsx && component) code += `\n;module.exports.default ??= ${component[1]}`
    // The brackets make a new room, so the code can use a name like `request` for itself.
    const run = new Kind(...names, `{${code}\n}`)
    return { module, start: () => run((wanted) => findImport(path, wanted), module, module.exports, ...values) }
  }

  // When one file imports another, this finds it and runs it once.
  function load(path) {
    if (loaded[path]) return loaded[path].exports
    if (path.endsWith('.json')) return (loaded[path] = { exports: JSON.parse(files[path]) }).exports
    const { module, start } = prepare(path, Function)
    start()
    return module.exports
  }

  function findImport(from, wanted) {
    if (packages[wanted]) return packages[wanted]
    if (/\.(css|svg|png|jpg)$/.test(wanted)) return {}
    if (!wanted.startsWith('.')) throw new Error(`This code needs the package ${wanted}, which is not available here.`)
    const full = new URL(wanted, `http://x/${from}`).pathname.slice(1)
    const path = ['', '.js', '.ts', '.json', '/index.js', '/index.ts'].map((end) => full + end).find((p) => p in files)
    if (!path) throw new Error(`${from} imports ${wanted}, but that file is not there.`)
    return load(path)
  }

  // A piece of code without tests: run it, then use the page or the server it made.
  async function runAlone(path) {
    const { module, start } = prepare(path, AsyncFunction)
    await start()
    await settle()
    if (needsReact) {
      const Component = module.exports.default
      if (Component && !drawing) drawing = react.jsx.jsx(Component, {})
      if (drawing) await usePage(drawing, print, settle)
    }
    await line
    if (apps.length && !printed.some((text) => /^[A-Z]+ \//.test(text))) {
      for (const address of getAddresses(apps.at(-1))) await request('GET', address)
    }
    await settle()
    if (lost) throw lost
  }

  async function runTest({ name, setUps, body }) {
    const check = { name, ok: true, message: '' }
    try {
      for (const setUp of setUps) await setUp()
      await body()
    } catch (error) {
      check.ok = false
      check.message = String(error?.message ?? error)
    }
    checks.push(check)
  }

  let broken = false
  let output = ''
  for (const path of alone ? code : testFiles) {
    try {
      if (alone) await runAlone(path)
      else load(path)
    } catch (error) {
      broken = true
      const short = String(error?.message ?? error).replace(/Minified React error #(\d+).*/s, 'React stopped. The reason is on react.dev/errors/$1')
      output += `${path} could not run.\n${short}\n`
    }
  }
  for (const one of tests) await runTest(one)
  finished = true
  waiting.forEach(clearTimeout)

  const failed = checks.filter((check) => !check.ok)
  for (const check of failed) output += `FAILED ${check.name}\n  ${check.message}\n`
  if (checks.length) output += `${failed.length} failed, ${checks.length - failed.length} passed`
  const ok = !broken && !failed.length && checks.length > 0
  return { ok, broken, checks, failed: failed.map((c) => c.name), output, printed: printed.join('\n') }
}

// Every address you can GET. For /orders/:id we ask for number 1.
function getAddresses(router, start = '') {
  return router.steps.flatMap(({ method, path, handlers }) => {
    if (method === 'get') return [(start + path).replace(/:\w+/g, '1')]
    return method ? [] : handlers.filter((one) => one.steps).flatMap((one) => getAddresses(one, start + path))
  })
}

// ---------- expect ----------

const show = (value) => JSON.stringify(value) ?? String(value)

function same(a, b) {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => same(a[key], b[key]))
}

function errorOf(body) {
  try {
    body()
  } catch (error) {
    return error
  }
}

// Each one answers: is this true? The first value is what the code gave, the second is what the test wants.
const MATCHERS = {
  toBe: (got, wanted) => Object.is(got, wanted),
  toEqual: same,
  toStrictEqual: same,
  toBeCloseTo: (got, wanted, digits = 2) => Math.abs(got - wanted) < 10 ** -digits / 2,
  toBeTruthy: (got) => Boolean(got),
  toBeFalsy: (got) => !got,
  toBeNull: (got) => got === null,
  toBeUndefined: (got) => got === undefined,
  toBeDefined: (got) => got !== undefined,
  toBeGreaterThan: (got, wanted) => got > wanted,
  toBeGreaterThanOrEqual: (got, wanted) => got >= wanted,
  toBeLessThan: (got, wanted) => got < wanted,
  toBeLessThanOrEqual: (got, wanted) => got <= wanted,
  toHaveLength: (got, wanted) => got.length === wanted,
  toContain: (got, wanted) => got.includes(wanted),
  toMatch: (got, wanted) => new RegExp(wanted).test(got),
  toThrow: (got, wanted = '') => {
    const error = errorOf(got)
    return error !== undefined && (typeof wanted !== 'string' || String(error.message).includes(wanted))
  },
}

function expect(got) {
  const checks = { not: {} }
  for (const [name, isTrue] of Object.entries(MATCHERS)) {
    const words = name.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`) // toBeNull becomes "to be null"
    const value = typeof got === 'function' ? 'this' : show(got)
    checks[name] = (...wanted) => {
      if (!isTrue(got, ...wanted)) throw new Error(`expected ${value} ${words} ${wanted.map(show)}`.trim())
    }
    checks.not[name] = (...wanted) => {
      if (isTrue(got, ...wanted)) throw new Error(`expected ${value} not ${words} ${wanted.map(show)}`.trim())
    }
  }
  return checks
}
