import { expect, test } from 'vitest'
import ago from './ago.js'

const now = Date.UTC(2026, 11, 19, 12)

test('says how long ago, in the largest whole unit', () => {
  expect(ago(now - 10 * 1000, now)).toBe('just now')
  expect(ago(now - 3 * 60 * 1000, now)).toBe('3 min ago')
  expect(ago(now - 60 * 60 * 1000, now)).toBe('1 hour ago')
  expect(ago(now - 5 * 60 * 60 * 1000, now)).toBe('5 hours ago')
  expect(ago(now - 24 * 60 * 60 * 1000, now)).toBe('1 day ago')
  expect(ago(now - 9 * 24 * 60 * 60 * 1000, now)).toBe('9 days ago')
})

test('a time ahead of the clock is just now', () => {
  expect(ago(now + 5000, now)).toBe('just now')
})
