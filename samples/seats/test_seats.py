import pytest

from seats import Show, parse_seat, price


@pytest.mark.parametrize("seat", ["A0", "A9", "Z1"])
def test_seats_that_do_not_exist(seat):
    with pytest.raises(ValueError):
        parse_seat(seat)


@pytest.mark.parametrize("seat", ["A1", "A8", "e8"])
def test_first_and_last_seats_exist(seat):
    assert parse_seat(seat)[0] in "AE"


def test_back_rows_cost_more():
    assert [price("C1"), price("D1"), price("E1")] == [200, 350, 350]


def test_group_price_adds_up():
    assert Show().book("Asha", ["A1", "A2", "E1"]) == 750


def test_all_seats_in_a_group_are_booked():
    show = Show()
    show.book("Asha", ["A1", "A2", "A3"])
    assert not show.is_free("A3")


def test_taken_seat_cannot_be_booked_again():
    show = Show()
    show.book("Asha", ["B4"])
    with pytest.raises(ValueError):
        show.book("Ben", ["B3", "B4"])
    assert show.is_free("B3")


def test_cancel_only_frees_your_own_seats():
    show = Show()
    show.book("Asha", ["A1", "A2"])
    show.book("Ben", ["A3"])
    assert show.cancel("Asha") == 2
    assert not show.is_free("A3")


def test_find_seats_together_skips_taken_ones():
    show = Show()
    show.book("Asha", ["A2"])
    assert show.find_together(3) == ["A3", "A4", "A5"]


def test_find_a_whole_row():
    assert len(Show().find_together(8)) == 8


def test_no_group_is_bigger_than_a_row():
    assert Show().find_together(9) == []


def test_half_full():
    show = Show()
    for row in "ABCD":
        show.book("Asha", [f"{row}{n}" for n in range(1, 6)])
    assert show.percent_full() == 50
