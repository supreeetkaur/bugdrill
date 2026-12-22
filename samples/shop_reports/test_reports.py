import sqlite3
from pathlib import Path

import pytest

FOLDER = Path(__file__).parent


@pytest.fixture
def run():
    """Makes a small new database, and gives back a function that runs one report."""
    database = sqlite3.connect(":memory:")
    database.executescript((FOLDER / "schema.sql").read_text())
    yield lambda name: database.execute((FOLDER / name).read_text()).fetchall()
    database.close()


def test_december_total(run):
    assert run("december_sales.sql") == [(6000,)]


def test_every_customer_is_listed(run):
    names = [row[0] for row in run("customers.sql")]
    assert sorted(names) == ["Asha", "Ben", "Chitra", "Dev"]


def test_customers_with_most_orders_come_first(run):
    counts = [row[1] for row in run("customers.sql")]
    assert counts == [2, 2, 2, 0]


def test_newest_order_of_each_customer(run):
    newest = {row[0]: row[2] for row in run("customers.sql")}
    assert newest["Asha"] == "2026-12-01"
    assert newest["Dev"] is None


def test_best_seller_comes_first(run):
    assert run("best_sellers.sql")[0] == ("mug", 15)


def test_product_with_exactly_five_pieces_is_included(run):
    assert ("lamp", 5) in run("best_sellers.sql")


def test_products_that_hardly_sell_are_left_out(run):
    assert "desk" not in [row[0] for row in run("best_sellers.sql")]
