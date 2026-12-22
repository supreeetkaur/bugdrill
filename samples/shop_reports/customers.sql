-- Every customer with their number of orders and their newest order. New customers have 0 orders.
SELECT
  customers.name,
  COUNT(orders.id) AS orders,
  MAX(orders.day) AS newest
FROM customers
LEFT JOIN orders ON orders.customer_id = customers.id
GROUP BY customers.id
ORDER BY orders DESC, customers.name;
