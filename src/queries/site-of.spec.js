import { describe, test, expect } from 'vitest'
import siteOf, { sourceName } from './site-of.js'

describe('siteOf', () => {
  test('names the site, not the host', () => {
    expect(siteOf('https://www.cbc.ca/news/1')).toEqual('cbc.ca')
    expect(siteOf('https://rss.nytimes.com/a')).toEqual('nytimes.com')
    expect(siteOf('https://www.bbc.co.uk/news')).toEqual('bbc.co.uk')
    expect(siteOf('https://www.abc.net.au/news')).toEqual('abc.net.au')
  })

  test('has no answer for what is not an address', () => {
    [undefined, '', 'nope', {}].forEach((value) => expect(siteOf(value)).toEqual(''))
  })
})

describe('sourceName', () => {
  test('takes the part of a feed title that names its site', () => {
    expect([
      ['Home - CBSNews.com', 'cbsnews.com'],
      ['NYT > Top Stories', 'nytimes.com'],
      ['World news | The Guardian', 'theguardian.com'],
      ['Ars Technica - All content', 'arstechnica.com'],
      ['BBC News', 'bbc.co.uk'],
      ['ABC News: Top Stories', 'abcnews.com']
    ].map(([title, site]) => sourceName(title, site))).toEqual(['CBSNews', 'NYT', 'The Guardian', 'Ars Technica', 'BBC News', 'ABC News'])
  })

  test('is the site when no part names it', () => {
    expect(sourceName('US Top News and Analysis', 'cnbc.com')).toEqual('cnbc.com')
    expect(sourceName('', 'cnbc.com')).toEqual('cnbc.com')
  })

  test('is the feed title when there is no site', () => {
    expect(sourceName('My notes', '')).toEqual('My notes')
  })
})
