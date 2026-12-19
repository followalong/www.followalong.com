import { flushPromises, mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import Feed from './component.vue'

const url = 'https://example.com/feed.xml'
const noMatches = 'No entries match this filter.'

async function render (entries, eligibleEntries = entries) {
  const app = {
    queries: {
      feedForIdentityByUrl: () => ({ title: 'Example feed' }),
      fetchErrorForFeed: () => null,
      entriesForFeed: () => entries,
      filterNonNewEntries: () => eligibleEntries,
      titleForFeed: (feed) => feed.title,
      titleForEntry: (entry) => entry.title,
      lastUpdatedForFeed: () => null,
      isFeedPaused: () => false,
      isFeedStoriesOnly: () => false,
      unreadEntries: () => []
    },
    commands: {
      fetchFeed: async () => {},
      showNewEntries: () => {}
    }
  }

  const wrapper = mount(Feed, {
    props: { app, identity: {} },
    global: {
      stubs: { NewBar: true, FeedEntry: true, Sheet: true },
      mocks: { $route: { params: { feedUrl: url }, fullPath: `/${url}` } }
    }
  })
  await flushPromises()
  return wrapper
}

test('announces zero matches and restores entries when the filter is cleared', async () => {
  const wrapper = await render([{ id: 1, title: 'Apple' }, { id: 2, title: 'Pear' }])
  const filter = wrapper.get('input[placeholder="Filter these entries…"]')
  const cards = () => wrapper.findAll('feed-entry-stub')

  await filter.setValue('apple')
  expect(cards()).toHaveLength(1)
  expect(wrapper.text()).not.toContain(noMatches)

  await filter.setValue('   ')
  expect(cards()).toHaveLength(2)
  expect(wrapper.text()).not.toContain(noMatches)

  await filter.setValue('banana')
  expect(cards()).toHaveLength(0)
  const status = wrapper.get('[role="status"]')
  expect(status.text()).toBe(noMatches)

  await wrapper.get('button[aria-label="Clear search"]').trigger('click')
  expect(filter.element.value).toBe('')
  expect(cards()).toHaveLength(2)
  expect(wrapper.get('[role="status"]').element).toBe(status.element)
  expect(status.text()).toBe('')
})

test.each([
  ['an empty feed', []],
  ['a feed with only new entries', [{ id: 1, title: 'Apple' }]]
])('keeps the existing empty state for %s', async (_, entries) => {
  const wrapper = await render(entries, [])

  expect(wrapper.text()).toContain('0 items')
  await wrapper.get('input').setValue('banana')
  expect(wrapper.text()).not.toContain(noMatches)
})
