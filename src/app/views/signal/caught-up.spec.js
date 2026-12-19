import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import Signal from './component.vue'

vi.mock('pulltorefreshjs', () => ({ default: { init () {}, destroyAll () {} } }))

function render ({ feeds, cards = [] }) {
  const app = {
    commands: { showNewEntries () {}, scrollToTop () {} },
    queries: {
      signalForIdentity: () => ({}),
      entriesForSignal: () => [],
      unreadEntriesForSignalLength: () => 0,
      filterNonNewEntries: (_, e) => e,
      filterMutedEntries: (_, e) => e,
      filterNewEntries: () => [],
      storyAddonForIdentity: () => null,
      hintIsShown: () => false,
      feedsForIdentity: () => feeds,
      lastUpdatedForFeed: (feed) => feed.updatedAt,
      cardsForIdentityForSignal: () => cards,
      signalHasCards: () => cards.length > 0
    }
  }
  return mount(Signal, {
    props: { app, identity: {} },
    global: {
      stubs: { FeedEntry: true, StoryCard: true, Card: true, 'router-link': true },
      mocks: { $route: { params: { signal: 'home' } } }
    }
  })
}

test('caught up says when the feeds were last checked, by the latest check', () => {
  const minutes = (n) => Date.now() - n * 60 * 1000
  const wrapper = render({ feeds: [{ updatedAt: minutes(40) }, { updatedAt: minutes(3) }, {}] })
  expect(wrapper.text()).toContain("You're all caught up!")
  expect(wrapper.get('[data-last-checked]').text()).toBe('Checked your feeds 3 min ago.')
})

test('caught up with no check says only that', () => {
  const wrapper = render({ feeds: [{}] })
  expect(wrapper.text()).toContain("You're all caught up!")
  expect(wrapper.find('[data-last-checked]').exists()).toBe(false)
})

test('Home with cards shows no line', () => {
  const wrapper = render({ feeds: [{ updatedAt: Date.now() }], cards: [{ id: 1 }] })
  expect(wrapper.find('[data-last-checked]').exists()).toBe(false)
})
