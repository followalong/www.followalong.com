import { afterEach, expect, test, vi } from 'vitest'
import { mountApp } from '../../use-cases/helper.js'
import { DESTINATIONS } from './components/nav-tabs/destinations.js'
import Signal from './views/signal/component.vue'

afterEach(() => vi.unstubAllGlobals())

test.each(DESTINATIONS)('reselecting $label scrolls without navigating', async ({ to, label }) => {
  const app = await mountApp({ path: to })
  const route = app.vm.$route
  app.vm.scrollTo.mockClear()

  await app.click(`nav.fixed a[aria-label="${label}"]`)

  expect(app.vm.$route === route).toBe(true)
  expect(app.vm.scrollTo.mock.calls).toEqual([[{ top: 0, behavior: 'smooth' }]])
})

test('the top bar jumps back to the first Home entry without refreshing or changing selection', async () => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
  const app = await mountApp()
  const route = app.vm.$route
  const home = app.getComponent(Signal)
  const refresh = vi.spyOn(app.vm.commands, 'fetchOutdatedFeeds')
  const markRead = vi.spyOn(app.vm.commands, 'markStoryAsReadForIdentity')
  await home.setData({ selected: 2 })
  vi.stubGlobal('scrollY', 1200)
  app.vm.scrollTo.mockClear()

  await app.click('header nav a[aria-label="Home"]')

  expect(app.vm.$route === route).toBe(true)
  expect(app.vm.scrollTo.mock.calls).toEqual([[{ top: 0, behavior: 'instant' }]])
  expect(home.vm.selected).toBe(2)
  expect(refresh).not.toHaveBeenCalled()
  expect(markRead).not.toHaveBeenCalled()
})

test.each(['/signals/home', '/story-coverage'])('the Feeds tab navigates from %s without reselecting', async (path) => {
  const app = await mountApp({ path })
  // Leaving a signal already has its own scroll reset.
  vi.spyOn(app.vm.commands, 'scrollToTop').mockImplementation(() => {})
  app.vm.scrollTo.mockClear()

  await app.click('nav[aria-label="Primary"] a[aria-label="Feeds"]')

  expect(app.vm.$route.path).toBe('/following')
  expect(app.vm.scrollTo).not.toHaveBeenCalled()
})

test('a modified click on the current tab retains its default action', async () => {
  const app = await mountApp({ path: '/following' })
  app.vm.scrollTo.mockClear()
  const link = app.get('nav[aria-label="Primary"] a[aria-label="Feeds"]')
  const click = new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true })

  link.element.dispatchEvent(click)

  expect(click.defaultPrevented).toBe(false)
  expect(app.vm.scrollTo).not.toHaveBeenCalled()
})
