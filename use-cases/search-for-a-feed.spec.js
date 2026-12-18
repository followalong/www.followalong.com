import { mountApp, describe, responses, story, vi } from './helper.js'
import { createWebHistory } from 'vue-router'

describe('Search for a feed', () => {
  const feedTitle = 'Feed title'

  let app

  beforeEach(async () => {
    app = await mountApp({
      fetch: responses([`<feed><title>${feedTitle}</title></feed>`])
    })

    await app.click('[aria-label="Open search"]')
    await app.find('[aria-label="Search input"]').setValue('https://foo.bar/rss.xml')
    await app.submit('[aria-label="Search"]')
  })

  story('redirects to the feed page', () => {
    expect(app.find('[aria-label="Page title"]').text()).toEqual(feedTitle)
  })
})

describe('Dismiss global search', () => {
  story('returns focus to the in-page button that opened it', async () => {
    const app = await mountApp({ path: '/following', attachTo: document.body })
    try {
      const findFeed = app.findAll('[data-page-body] button').find(button => button.text() === 'Find a feed')
      expect(findFeed?.isVisible()).toBe(true)

      for (const dismissal of ['cancel', 'click']) {
        app.get('[aria-label="Open search"]').element.focus()
        await findFeed.trigger('click')
        await app.wait()
        expect(document.activeElement).toBe(app.get('[aria-label="Search input"]').element)

        const target = dismissal === 'cancel' ? '[data-search-panel]' : '[aria-label="Close search"]'
        await app.get(target).trigger(dismissal)
        await app.wait()

        expect(app.find('[data-search-panel]').exists()).toBe(false)
        expect(document.activeElement).toBe(findFeed.element)
      }
    } finally {
      app.unmount()
    }
  })
})

describe('Return to feed search', () => {
  const url = 'https://return.example/rss.xml'
  const title = 'Return to search feed'
  const input = '[aria-label="Search input"]'
  const results = '[data-search-results] a'
  let app, history

  beforeEach(() => {
    window.history.replaceState(null, '', '/')
    history = createWebHistory()
  })

  afterEach(() => {
    if (app) app.unmount()
    history.destroy()
    window.history.replaceState(null, '', '/')
  })

  const search = async (query) => {
    await app.click('[aria-label="Open search"]')
    await app.get(input).setValue(query)
    await app.click(results)
    expect(app.find(input).exists()).toBe(false)
  }

  const restored = async (query, result) => {
    await app.until(() => app.find(input).exists() && app.get(input).element.value === query)
    expect(app.get(input).element.value).toBe(query)
    expect(app.get(results).text()).toContain(result)
  }

  story('header Back restores the RSS URL search from Home', async () => {
    app = await mountApp({ history, fetch: responses([`<feed><title>${title}</title></feed>`]) })
    const home = app.vm.$route.path
    await search(url)
    expect(app.get('[aria-label="Page title"]').text()).toBe(title)
    await app.click('[data-bar-back]')
    await restored(url, url)
    expect(app.vm.$route.path).toBe(home)

    window.history.forward()
    await app.until(() => !app.find(input).exists())
    expect(app.vm.$route.params.feedUrl).toBe(url)
  })

  story('browser Back restores each named search, even when the feed is already open', async () => {
    app = await mountApp({ history, path: '/following' })
    app.vm.commands.followFeedsForIdentity(app.vm.identity, [{ url, title }])
    await app.wait()

    await search('Return to')
    await search('search feed')
    window.history.back()
    await restored('search feed', title)
    expect(app.vm.$route.params.feedUrl).toBe(url)

    window.history.back()
    await restored('Return to', title)
    expect(app.vm.$route.path).toBe('/following')
    await app.click('[aria-label="Close search"]')

    window.history.forward()
    await restored('search feed', title)
    window.history.back()
    await app.until(() => app.vm.$route.path === '/following')
    expect(app.find(input).exists()).toBe(false)
  })

  story('a direct feed link goes back to Feeds', async () => {
    app = await mountApp({ history, path: `/${url}` })
    await app.click('[data-bar-back]')
    expect(app.vm.$route.path).toBe('/following')
    expect(app.find(input).exists()).toBe(false)
  })
})

describe('Open an address from search', () => {
  const host = 'audit-alpha.example'
  const siteUrl = `https://${host}/`
  const feedUrl = `https://${host}/RSS.xml`
  const proxy = 'https://cors-anywhere.followalong.com/'
  const pages = {
    [siteUrl]: '<html><head><link rel="alternate" type="application/rss+xml" href="/RSS.xml"></head></html>',
    [feedUrl]: '<rss><channel><title>Audit feed</title><item><guid>1</guid><title>First post</title></item></channel></rss>'
  }

  let app
  let fetch

  beforeEach(async () => {
    fetch = vi.fn(async (url) => {
      const body = pages[url.slice(proxy.length)]
      return { status: body ? 200 : 400, body: body || '' }
    })
    app = await mountApp({ fetch })
    await app.click('[aria-label="Open search"]')
  })

  afterEach(() => app.unmount())

  for (const [label, open] of [
    ['Enter', (app) => app.submit('[aria-label="Search"]')],
    ['Try this address', (app) => app.click('[data-search-results] a')]
  ]) {
    for (const [input, targets] of [
      [host, [siteUrl, feedUrl]],
      [` ${host}/RSS.xml `, [feedUrl]]
    ]) {
      story(`${label} opens ${input.trim()}`, async () => {
        await app.find('[aria-label="Search input"]').setValue(input)
        await open(app)

        expect(fetch.mock.calls.map(([url]) => url)).toEqual(targets.map((url) => `${proxy}${url}`))
        expect(app.find('[aria-label="Page title"]').text()).toEqual('Audit feed')
      })
    }
  }

  for (const input of ['example.com news', 'articles/rss.xml', 'ftp://example.com/rss.xml', 'read about http']) {
    story(`Enter does not open "${input}" as an address`, async () => {
      const startingPath = app.vm.$route.fullPath
      await app.find('[aria-label="Search input"]').setValue(input)
      expect(app.text()).not.toContain('Try this address')
      await app.submit('[aria-label="Search"]')

      expect(app.find('[data-search-panel]').exists()).toBe(false)
      expect(app.vm.$route.fullPath).toEqual(startingPath)
      expect(fetch).not.toHaveBeenCalled()
    })
  }
})
