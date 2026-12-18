import { mountApp, describe, story, event, vi } from './helper.js'

const MANIFEST = {
  id: 'key-sentences-en',
  title: 'Key Sentences (English)',
  description: 'Shows the sentences that say the most.',
  preview: 'Two key sentences per entry',
  labels: ['<b>English</b>'],
  engine: 'summarize',
  options: { sentences: 1, lead: 0, stopWords: ['the'] }
}

const TYPE = 'manifest:key-sentences-en'
const SUMMARY = 'Version 2.0 of the kitten tracker maps a kitten.'

const ENTRY = JSON.stringify({
  feedId: '543',
  data: {
    guid: 'e1',
    title: 'Kittens',
    description: `<p>Parking costs extra money.</p><p>${SUMMARY}</p><p>Every kitten tracker maps streets.</p><p>Version two arrived today.</p>`
  }
})

const registry = (...addons) => vi.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve(JSON.stringify({ version: 1, addons })) }))
const offline = () => Promise.reject(new TypeError('Failed to fetch'))

const log = (...lines) => ({
  abc123: {
    config: {},
    data: [
      '0/identities/abc123/create/v2.1',
      '1/feeds/543/create/v2.1 {"url":"https://foo.bar/rss.xml","data":{"title":"Feed title"}}',
      `2/entries/e1/create/v2.1 ${ENTRY}`,
      ...lines
    ].join('\n')
  }
})

const openAddons = async (app) => {
  await app.click('[aria-label="You"]')
  await app.click('[aria-label="Add-ons"]')
  await app.click('[aria-label="Show all add-ons"]')
}

const summaryOnCard = async (app) => {
  await app.vm.$router.push('/https://foo.bar/rss.xml')
  await app.wait()

  return app.find('[data-summary]').text()
}

describe('Install an add-on from the registry', () => {
  let app
  let registryFetch

  beforeEach(() => {
    localStorage.clear()
    registryFetch = registry(MANIFEST)
  })

  describe('Looking for one', () => {
    beforeEach(async () => {
      app = await mountApp({ registryFetch, state: log() })
    })

    story('asks the registry nothing until the add-ons are opened', async () => {
      expect(registryFetch).not.toHaveBeenCalled()
      await openAddons(app)
      expect(registryFetch).toHaveBeenCalledTimes(1)
    })

    story('lists it after the built-in ones', async () => {
      await openAddons(app)

      const titles = app.findAll('h2').map((h2) => h2.text())

      expect(titles).toContain('FollowAlong Proxy (Free)')
      expect(titles[titles.length - 1]).toEqual(MANIFEST.title)
    })

    story('filters by what it does and where it came from', async () => {
      await openAddons(app)

      await app.click('[aria-label="Show registry add-ons"]')
      expect(app.findAll('h2').map((h2) => h2.text())).toEqual([MANIFEST.title])

      await app.click('[aria-label="Show summary add-ons"]')
      expect(app.findAll('h2').map((h2) => h2.text())).toEqual(['Entry Summarizer (Free)', MANIFEST.title])

      await app.click('[aria-label="Show rss add-ons"]')
      expect(app.text()).not.toContain(MANIFEST.title)

      await app.click('[aria-label="Show installed add-ons"]')
      expect(app.text()).not.toContain(MANIFEST.title)
    })

    story('draws a label from the registry as text', async () => {
      await openAddons(app)

      expect(app.text()).toContain('<b>English</b>')
      expect(app.find('b').exists()).toEqual(false)
    })
  })

  describe('Installing it', () => {
    beforeEach(async () => {
      app = await mountApp({ registryFetch, state: log() })
      await openAddons(app)
      await app.click(`[aria-label="Configure ${TYPE}"]`)
      await app.submit(`[aria-label="Save ${TYPE}"]`)
    })

    story('lists it as installed', async () => {
      await app.click('[aria-label="Show installed add-ons"]')

      expect(app.findAll('h2').map((h2) => h2.text())).toContain(MANIFEST.title)
    })

    story('summarizes an entry on its card', async () => {
      expect(await summaryOnCard(app)).toEqual(`${SUMMARY} SUMMARY`)
    })

    story('still does after a restart with no network', async () => {
      app = await mountApp({ registryFetch: offline, store: app.vm.state })

      expect(await summaryOnCard(app)).toContain('SUMMARY')
    })

    event('addons.configure', { data: { type: TYPE, data: {} } }, () => ({ app }))
  })

  describe('Starting with it installed and nothing cached', () => {
    const INSTALLED = `3/addons/777/configure/v2.1 {"type":"${TYPE}","data":{}}`

    story('fetches the registry without being asked', async () => {
      app = await mountApp({ registryFetch, state: log(INSTALLED) })

      expect(await summaryOnCard(app)).toContain('SUMMARY')
    })

    story('redraws a card that was already there', async () => {
      let answer
      const slow = () => new Promise((resolve) => { answer = resolve })

      app = await mountApp({ registryFetch: slow, state: log(INSTALLED) })
      expect(await summaryOnCard(app)).not.toContain('SUMMARY')

      answer(await registry(MANIFEST)())
      await app.wait()
      expect(app.find('[data-summary]').text()).toContain('SUMMARY')
    })

    story('leaves the feed proxy in charge of feeds', async () => {
      app = await mountApp({
        registryFetch: offline,
        state: log(INSTALLED, '4/addons/888/configure/v2.1 {"type":"CORSAnywhere","data":{"url":"https://proxy.bar/"}}')
      })

      expect(app.vm.queries.addonAdapterForActionForIdentity(app.vm.identity, 'rss').type).toEqual('CORSAnywhere')
    })

    story('can uninstall it after the registry drops it', async () => {
      app = await mountApp({ registryFetch: registry(), state: log(INSTALLED) })

      await openAddons(app)
      await app.click(`[aria-label="Configure ${TYPE}"]`)
      await app.click(`[aria-label="Uninstall ${TYPE}"]`)
      await app.click('[aria-label="Confirm uninstall"]')

      expect(app.vm.queries.addonsForIdentity(app.vm.identity)).toHaveLength(0)
      expect(app.find(`[aria-label="Configure ${TYPE}"]`).exists()).toEqual(false)
    })
  })
})
