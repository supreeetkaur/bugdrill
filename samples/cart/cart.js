// The shopping cart of a small online shop. Prices are in rupees.

const FREE_SHIPPING_FROM = 999

export function subtotal(items) {
  let total = 0
  for (const item of items) {
    total += item.price * item.quantity
  }
  return total
}

export function addItem(items, product, quantity) {
  if (quantity < 1) throw new Error('quantity must be at least 1')
  const already = items.find((item) => item.id === product.id)
  if (already && already.quantity + quantity > product.stock) {
    throw new Error('not enough in stock')
  }
  if (already) {
    return items.map((item) => (item.id === product.id ? { ...item, quantity: item.quantity + quantity } : item))
  }
  return [...items, { ...product, quantity }]
}

// A coupon gives a percentage off, but never more than its maximum.
export function couponDiscount(total, coupon, today) {
  if (!coupon || today > coupon.lastDay) return 0
  if (total < coupon.minimum) return 0
  return Math.min((total * coupon.percent) / 100, coupon.maximum)
}

export function shipping(total, isExpress) {
  if (isExpress) return 120
  return total >= FREE_SHIPPING_FROM ? 0 : 60
}

export function checkout(items, { coupon, today, isExpress }) {
  const total = subtotal(items)
  const discount = couponDiscount(total, coupon, today)
  const afterDiscount = total - discount
  return afterDiscount + shipping(afterDiscount, isExpress)
}
