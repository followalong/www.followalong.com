import { mount } from '@vue/test-utils'
import { afterEach, expect, test, vi } from 'vitest'
import { reactive } from 'vue'
import Signal, { SHORTCUTS } from './component.vue'
import RealFeedEntry from '../../components/feed-entry/component.vue'

import PullToRefresh from 'pulltorefreshjs'
vi.mock('pulltorefreshjs', () => ({ default: { init: vi.fn(), destroyAll () {} } }))

const FeedEntry = {
  props: ['entry'],
  emits: ['read'],
  data: () => ({ saved: false, reading: false }),
  template: '<article><button data-title data-read-cue @click="reading = true; $emit(\'read\')">{{ entry.id }}</button><button :aria-label="saved ? \'Unsave\' : \'Save\'" @click="saved = !saved"></button><section v-if="reading" role="dialog" data-reader>{{ entry.id }}<button data-sheet-close @click="reading = false"></button></section></article>'
}

let wrapper

afterEach(() => {
  if (wrapper) wrapper.unmount()
  document.body.innerHTML = ''
})

function render ({
  signal = 'home',
  count = 3,
  entries = Array.from({ length: count }, (_, i) => ({ id: i + 1 })),
  filterMutedEntries = (_, entries) => entries,
  link = (e) => `https://example.com/${e.id}`,
  realReader = false
} = {}) {
  const app = {
    commands: {
      showNewEntries () {},
      scrollToTop () {},
      fetchFeedsForIdentity: vi.fn(),
      markEntryAsReadForIdentity: vi.fn(),
      markStoryAsReadForIdentity: vi.fn()
    },
    queries: {
      signalForIdentity: () => ({}),
      entriesForSignal: () => entries,
      savedEntriesForIdentity: () => entries,
      unreadEntriesForSignalLength: () => 0,
      filterNonNewEntries: (_, e) => e,
      filterMutedEntries,
      filterNewEntries: () => [],
      storyAddonForIdentity: () => null,
      hintIsShown: () => false,
      feedsForIdentity: () => [{}],
      lastUpdatedForFeed: () => null,
      signalHasCards: () => false,
      olderUnreadEntries: () => [],
      cardsForIdentityForSignal: () => [],
      linkForEntry: link
    }
  }
  if (realReader) {
    Object.assign(app.queries, {
      feedForIdentity: () => null,
      titleForEntry: (entry) => `Entry ${entry.id}`,
      videoForEntry: () => null,
      audioForEntry: () => null,
      imageForEntry: () => null,
      hasContentForEntry: () => true,
      contentForEntry: () => '<p>Article text</p>',
      excerptForEntry: () => '',
      linkify: (content) => content,
      metasForEntryForIdentity: () => [],
      readingTimeForEntry: () => null,
      dateForEntry: () => '',
      niceDateForEntry: () => 'Today',
      entryForIdentity: (_, id) => entries.find((entry) => String(entry.id) === id),
      isEntryRead: () => false,
      isEntrySaved: () => false
    })
  }
  Element.prototype.scrollIntoView = vi.fn()
  wrapper = mount(Signal, {
    attachTo: document.body,
    props: { app, identity: {} },
    global: {
      stubs: { FeedEntry: realReader ? false : FeedEntry, StoryCard: true, 'router-link': true },
      mocks: { $route: { params: { signal } }, $router: { push: vi.fn() } }
    }
  })
  return wrapper
}

async function press (key, target = window, options = {}) {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...options }))
  await wrapper.vm.$nextTick()
}

const selected = () => wrapper.findAll('[data-selected="true"] [data-title]').map((w) => w.text())
const readers = () => [...document.querySelectorAll('[data-reader]')].map((r) => r.textContent)

// Vue drops a click stamped in the same millisecond its listener attached.
async function settle () {
  await wrapper.vm.$nextTick()
  await wrapper.vm.$nextTick()
  await new Promise((resolve) => setTimeout(resolve, 20))
  await wrapper.vm.$nextTick()
}

async function clickReaderControl (selector) {
  document.querySelector(selector).click()
  await settle()
}

const sheetTitle = () => document.querySelector('[data-sheet] h2')?.textContent

test.each(['j', 'k', 'g', 'G'])('%s leaves empty Home without a selection or scroll', async (key) => {
  render({ count: 0 })

  await press(key)

  expect(wrapper.vm.selected).toBe(-1)
  expect(selected()).toEqual([])
  expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
})

test('Home navigation resumes when entries arrive and after a filter hides them', async () => {
  const entries = reactive([])
  render({ entries, filterMutedEntries: (_, entries) => entries.filter((entry) => !entry.muted) })
  entries.push({ id: 1 }, { id: 2 })
  await settle()
  await press('j')
  await press('j')
  expect(selected()).toEqual(['2'])

  entries.forEach((entry) => { entry.muted = true })
  await wrapper.vm.$nextTick()
  Element.prototype.scrollIntoView.mockClear()
  for (const key of ['j', 'k', 'g', 'G']) {
    await press(key)
    expect(wrapper.vm.selected).toBe(1)
    expect(selected()).toEqual([])
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
  }

  entries.forEach((entry) => { entry.muted = false })
  await settle()
  await press('k')
  expect(selected()).toEqual(['1'])
  await press('j')
  expect(selected()).toEqual(['2'])
  await press('g')
  expect(selected()).toEqual(['1'])
  await press('Enter')
  expect(readers()).toEqual(['1'])
})

test('Home skips the deferred scroll if the selected row disappears', async () => {
  const entries = reactive([{ id: 1 }])
  render({ entries })

  const navigation = press('j')
  entries.pop()
  await navigation

  expect(selected()).toEqual([])
  expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
})

test('Skip twice advances the Home reader and selection without marking either entry read', async () => {
  const push = vi.spyOn(history, 'pushState')
  const back = vi.spyOn(history, 'back')
  try {
    render({ realReader: true })
    await clickReaderControl('[data-read-cue]')
    expect(sheetTitle()).toBe('Entry 1')
    await clickReaderControl('[data-reader-skip]')
    expect(sheetTitle()).toBe('Entry 2')
    await clickReaderControl('[data-reader-skip]')
    expect(sheetTitle()).toBe('Entry 3')
    expect(push).toHaveBeenCalledTimes(1)
    expect(back).not.toHaveBeenCalled()
    await clickReaderControl('[data-sheet-close]')

    expect(sheetTitle()).toBeUndefined()
    expect(back).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-selected="true"] h2').text()).toBe('Entry 3')
    expect(wrapper.vm.app.commands.markEntryAsReadForIdentity).not.toHaveBeenCalled()
    expect(wrapper.vm.app.commands.markStoryAsReadForIdentity).not.toHaveBeenCalled()
  } finally {
    push.mockRestore()
    back.mockRestore()
  }
})

test('Skip loads the next Home page and closes on the final entry', async () => {
  render({ count: 5, realReader: true })
  const lastLoaded = wrapper.findAll('[data-read-cue]').at(-1)
  const lastId = wrapper.vm.shownItems.at(-1)[0].id
  await lastLoaded.trigger('click')
  await settle()

  expect(lastId).toBe(4)
  await clickReaderControl('[data-reader-skip]')
  expect(sheetTitle()).toBe(`Entry ${lastId + 1}`)
  await clickReaderControl('[data-reader-skip]')
  expect(sheetTitle()).toBeUndefined()
  expect(wrapper.get('[data-selected="true"] h2').text()).toBe('Entry 5')
})

test('j and k keep focus in the active article dialog', async () => {
  render({ realReader: true })
  await clickReaderControl('[data-read-cue]')
  expect(sheetTitle()).toBe('Entry 1')

  for (const [key, title] of [['j', 'Entry 2'], ['k', 'Entry 1']]) {
    await press(key, document.activeElement)
    await settle()

    const dialogs = document.querySelectorAll('dialog[open]')
    expect(dialogs).toHaveLength(1)
    expect(dialogs[0].getAttribute('aria-label')).toBe(title)
    expect(document.activeElement).toBe(dialogs[0].querySelector('[data-sheet-close]'))
  }

  await clickReaderControl('[data-sheet-close]')
  expect(document.activeElement).toBe(wrapper.get('[data-selected="true"] [data-read-cue]').element)
})

test('Skip closes a feed preview reader', async () => {
  render({ realReader: true })
  const app = wrapper.vm.app
  wrapper.unmount()
  wrapper = mount(RealFeedEntry, {
    attachTo: document.body,
    props: { app, identity: {}, entry: { id: 1 }, savable: false },
    global: { stubs: { 'router-link': true } }
  })
  await clickReaderControl('[data-read-cue]')
  expect(sheetTitle()).toBe('Entry 1')
  await clickReaderControl('[data-reader-skip]')
  expect(sheetTitle()).toBeUndefined()
})

test('j and k inside the reader open the next and previous entry, and Esc lands on the last one read', async () => {
  render()
  await press('j')
  await press('o')
  await settle()
  expect(readers()).toEqual(['1'])

  await press('j')
  await settle()
  expect(readers()).toEqual(['2'])
  expect(selected()).toEqual(['2'])

  await press('k')
  await settle()
  expect(readers()).toEqual(['1'])
  expect(selected()).toEqual(['1'])

  document.querySelector('[data-reader] [data-sheet-close]').click()
  await settle()
  expect(readers()).toEqual([])
  expect(selected()).toEqual(['1'])
})

test('j in the reader loads more past the end, and stays put on the very last entry', async () => {
  render({ count: 30 })
  const limit = wrapper.vm.limit
  for (let i = 0; i < limit; i++) await press('j')
  await press('o')
  await settle()

  await press('j')
  await settle()
  expect(wrapper.vm.limit).toBeGreaterThan(limit)
  expect(readers()).toEqual([`${limit + 1}`])

  for (let i = limit + 1; i < 30; i++) { await press('j'); await settle() }
  expect(readers()).toEqual(['30'])
  await press('j')
  await settle()
  expect(readers()).toEqual(['30'])
})

test('j in an input or with another dialog open does not move the reader', async () => {
  render()
  await press('j')
  await press('o')
  await settle()
  const input = document.body.appendChild(document.createElement('input'))
  await press('j', input)
  const dialog = document.body.appendChild(document.createElement('dialog'))
  dialog.setAttribute('open', '')
  await press('j')
  await settle()
  expect(readers()).toEqual(['1'])
  expect(selected()).toEqual(['1'])
})

test('s inside the reader saves and unsaves the entry, and the reader stays open', async () => {
  render()
  await press('j')
  await press('o')
  await settle()
  const star = () => document.querySelector('[data-selected="true"] [aria-label$="ave"]').getAttribute('aria-label')

  await press('s')
  expect(star()).toBe('Unsave')
  expect(readers()).toEqual(['1'])

  await press('s')
  expect(star()).toBe('Save')
  expect(readers()).toEqual(['1'])

  const dialog = document.body.appendChild(document.createElement('dialog'))
  dialog.setAttribute('open', '')
  await press('s')
  expect(star()).toBe('Save')
})

test('the ? sheet says s also works in the reader', async () => {
  render()
  await press('?')
  expect(document.body.textContent).toContain('Save entry (also in the reader)')
})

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

test('g selects the first entry, but not when typed in the search input', async () => {
  render({ count: 6 })
  for (let i = 0; i < 6; i++) await press('j')
  expect(selected()).toEqual(['6'])

  const input = document.body.appendChild(document.createElement('input'))
  input.type = 'search'
  await press('g', input)
  expect(selected()).toEqual(['6'])

  Element.prototype.scrollIntoView.mockClear()
  await press('g')
  expect(selected()).toEqual(['1'])
  expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
})

test('held j and k keep moving the selection', async () => {
  render()
  await press('j')
  await press('j', window, { repeat: true })
  expect(selected()).toEqual(['2'])
  await press('j', window, { repeat: true })
  expect(selected()).toEqual(['3'])

  await press('k')
  expect(selected()).toEqual(['2'])
  await press('k', window, { repeat: true })
  expect(selected()).toEqual(['1'])
})

test('G selects the last loaded entry, but not when typed in an input', async () => {
  render({ count: 3 })
  const input = document.body.appendChild(document.createElement('input'))
  await press('G', input)
  expect(selected()).toEqual([])

  Element.prototype.scrollIntoView.mockClear()
  await press('G')
  expect(selected()).toEqual(['3'])
  expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })

  await press('g')
  expect(selected()).toEqual(['1'])
})

test('o and Enter open the selected entry the way a click does', async () => {
  render()
  const click = vi.fn()
  wrapper.element.addEventListener('click', click)

  await press('o')
  await settle()
  expect(click).not.toHaveBeenCalled()

  await press('j')
  await press('o')
  await settle()
  document.querySelector('[data-reader] [data-sheet-close]').click()
  await wrapper.vm.$nextTick()
  await press('Enter')
  expect(click).toHaveBeenCalledTimes(3)
  expect(click.mock.calls[0][0].target.textContent).toBe('1')

  const focused = document.body.appendChild(document.createElement('button'))
  await press('Enter', focused)
  expect(click).toHaveBeenCalledTimes(3)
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

test('s toggles the selected entry once per press and does nothing in an input', async () => {
  render()
  const saved = () => wrapper.findAll('[aria-label="Unsave"]').length

  await press('s')
  expect(saved()).toBe(0)

  await press('j')
  const saveButton = wrapper.get('[data-selected="true"] [aria-label="Save"]').element
  const click = vi.spyOn(saveButton, 'click')
  await press('s')
  expect(saved()).toBe(1)
  expect(wrapper.find('[data-selected="true"] [aria-label="Unsave"]').exists()).toBe(true)

  for (let i = 0; i < 3; i++) {
    await press('s', window, { repeat: true })
    expect(saved()).toBe(1)
  }
  expect(click).toHaveBeenCalledTimes(1)

  await press('s')
  expect(saved()).toBe(0)
  await press('s', window, { repeat: true })
  expect(saved()).toBe(0)
  expect(click).toHaveBeenCalledTimes(2)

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

test('m toggles the selected entry once per press and does nothing in an input', async () => {
  render()
  const app = wrapper.props('app')
  const read = new Set()
  app.queries.unreadEntries = (entries) => entries.filter((e) => !read.has(e.id))
  app.commands.markStoryAsReadForIdentity = vi.fn((_, entries) => entries.forEach((e) => read.add(e.id)))
  app.commands.markStoryAsUnreadForIdentity = vi.fn((_, entries) => entries.forEach((e) => read.delete(e.id)))
  const unread = () => app.queries.unreadEntries(wrapper.vm.entries).length

  await press('m')
  expect(unread()).toBe(3)

  await press('j')
  await press('m')
  expect(unread()).toBe(2)
  expect(read.has(1)).toBe(true)
  expect(selected()).toEqual(['1'])

  for (let i = 0; i < 3; i++) {
    await press('m', window, { repeat: true })
    expect(read.has(1)).toBe(true)
  }
  expect(app.commands.markStoryAsReadForIdentity).toHaveBeenCalledTimes(1)
  expect(app.commands.markStoryAsUnreadForIdentity).not.toHaveBeenCalled()

  await press('m')
  expect(unread()).toBe(3)
  await press('m', window, { repeat: true })
  expect(unread()).toBe(3)
  expect(app.commands.markStoryAsReadForIdentity).toHaveBeenCalledTimes(1)
  expect(app.commands.markStoryAsUnreadForIdentity).toHaveBeenCalledTimes(1)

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
  expect([...sheet().querySelectorAll('kbd')].map((k) => k.textContent)).toEqual(SHORTCUTS.flatMap(([keys]) => keys))

  sheet().dispatchEvent(new Event('cancel', { cancelable: true }))
  await wrapper.vm.$nextTick()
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

test('Shift+A requires Shift and unread entries, ignores inputs, and offers Undo', async () => {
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

  await press('A', window, { shiftKey: false })
  expect(unread).toBe(3)
  expect(app.commands.markEntriesAsReadForIdentity).not.toHaveBeenCalled()
  expect(undo()).toBe(false)

  await press('A', window, { shiftKey: true })
  expect(app.commands.markEntriesAsReadForIdentity).toHaveBeenCalledWith(wrapper.props('identity'), wrapper.vm.entries)
  expect(undo()).toBe(true)

  await press('A', window, { shiftKey: true })
  expect(app.commands.markEntriesAsReadForIdentity).toHaveBeenCalledTimes(1)
  expect(undo()).toBe(true)
})

test('h opens Recently read, but not in an input, with Cmd, or off Home', async () => {
  render()
  const input = document.body.appendChild(document.createElement('input'))
  input.type = 'search'
  await press('h', input)
  await press('h', window, { metaKey: true })
  expect(wrapper.vm.$router.push).not.toHaveBeenCalled()

  await press('h')
  expect(wrapper.vm.$router.push).toHaveBeenCalledWith('/recently-read')
})

// Fresh Home with an unread entry, so every key's guard can pass.
async function keyOn (key) {
  render()
  const app = wrapper.props('app')
  Object.assign(app.queries, { unreadEntriesForSignalLength: () => 1, unreadEntries: () => [], linkForEntry: () => null })
  Object.assign(app.commands, { markStoryAsUnreadForIdentity () {}, markEntriesAsReadForIdentity: () => [] })
  app.openSearch = () => {}
  wrapper.vm.selected = 0
  await wrapper.vm.$nextTick()
  const handled = wrapper.vm.readByKey({ key, shiftKey: key === 'A', target: document.body, preventDefault () {} }) === true
  await wrapper.vm.$nextTick()
  wrapper.unmount()
  wrapper = null
  document.body.innerHTML = ''
  return handled
}

const sheetKeys = () => SHORTCUTS.flatMap(([keys]) => keys).map((k) => k.replace('Shift+', ''))

test('Home handles exactly the keys the ? sheet lists', async () => {
  const keys = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), 'Enter', 'Escape']
  const handled = []

  for (const key of keys) if (await keyOn(key)) handled.push(key)
  expect(handled.sort()).toEqual(sheetKeys().sort())
})
