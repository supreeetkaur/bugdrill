// Books meeting rooms. Times are whole hours, so 9 to 11 means 9:00 until 11:00.

export type Booking = { room: string; person: string; start: number; end: number }

const OPENS = 8
const CLOSES = 20

export function overlaps(a: Booking, b: Booking): boolean {
  if (a.room !== b.room) return false
  return a.start < b.end && b.start < a.end
}

export class Calendar {
  bookings: Booking[] = []

  add(booking: Booking): Booking {
    if (booking.start < OPENS || booking.end > CLOSES) throw new Error('the office is closed')
    if (booking.end <= booking.start) throw new Error('the end must be after the start')
    if (booking.end - booking.start > 4) throw new Error('too long')
    if (this.bookings.some((other) => overlaps(other, booking))) throw new Error('already booked')
    this.bookings.push(booking)
    return booking
  }

  cancel(room: string, person: string): number {
    const before = this.bookings.length
    this.bookings = this.bookings.filter((b) => b.room !== room || b.person !== person)
    return before - this.bookings.length
  }

  hoursOf(person: string): number {
    let hours = 0
    for (const booking of this.bookings) {
      if (booking.person === person) {
        hours += booking.end - booking.start
      }
    }
    return hours
  }

  firstFreeHour(room: string): number | null {
    for (let hour = OPENS; hour < CLOSES; hour++) {
      const wish = { room, person: '', start: hour, end: hour + 1 }
      if (!this.bookings.some((other) => overlaps(other, wish))) return hour
    }
    return null
  }
}
