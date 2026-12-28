import { describe, test, expect, beforeEach } from 'vitest'
import MultiEventStore from '../state/multi-event-store.js'
import runners from '../state/runners.js'
import Queries from './index.js'
import Commands from '../commands/index.js'

const items = (n) => Array.from({ length: n }, (_, i) => ({ guid: `a${i}`, title: `a ${i}`, pubDate: new Date((i + 1) * 86400000).toUTCString() }))

describe('tabTitleForIdentity', () => {
  let state, queries, commands, identity

  beforeEach(async () => {
    state = new MultiEventStore(`tab-title-${Math.random()}`, 'v2.3', runners)
    await state.clear()
    identity = { id: state.createDB(null, {}) }
    queries = new Queries({ state, fetch: () => Promise.resolve({ status: 200, body: '' }) })
    commands = new Commands({ state, queries, fetch: () => Promise.resolve({ status: 200, body: '' }) })
    commands.addFeedToIdentity(identity, 'https://a.example/feed', { title: 'A' }, items(3))
  })

  const entries = () => queries.entriesForSignal(identity, queries.signalForIdentity(identity, 'home'))

  test('shows the Home unread count', () => {
    expect(queries.tabTitleForIdentity(identity)).toEqual('(3) Follow Along')
  })

  test('shows the plain name with nothing unread, and the count again after Undo', () => {
    const changed = commands.markEntriesAsReadForIdentity(identity, entries())
    expect(queries.tabTitleForIdentity(identity)).toEqual('Follow Along')

    commands.markStoryAsUnreadForIdentity(identity, changed)
    expect(queries.tabTitleForIdentity(identity)).toEqual('(3) Follow Along')
  })

  test('leaves out entries that Mute Words hides', () => {
    const [muted] = entries()
    queries.addonAdaptersForActionForIdentity = () => [{ mutesEntry: (e) => e.id === muted.id }]

    expect(queries.tabTitleForIdentity(identity)).toEqual('(2) Follow Along')
  })

  test('leaves out unread entries from paused feeds', () => {
    commands.addFeedToIdentity(identity, 'https://b.example/feed', { title: 'B' }, items(2).map((i) => ({ ...i, guid: `b${i.guid}` })))
    expect(queries.tabTitleForIdentity(identity)).toEqual('(5) Follow Along')

    const paused = queries.allFeedsForIdentity(identity).find((feed) => feed.url === 'https://b.example/feed')
    commands.pauseFeedForIdentity(identity, paused)

    expect(queries.unreadHomeCountForIdentity(identity)).toEqual(3)
    expect(queries.tabTitleForIdentity(identity)).toEqual('(3) Follow Along')
  })

  test('shows the plain name with no identity', () => {
    expect(queries.tabTitleForIdentity(null)).toEqual('Follow Along')
  })
})
