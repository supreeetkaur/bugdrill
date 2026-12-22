-- How much was sold in December 2026? Cancelled orders do not count.
SELECT SUM(lines.price * lines.quantity) AS total
FROM orders
JOIN lines ON lines.order_id = orders.id
WHERE orders.status = 'paid'
  AND orders.day >= '2026-12-01'
  AND orders.day < '2027-01-01';
