// Runs JavaScript and TypeScript. It understands the common parts of Vitest and Jest.
import { transform } from 'sucrase'

export function runJavaScript(files) {
  const loaded = {}
  const checks = []
  const printed = []
  let setUps = [] // the functions given to beforeEach
  let group = ''

  function test(name, body) {
    const check = { name: group + name, ok: true, message: '' }
    try {
      for (const setUp of setUps) setUp()
      if (body() instanceof Promise) throw new Error('Tests that wait (async) are not supported yet.')
    } catch (error) {
      check.ok = false
      check.message = String(error.message ?? error)
    }
    checks.push(check)
  }

  function describe(name, body) {
    const before = [group, setUps]
    group += `${name} > `
    setUps = [...setUps]
    body()
    ;[group, setUps] = before
  }

  // Catch what the code prints.
  const words = (value) => (typeof value === 'object' ? show(value) : String(value))
  const log = (...values) => printed.push(values.map(words).join(' '))

  const tools = { test, it: test, describe, expect, beforeEach: (setUp) => setUps.push(setUp), console: { ...console, log } }

  // When one file imports another, this finds it and runs it once.
  function load(path) {
    if (loaded[path]) return loaded[path].exports
    const module = (loaded[path] = { exports: {} })
    if (path.endsWith('.json')) return (module.exports = JSON.parse(files[path]))

    const { code } = transform(files[path], { transforms: ['typescript', 'imports'], filePath: path })
    const names = ['require', 'module', 'exports', ...Object.keys(tools)]
    const run = new Function(...names, code)
    run((wanted) => findImport(path, wanted), module, module.exports, ...Object.values(tools))
    return module.exports
  }

  function findImport(from, wanted) {
    if (['vitest', '@jest/globals'].includes(wanted)) return tools
    if (!wanted.startsWith('.')) throw new Error(`This project needs the package ${wanted}, which is not available here.`)
    const full = new URL(wanted, `http://x/${from}`).pathname.slice(1)
    const path = ['', '.js', '.ts', '.json', '/index.js', '/index.ts'].map((end) => full + end).find((p) => p in files)
    if (!path) throw new Error(`${from} imports ${wanted}, but that file is not there.`)
    return load(path)
  }

  let broken = false
  let output = ''
  const code = Object.keys(files).filter((path) => /\.(js|ts)$/.test(path))
  const tests = code.filter((path) => /\.(test|spec)\./.test(path))
  for (const path of tests.length ? tests : code) {
    try {
      load(path)
    } catch (error) {
      broken = true
      output += `${path} could not run.\n${error.message}\n`
    }
  }

  const failed = checks.filter((check) => !check.ok)
  for (const check of failed) output += `FAILED ${check.name}\n  ${check.message}\n`
  if (checks.length) output += `${failed.length} failed, ${checks.length - failed.length} passed`
  const ok = !broken && !failed.length && checks.length > 0
  return { ok, broken, checks, failed: failed.map((c) => c.name), output, printed: printed.join('\n') }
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
