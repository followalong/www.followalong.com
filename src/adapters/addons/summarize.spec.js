import { describe, test, expect } from 'vitest'
import summarize from './summarize.js'

const OPTIONS = { sentences: 2, lead: 0.5, stopWords: ['the', 'a', 'is', 'of', 'and', 'to', 'in'] }

const ARTICLE = [
  'Release notes',
  'Version 2.0 of the kitten tracker ships today. Lunch was served at noon by caterers.',
  'The kitten tracker maps every kitten in town. Nobody asked about parking spaces nearby.',
  'Reviewers say the kitten tracker finds a kitten quickly.'
].join('\n')

describe('summarize', () => {
  test('keeps the sentences that share the most words, in reading order', () => {
    expect(summarize(ARTICLE, OPTIONS)).toEqual([
      'Version 2.0 of the kitten tracker ships today.',
      'The kitten tracker maps every kitten in town.'
    ])
  })

  test('returns as many sentences as it is asked for', () => {
    expect(summarize(ARTICLE, { ...OPTIONS, sentences: 1 })).toHaveLength(1)
    expect(summarize(ARTICLE, { ...OPTIONS, sentences: 3 })).toHaveLength(3)
  })

  test('does not let stop words decide', () => {
    const text = 'Zebra crossing paint dries over under between above. Quartz countertop prices climb over under between above. Kitten tracker update arrived. Kitten tracker update failed.'
    const stopWords = ['over', 'under', 'between', 'above']

    expect(summarize(text, { sentences: 2, lead: 0, stopWords })).toEqual([
      'Kitten tracker update arrived.',
      'Kitten tracker update failed.'
    ])
  })

  test('counts a repeated sentence once', () => {
    const text = 'Subscribe to our lovely newsletter. Subscribe to our lovely newsletter. Kitten tracker update arrived. Kitten tracker update failed. Parking costs extra money.'

    expect(summarize(text, { ...OPTIONS, lead: 0 })).toEqual([
      'Kitten tracker update arrived.',
      'Kitten tracker update failed.'
    ])
  })

  test('has nothing to say when there is nothing to leave out', () => {
    expect(summarize('Kittens purr very loudly. Puppies bark very loudly.', OPTIONS)).toEqual([])
    expect(summarize('a run on line with no full stop anywhere in it', OPTIONS)).toEqual([])
    expect(summarize('', OPTIONS)).toEqual([])
  })
})
