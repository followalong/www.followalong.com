import { mount } from '@vue/test-utils'
import { afterEach, expect, test, vi } from 'vitest'
import Signal from './component.vue'

import PullToRefresh from 'pulltorefreshjs'
vi.mock('pulltorefreshjs', () => ({ default: { init: vi.fn(), destroyAll () {} } }))

const FeedEntry = {
  props: ['entry'],
  emits: ['read'],
  data: () => ({ saved: false }),
  template: '<article><button data-title @click="$emit(\'read\')">{{ entry.id }}</button><button :aria-label="saved ? \'Unsave\' : \'Save\'" @click="saved = !saved"></button></article>'
}

let wrapper

afterEach(() => {
  if (wrapper) wrapper.unmount()
  document.body.innerHTML = ''
})

function render ({ signal = 'home', count = 3, link = (e) => `https://example.com/${e.id}` } = {}) {
  const entries = Array.from({ length: count }, (_, i) => ({ id: i + 1 }))
  const app = {
    commands: { showNewEntries () {}, scrollToTop () {}, fetchFeedsForIdentity: vi.fn() },
    queries: {
      signalForIdentity: () => ({}),
      entriesForSignal: () => entries,
      unreadEntriesForSignalLength: () => 0,
      filterNonNewEntries: (_, e) => e,
      filterMutedEntries: (_, e) => e,
      filterNewEntries: () => [],
      storyAddonForIdentity: () => null,
      hintIsShown: () => false,
      feedsForIdentity: () => [{}],
      signalHasCards: () => false,
      cardsForIdentityForSignal: () => [],
      linkForEntry: link
    }
  }
  Element.prototype.scrollIntoView = vi.fn()
  wrapper = mount(Signal, {
    attachTo: document.body,
    props: { app, identity: {} },
    global: {
      stubs: { FeedEntry, StoryCard: true, 'router-link': true },
      mocks: { $route: { params: { signal } } }
    }
  })
  return wrapper
}

async function press (key, target = window, options = {}) {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...options }))
  await wrapper.vm.$nextTick()
}

const selected = () => wrapper.findAll('[data-selected="true"]').map((w) => w.text())

test('j selects the next entry and k the previous, and both stop at the ends', async () => {
  render()
  expect(selected()).toEqual([])

  await press('j')
  expect(selected()).toEqual(['1'])
  expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })

  await press('k')
  expect(selected()).toEqual(['1'])

  await press('j')
  await press('j')
  await press('j')
  expect(selected()).toEqual(['3'])
})

test('o and Enter open the selected entry the way a click does', async () => {
  render()
  const click = vi.fn()
  wrapper.element.addEventListener('click', click)

  await press('o')
  expect(click).not.toHaveBeenCalled()

  await press('j')
  await press('o')
  await press('Enter')
  expect(click).toHaveBeenCalledTimes(2)
  expect(click.mock.calls[0][0].target.textContent).toBe('1')

  const focused = document.body.appendChild(document.createElement('button'))
  await press('Enter', focused)
  expect(click).toHaveBeenCalledTimes(2)
})

test('j on the last loaded entry loads more without an error', async () => {
  render({ count: 30 })
  const limit = wrapper.vm.limit
  for (let i = 0; i < limit; i++) await press('j')

  expect(selected()).toEqual([`${limit}`])
  await press('j')
  expect(wrapper.vm.limit).toBeGreaterThan(limit)
  expect(selected()).toEqual([`${limit + 1}`])
})

test('keys do nothing in an input, with a modifier, in a dialog, or off Home', async () => {
  render()
  const input = document.body.appendChild(document.createElement('input'))
  await press('j', input)
  await press('j', window, { metaKey: true })
  const dialog = document.body.appendChild(document.createElement('dialog'))
  dialog.setAttribute('open', '')
  await press('j')
  expect(selected()).toEqual([])
  wrapper.unmount()

  render({ signal: 'saved' })
  await press('j')
  expect(selected()).toEqual([])
})

test('s saves the selected entry, s again unsaves it, and s in an input does nothing', async () => {
  render()
  const saved = () => wrapper.findAll('[aria-label="Unsave"]').length

  await press('s')
  expect(saved()).toBe(0)

  await press('j')
  await press('s')
  expect(saved()).toBe(1)
  expect(wrapper.find('[data-selected="true"] [aria-label="Unsave"]').exists()).toBe(true)

  await press('s')
  expect(saved()).toBe(0)

  const input = document.body.appendChild(document.createElement('input'))
  await press('s', input)
  expect(saved()).toBe(0)
})

test('/ opens search from the nav search button, but not in an input or with Cmd', async () => {
  render()
  const opener = document.body.appendChild(document.createElement('button'))
  opener.setAttribute('data-search-opener', '')
  wrapper.vm.app.openSearch = vi.fn()

  const input = document.body.appendChild(document.createElement('input'))
  await press('/', input)
  await press('/', window, { metaKey: true })
  expect(wrapper.vm.app.openSearch).not.toHaveBeenCalled()

  const event = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })
  window.dispatchEvent(event)
  expect(wrapper.vm.app.openSearch).toHaveBeenCalledWith(opener)
  expect(event.defaultPrevented).toBe(true)
})

test('m marks the selected entry read, m again marks it unread, and m in an input does nothing', async () => {
  render()
  const app = wrapper.props('app')
  const read = new Set()
  app.queries.unreadEntries = (entries) => entries.filter((e) => !read.has(e.id))
  app.commands.markStoryAsReadForIdentity = (_, entries) => entries.forEach((e) => read.add(e.id))
  app.commands.markStoryAsUnreadForIdentity = (_, entries) => entries.forEach((e) => read.delete(e.id))
  const unread = () => app.queries.unreadEntries(wrapper.vm.entries).length

  await press('m')
  expect(unread()).toBe(3)

  await press('j')
  await press('m')
  expect(unread()).toBe(2)
  expect(read.has(1)).toBe(true)
  expect(selected()).toEqual(['1'])

  await press('m')
  expect(unread()).toBe(3)

  const input = document.body.appendChild(document.createElement('input'))
  await press('m', input)
  expect(unread()).toBe(3)
})

test('? opens the list of keys, Esc or ? closes it, and ? in an input does nothing', async () => {
  render()
  const sheet = () => document.querySelector('[role="dialog"][aria-label="Keyboard shortcuts"]')

  const input = document.body.appendChild(document.createElement('input'))
  await press('?', input)
  expect(sheet()).toBeNull()

  await press('?')
  expect([...sheet().querySelectorAll('kbd')].map((k) => k.textContent)).toEqual(['j', 'k', 'o', 'Enter', 'v', 's', 'm', 'Shift+A', '/', 'r', '?'])

  await press('Escape', document.body)
  expect(sheet()).toBeNull()

  await press('?')
  await press('?')
  expect(sheet()).toBeNull()
})

test('v opens the selected entry\'s original page in a new tab', async () => {
  render()
  const opened = {}
  const open = vi.spyOn(window, 'open').mockReturnValue(opened)

  await press('v')
  expect(open).not.toHaveBeenCalled()

  await press('j')
  await press('j')
  await press('v')
  expect(open).toHaveBeenCalledWith('https://example.com/2', '_blank')
  expect(opened.opener).toBe(null)
  open.mockRestore()
})

test('v does nothing in an input or when the entry has no link', async () => {
  render({ link: () => undefined })
  const open = vi.spyOn(window, 'open').mockReturnValue({})
  await press('j')
  await press('v')
  expect(open).not.toHaveBeenCalled()

  const input = document.createElement('input')
  document.body.appendChild(input)
  wrapper.unmount()
  render()
  await press('j')
  await press('v', input)
  expect(open).not.toHaveBeenCalled()
  open.mockRestore()
})

test('r refreshes the way pull-to-refresh does, but not in an input or with Cmd or Ctrl', async () => {
  vi.useFakeTimers()
  render()
  const fetch = wrapper.vm.app.commands.fetchFeedsForIdentity

  PullToRefresh.init.mock.lastCall[0].onRefresh()
  vi.runAllTimers()
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(fetch).toHaveBeenLastCalledWith(wrapper.vm.identity)

  const input = document.body.appendChild(document.createElement('input'))
  await press('r', input)
  await press('r', window, { metaKey: true })
  await press('r', window, { ctrlKey: true })
  vi.runAllTimers()
  expect(fetch).toHaveBeenCalledTimes(1)

  await press('r')
  vi.runAllTimers()
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(fetch).toHaveBeenLastCalledWith(wrapper.vm.identity)
  vi.useRealTimers()
})

test('opening the 20th entry selects it, keeps the list, and j goes on from it', async () => {
  render({ count: 30 })
  wrapper.vm.limit = 30
  await wrapper.vm.$nextTick()
  const ids = () => wrapper.findAll('[data-title]').map((w) => w.text())
  const order = ids()

  await wrapper.findAll('[data-title]')[19].trigger('click')
  expect(selected()).toEqual(['20'])
  expect(ids()).toEqual(order)

  await press('j')
  expect(selected()).toEqual(['21'])
})

test('Shift+A marks all read with Undo, but not as a lowercase a, in an input or with nothing unread', async () => {
  render()
  const app = wrapper.props('app')
  let unread = 3
  app.queries.unreadEntriesForSignalLength = () => unread
  app.commands.markEntriesAsReadForIdentity = vi.fn((_, entries) => { unread = 0; return entries })
  const undo = () => document.body.textContent.includes('3 marked as read')

  await press('a')
  const input = document.body.appendChild(document.createElement('input'))
  await press('A', input, { shiftKey: true })
  expect(app.commands.markEntriesAsReadForIdentity).not.toHaveBeenCalled()

  await press('A', window, { shiftKey: true })
  expect(app.commands.markEntriesAsReadForIdentity).toHaveBeenCalledWith(wrapper.props('identity'), wrapper.vm.entries)
  expect(undo()).toBe(true)

  await press('A', window, { shiftKey: true })
  expect(app.commands.markEntriesAsReadForIdentity).toHaveBeenCalledTimes(1)
  expect(undo()).toBe(true)
})
