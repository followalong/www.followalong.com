/* global document, window */
import { mount } from '@vue/test-utils'
import { afterEach, expect, test } from 'vitest'
import { nextTick, reactive } from 'vue'
import MultiEventStore from '../../../state/multi-event-store.js'
import runners from '../../../state/runners.js'
import Queries from '../../../queries/index.js'
import Commands from '../../../commands/index.js'
import AppBadge from '../../app-badge.js'
import ScrollRead from '../../scroll-read.js'
import Settings from './component.vue'

let wrapper, state

afterEach(async () => {
  wrapper.unmount()
  await state.teardownDBs()
})

test.each([
  ['Save activation', (button) => button.click()],
  ['form submission', (button) => button.form.requestSubmit(button)]
])('%s records one trimmed identity update and closes the sheet', async (_, submit) => {
  state = reactive(new MultiEventStore(`rename-${Math.random()}`, 'v2.3', runners))
  const id = state.createDB(null, {})
  state.track(id, 'identities', id, 'create', { name: 'Original name' })
  const fetch = () => Promise.reject(new Error('offline'))
  const queries = new Queries({ state, fetch })
  const [identity] = queries.allIdentities()
  const commands = new Commands({ state, queries, fetch, scrollTo: () => {} })
  commands.keychain = { getStrategy: () => Promise.resolve(null) }
  const app = {
    queries,
    commands,
    appBadge: new AppBadge({ invoke: null, storage: window.localStorage }),
    scrollRead: new ScrollRead({ storage: window.localStorage })
  }
  const render = () => mount(Settings, {
    attachTo: document.body,
    props: { app, identity },
    global: {
      stubs: ['router-link'],
      mocks: { $route: { query: {}, fullPath: '/settings' } }
    }
  })
  const row = '[aria-label="Rename identity"]'
  const input = '[aria-label="Identity name"]'
  wrapper = render()
  await wrapper.get(row).trigger('click')
  const field = document.querySelector(input)
  field.value = '  Weekend reading  '
  field.dispatchEvent(new window.Event('input', { bubbles: true }))

  const save = document.querySelector('button[form="rename-identity"]')
  expect(save.type).toBe('submit')
  expect(save.form).toBe(document.getElementById('rename-identity'))
  submit(save)
  await nextTick()

  const updates = state.findAllEvents(identity.id).filter(event => event.collection === 'identities' && event.action === 'update')
  expect(updates).toHaveLength(1)
  expect(updates[0].data).toEqual({ name: 'Weekend reading' })
  expect(queries.nameForIdentity(identity)).toBe('Weekend reading')
  expect(wrapper.get(row).text()).toContain('Weekend reading')
  expect(document.querySelector(input)).toBeNull()

  wrapper.unmount()
  wrapper = render()
  expect(wrapper.get(row).text()).toContain('Weekend reading')
  await wrapper.get(row).trigger('click')
  expect(document.querySelector(input).value).toBe('Weekend reading')
})
