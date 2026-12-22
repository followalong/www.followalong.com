import { mount } from '@vue/test-utils'
import { describe, test, expect, beforeEach } from 'vitest'
import MultiEventStore from '../../../state/multi-event-store.js'
import runners from '../../../state/runners.js'
import Queries from '../../../queries/index.js'
import AppBadge from '../../app-badge.js'
import ScrollRead from '../../scroll-read.js'
import Commands from '../../../commands/index.js'
import Settings from './component.vue'

const OPML = `<opml version="2.0"><body>
  <outline type="rss" text="DHH" xmlUrl="https://world.hey.com/dhh/feed.atom"/>
  <outline type="rss" text="Jvns" xmlUrl="https://jvns.ca/atom.xml"/>
</body></opml>`

const choose = (wrapper, text) => {
  const input = { files: [{ text: () => Promise.resolve(text) }], value: 'C:\\fakepath\\feeds.opml' }

  return wrapper.vm.readOpmlFile({ target: input }).then(() => input)
}

describe('importing OPML in settings', () => {
  let state, queries, identity, app

  beforeEach(async () => {
    state = new MultiEventStore(`view-${Math.random()}`, 'v2.3', runners)
    await state.clear()
    identity = { id: state.createDB(null, {}) }
    queries = new Queries({ state, fetch: () => Promise.reject(new Error('offline')) })
    app = { queries, commands: new Commands({ state, queries, fetch: () => Promise.reject(new Error('offline')), scrollTo: () => {} }), appBadge: new AppBadge({ invoke: null, storage: window.localStorage }), scrollRead: new ScrollRead({ storage: window.localStorage }) }
    app.commands.keychain = { getStrategy: () => Promise.resolve(null) }
  })

  const render = () => mount(Settings, {
    props: { app, identity },
    shallow: true,
    global: { mocks: { $route: { query: {}, fullPath: '/settings' }, $router: { push: () => {}, replace: () => {} } } }
  })

  const followed = () => queries.feedsForIdentity(identity).length

  test('follows the feeds of a chosen file with no button tap', async () => {
    const wrapper = render()
    const input = await choose(wrapper, OPML)

    expect(followed()).toBe(2)
    expect(wrapper.vm.importReport).toBe('Followed 2 feeds')
    expect(input.value).toBe('')
  })

  test('shows the import error for an invalid file and follows nothing', async () => {
    const wrapper = render()

    await choose(wrapper, 'not opml')

    expect(followed()).toBe(0)
    expect(wrapper.vm.importError).not.toBe('')
  })

  test('reports the feeds as already followed when the same file is chosen twice', async () => {
    const wrapper = render()

    await choose(wrapper, OPML)
    await choose(wrapper, OPML)

    expect(followed()).toBe(2)
    expect(wrapper.vm.importReport).toBe('Followed 0 feeds, 2 already followed')
  })

  test('still follows pasted OPML on Follow these feeds', () => {
    const wrapper = render()

    wrapper.vm.opml = OPML
    wrapper.vm.importOpml()

    expect(followed()).toBe(2)
    expect(wrapper.vm.importReport).toBe('Followed 2 feeds')
  })
})
