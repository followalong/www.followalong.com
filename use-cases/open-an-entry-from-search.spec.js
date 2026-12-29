import { mountApp, describe, story } from './helper.js'

describe('Open an entry from search', () => {
  const source = 'https://example.com/original'

  for (const [label, data, media] of [
    ['absent', { link: source }],
    ['empty', { content: '', link: source }],
    ['whitespace', { content: ' \n\t', link: source }],
    ['no source', {}],
    ['image only', { content: '<img src="https://example.com/photo.png" alt="Coast">', link: source }, 'img'],
    ['embedded audio', { content: '<audio controls src="https://example.com/episode.mp3"></audio>', link: source }, 'audio']
  ]) {
    story(`handles ${label} article content from search`, async () => {
      const title = 'Coastal field report'
      const app = await mountApp({
        path: '/following',
        state: {
          abc123: {
            config: {},
            data: `
              0/identities/abc123/create/v2.1
              2/feeds/feed/create/v2.1 {"url":"https://example.com/feed.xml","data":{"title":"Field Notes"}}
              3/entries/report/create/v2.1 ${JSON.stringify({ feedId: 'feed', data: { guid: 'report', title, ...data } })}
            `
          }
        }
      })
      const markedRead = () => app.vm.state.events.some((event) => event.collection === 'entries' && event.action === 'markRead')

      try {
        await app.click('[aria-label="Open search"]')
        await app.get('[aria-label="Search input"]').setValue(title)
        await app.click('[data-search-results] [data-row]')

        const reader = app.get(`[role="dialog"][aria-label="${title}"]`)
        const sourceActions = reader.findAll('[data-reader-source]')
        const explanation = 'This feed did not include article text.'
        expect(markedRead()).toBe(false)
        if (media) {
          expect(reader.get(`.prose ${media}`).exists()).toBe(true)
          expect(reader.text()).not.toContain(explanation)
        } else {
          expect(reader.get('.prose').text()).toContain(explanation)
        }

        if (data.link) {
          expect(sourceActions).toHaveLength(1)
          expect(sourceActions[0].attributes('href')).toBe(source)
          expect(sourceActions[0].attributes('target')).toBe('_blank')
          if (!media) expect(sourceActions[0].text()).toBe('Open original article')
          sourceActions[0].element.addEventListener('click', (event) => event.preventDefault(), { once: true })
          await sourceActions[0].trigger('click')
          expect(markedRead()).toBe(false)
        } else {
          expect(sourceActions).toHaveLength(0)
          expect(reader.text()).toContain('The original link is unavailable.')
        }

        await app.click('[data-sheet-close]')
        expect(app.find('[data-reader-done]').exists()).toBe(false)
        expect(markedRead()).toBe(false)
      } finally {
        app.unmount()
      }
    })
  }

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
