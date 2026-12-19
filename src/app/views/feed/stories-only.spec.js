import { flushPromises, mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import Feed from './component.vue'

const mountFeed = (storiesOnly) => {
  const feed = { title: 'Example feed' }
  const commands = {
    fetchFeed: async () => {},
    showNewEntries () {},
    markFeedStoriesOnlyForIdentity: vi.fn(),
    unmarkFeedStoriesOnlyForIdentity: vi.fn()
  }
  const app = {
    commands,
    queries: {
      feedForIdentityByUrl: () => feed,
      fetchErrorForFeed: () => null,
      entriesForFeed: () => [],
      filterNonNewEntries: (_, e) => e,
      titleForFeed: (f) => f.title,
      titleForEntry: () => '',
      lastUpdatedForFeed: () => null,
      isFeedPaused: () => false,
      isFeedStoriesOnly: () => storiesOnly,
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
  return { wrapper, commands, feed }
}

test('Stories only moves a feed into Story Coverage', async () => {
  const { wrapper, commands, feed } = mountFeed(false)
  await flushPromises()

  await wrapper.get('[aria-label="Stories only"]').trigger('click')
  expect(commands.markFeedStoriesOnlyForIdentity).toHaveBeenCalledWith({}, feed)
})

test('Stories only turned off brings the feed back everywhere', async () => {
  const { wrapper, commands, feed } = mountFeed(true)
  await flushPromises()

  expect(wrapper.get('[aria-label="Stories only"]').text()).toContain('only in Story Coverage')
  await wrapper.get('[aria-label="Stories only"]').trigger('click')
  expect(commands.unmarkFeedStoriesOnlyForIdentity).toHaveBeenCalledWith({}, feed)
})
