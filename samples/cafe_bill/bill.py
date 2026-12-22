"""Works out the bill at a small cafe."""

MENU = {"coffee": 120, "tea": 60, "sandwich": 180, "cake": 150}


def item_total(name, quantity):
    if quantity < 1:
        raise ValueError("quantity must be at least 1")
    return MENU[name] * quantity


def subtotal(order):
    """order is a list of (name, quantity) pairs."""
    total = 0
    for name, quantity in order:
        total += item_total(name, quantity)
    return total


def discount(amount, is_member):
    """Members get 10% off once the bill reaches 500."""
    if is_member and amount >= 500:
        return amount * 10 / 100
    return 0


def delivery_fee(amount, distance_km):
    """Free over 1000. Otherwise 40, plus 10 for every km after the first 3."""
    if amount > 1000:
        return 0
    extra = max(0, distance_km - 3)
    return 40 + extra * 10


def final_bill(order, is_member=False, distance_km=None):
    amount = subtotal(order)
    amount = amount - discount(amount, is_member)
    if distance_km is not None:
        amount += delivery_fee(amount, distance_km)
    return round(amount, 2)
