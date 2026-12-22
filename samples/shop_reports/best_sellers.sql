-- Products that sold at least 5 pieces, best one first. Cancelled orders do not count.
SELECT
  lines.product,
  SUM(lines.quantity) AS pieces
FROM lines
JOIN orders ON orders.id = lines.order_id
WHERE orders.status = 'paid'
GROUP BY lines.product
HAVING SUM(lines.quantity) >= 5
ORDER BY pieces DESC;
