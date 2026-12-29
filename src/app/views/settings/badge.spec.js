import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import MultiEventStore from '../../../state/multi-event-store.js'
import runners from '../../../state/runners.js'
import Queries from '../../../queries/index.js'
import ListRow from '../../components/list-row/component.vue'
import Settings from './component.vue'

test.each([
  [false, 'Counts unread Home articles except those hidden by Mute Words. Updates while Follow Along is open.'],
  [true, 'Not allowed. Allow badges for Follow Along in iOS Settings.']
])('explains the app icon badge when permission denied is %s', async (denied, description) => {
  const state = new MultiEventStore(`badge-${Math.random()}`, 'v2.3', runners)
  await state.clear()
  const wrapper = mount(Settings, {
    shallow: true,
    props: {
      identity: { id: state.createDB(null, {}) },
      app: {
        queries: new Queries({ state }),
        commands: { keychain: { getStrategy: async () => null } },
        appBadge: { available: true, on: false, denied },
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
  wrapper.unmount()
})
