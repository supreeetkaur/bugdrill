from datetime import date, timedelta

import pytest

from loans import Library, Member, late_fee, next_due

TODAY = date(2026, 3, 1)


@pytest.fixture
def library():
    return Library(["Dune", "Emma", "Ulysses", "Beloved"])


def test_loan_lasts_14_days(library):
    assert library.lend(Member("Asha"), "Dune", TODAY) == date(2026, 3, 15)


def test_same_book_cannot_be_lent_twice(library):
    library.lend(Member("Asha"), "Dune", TODAY)
    with pytest.raises(ValueError):
        library.lend(Member("Ben"), "Dune", TODAY)


def test_member_can_reach_the_limit(library):
    member = Member("Asha", limit=2)
    library.lend(member, "Dune", TODAY)
    library.lend(member, "Emma", TODAY)
    assert len(member.books) == 2


def test_member_cannot_pass_the_limit(library):
    member = Member("Asha", limit=1)
    library.lend(member, "Dune", TODAY)
    with pytest.raises(PermissionError):
        library.lend(member, "Emma", TODAY)


def test_late_member_cannot_borrow(library):
    member = Member("Asha")
    library.lend(member, "Dune", TODAY)
    with pytest.raises(PermissionError):
        library.lend(member, "Emma", TODAY + timedelta(days=20))


def test_member_can_borrow_on_the_due_day(library):
    member = Member("Asha")
    library.lend(member, "Dune", TODAY)
    library.lend(member, "Emma", TODAY + timedelta(days=14))
    assert "Emma" in member.books


def test_returned_book_is_available_again(library):
    member = Member("Asha")
    library.lend(member, "Dune", TODAY)
    library.give_back(member, "Dune", TODAY)
    assert "Dune" in library.available


def test_no_fee_on_the_due_day():
    assert late_fee(TODAY, TODAY) == 0


def test_fee_after_one_late_day():
    assert late_fee(TODAY, TODAY + timedelta(days=1)) == 5


def test_fee_stops_at_the_maximum():
    assert late_fee(TODAY, TODAY + timedelta(days=100)) == 200


def test_next_due_is_the_earliest_date(library):
    member = Member("Asha")
    library.lend(member, "Dune", TODAY)
    library.lend(member, "Emma", TODAY + timedelta(days=5))
    assert next_due(member) == date(2026, 3, 15)


def test_next_due_with_no_books():
    assert next_due(Member("Asha")) is None
