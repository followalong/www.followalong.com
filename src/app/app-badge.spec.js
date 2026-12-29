import { describe, test, expect, vi, beforeEach } from 'vitest'
import MultiEventStore from '../state/multi-event-store.js'
import runners from '../state/runners.js'
import Queries from '../queries/index.js'
import Commands from '../commands/index.js'
import App from './component.vue'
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

  test('the iPhone watcher matches Home after a feed sync and read changes without prompting', async () => {
    const app = { queries, identity, storekit: {}, appBadge: badge }
    const update = () => App.watch.appBadgeCount.handler.call(app, App.computed.appBadgeCount.call(app))
    const homeCount = () => queries.unreadEntriesForSignalLength(identity, queries.signalForIdentity(identity, 'home'))
    const url = 'https://sync.example/feed'
    commands.addFeedToIdentity(identity, url, { title: 'Sync' }, [])
    const rss = async () => ({
      status: 200,
      body: '<rss version="2.0"><channel><title>Sync</title><item><guid>visible</guid><title>Visible</title></item><item><guid>muted</guid><title>Muted</title></item></channel></rss>'
    })
    queries.addonAdaptersForActionForIdentity = (_, action) => {
      if (action === 'mutesEntry') return [{ mutesEntry: (entry) => entry.data.title === 'Muted' }]
      return action === 'rss' ? [{ rss }] : []
    }
    update()
    await commands.fetchFeed(identity, queries.feedsForIdentity(identity).find(feed => feed.url === url))
    update()
    expect(invoke.mock.calls.map(([command]) => command)).not.toContain('allow_badge')

    await badge.turnOn()
    update()
    expect(homeCount()).toBe(5)
    expect(shown()).toBe(homeCount())
    expect(App.computed.appBadgeCount.call({ ...app, storekit: null })).toBe(4)
    expect(queries.tabTitleForIdentity(identity)).toBe('(4) Follow Along')

    const visible = entries().find(entry => entry.data.title === 'Visible')
    commands.markEntryAsReadForIdentity(identity, visible)
    update()
    expect(shown()).toBe(homeCount())
    expect(shown()).toBe(4)
    commands.markEntryAsUnreadForIdentity(identity, visible)
    update()
    expect(shown()).toBe(homeCount())
    expect(shown()).toBe(5)
    commands.markEntriesAsReadForIdentity(identity, entries())
    update()
    expect(shown()).toBe(homeCount())
    expect(shown()).toBe(0)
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

describe('the browser app icon badge', () => {
  let browser, storage, badge

  beforeEach(() => {
    browser = {
      setAppBadge: vi.fn(async () => {}),
      clearAppBadge: vi.fn(async () => {})
    }
    storage = memory()
    badge = new AppBadge({ browser, storage })
  })

  test('clears while off, follows counts after opt-in and refresh, and clears at zero or on opt-out', async () => {
    expect(badge.available).toBe(true)
    await badge.show(4)
    expect(browser.clearAppBadge).toHaveBeenCalledTimes(1)
    expect(browser.setAppBadge).not.toHaveBeenCalled()

    expect(await badge.turnOn()).toBe(true)
    await badge.show(4)
    badge = new AppBadge({ browser, storage })
    await badge.show(3)
    expect(browser.setAppBadge.mock.calls).toEqual([[4], [3]])
    expect(browser.setAppBadge.mock.instances).toEqual([browser, browser])

    await badge.show(0)
    expect(browser.clearAppBadge).toHaveBeenCalledTimes(2)
    await badge.turnOff()
    expect(browser.clearAppBadge).toHaveBeenCalledTimes(3)
    expect(browser.clearAppBadge.mock.instances).toEqual([browser, browser, browser])
    expect(badge.on).toBe(false)
  })

  test.each(['setAppBadge', 'clearAppBadge'])('does nothing without %s', async (method) => {
    delete browser[method]
    expect(badge.available).toBe(false)
    expect(await badge.turnOn()).toBe(false)
    await badge.show(3)
    expect(Object.values(browser)[0]).not.toHaveBeenCalled()
  })

  test('contains rejected badge calls', async () => {
    browser.setAppBadge.mockRejectedValue(new Error('set failed'))
    browser.clearAppBadge.mockRejectedValue(new Error('clear failed'))
    await badge.turnOn()
    await expect(badge.show(3)).resolves.toBeUndefined()
    await expect(badge.turnOff()).resolves.toBeUndefined()
    expect(browser.setAppBadge).toHaveBeenCalledWith(3)
    expect(browser.clearAppBadge).toHaveBeenCalled()
  })

  test('prefers the native badge when both APIs exist', async () => {
    const invoke = vi.fn(async () => true)
    badge = new AppBadge({ invoke, browser, storage })
    await badge.turnOn()
    await badge.show(4)
    await badge.turnOff()
    expect(invoke.mock.calls).toEqual([['allow_badge'], ['set_badge', { count: 4 }], ['set_badge', { count: 0 }]])
    expect(browser.setAppBadge).not.toHaveBeenCalled()
    expect(browser.clearAppBadge).not.toHaveBeenCalled()
  })
})
