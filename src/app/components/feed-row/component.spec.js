import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { reactive } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import FeedRow from './component.vue'

it('names a feed link with its full unread count and current paused state', async () => {
  const feed = reactive({ paused: true, unread: 3 })
  const app = {
    queries: {
      titleForFeed: () => 'Example Feed',
      urlForFeed: () => 'feeds/example',
      thumbnailForFeed: () => null,
      isFeedPaused: feed => feed.paused,
      quietMonthsForFeed: () => 0,
      unreadEntriesForFeedLength: (_, feed) => feed.unread,
      entriesForFeed: () => [],
      lastEntryForFeed: () => null,
      niceDateForEntry: () => null
    }
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/feeds/example', component: { render: () => null } }]
  })
  await router.push('/feeds/example')

  const wrapper = mount(FeedRow, {
    props: { app, identity: {}, feed },
    global: { plugins: [router] }
  })
  const link = wrapper.get('a[href="/feeds/example"]')
  expect(link.attributes('aria-label')).toBe('Visit Example Feed feed, 3 unread, Paused')

  feed.paused = false
  await wrapper.vm.$nextTick()
  expect(link.attributes('aria-label')).toBe('Visit Example Feed feed, 3 unread')

  feed.unread = 101
  await wrapper.vm.$nextTick()
  expect(link.attributes('aria-label')).toBe('Visit Example Feed feed, 101 unread')

  feed.unread = 0
  feed.paused = true
  await wrapper.vm.$nextTick()
  expect(link.attributes('aria-label')).toBe('Visit Example Feed feed, Paused')
})
