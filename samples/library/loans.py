"""Keeps track of borrowed books and late fees."""

from datetime import date, timedelta

LOAN_DAYS = 14
FEE_PER_DAY = 5
MAX_FEE = 200


class Member:
    def __init__(self, name, limit=3):
        self.name = name
        self.limit = limit
        self.books = {}  # title -> the day it is due back

    def can_borrow(self, today):
        return len(self.books) < self.limit and not self.has_late_book(today)

    def has_late_book(self, today):
        return any(due < today for due in self.books.values())


class Library:
    def __init__(self, titles):
        self.available = set(titles)

    def lend(self, member, title, today):
        if title not in self.available:
            raise ValueError("book is not available")
        if not member.can_borrow(today):
            raise PermissionError("member cannot borrow right now")
        self.available.remove(title)
        member.books[title] = today + timedelta(days=LOAN_DAYS)
        return member.books[title]

    def give_back(self, member, title, today):
        due = member.books.pop(title)
        self.available.add(title)
        return late_fee(due, today)


def late_fee(due, today):
    days_late = (today - due).days
    if days_late <= 0:
        return 0
    return min(days_late * FEE_PER_DAY, MAX_FEE)


def next_due(member):
    """The date of the book that has to come back first."""
    if not member.books:
        return None
    return min(member.books.values())
