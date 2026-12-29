import { describe, test, expect } from 'vitest'
import Queries from './index.js'

describe('Next unread feed', () => {
  const build = (feeds, unread) => {
    const queries = new Queries({})
    queries._memo = (_, __, build) => build()
    queries.allFeedsForIdentity = () => feeds
    queries.unreadEntriesForFeedLength = (_, feed) => unread[feed.url] || 0
    return queries
  }
  const a = { url: 'a' }
  const b = { url: 'b' }
  const c = { url: 'c' }

  test('picks the other feed with the most unread entries', () => {
    expect(build([a, c, b], { a: 9, b: 3, c: 1 }).nextUnreadFeedForIdentity({}, a)).toBe(b)
  })

  test('finds nothing when no other feed has unread entries', () => {
    expect(build([a, b], { a: 4 }).nextUnreadFeedForIdentity({}, a)).toBeUndefined()
  })

  test('never picks a paused or story-only feed', () => {
    const paused = { url: 'p', pausedAt: 1 }
    const stories = { url: 's', storiesOnly: true }
    const queries = build([a, paused, stories, c], { p: 9, s: 9, c: 1 })
    queries.isFeedStoriesOnly = (feed) => !!feed.storiesOnly
    expect(queries.nextUnreadFeedForIdentity({}, a)).toBe(c)
  })
})
