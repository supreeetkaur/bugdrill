import { beforeEach, expect, test } from 'vitest'
import { Calendar } from './bookings'

let calendar: Calendar

beforeEach(() => {
  calendar = new Calendar()
  calendar.add({ room: 'Blue', person: 'asha', start: 9, end: 11 })
})

const book = (room: string, person: string, start: number, end: number) => calendar.add({ room, person, start, end })

test('one meeting can start when another ends', () => {
  expect(book('Blue', 'ben', 11, 12).start).toBe(11)
})

test('one meeting can end when another starts', () => {
  expect(book('Blue', 'ben', 8, 9).end).toBe(9)
})

test('a room cannot be booked twice', () => {
  expect(() => book('Blue', 'ben', 10, 12)).toThrow('already booked')
})

test('another room is free at the same time', () => {
  expect(book('Green', 'ben', 9, 11).room).toBe('Green')
})

test('you can stay until the office closes', () => {
  expect(book('Blue', 'ben', 18, 20).end).toBe(20)
})

test('nobody books after closing time', () => {
  expect(() => book('Blue', 'ben', 19, 21)).toThrow('closed')
})

test('nobody books before opening time', () => {
  expect(() => book('Blue', 'ben', 7, 9)).toThrow('closed')
})

test('four hours is allowed', () => {
  expect(book('Green', 'ben', 12, 16).start).toBe(12)
})

test('five hours is too long', () => {
  expect(() => book('Green', 'ben', 12, 17)).toThrow('too long')
})

test('a meeting cannot end when it starts', () => {
  expect(() => book('Green', 'ben', 12, 12)).toThrow('after the start')
})

test('cancel only removes your own booking', () => {
  book('Blue', 'ben', 12, 13)
  expect(calendar.cancel('Blue', 'asha')).toBe(1)
  expect(calendar.bookings.map((b) => b.person)).toEqual(['ben'])
})

test('hours of one person are added up', () => {
  book('Green', 'asha', 12, 15)
  book('Green', 'ben', 15, 16)
  expect(calendar.hoursOf('asha')).toBe(5)
})

test('the first free hour is found', () => {
  book('Blue', 'ben', 8, 9)
  expect(calendar.firstFreeHour('Blue')).toBe(11)
})
