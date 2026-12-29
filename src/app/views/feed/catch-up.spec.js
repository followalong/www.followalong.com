import { flushPromises, mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import Feed from './component.vue'

const mountFeed = (next) => {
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
      unreadEntries: (e) => e,
      nextUnreadFeedForIdentity: () => next,
      urlForFeed: (feed) => feed.url
    }
  }
  const wrapper = mount(Feed, {
    props: { app, identity: {} },
    global: {
      stubs: { NewBar: true, FeedEntry: true, Sheet: { template: '<div><slot /></div>' }, RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } },
      mocks: { $route: { params: { feedUrl: 'https://example.com/feed.xml' }, fullPath: '/x' } }
    }
  })
  return { wrapper, commands, changed }
}

test('Catch me up links to the next unread feed, and Undo still works', async () => {
  const { wrapper, commands, changed } = mountFeed({ url: 'b.example/feed' })
  await flushPromises()

  await wrapper.get('[aria-label="Catch up on feed"]').trigger('click')
  expect(wrapper.get('[data-undo-toast] a').attributes('href')).toBe('/b.example/feed')
  expect(wrapper.get('[data-undo-toast] a').text()).toContain('Next unread feed')

  await wrapper.get('[data-undo-toast] button').trigger('click')
  expect(commands.markStoryAsUnreadForIdentity).toHaveBeenCalledWith({}, changed)
})

test('Catch me up says All caught up when no other feed is unread', async () => {
  const { wrapper } = mountFeed(undefined)
  await flushPromises()

  await wrapper.get('[aria-label="Catch up on feed"]').trigger('click')
  expect(wrapper.get('[data-undo-toast]').text()).toContain('All caught up')
  expect(wrapper.find('[data-undo-toast] a').exists()).toBe(false)
})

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
      unreadEntries: (e) => e,
      nextUnreadFeedForIdentity: () => undefined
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
