import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'

import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Signal from './component.vue'

vi.mock('pulltorefreshjs', () => ({ default: { init () {}, destroyAll () {} } }))

const WIDTH = 300

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(WIDTH)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function render ({ read = false, saved = false, signal = 'home', entries = [{ id: 1 }] } = {}) {
  const [entry] = entries
  const readEntries = new Set(read ? [entry.id] : [])
  const commands = {
    markEntryAsReadForIdentity: vi.fn((_, entry) => { readEntries.add(entry.id) }),
    markEntryAsUnreadForIdentity: vi.fn((_, entry) => { readEntries.delete(entry.id) }),
    saveEntryForIdentity: vi.fn(() => { saved = true }),
    unsaveEntryForIdentity: vi.fn(() => { saved = false }),
    markEntriesAsReadForIdentity: vi.fn(() => []),
    markStoryAsUnreadForIdentity: vi.fn(),
    showNewEntries () {},
    scrollToTop () {}
  }
  const app = {
    commands,
    queries: {
      signalForIdentity: () => ({}),
      entriesForSignal: () => entries,
      savedEntriesForIdentity: () => [entry],
      unreadEntriesForSignalLength: () => 1,
      filterNonNewEntries: (_, e) => e,
      filterMutedEntries: (_, e) => e,
      filterNewEntries: () => [],
      storyAddonForIdentity: () => null,
      hintIsShown: () => false,
      feedsForIdentity: () => [{}],
      signalHasCards: () => false,
      olderUnreadEntries: () => [],
      isEntryRead: entry => readEntries.has(entry.id),
      isEntrySaved: () => saved
    }
  }
  const wrapper = mount(Signal, {
    props: { app, identity: {} },
    global: {
      stubs: { FeedEntry: true, StoryCard: true, 'router-link': true },
      mocks: { $route: { params: { signal } } }
    }
  })
  return { wrapper, commands, entry, queries: app.queries }
}

async function drag (row, dx, dy = 0) {
  await row.trigger('touchstart', { touches: [{ clientX: 200, clientY: 100 }] })
  await row.trigger('touchmove', { touches: [{ clientX: 200 + dx / 2, clientY: 100 + dy / 2 }] })
  await row.trigger('touchmove', { touches: [{ clientX: 200 + dx, clientY: 100 + dy }] })
  await row.trigger('touchend', { changedTouches: [{ clientX: 200 + dx, clientY: 100 + dy }] })
}

test('adding a finger cancels a swipe without changing the entry', async () => {
  const { wrapper, commands } = render()
  const row = wrapper.get('[data-swipe-row]')
  const start = { clientX: 100, clientY: 100 }
  const moved = { clientX: 230, clientY: 100 }

  await row.trigger('touchstart', { touches: [start] })
  await row.trigger('touchmove', { touches: [moved] })
  await row.trigger('touchstart', { touches: [moved, start] })
  await row.trigger('touchmove', { touches: [{ clientX: 370, clientY: 100 }, start] })
  await row.trigger('touchend', { touches: [start] })

  expect(commands.markEntryAsReadForIdentity).not.toHaveBeenCalled()
  expect(commands.saveEntryForIdentity).not.toHaveBeenCalled()
  expect(row.classes()).toContain('touch-pinch-zoom')
})

test('a right swipe past the threshold marks an unread entry read, and Undo marks it unread', async () => {
  const { wrapper, commands, entry } = render()

  await drag(wrapper.get('[data-swipe-row]'), WIDTH * 0.4)
  expect(commands.markEntryAsReadForIdentity).toHaveBeenCalledWith({}, entry)
  expect(wrapper.get('[data-undo-toast]').text()).toContain('Marked as read')

  await wrapper.get('[data-undo-toast] button').trigger('click')
  await flushPromises()
  expect(commands.markEntryAsUnreadForIdentity).toHaveBeenCalledWith({}, entry)
  expect(wrapper.find('[data-undo-toast]').exists()).toBe(false)
})

test.each(['undo', 'expire'])('consecutive read swipes give the latest toast five seconds to %s', async action => {
  const entries = [{ id: 1 }, { id: 2 }]
  vi.useFakeTimers()
  const { wrapper, queries } = render({ entries })
  try {
    const [first, second] = wrapper.findAll('[data-swipe-row]')
    await drag(first, WIDTH * 0.4)
    vi.advanceTimersByTime(4000)
    await drag(second, WIDTH * 0.4)
    expect(entries.map(queries.isEntryRead)).toEqual([true, true])

    vi.advanceTimersByTime(2000)
    await nextTick()
    expect(wrapper.get('[data-undo-toast]').text()).toContain('Marked as read')

    if (action === 'undo') {
      await wrapper.get('[data-undo-toast] button').trigger('click')
      expect(entries.map(queries.isEntryRead)).toEqual([true, false])
    } else {
      vi.advanceTimersByTime(2999)
      await nextTick()
      expect(wrapper.find('[data-undo-toast]').exists()).toBe(true)
      vi.advanceTimersByTime(1)
      await nextTick()
      expect(entries.map(queries.isEntryRead)).toEqual([true, true])
    }
    expect(wrapper.find('[data-undo-toast]').exists()).toBe(false)
  } finally {
    wrapper.unmount()
    vi.useRealTimers()
  }
})

test.each([
  [false, 'Saved'],
  [true, 'Removed from Saved']
])('a left swipe toggles saved from %s without marking read, and Undo restores it', async (saved, message) => {
  const { wrapper, commands, entry, queries } = render({ saved })

  await drag(wrapper.get('[data-swipe-row]'), -WIDTH * 0.3)
  expect(queries.isEntrySaved(entry)).toBe(!saved)
  expect(wrapper.get('[data-undo-toast]').text()).toContain(message)

  await wrapper.get('[data-undo-toast] button').trigger('click')
  expect(queries.isEntrySaved(entry)).toBe(saved)
  expect(commands.saveEntryForIdentity).toHaveBeenCalledWith({}, entry)
  expect(commands.unsaveEntryForIdentity).toHaveBeenCalledWith({}, entry)
  expect(commands.markEntryAsReadForIdentity).not.toHaveBeenCalled()
  expect(commands.markEntryAsUnreadForIdentity).not.toHaveBeenCalled()
  expect(wrapper.find('[data-undo-toast]').exists()).toBe(false)
})

test('a left swipe outside Home still toggles read', async () => {
  const { wrapper, commands, entry } = render({ signal: 'saved' })

  await drag(wrapper.get('[data-swipe-row]'), -WIDTH * 0.4)
  expect(commands.markEntryAsReadForIdentity).toHaveBeenCalledWith({}, entry)
  expect(commands.saveEntryForIdentity).not.toHaveBeenCalled()
})

test.each([[-1, 'Save'], [1, 'Read']])('Home shows %s direction as %s during a swipe', async (direction, label) => {
  const { wrapper } = render()
  const row = wrapper.get('[data-swipe-row]')

  await row.trigger('touchstart', { touches: [{ clientX: 150, clientY: 100 }] })
  await row.trigger('touchmove', { touches: [{ clientX: 150 + direction * 60, clientY: 100 }] })
  expect(wrapper.get('[data-swipe-cue]').text()).toBe(label)

  await row.trigger('touchend')
  expect(wrapper.find('[data-swipe-cue]').exists()).toBe(false)
})

test('a swipe marks a read entry unread, and Undo marks it read', async () => {
  const { wrapper, commands, entry } = render({ read: true })

  await drag(wrapper.get('[data-swipe-row]'), WIDTH * 0.4)
  expect(commands.markEntryAsUnreadForIdentity).toHaveBeenCalledWith({}, entry)
  expect(wrapper.get('[data-undo-toast]').text()).toContain('Marked as unread')

  await wrapper.get('[data-undo-toast] button').trigger('click')
  expect(commands.markEntryAsReadForIdentity).toHaveBeenCalledWith({}, entry)
})

test('a short swipe and a vertical drag change nothing', async () => {
  const { wrapper, commands } = render()
  const row = wrapper.get('[data-swipe-row]')

  await drag(row, -WIDTH * 0.2)
  await drag(row, WIDTH * 0.2)
  await drag(row, -WIDTH * 0.2, WIDTH)

  expect(commands.saveEntryForIdentity).not.toHaveBeenCalled()
  expect(commands.markEntryAsReadForIdentity).not.toHaveBeenCalled()
  expect(commands.markEntryAsUnreadForIdentity).not.toHaveBeenCalled()
  expect(wrapper.find('[data-undo-toast]').exists()).toBe(false)
  expect(row.attributes('style') || '').not.toContain('translateX(-')
})

test.each([
  [1, 'markEntryAsReadForIdentity'],
  [-1, 'saveEntryForIdentity']
])('a completed Home swipe in direction %s taps once', async (direction, command) => {
  const invoke = vi.fn().mockResolvedValue(null)
  vi.stubGlobal('__TAURI__', { storekit: {}, core: { invoke } })
  const { wrapper, commands, entry } = render()

  await drag(wrapper.get('[data-swipe-row]'), direction * WIDTH * 0.4)
  expect(commands[command]).toHaveBeenCalledWith({}, entry)
  expect(invoke.mock.calls).toEqual([['plugin:haptics|impact_feedback', { style: 'light' }]])
})

test('a short swipe, a vertical scroll and a cancelled swipe tap no haptic', async () => {
  const invoke = vi.fn().mockResolvedValue(null)
  vi.stubGlobal('__TAURI__', { storekit: {}, core: { invoke } })
  const { wrapper } = render()
  const row = wrapper.get('[data-swipe-row]')

  await drag(row, -WIDTH * 0.1)
  await drag(row, 10, 200)
  await row.trigger('touchstart', { touches: [{ clientX: 100, clientY: 100 }] })
  await row.trigger('touchmove', { touches: [{ clientX: 250, clientY: 100 }] })
  await row.trigger('touchcancel')
  expect(invoke).not.toHaveBeenCalled()
})

test('Home swipes mark read and save without a native API', async () => {
  vi.stubGlobal('__TAURI__', undefined)
  const { wrapper, commands, entry } = render()
  const row = wrapper.get('[data-swipe-row]')

  await drag(row, WIDTH * 0.4)
  await drag(row, -WIDTH * 0.4)
  expect(commands.markEntryAsReadForIdentity).toHaveBeenCalledWith({}, entry)
  expect(commands.saveEntryForIdentity).toHaveBeenCalledWith({}, entry)
})
