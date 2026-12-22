// Run with: npm test
import assert from 'node:assert'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { runJavaScript } from '../src/runjs.js'

function sample(name) {
  const folder = new URL(`../../samples/${name}/`, import.meta.url)
  return Object.fromEntries(readdirSync(folder).map((file) => [file, readFileSync(new URL(file, folder), 'utf8')]))
}

for (const name of ['cart', 'bookings']) {
  test(`${name} passes, and every check has a complaint`, () => {
    const files = sample(name)
    const result = runJavaScript(files)
    assert.ok(result.ok, result.output)
    assert.deepEqual(result.checks.map((check) => check.name), Object.keys(JSON.parse(files['complaints.json'])))
  })
}

test('a wrong line makes a check fail, with a clear message', () => {
  const files = sample('cart')
  files['cart.js'] = files['cart.js'].replace('total >= FREE', 'total > FREE')
  const result = runJavaScript(files)
  assert.deepEqual(result.failed, ['shipping is free from 999'])
  assert.equal(result.checks.find((check) => !check.ok).message, 'expected 60 to be 0')
})

test('code that cannot run is broken, not failed', () => {
  assert.ok(runJavaScript({ 'a.test.js': 'test("x", () => {' }).broken)
  const missing = runJavaScript({ 'a.test.js': 'import x from "lodash"\nx()' })
  assert.match(missing.output, /package lodash/)
})

test('groups, setup and not', () => {
  const code = `
    let n = 0
    beforeEach(() => { n += 1 })
    describe('outer', () => {
      test('one', () => expect(n).toBe(1))
      test('two', () => expect(n).not.toBe(1))
    })`
  const result = runJavaScript({ 'a.test.js': code })
  assert.ok(result.ok, result.output)
  assert.deepEqual(result.checks.map((check) => check.name), ['outer > one', 'outer > two'])
})

test('code without tests runs, and we see what it prints', () => {
  const result = runJavaScript({ 'code.js': 'const a: number = 2\nconsole.log("total", a + 1, [a])' })
  assert.equal(result.printed, 'total 3 [2]')
  assert.ok(!result.broken, result.output)
})
