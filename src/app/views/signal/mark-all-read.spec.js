import { flushPromises, mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import Signal from './component.vue'

vi.mock('pulltorefreshjs', () => ({ default: { init () {}, destroyAll () {} } }))

const leaked = []

function render (signal = 'home', older = []) {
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
      savedEntriesForIdentity: () => entries,
      unreadEntriesForSignalLength: () => 2,
      filterNonNewEntries: (_, e) => e,
      filterMutedEntries: (_, e) => e,
      filterNewEntries: () => [],
      storyAddonForIdentity: () => null,
      hintIsShown: () => false,
      feedsForIdentity: () => [{}],
      signalHasCards: () => false,
      olderUnreadEntries: vi.fn(() => older)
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

test('a test leaves no Home keydown listener on window for the next one', () => {
  const add = vi.spyOn(window, 'addEventListener')
  const remove = vi.spyOn(window, 'removeEventListener')
  render()
  const handler = add.mock.calls.find(([type]) => type === 'keydown')[1]
  leaked.push({ handler, remove, add })
})

test('the Home view from the earlier test removed its keydown listener', () => {
  const { handler, remove, add } = leaked.pop()
  expect(remove.mock.calls.some(([type, fn]) => type === 'keydown' && fn === handler)).toBe(true)
  add.mockRestore()
  remove.mockRestore()
})

test('a row menu marks only the older unread entries read, and Undo marks them back', async () => {
  const older = [{ id: 2 }]
  const { wrapper, commands } = render('home', older)

  await wrapper.get('button[aria-label="More actions"]').trigger('click')
  await wrapper.get('button[aria-label="Mark older as read"]').trigger('click')

  expect(commands.markEntriesAsReadForIdentity).toHaveBeenCalledWith({}, older)
  await wrapper.get('[data-undo-toast] button').trigger('click')
  expect(commands.markStoryAsUnreadForIdentity).toHaveBeenCalledWith({}, [{ id: 2 }])
})

test('a row hides the menu when no older unread entry exists', async () => {
  const { wrapper } = render('home', [])
  expect(wrapper.find('button[aria-label="More actions"]').exists()).toBe(false)
})
