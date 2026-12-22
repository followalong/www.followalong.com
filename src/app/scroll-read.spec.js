import { expect, test } from 'vitest'
import ScrollRead from './scroll-read.js'

function memory () {
  const data = {}
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = `${v}` },
    removeItem: (k) => { delete data[k] }
  }
}

test('is on until the reader turns it off', () => {
  expect(new ScrollRead({ storage: memory() }).on).toBe(true)
})

test('off persists after a reload', () => {
  const storage = memory()
  new ScrollRead({ storage }).turn(false)

  expect(new ScrollRead({ storage }).on).toBe(false)

  new ScrollRead({ storage }).turn(true)
  expect(new ScrollRead({ storage }).on).toBe(true)
})
