import express from 'express'
import mongoose from 'mongoose'

// The orders of an online shop. The website asks this server for them.

const Order = mongoose.model(
  'Order',
  new mongoose.Schema({
    customer: { type: String, required: true },
    total: { type: Number, min: 1 },
    status: { type: String, default: 'new' },
  }),
)

const app = express()
app.use(express.json())

app.get('/orders', async (req, res) => {
  const least = Number(req.query.min ?? 0)
  const orders = await Order.find({ total: { $gte: least } }).sort({ total: -1 })
  res.json(orders.map((order) => `${order.customer} ${order.total}`))
})

app.post('/orders', async (req, res) => {
  const { customer, total } = req.body
  if (!customer || total <= 0) {
    return res.status(400).json({ error: 'A name and a total, please' })
  }
  const order = await Order.create({ customer, total })
  res.status(201).json({ id: order.id, status: order.status })
})

app.patch('/orders/:id/cancel', async (req, res) => {
  const order = await Order.findById(req.params.id)
  if (!order) return res.status(404).json({ error: 'No such order' })
  if (order.status === 'sent') {
    return res.status(409).json({ error: 'Too late, it is on its way' })
  }
  order.status = 'cancelled'
  await order.save()
  res.json({ status: order.status })
})

// Try it out. `request` sends a request to the app above.
await Order.create({ customer: 'Mira', total: 500 })
await Order.create({ customer: 'Leo', total: 900, status: 'sent' })

request('GET', '/orders')
request('GET', '/orders?min=500')
request('POST', '/orders', { customer: 'Sam', total: 1 })
request('POST', '/orders', { total: 50 })
request('PATCH', '/orders/1/cancel')
request('PATCH', '/orders/2/cancel')
request('PATCH', '/orders/9/cancel')
