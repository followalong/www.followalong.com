import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Signal from './component.vue'

vi.mock('pulltorefreshjs', () => ({ default: { init () {}, destroyAll () {} } }))

let wrapper
let observer

beforeEach(() => {
  window.scrollY = 0
  window.innerHeight = 800
  vi.stubGlobal('IntersectionObserver', class {
    constructor (callback) {
      this.callback = callback
      this.targets = []
      observer = this
    }

    observe (el) { if (!this.targets.includes(el)) this.targets.push(el) }
    disconnect () { this.targets = [] }
  })
})

afterEach(() => {
  if (wrapper) wrapper.unmount()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

function render ({ scrollRead = { on: true } } = {}) {
  const entries = Array.from({ length: 4 }, (_, i) => ({ id: i + 1 }))
  const read = new Set()
  const app = {
    scrollRead,
    commands: {
      showNewEntries () {},
      scrollToTop () {},
      markStoryAsReadForIdentity: (_, items) => items.forEach((e) => read.add(e.id)),
      markStoryAsUnreadForIdentity: (_, items) => items.forEach((e) => read.delete(e.id))
    },
    queries: {
      signalForIdentity: () => ({}),
      entriesForSignal: () => entries,
      unreadEntriesForSignalLength: () => 0,
      unreadEntries: (items) => items.filter((e) => !read.has(e.id)),
      filterNonNewEntries: (_, e) => e,
      filterMutedEntries: (_, e) => e,
      filterNewEntries: () => [],
      storyAddonForIdentity: () => null,
      hintIsShown: () => false,
      feedsForIdentity: () => [{}],
      signalHasCards: () => false,
      olderUnreadEntries: () => [],
      cardsForIdentityForSignal: () => []
    }
  }
  wrapper = mount(Signal, {
    attachTo: document.body,
    props: { app, identity: {} },
    global: {
      stubs: { FeedEntry: { props: ['entry'], template: '<article>{{ entry.id }}</article>' }, StoryCard: true, 'router-link': true },
      mocks: { $route: { params: { signal: 'home' } } }
    }
  })
  return read
}

// top: the card's top edge; the list's top edge is 0.
function report (index, top, height = 100) {
  observer.callback([{
    target: observer.targets[index],
    isIntersecting: top + height > 0 && top < 800,
    boundingClientRect: { top, bottom: top + height },
    rootBounds: { top: 0, bottom: 800 }
  }])
}

function scrollTo (y) {
  window.scrollY = y
  window.dispatchEvent(new Event('scroll'))
}

test('a card scrolled fully past the top becomes read; a partly visible one stays unread', () => {
  const read = render()
  report(0, 0)
  report(1, 100)

  scrollTo(150)
  report(0, -150)
  report(1, -50)

  expect([...read]).toEqual([1])
})

test('a card already above the top on load stays unread', () => {
  const read = render()
  report(0, -500)

  expect([...read]).toEqual([])
})

test('scrolling back up past cards leaves them unread', () => {
  const read = render()
  scrollTo(900)
  report(0, 700)

  scrollTo(750)
  report(0, 850)
  scrollTo(0)

  expect([...read]).toEqual([])
})

test('a visible card moved above the top by a layout shift on load stays unread', () => {
  const read = render()
  report(0, 0)
  report(0, -100)

  expect([...read]).toEqual([])
})

test('a layout shift followed by a small scroll does not mark a card read', () => {
  const read = render()
  report(0, 0)
  scrollTo(10)
  report(0, -110)

  expect([...read]).toEqual([])
})

test('a jump of more than one screen marks nothing', () => {
  const read = render()
  report(0, 0)

  scrollTo(5000)
  report(0, -5000)

  expect([...read]).toEqual([])
})

test('m makes a card read by scrolling unread again', async () => {
  const read = render()
  report(0, 0)
  scrollTo(150)
  report(0, -150)
  expect([...read]).toEqual([1])

  Element.prototype.scrollIntoView = vi.fn()
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j' }))
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }))

  expect([...read]).toEqual([])
})

test('with mark-read-on-scroll off, a card scrolled past the top stays unread', () => {
  const read = render({ scrollRead: { on: false } })
  report(0, 0)

  scrollTo(150)
  report(0, -150)

  expect([...read]).toEqual([])
})
