CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, city TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, day TEXT, status TEXT);
CREATE TABLE lines (order_id INTEGER, product TEXT, price INTEGER, quantity INTEGER);

INSERT INTO customers VALUES (1, 'Asha', 'Pune'), (2, 'Ben', 'Delhi'), (3, 'Chitra', 'Pune'), (4, 'Dev', 'Goa');

INSERT INTO orders VALUES
  (1, 1, '2026-11-30', 'paid'),
  (2, 1, '2026-12-01', 'paid'),
  (3, 2, '2026-12-15', 'paid'),
  (4, 2, '2026-12-20', 'cancelled'),
  (5, 3, '2026-12-31', 'paid'),
  (6, 3, '2027-01-01', 'paid');

INSERT INTO lines VALUES
  (1, 'lamp', 500, 1),
  (2, 'mug', 100, 5),
  (2, 'lamp', 500, 1),
  (3, 'desk', 1000, 4),
  (4, 'desk', 1000, 2),
  (5, 'mug', 100, 10),
  (6, 'lamp', 500, 3);
