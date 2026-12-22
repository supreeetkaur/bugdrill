import { expect, test } from 'vitest'
import { addItem, checkout, couponDiscount, shipping, subtotal } from './cart'

const pen = { id: 1, price: 20, stock: 5 }
const book = { id: 2, price: 300, stock: 2 }
const coupon = { percent: 10, minimum: 500, maximum: 150, lastDay: '2026-12-31' }

test('subtotal counts every item', () => {
  expect(subtotal([{ ...pen, quantity: 3 }, { ...book, quantity: 1 }])).toBe(360)
})

test('adding the same thing twice makes one line', () => {
  const items = addItem(addItem([], pen, 1), pen, 2)
  expect(items).toEqual([{ ...pen, quantity: 3 }])
})

test('other lines stay the same', () => {
  const items = addItem([{ ...book, quantity: 1 }, { ...pen, quantity: 1 }], pen, 1)
  expect(items[0].quantity).toBe(1)
})

test('zero of something is refused', () => {
  expect(() => addItem([], pen, 0)).toThrow('at least 1')
})

test('you can buy the last one in stock', () => {
  expect(addItem([{ ...book, quantity: 1 }], book, 1)[0].quantity).toBe(2)
})

test('you cannot buy more than there is', () => {
  expect(() => addItem([{ ...book, quantity: 2 }], book, 1)).toThrow('stock')
})

test('coupon works at exactly the minimum', () => {
  expect(couponDiscount(500, coupon, '2026-12-01')).toBe(50)
})

test('coupon stops at its maximum', () => {
  expect(couponDiscount(4000, coupon, '2026-12-01')).toBe(150)
})

test('coupon still works on its last day', () => {
  expect(couponDiscount(1000, coupon, '2026-12-31')).toBe(100)
})

test('old coupon gives nothing', () => {
  expect(couponDiscount(1000, coupon, '2027-01-01')).toBe(0)
})

test('shipping is free from 999', () => {
  expect(shipping(999, false)).toBe(0)
})

test('small orders pay for shipping', () => {
  expect(shipping(998, false)).toBe(60)
})

test('express always costs 120', () => {
  expect(shipping(5000, true)).toBe(120)
})

test('checkout takes off the coupon and adds shipping', () => {
  const items = [{ ...book, quantity: 2 }]
  expect(checkout(items, { coupon, today: '2026-12-01', isExpress: false })).toBe(600)
})
