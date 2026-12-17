import { mountApp, describe, responses, story } from './helper.js'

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
