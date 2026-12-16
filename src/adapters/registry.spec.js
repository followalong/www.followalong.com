import { describe, test, expect, beforeEach, vi } from 'vitest'
import Registry, { parse } from './registry.js'

const entry = (id) => ({
  id,
  title: id,
  description: 'What it does.',
  preview: 'What it does',
  labels: [],
  engine: 'summarize',
  options: { sentences: 2, lead: 0.5, stopWords: [] }
})

const file = (...addons) => JSON.stringify({ version: 1, addons })
const answers = (body, ok = true) => vi.fn(() => Promise.resolve({ ok, text: () => Promise.resolve(body) }))
const ids = (registry) => registry.manifests.map(({ id }) => id)

beforeEach(() => localStorage.clear())

describe('parse', () => {
  test('reads the add-ons', () => {
    expect(parse(file(entry('a'), entry('b')))).toEqual([entry('a'), entry('b')])
  })

  test('drops a bad entry and keeps the rest', () => {
    expect(parse(file(entry('a'), { id: 'b' }, null, entry('c'))).map(({ id }) => id)).toEqual(['a', 'c'])
  })

  test('keeps the first of two with one id', () => {
    expect(parse(file(entry('a'), { ...entry('a'), title: 'Second' }))).toEqual([entry('a')])
  })

  test('refuses a file it cannot read', () => {
    ['', '<html>', 'null', '[]', '{"version":1}', '{"version":2,"addons":[]}'].forEach((text) => {
      expect(parse(text)).toEqual(null)
    })
  })
})

describe('Registry', () => {
  test('starts empty and takes what it fetches', async () => {
    const registry = new Registry({ fetch: answers(file(entry('a'))) })

    expect(ids(registry)).toEqual([])
    await registry.refresh()
    expect(ids(registry)).toEqual(['a'])
  })

  test('starts from the last good copy', async () => {
    await new Registry({ fetch: answers(file(entry('a'))) }).refresh()

    expect(ids(new Registry({}))).toEqual(['a'])
  })

  test('keeps the copy it has when the next one is no good', async () => {
    await new Registry({ fetch: answers(file(entry('a'))) }).refresh()

    const bad = [
      () => Promise.reject(new TypeError('Failed to fetch')),
      answers('Not Found', false),
      answers('{"version":1,"addons":['),
      answers('{"version":2,"addons":[]}')
    ]

    for (const fetch of bad) {
      const registry = new Registry({ fetch })

      await registry.refresh()
      expect(ids(registry)).toEqual(['a'])
      expect(ids(new Registry({}))).toEqual(['a'])
    }
  })

  test('lets the registry take an add-on away', async () => {
    await new Registry({ fetch: answers(file(entry('a'), entry('b'))) }).refresh()

    const registry = new Registry({ fetch: answers(file(entry('b'))) })

    await registry.refresh()
    expect(ids(registry)).toEqual(['b'])
  })

  test('says when it changed, and only then', async () => {
    const registry = new Registry({ fetch: answers(file(entry('a'))) })
    const before = registry.revision

    await registry.refresh()
    const after = registry.revision

    expect(after).not.toEqual(before)
    await registry.refresh()
    expect(registry.revision).toEqual(after)
  })
})
