import { mount } from '@vue/test-utils'
import { reactive, nextTick } from 'vue'
import { test, expect } from 'vitest'
import Following from './component.vue'
import Signal from '../signal/component.vue'
import MultiEventStore from '../../../state/multi-event-store.js'
import runners from '../../../state/runners.js'
import Queries from '../../../queries/index.js'
import Commands from '../../../commands/index.js'

test('shows capped unread badges and follows Home read updates', async () => {
  const state = reactive(new MultiEventStore(`following-${Math.random()}`, 'v2.3', runners))
  await state.clear()
  const identity = { id: state.createDB(null, {}) }
  const queries = new Queries({ state })
  const commands = new Commands({ state, queries })
  for (const count of [0, 3, 99, 100]) {
    commands.addFeedToIdentity(identity, `https://example.com/${count}`, { title: `Feed ${count}` },
      Array.from({ length: count }, (_, i) => ({
        guid: `${count}-${i}`, title: `Entry ${i}`, pubDate: new Date().toUTCString()
      })))
    const feed = queries.feedForIdentityByUrl(identity, `https://example.com/${count}`)
    commands.markStoryAsUnreadForIdentity(identity, queries.entriesForFeed(identity, feed))
  }
  const props = { app: { queries, commands }, identity }
  const render = () => mount(Following, {
    props,
    global: { stubs: { RouterLink: { template: '<a v-bind="$attrs"><slot /></a>' } } }
  })
  let wrapper = render()
  const row = (count) => wrapper.get(`[aria-label^="Visit Feed ${count} feed"]`)
  expect(row(0).find('[data-unread-badge]').exists()).toBe(false)
  for (const count of [3, 99, 100]) {
    expect(row(count).get('[data-unread-badge]').text()).toBe(count > 99 ? '99+' : String(count))
    expect(row(count).attributes('aria-label')).toContain(`${count} unread`)
  }
  const feed = queries.feedForIdentityByUrl(identity, 'https://example.com/3')
  commands.markEntryAsReadForIdentity(identity, queries.entriesForFeed(identity, feed)[0])
  await nextTick()
  expect(row(3).get('[data-unread-badge]').text()).toBe('2')
  Signal.methods.markAllRead.call({
    ...props,
    entries: queries.entriesForSignal(identity, queries.signalForIdentity(identity, 'home'))
  })
  await nextTick()
  expect(wrapper.findAll('[data-unread-badge]')).toHaveLength(0)
  wrapper.unmount()
  wrapper = render()
  expect(wrapper.findAll('[data-unread-badge]')).toHaveLength(0)
  wrapper.unmount()
  await state.clear()
})
