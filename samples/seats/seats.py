"""Books seats in a small cinema. A seat is written like "B4": row B, number 4."""

ROWS = "ABCDE"
SEATS_PER_ROW = 8


def parse_seat(seat):
    row, number = seat[0].upper(), int(seat[1:])
    if row not in ROWS or number < 1 or number > SEATS_PER_ROW:
        raise ValueError(f"no such seat: {seat}")
    return row, number


def price(seat):
    """The last two rows cost more."""
    row, _ = parse_seat(seat)
    if ROWS.index(row) >= len(ROWS) - 2:
        return 350
    return 200


class Show:
    def __init__(self):
        self.taken = {}  # (row, number) -> who booked it

    def is_free(self, seat):
        return parse_seat(seat) not in self.taken

    def book(self, name, seats):
        """Book every seat or none of them. Returns the total price."""
        if not all(self.is_free(seat) for seat in seats):
            raise ValueError("one of these seats is taken")
        total = 0
        for seat in seats:
            self.taken[parse_seat(seat)] = name
            total += price(seat)
        return total

    def cancel(self, name):
        """Free every seat this person booked. Returns how many."""
        mine = [spot for spot, owner in self.taken.items() if owner == name]
        for spot in mine:
            del self.taken[spot]
        return len(mine)

    def find_together(self, how_many):
        """The first free group of seats next to each other in one row."""
        for row in ROWS:
            run = []
            for number in range(1, SEATS_PER_ROW + 1):
                if (row, number) in self.taken:
                    run = []
                    continue
                run.append(f"{row}{number}")
                if len(run) == how_many:
                    return run
        return []

    def percent_full(self):
        return round(len(self.taken) * 100 / (len(ROWS) * SEATS_PER_ROW))
