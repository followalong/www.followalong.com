import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Signal from './component.vue'

vi.mock('pulltorefreshjs', () => ({ default: { init () {}, destroyAll () {} } }))

const WIDTH = 300

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(WIDTH)
})

afterEach(() => vi.restoreAllMocks())

function render ({ read = false } = {}) {
  const entry = { id: 1 }
  const commands = {
    markEntryAsReadForIdentity: vi.fn(),
    markEntryAsUnreadForIdentity: vi.fn(),
    markEntriesAsReadForIdentity: vi.fn(() => []),
    markStoryAsUnreadForIdentity: vi.fn(),
    showNewEntries () {},
    scrollToTop () {}
  }
  const app = {
    commands,
    queries: {
      signalForIdentity: () => ({}),
      entriesForSignal: () => [entry],
      unreadEntriesForSignalLength: () => 1,
      filterNonNewEntries: (_, e) => e,
      filterMutedEntries: (_, e) => e,
      filterNewEntries: () => [],
      storyAddonForIdentity: () => null,
      hintIsShown: () => false,
      feedsForIdentity: () => [{}],
      signalHasCards: () => false,
      olderUnreadEntries: () => [],
      isEntryRead: () => read
    }
  }
  const wrapper = mount(Signal, {
    props: { app, identity: {} },
    global: {
      stubs: { FeedEntry: true, StoryCard: true, 'router-link': true },
      mocks: { $route: { params: { signal: 'home' } } }
    }
  })
  return { wrapper, commands, entry }
}

async function drag (row, dx, dy = 0) {
  await row.trigger('touchstart', { touches: [{ clientX: 200, clientY: 100 }] })
  await row.trigger('touchmove', { touches: [{ clientX: 200 + dx / 2, clientY: 100 + dy / 2 }] })
  await row.trigger('touchmove', { touches: [{ clientX: 200 + dx, clientY: 100 + dy }] })
  await row.trigger('touchend', { changedTouches: [{ clientX: 200 + dx, clientY: 100 + dy }] })
}

test('a swipe past the threshold marks an unread entry read, and Undo marks it unread', async () => {
  const { wrapper, commands, entry } = render()

  await drag(wrapper.get('[data-swipe-row]'), -WIDTH * 0.4)
  expect(commands.markEntryAsReadForIdentity).toHaveBeenCalledWith({}, entry)
  expect(wrapper.get('[data-undo-toast]').text()).toContain('Marked as read')

  await wrapper.get('[data-undo-toast] button').trigger('click')
  await flushPromises()
  expect(commands.markEntryAsUnreadForIdentity).toHaveBeenCalledWith({}, entry)
  expect(wrapper.find('[data-undo-toast]').exists()).toBe(false)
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
  await drag(row, -WIDTH * 0.2, WIDTH)

  expect(commands.markEntryAsReadForIdentity).not.toHaveBeenCalled()
  expect(commands.markEntryAsUnreadForIdentity).not.toHaveBeenCalled()
  expect(wrapper.find('[data-undo-toast]').exists()).toBe(false)
  expect(row.attributes('style') || '').not.toContain('translateX(-')
})
