import { describe, test, expect, beforeEach } from 'vitest'
import MultiEventStore from '../state/multi-event-store.js'
import runners from '../state/runners.js'
import Queries from '../queries/index.js'
import Commands from './index.js'

const items = (prefix, n) => Array.from({ length: n }, (_, i) => ({ guid: `${prefix}${i}`, title: `${prefix} ${i}`, pubDate: new Date((i + 1) * 86400000).toUTCString() }))

describe('mark all as read', () => {
  let state, queries, commands, identity

  beforeEach(async () => {
    state = new MultiEventStore(`mark-all-${Math.random()}`, 'v2.3', runners)
    await state.clear()
    identity = { id: state.createDB(null, {}) }
    queries = new Queries({ state, fetch: () => Promise.resolve({ status: 200, body: '' }) })
    commands = new Commands({ state, queries, fetch: () => Promise.resolve({ status: 200, body: '' }) })
    commands.addFeedToIdentity(identity, 'https://a.example/feed', { title: 'A' }, items('a', 4))
    commands.addFeedToIdentity(identity, 'https://b.example/feed', { title: 'B' }, items('b', 4))
  })

  const home = () => queries.signalForIdentity(identity, 'home')
  const feedA = () => queries.feedForIdentityByUrl(identity, 'https://a.example/feed')
  const readIds = () => queries.entriesForSignal(identity, home()).filter((e) => queries.isEntryRead(e)).map((e) => e.id).sort()

  test('Home marks every unread entry read and the Unread count is 0', () => {
    expect(queries.unreadEntriesForSignalLength(identity, home())).toEqual(8)

    commands.markEntriesAsReadForIdentity(identity, queries.entriesForSignal(identity, home()))

    expect(queries.unreadEntriesForSignalLength(identity, home())).toEqual(0)
  })

  test('Undo restores the earlier read state exactly', () => {
    const [first] = queries.entriesForSignal(identity, home())
    commands.markEntryAsReadForIdentity(identity, first)
    const before = readIds()

    const changed = commands.markEntriesAsReadForIdentity(identity, queries.entriesForSignal(identity, home()))
    expect(changed).toHaveLength(7)
    commands.markStoryAsUnreadForIdentity(identity, changed)

    expect(readIds()).toEqual(before)
  })

  test('a feed page changes only that feed', () => {
    commands.markEntriesAsReadForIdentity(identity, queries.entriesForFeed(identity, feedA()))

    const unread = queries.unreadEntries(queries.entriesForSignal(identity, home()))
    expect(unread).toHaveLength(4)
    expect(unread.every((e) => e.feedId !== feedA().id)).toBe(true)
  })
})
