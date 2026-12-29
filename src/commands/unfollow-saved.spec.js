import { describe, test, expect, vi } from 'vitest'
import MultiEventStore from '../state/multi-event-store.js'
import runners from '../state/runners.js'
import Queries from '../queries/index.js'
import Commands from './index.js'

describe('Unfollow with saved articles', () => {
  test.each([false, true])('preserves saved articles and reuses their source (rollup: %s)', async (rollup) => {
    const name = `unfollow-${Math.random()}`
    const open = () => {
      const state = new MultiEventStore(name, 'v2.3', runners)
      const queries = new Queries({ state })
      const commands = new Commands({ state, queries })
      commands.debouncedSyncIdentity = vi.fn()
      return { state, queries, commands }
    }
    let { state, queries, commands } = open()
    await state.clear()
    const identity = { id: state.createDB(null, {}) }
    commands.track(identity, 'identities', identity.id, 'create', identity)
    const url = 'https://example.com/feed'
    const articles = ['saved-read', 'saved-unread', 'unsaved'].map((guid) => ({ guid, title: guid, content: `Body of ${guid}` }))
    const entries = (feed) => Object.fromEntries(queries.entriesForFeed(identity, feed).map((entry) => [entry.data.guid, entry]))
    const follow = () => commands.addFeedToIdentity(identity, url, { title: 'Source' }, articles)
    follow()
    const source = queries.feedForIdentityByUrl(identity, url)
    const original = entries(source)
    commands.saveEntryForIdentity(identity, original['saved-read'])
    commands.markEntryAsReadForIdentity(identity, original['saved-read'])
    commands.saveEntryForIdentity(identity, original['saved-unread'])
    commands.trackFetchedForIdentity(identity, source, { etag: '"old"', lastModified: 'yesterday' })
    commands.track(identity, 'feeds', source.id, 'fetchFailed', { count: 3, status: 503 })
    commands.addFeedToIdentity(identity, 'https://elsewhere.example/feed', { title: 'Other' }, [{ guid: 'other', title: 'Other article' }])

    commands.removeFeedFromIdentity(identity, source)
    if (rollup) await commands.createProjectionForIdentity(identity)
    ;({ state, queries, commands } = open())
    await commands.restoreFromLocal()

    expect(queries.feedForIdentityByUrl(identity, url)).toBeUndefined()
    expect(queries.feedsToFetchForIdentity(identity).map((feed) => feed.url)).toEqual(['https://elsewhere.example/feed'])
    expect(queries.entryForIdentity(identity, original.unsaved.id)).toBeUndefined()
    expect(queries.entriesForIdentity(identity).map((entry) => entry.data.guid)).toEqual(['other'])
    expect(queries.savedEntriesForIdentity(identity).map((entry) => [entry.data.content, queries.isEntryRead(entry)]).sort())
      .toEqual([['Body of saved-read', true], ['Body of saved-unread', false]])

    follow()
    const refollowed = queries.feedForIdentityByUrl(identity, url)
    expect(refollowed.id).toBe(source.id)
    expect(queries.validatorsForFeed(refollowed)).toEqual({})
    expect(queries.failureCountForFeed(refollowed)).toBe(0)
    expect(queries.feedsToFetchForIdentity(identity)).toContain(refollowed)
    expect(queries.entriesForFeed(identity, refollowed)).toHaveLength(3)
    expect(entries(refollowed)['saved-read'].id).toBe(original['saved-read'].id)
    expect(entries(refollowed)['saved-unread'].id).toBe(original['saved-unread'].id)
    expect(queries.savedEntriesForIdentity(identity)).toHaveLength(2)

    commands.removeFeedFromIdentity(identity, refollowed)
    expect(queries.feedForIdentityByUrl(identity, url)).toBeUndefined()
    expect(queries.entriesForFeed(identity, refollowed)).toHaveLength(2)
  })
})
