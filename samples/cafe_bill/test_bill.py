import pytest

from bill import delivery_fee, discount, final_bill, item_total, subtotal


def test_every_item_is_counted():
    assert subtotal([("coffee", 1), ("tea", 1), ("cake", 1)]) == 330


def test_quantity_multiplies_the_price():
    assert item_total("tea", 3) == 180


def test_one_item_is_allowed():
    assert item_total("coffee", 1) == 120


def test_zero_items_is_refused():
    with pytest.raises(ValueError):
        item_total("coffee", 0)


def test_member_gets_discount_at_exactly_500():
    assert discount(500, True) == 50


def test_no_discount_below_500():
    assert discount(499, True) == 0


def test_no_discount_for_non_members():
    assert discount(900, False) == 0


def test_delivery_is_free_over_1000():
    assert delivery_fee(1001, 2) == 0


def test_delivery_is_charged_at_exactly_1000():
    assert delivery_fee(1000, 2) == 40


def test_far_delivery_costs_more():
    assert delivery_fee(300, 5) == 60


def test_full_bill_for_a_member():
    assert final_bill([("sandwich", 3)], is_member=True, distance_km=3) == 526


def test_takeaway_has_no_delivery_fee():
    assert final_bill([("coffee", 2)]) == 240
