import { describe, test, expect, beforeEach } from 'vitest'
import MultiEventStore from '../state/multi-event-store.js'
import runners from '../state/runners.js'
import Queries from '../queries/index.js'
import Commands from './index.js'

// A Stories only feed shows in Story Coverage and nowhere else, but it is
// still fetched, kept, deduped and synced like any other feed.
describe('Stories only feeds', () => {
  let state, queries, commands, identity

  const entry = (guid) => ({ guid, title: guid, pubDate: 'Mon, 01 May 2023 00:00:00 GMT' })
  const ids = (list) => list.map((one) => one.id).sort()
  const home = () => queries.signalsForIdentity(identity)[0]

  beforeEach(async () => {
    state = new MultiEventStore(`stories-${Math.random()}`, 'v2.3', runners)
    await state.clear()
    identity = { id: state.createDB(null, {}) }
    queries = new Queries({ state })
    commands = new Commands({ state, queries })
    commands.followFeedsForIdentity(identity, [{ url: 'https://normal.example', title: 'Normal' }])
    commands.followFeedsForIdentity(identity, [{ url: 'https://story.example', title: 'Story' }], { storiesOnly: true })
  })

  const feedAt = (url) => queries.allFeedsForIdentity(identity).find((feed) => queries.urlForFeed(feed) === url)
  const fill = () => {
    commands.upsertEntryForIdentity(identity, feedAt('https://normal.example'), entry('n1'))
    commands.upsertEntryForIdentity(identity, feedAt('https://story.example'), entry('s1'))
  }

  test('following as Stories only marks the feed', () => {
    expect(queries.isFeedStoriesOnly(feedAt('https://story.example'))).toBe(true)
    expect(queries.isFeedStoriesOnly(feedAt('https://normal.example'))).toBe(false)
  })

  test('leaves the feed out of the feed list (Following, Search, Settings counts)', () => {
    expect(queries.feedsForIdentity(identity).map((f) => queries.urlForFeed(f))).not.toContain('https://story.example')
    expect(queries.allFeedsForIdentity(identity).map((f) => queries.urlForFeed(f))).toContain('https://story.example')
  })

  test('leaves its entries out of every entry list (Home, Search, unread counts)', () => {
    fill()
    const storyEntries = queries.entriesForFeed(identity, feedAt('https://story.example'))

    expect(storyEntries).toHaveLength(1)
    expect(ids(queries.entriesForIdentity(identity))).not.toContain(storyEntries[0].id)
    expect(ids(queries.entriesForSignal(identity, home()))).not.toContain(storyEntries[0].id)
    expect(queries.unreadEntriesForSignalLength(identity, home())).toEqual(queries.entriesForSignal(identity, home()).filter((e) => !queries.isEntryRead(e)).length)
    expect(ids(queries.allEntriesForIdentity(identity))).toContain(storyEntries[0].id)
  })

  test('the switch turns it on and off', () => {
    const normal = feedAt('https://normal.example')

    commands.markFeedStoriesOnlyForIdentity(identity, normal)
    expect(queries.feedsForIdentity(identity)).toHaveLength(0)

    commands.unmarkFeedStoriesOnlyForIdentity(identity, normal)
    expect(queries.feedsForIdentity(identity).map((f) => queries.urlForFeed(f))).toEqual(['https://normal.example'])
  })

  test('is still fetched', () => {
    expect(queries.feedsToFetchForIdentity(identity).map((f) => queries.urlForFeed(f))).toContain('https://story.example')
  })

  test('is not followed twice', () => {
    const report = commands.followFeedsForIdentity(identity, [{ url: 'https://story.example' }])

    expect(report).toEqual({ followed: 0, skipped: 1 })
  })

  test('is kept, with its entries, in the synced projection', () => {
    fill()
    const projection = commands.projectionOfIdentity(identity)

    expect(projection.feeds.map((f) => queries.urlForFeed(f))).toContain('https://story.example')
    expect(projection.feeds.find((f) => queries.urlForFeed(f) === 'https://story.example').storiesOnlyAt).toBeTruthy()
    expect(projection.entries.map((e) => e.feedId)).toContain(feedAt('https://story.example').id)
  })
})
