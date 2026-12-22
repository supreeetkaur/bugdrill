// A small MongoDB that lives in memory. It works for code with Mongoose and for code with the mongodb package.
// The library mingo understands the questions, for example {total: {$gte: 500}}. We do the rest.
import { Query, aggregate, update } from 'mingo'

class ObjectId {
  constructor(id = '1') {
    this.text = String(id)
  }
  toString() {
    return this.text
  }
  toJSON() {
    return this.text
  }
  static isValid = (id) => /^\w+$/.test(String(id))
}

class Schema {
  constructor(fields = {}, options = {}) {
    Object.assign(this, { fields, options, methods: {}, statics: {}, beforeSave: [] })
  }
  static Types = { ObjectId, Mixed: Object }
  index() {}
  pre(event, run) {
    if (event === 'save') this.beforeSave.push(run)
  }
}

// The ids in our tables are texts. An id in a question can be a number or an ObjectId, so make it a text too.
function withTextId(question = {}) {
  const id = question._id
  const isPlain = id === undefined || id === null || id.constructor === Object
  return isPlain ? question : { ...question, _id: String(id) }
}

// {paid: true} means {$set: {paid: true}}
const asChange = (change) => (Object.keys(change).some((key) => key.startsWith('$')) ? change : { $set: change })

function check(row, fields, rows) {
  for (const [name, rule] of Object.entries(fields)) {
    const problem = (text) => Object.assign(new Error(`${name}: ${text}`), { name: 'ValidationError' })
    if (row[name] === undefined && rule?.default !== undefined) {
      row[name] = typeof rule.default === 'function' ? rule.default() : structuredClone(rule.default)
    }
    if (rule?.required && (row[name] === undefined || row[name] === '')) throw problem('is required')
    if (rule?.min !== undefined && row[name] < rule.min) throw problem(`${row[name]} is less than ${rule.min}`)
    if (rule?.max !== undefined && row[name] > rule.max) throw problem(`${row[name]} is more than ${rule.max}`)
    if (rule?.enum && row[name] !== undefined && !rule.enum.includes(row[name])) throw problem(`${row[name]} is not allowed`)
    const twin = rows.find((other) => other._id !== row._id && other[name] === row[name])
    if (rule?.unique && twin) throw Object.assign(new Error(`E11000 duplicate key: ${name}`), { code: 11000 })
  }
}

// The answer to a question comes later. Until then you can still add .sort() or .limit().
function later(find) {
  const wishes = {}
  const run = async () => find(wishes)
  // ponytail: populate does nothing, so you see the id. Look the row up when somebody needs it.
  const answer = { exec: run, toArray: run, lean: () => answer, populate: () => answer }
  for (const wish of ['sort', 'skip', 'limit', 'select']) {
    answer[wish] = (value) => {
      wishes[wish] = value
      return answer
    }
  }
  answer.then = (good, bad) => run().then(good, bad)
  answer.catch = (bad) => run().catch(bad)
  return answer
}

// '-total' means {total: -1}
function asSort(sort) {
  if (typeof sort !== 'string') return sort
  return Object.fromEntries(sort.split(' ').map((name) => [name.replace('-', ''), name.startsWith('-') ? -1 : 1]))
}

// 'name email' keeps only those, and '-password' leaves that one out.
function pick(row, select) {
  const names = select.split(' ')
  const keep = ([name]) => (select.startsWith('-') ? !names.includes(`-${name}`) : [...names, '_id'].includes(name))
  return Object.fromEntries(Object.entries(row).filter(keep))
}

function makeTable(schema = new Schema()) {
  let rows = []
  let lastId = 0

  // Give every row its own save(). It is hidden, so it does not show up in the answer.
  function asDocument(row) {
    const hidden = {
      ...schema.methods,
      toObject: () => ({ ...document }),
      isModified: () => true,
      save: async () => {
        check(document, schema.fields, rows)
        for (const run of schema.beforeSave) await run.call(document, () => {})
        const place = rows.findIndex((other) => other._id === document._id)
        rows.splice(place === -1 ? rows.length : place, 1, structuredClone({ ...document }))
        return document
      },
      deleteOne: async () => Table.deleteOne({ _id: document._id }),
    }
    const document = structuredClone(row)
    for (const [name, value] of Object.entries(hidden)) Object.defineProperty(document, name, { value })
    Object.defineProperty(document, 'id', { value: document._id })
    return document
  }

  function Table(values) {
    const row = { _id: String(++lastId), ...structuredClone(values) }
    if (schema.options.timestamps) row.createdAt = row.updatedAt = '2026-01-01T12:00:00.000Z'
    return asDocument(row)
  }

  const matching = (question) => new Query(withTextId(question)).find(rows).all()
  const first = (question) => later((wishes) => search(question, { ...wishes, limit: 1 })[0] ?? null)

  function search(question, { sort, skip, limit, select }) {
    let found = new Query(withTextId(question)).find(rows)
    if (sort) found = found.sort(asSort(sort))
    if (skip) found = found.skip(skip)
    if (limit) found = found.limit(limit)
    return found.all().map((row) => asDocument(select ? pick(row, select) : row))
  }

  async function change(question, changes, { upsert } = {}, onlyOne) {
    const found = matching(question).slice(0, onlyOne ? 1 : undefined)
    const changed = found.filter((row) => update(row, structuredClone(asChange(changes))).length > 0)
    if (!found.length && upsert) await Table.create({ ...question, ...changes.$set })
    return { matchedCount: found.length, modifiedCount: changed.length }
  }

  async function remove(question, onlyOne) {
    const found = matching(question).slice(0, onlyOne ? 1 : undefined)
    rows = rows.filter((row) => !found.includes(row))
    return { deletedCount: found.length }
  }

  const byId = (id) => ({ _id: String(id) })
  return Object.assign(Table, schema.statics, {
    find: (question) => later((wishes) => search(question, wishes)),
    findOne: first,
    findById: (id) => first(byId(id)),
    exists: first,
    countDocuments: async (question) => matching(question).length,
    aggregate: (steps) => later(() => aggregate(structuredClone(rows), steps)),

    create: async (values) => (Array.isArray(values) ? Table.insertMany(values) : Table(values).save()),
    insertMany: async (list) => {
      const saved = []
      for (const values of list) saved.push(await Table(values).save())
      return saved
    },
    insertOne: async (values) => ({ insertedId: (await Table(values).save())._id }),

    updateOne: (question, changes, options) => change(question, changes, options, true),
    updateMany: (question, changes, options) => change(question, changes, options, false),
    findByIdAndUpdate: (id, changes, options) => Table.findOneAndUpdate(byId(id), changes, options),
    findOneAndUpdate: async (question, changes, options = {}) => {
      const before = await first(question)
      if (!before) return null
      await change(byId(before._id), changes, {}, true)
      const wantsNew = options.new || options.returnDocument === 'after'
      return wantsNew ? first(byId(before._id)) : before
    },

    deleteOne: (question) => remove(question, true),
    deleteMany: (question) => remove(question, false),
    findByIdAndDelete: (id) => Table.findOneAndDelete(byId(id)),
    findOneAndDelete: async (question) => {
      const before = await first(question)
      if (before) await remove(byId(before._id), true)
      return before
    },
  })
}

export function makeMongo() {
  const tables = {}
  const table = (name, schema) => (tables[name] ??= makeTable(schema))
  const connect = async () => {}

  const mongoose = { Schema, Types: { ObjectId }, model: table, models: tables, connect, set: () => {} }
  mongoose.connection = { on: () => {}, once: () => {}, close: connect }
  mongoose.isValidObjectId = ObjectId.isValid

  class MongoClient {
    connect = async () => this
    close = connect
    db = () => ({ collection: (name) => table(name) })
  }
  return { mongoose, mongodb: { MongoClient, ObjectId } }
}
