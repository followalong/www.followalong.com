import { describe, test, expect, beforeEach } from 'vitest'
import MultiEventStore from '../state/multi-event-store.js'
import runners from '../state/runners.js'
import Queries from './index.js'

const DAY = 24 * 60 * 60 * 1000
const now = Date.parse('2026-12-19T00:00:00Z')
const daysAgo = (n) => new Date(now - n * DAY).toUTCString()

describe('quiet feeds', () => {
  let state, queries, identity

  const entry = (guid, days) => ({ feedId: 'f1', data: { id: guid, guid, title: guid, pubDate: daysAgo(days) } })
  const feed = () => queries.feedForIdentity(identity, 'f1')

  beforeEach(async () => {
    state = new MultiEventStore(`quiet-${Math.random()}`, 'v2.3', runners)
    await state.clear()
    identity = { id: state.createDB(null, {}) }
    queries = new Queries({ state })
    state.track(identity.id, 'feeds', 'f1', 'create', { url: 'https://a.test/feed', data: { title: 'A' } })
  })

  test('a feed with no entries has no newest date and is not quiet', () => {
    expect(queries.newestEntryAtForFeed(identity, feed())).toBeNull()
    expect(queries.quietMonthsForFeed(identity, feed(), now)).toBe(0)
  })

  test('a feed with a recent entry is not quiet', () => {
    state.track(identity.id, 'entries', 'e1', 'create', entry('old', 200))
    state.track(identity.id, 'entries', 'e2', 'create', entry('new', 10))

    expect(queries.newestEntryAtForFeed(identity, feed()).getTime()).toBe(Date.parse(daysAgo(10)))
    expect(queries.quietMonthsForFeed(identity, feed(), now)).toBe(0)
  })

  test('takes the newest date even when an older entry is unread and sorts first', () => {
    state.track(identity.id, 'entries', 'e1', 'create', entry('new', 120))
    state.track(identity.id, 'entries', 'e2', 'create', entry('old', 400))
    state.track(identity.id, 'entries', 'e1', 'markRead', {})

    expect(queries.newestEntryAtForFeed(identity, feed()).getTime()).toBe(Date.parse(daysAgo(120)))
  })

  test('a feed whose newest entry is older than 90 days is quiet for whole months, at least 3', () => {
    state.track(identity.id, 'entries', 'e1', 'create', entry('a', 91))
    expect(queries.quietMonthsForFeed(identity, feed(), now)).toBe(3)

    state.track(identity.id, 'entries', 'e2', 'create', entry('b', 95))
    state.track(identity.id, 'entries', 'e1', 'delete', {})
    expect(queries.quietMonthsForFeed(identity, feed(), now)).toBe(3)
  })

  test('counts months as 30 days', () => {
    state.track(identity.id, 'entries', 'e1', 'create', entry('a', 200))
    expect(queries.quietMonthsForFeed(identity, feed(), now)).toBe(6)
  })

  test('ignores entries without a usable date', () => {
    state.track(identity.id, 'entries', 'e1', 'create', { feedId: 'f1', data: { id: 'x', guid: 'x', title: 'x' } })
    expect(queries.newestEntryAtForFeed(identity, feed())).toBeNull()
  })
})
