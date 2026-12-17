import { mountApp, describe, responses, story, vi } from './helper.js'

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
    const app = await mountApp({ attachTo: document.body })
    try {
      const opener = '[aria-label="Paste a feed link"]'

      for (const dismissal of ['cancel', 'click']) {
        app.get('[aria-label="Open search"]').element.focus()
        await app.click(opener)
        expect(document.activeElement).toBe(app.get('[aria-label="Search input"]').element)

        const target = dismissal === 'cancel' ? '[data-search-panel]' : '[aria-label="Close search"]'
        await app.get(target).trigger(dismissal)
        await app.wait()

        expect(app.find('[data-search-panel]').exists()).toBe(false)
        expect(document.activeElement).toBe(app.get(opener).element)
      }
    } finally {
      app.unmount()
    }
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
