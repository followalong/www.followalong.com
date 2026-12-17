import { mountApp, describe, story } from './helper.js'

describe('Open an entry from search', () => {
  story('reads either match in the same feed and marks only the finished entry read', async () => {
    const app = await mountApp({
      path: '/following',
      state: {
        abc123: {
          config: {},
          data: `
            0/identities/abc123/create/v2.1
            2/feeds/feed/create/v2.1 {"url":"https://example.com/feed.xml","data":{"title":"Field Notes"}}
            3/entries/tides/create/v2.1 {"feedId":"feed","data":{"guid":"tides","title":"Coastal tides","content":"The tide rises before sunrise.","link":"https://example.com/tides"}}
            4/entries/birds/create/v2.1 {"feedId":"feed","data":{"guid":"birds","title":"Coastal birds","content":"The sandpipers return in spring.","link":"https://example.com/birds"}}
          `
        }
      }
    })

    const open = async (title, id, content) => {
      await app.click('[aria-label="Open search"]')
      await app.get('[aria-label="Search input"]').setValue('Coastal')

      const results = app.findAll('[data-search-results] [data-row]')
      expect(results).toHaveLength(2)
      await results.find((row) => row.text().includes(title)).trigger('click')

      expect(app.find('[data-search-panel]').exists()).toBe(false)
      expect(app.get(`[role="dialog"][aria-label="${title}"]`).get('.prose').text()).toBe(content)
      expect(app.get('[data-reader-source]').attributes('href')).toBe(`https://example.com/${id}`)
    }

    const readIds = () => app.vm.state.events
      .filter((event) => event.collection === 'entries' && event.action === 'markRead')
      .map((event) => event.objectId)

    try {
      await open('Coastal tides', 'tides', 'The tide rises before sunrise.')
      await app.click('[data-sheet-close]')
      expect(app.find('[data-reader-done]').exists()).toBe(false)
      expect(readIds()).toEqual([])

      await open('Coastal tides', 'tides', 'The tide rises before sunrise.')
      await app.click('[data-reader-skip]')
      expect(app.find('[data-reader-done]').exists()).toBe(false)
      expect(readIds()).toEqual([])

      await open('Coastal birds', 'birds', 'The sandpipers return in spring.')
      await app.click('[data-reader-done]')
      expect(app.find('[data-reader-done]').exists()).toBe(false)
      expect(readIds()).toEqual(['birds'])
      expect(app.vm.$route.path).toBe('/following')
    } finally {
      app.unmount()
    }
  })
})
