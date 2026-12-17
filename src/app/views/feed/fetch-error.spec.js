import { mount } from '@vue/test-utils'
import { describe, test, expect, beforeEach, vi } from 'vitest'
import MultiEventStore from '../../../state/multi-event-store.js'
import runners from '../../../state/runners.js'
import Queries from '../../../queries/index.js'
import Commands from '../../../commands/index.js'
import FetchError from '../../../adapters/fetch-error.js'
import TimeoutError from '../../../adapters/timeout-error.js'
import Feed from './component.vue'

const URL = 'https://world.hey.com/dhh/feed.atom'

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('the feed view when a feed refuses', () => {
  let state, queries, commands, identity, app, fetch

  beforeEach(async () => {
    fetch = vi.fn(() => Promise.reject(new FetchError(403, URL)))

    state = new MultiEventStore(`view-${Math.random()}`, 'v2.3', runners)
    await state.clear()
    identity = { id: state.createDB(null, {}) }
    queries = new Queries({ state, fetch })
    commands = new Commands({ state, queries, fetch, scrollTo: () => {} })

    state.track(identity.id, 'feeds', 'f1', 'create', { url: URL, data: { title: 'DHH' } })

    app = { queries, commands }
  })

  const render = (feedUrl = URL) => mount(Feed, {
    props: { app, identity },
    global: {
      stubs: { NewBar: true, SearchBox: true, FeedEntry: true, RouterLink: true },
      mocks: {
        $route: { params: { feedUrl }, fullPath: `/${feedUrl}` }
      }
    }
  })

  test('says why the feed is empty instead of loading forever', async () => {
    const wrapper = render()

    await flush()
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('403')
    expect(wrapper.text()).toContain('world.hey.com')
    expect(wrapper.text()).not.toContain('Loading...')
  })

  // The address is no longer on the page, so the bar's title is the only
  // thing left that can say which feed the error belongs to.
  test('says so on a feed nobody follows, which is what a shared link opens', async () => {
    const stranger = 'https://example.com/nothing-here.xml'
    const wrapper = render(stranger)

    await flush()
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('403')
    expect(wrapper.text()).not.toContain('/feed, /rss or .xml')
    expect(app.pageTitle).toContain(stranger)
  })

  test('gives a URL hint when discovery finds no feed', async () => {
    fetch.mockResolvedValue({ body: '<html><head><title>No feed</title></head></html>' })
    const wrapper = render('https://example.com/nothing-here.xml')

    await flush()
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('No feed found at this address.')
    expect(wrapper.text()).toContain('/feed, /rss or .xml')
  })

  test('retries the same address after a timeout and displays the feed', async () => {
    const stranger = 'https://example.com/feed.xml'
    let answerRetry
    fetch.mockRejectedValueOnce(new TimeoutError(stranger, 20000))
      .mockImplementationOnce(() => new Promise((resolve) => { answerRetry = resolve }))
    const wrapper = render(stranger)
    await flush()

    expect(wrapper.get('[role="status"]').text()).toContain('The feed check timed out.')
    expect(wrapper.text()).not.toContain('/feed, /rss or .xml')
    const retry = wrapper.get('button.rounded-field')
    expect(retry.text()).toBe('Retry')
    await retry.trigger('click')
    expect(wrapper.get('[role="status"]').text()).toContain('Looking for a feed')
    expect(wrapper.text()).not.toContain('timed out')
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls[1][0]).toBe(fetch.mock.calls[0][0])

    answerRetry({ body: '<rss><channel><title>Recovered feed</title></channel></rss>' })
    await flush()

    expect(app.pageTitle).toBe('Recovered feed')
    expect(wrapper.get('button[aria-label="Follow Recovered feed"]').exists()).toBe(true)
  })

  test('distinguishes cancellation from a timeout', async () => {
    fetch.mockRejectedValue(new DOMException('Aborted', 'AbortError'))
    const wrapper = render('https://example.com/feed.xml')
    await flush()

    expect(wrapper.get('[role="status"]').text()).toBe('The feed check was canceled.')
    expect(wrapper.find('button.rounded-field').exists()).toBe(false)
  })

  test('does not lecture about a feed already followed', async () => {
    const wrapper = render()

    await flush()
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).not.toContain('No feed answered')
  })

  test('still says so after a reload, from the recorded failure', async () => {
    await commands.fetchFeed(identity, queries.feedForIdentity(identity, 'f1')).catch(() => {})

    expect(queries.fetchErrorForFeed(queries.feedForIdentity(identity, 'f1'))).toContain('403')
  })
})
