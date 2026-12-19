import { flushPromises, mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import Feed from './component.vue'

test('Catch me up marks this feed read and offers Undo for what changed', async () => {
  const entries = [{ id: 1 }, { id: 2 }]
  const changed = [{ id: 2 }]
  const commands = {
    fetchFeed: async () => {},
    showNewEntries () {},
    markEntriesAsReadForIdentity: vi.fn(() => changed),
    markStoryAsUnreadForIdentity: vi.fn()
  }
  const app = {
    commands,
    queries: {
      feedForIdentityByUrl: () => ({ title: 'Example feed' }),
      fetchErrorForFeed: () => null,
      entriesForFeed: () => entries,
      filterNonNewEntries: (_, e) => e,
      titleForFeed: (feed) => feed.title,
      titleForEntry: () => '',
      lastUpdatedForFeed: () => null,
      isFeedPaused: () => false,
      isFeedStoriesOnly: () => false,
      unreadEntries: (e) => e
    }
  }
  const wrapper = mount(Feed, {
    props: { app, identity: {} },
    global: {
      stubs: { NewBar: true, FeedEntry: true, Sheet: { template: '<div><slot /></div>' } },
      mocks: { $route: { params: { feedUrl: 'https://example.com/feed.xml' }, fullPath: '/x' } }
    }
  })
  await flushPromises()

  await wrapper.get('[aria-label="Catch up on feed"]').trigger('click')
  expect(commands.markEntriesAsReadForIdentity).toHaveBeenCalledWith({}, entries)
  expect(wrapper.get('[data-undo-toast]').text()).toContain('1 marked as read')

  await wrapper.get('[data-undo-toast] button').trigger('click')
  expect(commands.markStoryAsUnreadForIdentity).toHaveBeenCalledWith({}, changed)
})
