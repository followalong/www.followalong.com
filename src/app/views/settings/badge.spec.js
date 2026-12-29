import { flushPromises, mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import AppBadge from '../../app-badge.js'
import MultiEventStore from '../../../state/multi-event-store.js'
import runners from '../../../state/runners.js'
import Queries from '../../../queries/index.js'
import ListRow from '../../components/list-row/component.vue'
import Settings from './component.vue'

test.each([
  [false, false, 'Counts unread Home articles except those hidden by Mute Words. Updates while Follow Along is open.'],
  [false, true, 'Matches Home’s Unread count, including articles hidden by Mute Words. Updates while Follow Along is open.'],
  [true, true, 'Not allowed. Allow badges for Follow Along in iOS Settings.']
])('explains the app icon badge when permission denied is %s and iPhone is %s', async (denied, iphone, description) => {
  const state = new MultiEventStore(`badge-${Math.random()}`, 'v2.3', runners)
  await state.clear()
  const browser = { setAppBadge: vi.fn(async () => {}), clearAppBadge: vi.fn(async () => {}) }
  const items = new Map()
  const storage = { getItem: key => items.get(key), setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) }
  const invoke = vi.fn(async () => true)
  const appBadge = denied ? { available: true, on: false, denied } : new AppBadge({ browser, storage, invoke: iphone ? invoke : null })
  const queries = new Queries({ state })
  vi.spyOn(queries, 'unreadHomeCountForIdentity').mockReturnValue(7)
  vi.spyOn(queries, 'unreadEntriesForSignalLength').mockReturnValue(8)
  const wrapper = mount(Settings, {
    shallow: true,
    props: {
      identity: { id: state.createDB(null, {}) },
      app: {
        queries,
        commands: { keychain: { getStrategy: async () => null } },
        appBadge,
        storekit: iphone ? {} : null,
        scrollRead: { on: true }
      }
    },
    global: {
      mocks: { $route: { query: {}, fullPath: '/settings' } },
      stubs: { PageBody: { template: '<main><slot /></main>' }, Card: { template: '<div><slot /></div>' }, RouterLink: true }
    }
  })

  await wrapper.vm.$nextTick()
  const row = wrapper.findAllComponents(ListRow).find(row => row.attributes('data-app-badge') !== undefined)
  expect(row.props('meta')).toBe(description)
  expect(row.props('wrapMeta')).toBe(true)
  if (!denied) {
    expect(row.props('title')).toBe('Show unread count on app icon')
    row.vm.$emit('click')
    await flushPromises()
    if (iphone) {
      expect(invoke.mock.calls).toEqual([['allow_badge'], ['set_badge', { count: 8 }]])
      row.vm.$emit('click')
      await flushPromises()
      expect(invoke).toHaveBeenLastCalledWith('set_badge', { count: 0 })
    } else {
      expect(browser.setAppBadge).toHaveBeenCalledWith(7)
    }
  }
  wrapper.unmount()
})
