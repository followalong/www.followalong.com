import { describe, test, expect } from 'vitest'
import stories, { isEnglish, partsOf } from './stories.js'

const OPTIONS = { hours: 48, similarity: 0.35, sharedWords: 2, stopWords: ['the', 'a', 'of', 'for', 'to', 'in', 'on', 'and', 'after', 'is', 'that', 'it'] }
const HOUR = 60 * 60 * 1000

let made = 0

const item = (source, title, { text = '', hour = 0 } = {}) => ({ id: `${++made}`, source, title, text, time: 1e12 + hour * HOUR })

// Enough other news that a word two entries share is uncommon.
const others = () => [
  'Parliament passes budget', 'Storm closes coastal highway', 'Striker signs new contract', 'Museum reopens east wing',
  'Wheat prices climb again', 'Orchestra names conductor', 'Volcano erupts near village', 'Airline cancels winter routes'
].map((title, index) => item(`other${index}.com`, title))

const titles = (groups) => groups.map((group) => group.map(({ title }) => title))

describe('stories', () => {
  const group = (...items) => stories(OPTIONS)(items.concat(others()))

  test('groups the same story from different sources, oldest first', () => {
    expect(titles(group(
      item('b.com', 'Regulator approves cancer blood test', { hour: 2 }),
      item('a.com', 'Regulator approves unproven cancer blood test', { hour: 1 })
    ))).toEqual([['Regulator approves unproven cancer blood test', 'Regulator approves cancer blood test']])
  })

  test('leaves different stories that share common words apart', () => {
    expect(group(
      item('a.com', 'Minister resigns after leaked emails'),
      item('b.com', 'Minister opens hospital in north')
    )).toEqual([])
  })

  test('counts one source that posts twice once', () => {
    expect(group(
      item('a.com', 'Regulator approves cancer blood test'),
      item('a.com', 'Regulator approves cancer blood test today')
    )).toEqual([])
  })

  test('leaves the same headline apart once too much time has passed', () => {
    expect(group(
      item('a.com', 'Regulator approves cancer blood test'),
      item('b.com', 'Regulator approves cancer blood test', { hour: 49 })
    )).toEqual([])
  })

  test('joins an entry only when it matches every one in the group', () => {
    const groups = group(
      item('a.com', 'Regulator approves cancer blood test', { hour: 0 }),
      item('b.com', 'Regulator approves cancer blood test', { hour: 1 }),
      item('c.com', 'Blood test scandal sinks startup founder trial', { hour: 2 })
    )

    expect(groups).toHaveLength(1)
    expect(groups[0]).toHaveLength(2)
  })

  test('leaves out an entry with no date', () => {
    expect(group(
      item('a.com', 'Regulator approves cancer blood test'),
      { ...item('b.com', 'Regulator approves cancer blood test'), time: 0 }
    )).toEqual([])
  })

  test('answers with the same groups for the same items in another order', () => {
    const find = stories(OPTIONS)
    const items = [item('a.com', 'Regulator approves cancer blood test'), item('b.com', 'Regulator approves cancer blood test'), ...others()]

    expect(find(items.slice().reverse())).toBe(find(items))
  })
})

describe('partsOf', () => {
  const marked = (title, words) => partsOf(title, new Set(words)).filter((part) => part.marked).map((part) => part.text)

  test('marks a listed word whatever its case', () => {
    expect(marked('Unproven test leaves experts wary', ['unproven', 'wary'])).toEqual(['Unproven', 'wary'])
  })

  test('leaves part of a longer word alone', () => {
    expect(marked('Slammers slam-dunk a wary-eyed crowd', ['slam', 'wary'])).toEqual([])
  })

  test('keeps every character of the headline', () => {
    const title = '“Shocking” – it’s a <b>first-of-its-kind</b> test!'

    expect(partsOf(title, new Set(['shocking', 'first-of-its-kind'])).map(({ text }) => text).join('')).toEqual(title)
    expect(marked(title, ['shocking', 'first-of-its-kind'])).toEqual(['Shocking', 'first-of-its-kind'])
  })
})

describe('isEnglish', () => {
  const english = (change) => isEnglish({ title: '', text: '', ...change }, OPTIONS)

  test('believes the feed', () => {
    expect(english({ language: 'en-GB', title: 'Regulator approves test' })).toEqual(true)
    expect(english({ language: 'fr', title: 'The end of the affair' })).toEqual(false)
  })

  test('reads the words when the feed does not say', () => {
    expect(english({ title: 'Regulator approves test', text: 'It is the first of a kind that looks for signs in the blood.' })).toEqual(true)
    expect(english({ title: 'Le régulateur approuve un test', text: 'Il cherche des signes de la maladie dans le sang des patients.' })).toEqual(false)
  })
})
