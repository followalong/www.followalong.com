import { flushPromises, mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import AppBadge from '../../app-badge.js'
import MultiEventStore from '../../../state/multi-event-store.js'
import runners from '../../../state/runners.js'
import Queries from '../../../queries/index.js'
import ListRow from '../../components/list-row/component.vue'
import Settings from './component.vue'

test.each([
  [false, 'Counts unread Home articles except those hidden by Mute Words. Updates while Follow Along is open.', true],
  [true, 'Not allowed. Allow badges for Follow Along in iOS Settings.', false]
])('explains the app icon badge when permission denied is %s', async (denied, description, web) => {
  const state = new MultiEventStore(`badge-${Math.random()}`, 'v2.3', runners)
  await state.clear()
  const browser = { setAppBadge: vi.fn(async () => {}), clearAppBadge: vi.fn(async () => {}) }
  const storage = { getItem: vi.fn(), setItem: vi.fn((key, value) => storage.getItem.mockReturnValue(value)) }
  const appBadge = web ? new AppBadge({ browser, storage }) : { available: true, on: false, denied }
  const queries = new Queries({ state })
  vi.spyOn(queries, 'unreadHomeCountForIdentity').mockReturnValue(7)
  const wrapper = mount(Settings, {
    shallow: true,
    props: {
      identity: { id: state.createDB(null, {}) },
      app: {
        queries,
        commands: { keychain: { getStrategy: async () => null } },
        appBadge,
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
  if (web) {
    expect(row.props('title')).toBe('Show unread count on app icon')
    row.vm.$emit('click')
    await flushPromises()
    expect(browser.setAppBadge).toHaveBeenCalledWith(7)
  }
  wrapper.unmount()
})
