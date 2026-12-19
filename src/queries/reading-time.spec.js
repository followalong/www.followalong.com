import { describe, test, expect } from 'vitest'
import Queries from './index.js'

const queries = new Queries({})
const entry = (content) => ({ data: { 'content:encoded': content } })
const words = (n) => Array.from({ length: n }, () => 'word').join(' ')

describe('readingTimeForEntry', () => {
  test('gives no label to an entry with no text', () => {
    expect(queries.readingTimeForEntry(entry(''))).toEqual('')
  })

  test('gives no label under 50 words', () => {
    expect(queries.readingTimeForEntry(entry(words(49)))).toEqual('')
  })

  test('reads 230 words in one minute', () => {
    expect(queries.readingTimeForEntry(entry(words(230)))).toEqual('1 min read')
  })

  test('rounds 231 words up to two minutes', () => {
    expect(queries.readingTimeForEntry(entry(words(231)))).toEqual('2 min read')
  })

  test('does not count tags or scripts as words', () => {
    const html = `<p class="a b c">${words(49)}</p><script>var a = 1; var b = 2;</script><img src="x" alt="y">`

    expect(queries.readingTimeForEntry(entry(html))).toEqual('')
  })
})
