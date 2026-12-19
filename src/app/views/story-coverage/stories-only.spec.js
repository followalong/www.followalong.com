import { flushPromises, mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import StoryCoverage from './component.vue'

const STORY = { id: 'f1', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', title: 'Story feed' }

const mountView = () => {
  const commands = {
    refreshRegistry: async () => {},
    saveAddonForIdentity: vi.fn(),
    followFeedsForIdentity: vi.fn(),
    fetchFeed: async () => {}
  }
  const queries = {
    registry: { manifests: [] },
    storyAddonForIdentity: () => ({ id: 'a' }),
    allFeedsForIdentity: () => [STORY],
    feedsForIdentity: () => [],
    storiesOnlyFeedsForIdentity: () => [STORY],
    urlForFeed: (feed) => feed.url,
    titleForFeed: (feed) => feed.title,
    fetchErrorForFeed: () => null,
    entriesForFeed: () => [],
    dateForEntry: () => new Date(),
    storiesForEntries: () => []
  }
  const wrapper = mount(StoryCoverage, {
    props: { app: { commands, queries }, identity: { id: 'i' } },
    global: { stubs: { StoryCard: true, RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } }
  })
  return { wrapper, commands }
}

test('lists Stories only feeds, each linking to its feed page', async () => {
  const { wrapper } = mountView()
  await flushPromises()

  const link = wrapper.get('[data-stories-only-feeds] a')
  expect(link.text()).toContain('Story feed')
  expect(link.attributes('href')).toEqual(`/${STORY.url}`)
})

test('counts a Stories only starter feed as followed', async () => {
  const { wrapper } = mountView()
  await flushPromises()

  expect(wrapper.text()).toContain('Follow 2 missing sources')
})

test('follows missing starter sources as Stories only', async () => {
  const { wrapper, commands } = mountView()
  await flushPromises()

  await wrapper.vm.followMissing()
  expect(commands.followFeedsForIdentity).toHaveBeenCalledWith({ id: 'i' }, expect.any(Array), { storiesOnly: true })
})
