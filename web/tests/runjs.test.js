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
  test(`${name} passes, and every check has a complaint`, async () => {
    const files = sample(name)
    const result = await runJavaScript(files)
    assert.ok(result.ok, result.output)
    assert.deepEqual(result.checks.map((check) => check.name), Object.keys(JSON.parse(files['complaints.json'])))
  })
}

test('a wrong line makes a check fail, with a clear message', async () => {
  const files = sample('cart')
  files['cart.js'] = files['cart.js'].replace('total >= FREE', 'total > FREE')
  const result = await runJavaScript(files)
  assert.deepEqual(result.failed, ['shipping is free from 999'])
  assert.equal(result.checks.find((check) => !check.ok).message, 'expected 60 to be 0')
})

test('code that cannot run is broken, not failed', async () => {
  assert.ok((await runJavaScript({ 'a.test.js': 'test("x", () => {' })).broken)
  const missing = await runJavaScript({ 'a.test.js': 'import x from "lodash"\nx()' })
  assert.match(missing.output, /package lodash/)
})

test('groups, setup and not', async () => {
  const code = `
    let n = 0
    beforeEach(() => { n += 1 })
    describe('outer', () => {
      test('one', () => expect(n).toBe(1))
      test('two', () => expect(n).not.toBe(1))
    })`
  const result = await runJavaScript({ 'a.test.js': code })
  assert.ok(result.ok, result.output)
  assert.deepEqual(result.checks.map((check) => check.name), ['outer > one', 'outer > two'])
})

test('code without tests runs, and we see what it prints', async () => {
  const result = await runJavaScript({ 'code.js': 'const a: number = 2\nconsole.log("total", a + 1, [a])' })
  assert.equal(result.printed, 'total 3 [2]')
  assert.ok(!result.broken, result.output)
})

test('React: the page is drawn, typed in and clicked', async () => {
  const { printed, broken, output } = await runJavaScript({ 'App.jsx': sample('todo_list')['App.jsx'] })
  assert.ok(!broken, output)
  assert.match(printed, /^At the start: 1 left to do/)
  assert.match(printed, /After pressing Add: 2 left to do .*\[ \] tea/)
})

test('Node: Express answers, and MongoDB remembers', async () => {
  const { printed, broken, output } = await runJavaScript({ 'server.js': sample('order_api')['server.js'] })
  assert.ok(!broken, output)
  assert.match(printed, /^GET \/orders: 200 \["Leo 900","Mira 500"\]/)
  assert.match(printed, /PATCH \/orders\/9\/cancel: 404/)
})

test('Node: a login with a hidden password and a token', async () => {
  const code = `
    const express = require('express'), mongoose = require('mongoose')
    const bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken')
    const app = express()
    app.use(express.json())
    const schema = new mongoose.Schema({ email: { type: String, unique: true }, password: String })
    schema.pre('save', async function () { this.password = await bcrypt.hash(this.password, 10) })
    const User = mongoose.model('User', schema)
    const users = express.Router()
    users.post('/', async (req, res) => {
      try { res.status(201).json({ id: (await User.create(req.body)).id }) }
      catch (error) { res.status(400).json({ code: error.code }) }
    })
    const auth = (req, res, next) => {
      try { req.id = jwt.verify(req.headers.authorization, 'secret').id; next() }
      catch { res.sendStatus(401) }
    }
    users.get('/me', auth, async (req, res) => res.json(await User.findById(req.id).select('-password')))
    app.use('/users', users)
    request('POST', '/users', { email: 'a', password: 'x' })
    request('POST', '/users', { email: 'a', password: 'x' })
    request('GET', '/users/me')
    request('GET', '/users/me', null, { Authorization: jwt.sign({ id: '1' }, 'secret') })`
  const { printed } = await runJavaScript({ 'code.js': code })
  assert.deepEqual(printed.split('\n'), [
    'POST /users: 201 {"id":"1"}',
    'POST /users: 400 {"code":11000}',
    'GET /users/me: 401',
    'GET /users/me: 200 {"_id":"1","email":"a"}',
  ])
})
