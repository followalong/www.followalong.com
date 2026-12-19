import { flushPromises, mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import Signal from './component.vue'

vi.mock('pulltorefreshjs', () => ({ default: { init () {}, destroyAll () {} } }))

function render (signal = 'home') {
  const entries = [{ id: 1 }, { id: 2 }]
  const changed = [{ id: 2 }]
  const commands = {
    markEntriesAsReadForIdentity: vi.fn(() => changed),
    markStoryAsUnreadForIdentity: vi.fn(),
    showNewEntries () {},
    scrollToTop () {}
  }
  const app = {
    commands,
    queries: {
      signalForIdentity: () => ({}),
      entriesForSignal: () => entries,
      unreadEntriesForSignalLength: () => 2,
      filterNonNewEntries: (_, e) => e,
      filterMutedEntries: (_, e) => e,
      filterNewEntries: () => [],
      storyAddonForIdentity: () => null,
      hintIsShown: () => false,
      feedsForIdentity: () => [{}],
      signalHasCards: () => false
    }
  }
  const wrapper = mount(Signal, {
    props: { app, identity: {} },
    global: {
      stubs: { FeedEntry: true, StoryCard: true, 'router-link': true },
      mocks: { $route: { params: { signal } } }
    }
  })
  return { wrapper, commands, entries, changed }
}

test('Home marks every entry in the signal read, and Undo marks back only what changed', async () => {
  const { wrapper, commands, entries, changed } = render()

  await wrapper.get('button[aria-label="Mark all as read"]').trigger('click')
  expect(commands.markEntriesAsReadForIdentity).toHaveBeenCalledWith({}, entries)
  expect(wrapper.get('[data-undo-toast]').text()).toContain('1 marked as read')

  await wrapper.get('[data-undo-toast] button').trigger('click')
  await flushPromises()
  expect(commands.markStoryAsUnreadForIdentity).toHaveBeenCalledWith({}, changed)
  expect(wrapper.find('[data-undo-toast]').exists()).toBe(false)
})

test('only Home shows the action', () => {
  const { wrapper } = render('saved')
  expect(wrapper.find('button[aria-label="Mark all as read"]').exists()).toBe(false)
})
