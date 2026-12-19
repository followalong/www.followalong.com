import { describe, test, expect, vi, beforeEach } from 'vitest'
import MultiEventStore from '../state/multi-event-store.js'
import runners from '../state/runners.js'
import Queries from '../queries/index.js'
import Commands from '../commands/index.js'
import AppBadge from './app-badge.js'

const items = (n) => Array.from({ length: n }, (_, i) => ({ guid: `a${i}`, title: `a ${i}`, pubDate: new Date((i + 1) * 86400000).toUTCString() }))

const memory = () => {
  const data = {}
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v) },
    removeItem: (k) => { delete data[k] }
  }
}

describe('the app icon badge', () => {
  let state, queries, commands, identity, invoke, badge

  beforeEach(async () => {
    state = new MultiEventStore(`app-badge-${Math.random()}`, 'v2.3', runners)
    await state.clear()
    identity = { id: state.createDB(null, {}) }
    const fetch = () => Promise.resolve({ status: 200, body: '' })
    queries = new Queries({ state, fetch })
    commands = new Commands({ state, queries, fetch })
    commands.addFeedToIdentity(identity, 'https://a.example/feed', { title: 'A' }, items(3))
    invoke = vi.fn((cmd) => Promise.resolve(cmd === 'allow_badge'))
    badge = new AppBadge({ invoke, storage: memory() })
  })

  const entries = () => queries.entriesForSignal(identity, queries.signalForIdentity(identity, 'home'))
  const shown = () => invoke.mock.calls.filter(([c]) => c === 'set_badge').at(-1)[1].count

  test('shows the tab-title count, with muted entries left out', async () => {
    const [muted] = entries()
    queries.addonAdaptersForActionForIdentity = () => [{ mutesEntry: (e) => e.id === muted.id }]
    await badge.turnOn()

    await badge.show(queries.unreadHomeCountForIdentity(identity))

    expect(shown()).toEqual(2)
    expect(queries.tabTitleForIdentity(identity)).toEqual('(2) Follow Along')
  })

  test('clears at 0, after Mark all as read', async () => {
    await badge.turnOn()
    commands.markEntriesAsReadForIdentity(identity, entries())

    await badge.show(queries.unreadHomeCountForIdentity(identity))

    expect(shown()).toEqual(0)
  })

  test('sends 0 while off, and turning off clears it', async () => {
    await badge.show(3)
    expect(shown()).toEqual(0)

    await badge.turnOn()
    await badge.show(3)
    expect(shown()).toEqual(3)

    await badge.turnOff()
    expect(shown()).toEqual(0)
  })

  test('a denied permission stays off, throws nothing, and never asks again', async () => {
    invoke.mockImplementation(() => Promise.resolve(false))

    expect(await badge.turnOn()).toEqual(false)
    expect(await badge.turnOn()).toEqual(false)
    await badge.show(3)

    expect(invoke.mock.calls.filter(([c]) => c === 'allow_badge').length).toEqual(1)
    expect(badge.on).toEqual(false)
    expect(shown()).toEqual(0)
  })

  test('a failed native call throws nothing', async () => {
    invoke.mockImplementation(() => Promise.reject(new Error('no')))

    expect(await badge.turnOn()).toEqual(false)
    await expect(badge.show(3)).resolves.toBeUndefined()
  })

  test('does nothing outside the native app', async () => {
    const web = new AppBadge({ invoke: null, storage: memory() })

    expect(web.available).toEqual(false)
    expect(await web.turnOn()).toEqual(false)
  })
})
