<?php

// Works out what a customer pays in an online shop.

function itemsTotal(array $items): int
{
    $total = 0;
    foreach ($items as $item) {
        $total += $item['price'] * $item['count'];
    }
    return $total;
}

function discount(int $total, string $coupon): int
{
    if ($coupon === 'SAVE10' && $total >= 1000) {
        return intdiv($total, 10);
    }
    return 0;
}

function shipping(int $total, bool $isMember): int
{
    if ($isMember || $total > 1500) {
        return 0;
    }
    return 60;
}

function toPay(array $items, string $coupon, bool $isMember): int
{
    $total = itemsTotal($items);
    $left = $total - discount($total, $coupon);
    return $left + shipping($left, $isMember);
}

function inStock(array $items, array $stock): bool
{
    foreach ($items as $item) {
        if ($item['count'] > $stock[$item['name']]) {
            return false;
        }
    }
    return true;
}

$items = [
    ['name' => 'lamp', 'price' => 400, 'count' => 2],
    ['name' => 'cable', 'price' => 100, 'count' => 2],
];

echo 'All items: ' . itemsTotal($items) . "\n";
echo 'To pay: ' . toPay($items, '', false) . "\n";
echo 'To pay with a coupon: ' . toPay($items, 'SAVE10', false) . "\n";
echo 'To pay as a member: ' . toPay($items, '', true) . "\n";
echo 'Two lamps left, can we send it? ' . (inStock($items, ['lamp' => 2, 'cable' => 9]) ? 'yes' : 'no') . "\n";
echo 'One lamp left, can we send it? ' . (inStock($items, ['lamp' => 1, 'cable' => 9]) ? 'yes' : 'no') . "\n";
