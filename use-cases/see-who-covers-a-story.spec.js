import { mountApp, describe, story } from './helper.js'
import FetchError from '../src/adapters/fetch-error.js'

const MANIFEST = {
  id: 'stories-en',
  title: 'Story Coverage (English)',
  description: 'Shows one story with every source that covers it.',
  preview: 'One story, every source',
  labels: ['English'],
  engine: 'stories',
  options: { hours: 48, similarity: 0.35, sharedWords: 2, stopWords: ['the', 'a', 'of', 'for'], loadedWords: ['unproven'] }
}

const TYPE = 'manifest:stories-en'
const INSTALLED = `3/addons/777/configure/v2.1 {"type":"${TYPE}","data":{}}`

const entry = (id, feedId, hour, title, more = {}) => {
  return `2/entries/${id}/create/v2.1 ${JSON.stringify({ feedId, data: { guid: id, title, link: `https://${feedId}.com/${id}`, pubDate: `2026-12-16T${hour}:00:00Z`, ...more } })}`
}

const OTHERS = ['Storm closes highway', 'Striker signs contract', 'Museum reopens wing', 'Wheat prices climb', 'Orchestra names conductor', 'Volcano erupts nearby']

const log = (...lines) => ({
  abc123: {
    config: {},
    data: [
      '0/identities/abc123/create/v2.1',
      '1/signals/s1/create/v2.1 {"data":{"title":"Home","permalink":"home","order":0}}',
      ...['alpha', 'beta', 'gamma', 'other'].map((id) => `1/feeds/${id}/create/v2.1 {"url":"https://${id}.com/rss","data":{"title":"Top stories - ${id}","language":"en"}}`),
      entry('a1', 'alpha', '10', 'Regulator approves unproven cancer test', { description: '<p>The whole alpha article.</p>' }),
      entry('b1', 'beta', '11', 'Regulator approves cancer test fraud'),
      entry('c1', 'gamma', '13', 'Regulator approves cancer test breakthrough', { description: '<p>The whole gamma article.</p>' }),
      ...OTHERS.map((title, index) => entry(`o${index}`, 'other', `0${index}`, title)),
      entry('top', 'other', '14', 'Parliament passes budget'),
      ...lines
    ].join('\n')
  }
})

describe('See who covers a story', () => {
  let app

  const registryFetch = () => Promise.resolve({ ok: true, text: () => Promise.resolve(JSON.stringify({ version: 1, addons: [MANIFEST] })) })

  const start = async ({ lines = [INSTALLED], path = '/signals/home' } = {}) => {
    app = await mountApp({ path, registryFetch, state: log(...lines) })
    await settle()
  }

  const settle = async () => {
    for (let turn = 0; turn < 4; turn++) await app.wait()
  }

  const shownTitles = () => app.findAll('article h2').map((h2) => h2.text())
  const readEntries = () => app.vm.queries.entriesForIdentity(app.vm.identity).filter((one) => one.readAt).map(({ id }) => id).sort()
  const openStory = () => app.click('[aria-label="Open story a1"]')
  const starterUrls = [
    'https://feeds.bbci.co.uk/news/world/rss.xml',
    'https://www.theguardian.com/world/rss',
    'https://www.aljazeera.com/xml/rss/all.xml'
  ]
  const followed = () => app.vm.queries.allFeedsForIdentity(app.vm.identity)
  const enabled = () => app.vm.queries.storyAddonForIdentity(app.vm.identity)
  const button = (label) => app.findAll('main button').find((candidate) => candidate.text() === label)
  const press = async (label) => {
    await button(label).trigger('click')
    await settle()
  }

  const startFresh = async (onStarterFetch = (index, url) => {
    if (index === 2) throw new FetchError(503, url)
  }) => {
    app = await mountApp({
      path: '/following',
      registryFetch,
      fetch: async (url) => {
        const index = starterUrls.findIndex((source) => String(url).endsWith(source))
        if (index < 0) throw new FetchError(503, url)
        await onStarterFetch(index, url)

        const date = new Date().toUTCString()
        const item = (title, id) => `<item><title>${title}</title><guid>${id}</guid><link>https://source${index}.test/${id}</link><pubDate>${date}</pubDate></item>`
        const articles = index === 2
          ? item(OTHERS[0], 'new-match')
          : item('Regulator approves cancer test', 'match') + item(OTHERS[index], 'other')
        return {
          status: 200,
          body: `<rss version="2.0"><channel><title>World ${index}</title><language>en</language>${articles}</channel></rss>`
        }
      }
    })
    await app.click('main a[href="/story-coverage"]')
    await settle()
  }

  beforeEach(() => {
    localStorage.clear()
  })

  story('previews sources on a new account and opens a group even when one feed fails', async () => {
    await startFresh()
    expect(app.text()).toContain('BBC News World')
    expect(app.text()).toContain('The Guardian World')
    expect(app.text()).toContain('Al Jazeera')
    expect(followed()).toHaveLength(1)
    expect(enabled()).toBeUndefined()

    await press('Enable coverage and follow 3 sources')
    expect(followed()).toHaveLength(4)
    expect(app.vm.queries.storiesOnlyFeedsForIdentity(app.vm.identity)).toHaveLength(3)
    expect(app.vm.queries.feedsForIdentity(app.vm.identity)).toHaveLength(1)
    expect(app.text()).toContain('Could not load: Al Jazeera')
    expect(localStorage.getItem('follow-along-tone')).toBeNull()

    const label = app.find('[aria-label^="Open story "]').attributes('aria-label')
    await app.click(`[aria-label="${label}"]`)
    expect(app.findAll('[data-story-source]')).toHaveLength(2)
    expect(app.vm.$route.path).toBe('/story-coverage')
  })

  story('retries only the failed starter feed and keeps existing stories visible', async () => {
    const requests = []
    let attempts = 0
    let rejectRetry
    await startFresh((index, url) => {
      requests.push(starterUrls[index])
      if (index !== 2) return

      attempts++
      if (attempts === 1) throw new FetchError(503, url)
      if (attempts === 2) {
        return new Promise((resolve, reject) => {
          rejectRetry = () => reject(new FetchError(503, url))
        })
      }
    })
    await press('Enable coverage and follow 3 sources')
    const feedIds = followed().map(({ id }) => id).sort()
    const originalTitles = shownTitles()
    expect(originalTitles).toEqual(['Regulator approves cancer test'])
    requests.length = 0

    expect(button('Retry')).toBeDefined()
    await press('Retry')
    expect(button('Retry').element.disabled).toBe(true)
    expect(app.text()).toContain('Retrying failed starter sources…')
    expect(shownTitles()).toEqual(originalTitles)
    expect(requests).toEqual([starterUrls[2]])

    rejectRetry()
    await settle()
    expect(button('Retry').element.disabled).toBe(false)
    expect(app.text()).toContain('Could not load: Al Jazeera')
    expect(shownTitles()).toEqual(originalTitles)
    expect(followed().map(({ id }) => id).sort()).toEqual(feedIds)

    await press('Retry')
    expect(requests).toEqual([starterUrls[2], starterUrls[2]])
    expect(followed().map(({ id }) => id).sort()).toEqual(feedIds)
    expect(button('Retry')).toBeUndefined()
    expect(app.text()).not.toContain('Could not load:')
    expect(shownTitles().sort()).toEqual([...originalTitles, OTHERS[0]].sort())
  })

  story('enables coverage alone, then follows only missing sources', async () => {
    await startFresh()
    app.vm.commands.followFeedsForIdentity(app.vm.identity, [{ title: 'BBC', url: starterUrls[0] }])
    await press('Enable coverage with my existing feeds')
    expect(enabled()).toBeTruthy()
    expect(followed()).toHaveLength(2)
    expect(app.text()).toContain('No matching stories yet')

    await app.vm.$router.push('/following')
    await app.click('main a[href="/story-coverage"]')
    expect(button('Enable coverage with my existing feeds')).toBeUndefined()
    await press('Follow 2 missing sources')
    expect(followed()).toHaveLength(4)
    expect(followed().filter(({ url }) => url === starterUrls[0])).toHaveLength(1)
  })

  story('keeps the preview available when the add-on cannot load', async () => {
    app = await mountApp({ path: '/story-coverage' })
    await settle()
    expect(app.text()).toContain('The Story Coverage add-on is unavailable')
    expect(app.text()).toContain('BBC News World')
    expect(button('Enable coverage and follow 3 sources')).toBeUndefined()
    expect(followed()).toHaveLength(1)
  })

  describe('With the add-on off', () => {
    beforeEach(async () => {
      localStorage.setItem('follow-along-tone', '"on"')
      localStorage.setItem('follow-along-tone-scores', '[]')
      await start({ lines: [] })
    })

    story('lists every entry and clears old model state', () => {
      expect(app.find('[data-story]').exists()).toEqual(false)
      expect(localStorage.getItem('follow-along-tone')).toBeNull()
      expect(localStorage.getItem('follow-along-tone-scores')).toBeNull()
      expect(shownTitles()).toEqual(['Parliament passes budget', 'Regulator approves cancer test breakthrough', 'Regulator approves cancer test fraud', 'Regulator approves unproven cancer test'])
    })
  })

  describe('Installing it', () => {
    beforeEach(async () => {
      await start({ lines: [] })
      await app.click('[aria-label="Dismiss intro"]')
      await app.click('a[href="/marketplace"]:not(nav a)')
      expect(app.find('[aria-label="Back"]').attributes('href')).toEqual('/signals/home')
      expect(app.find('section h2').text()).toEqual('Reading')
      await app.click('[aria-label="Show reading add-ons"]')
      await app.click(`[aria-label="Configure ${TYPE}"]`)
      expect(app.text()).toContain('needs no separate download')
      await app.submit(`[aria-label="Save ${TYPE}"]`)
      expect(app.vm.$route.path).toEqual('/add-ons')
      expect(app.find('[aria-label="Back"]').attributes('href')).toEqual('/settings')
      await app.click('section a[href="/signals/home"]')
      await settle()
    })

    story('shows the story once, with its tone, where its newest entry was', () => {
      expect(shownTitles().slice(0, 3)).toEqual(['Parliament passes budget', 'Regulator approves unproven cancer test', 'Volcano erupts nearby'])
      expect(app.find('[data-story-kicker]').text()).toEqual('3 sources, from slightly negative to slightly positive')
    })

    story('returns from a source to its story and then Home', async () => {
      await openStory()
      await app.click('[aria-label="Open gamma"]')
      expect(app.find('[aria-label="Content for c1"]').text()).toEqual('The whole gamma article.')
      await app.click('[data-reader-done]')
      expect(app.findAll('[data-story-source]')).toHaveLength(3)
      await app.click('[data-sheet] [aria-label="Close"]')
      expect(app.vm.$route.path).toEqual('/signals/home')
      expect(app.find('[data-story]').exists()).toEqual(true)
    })

    story('gives the old list back when it is uninstalled', async () => {
      await app.vm.$router.push('/add-ons')
      await settle()
      await app.click(`[aria-label="Configure ${TYPE}"]`)
      await app.click(`[aria-label="Uninstall ${TYPE}"]`)
      await app.click('[aria-label="Cancel uninstall"]')
      await app.vm.$router.push('/signals/home')
      await settle()

      expect(app.find('[data-story-kicker]').text()).toEqual('3 sources, from slightly negative to slightly positive')

      await app.vm.$router.push('/add-ons')
      await settle()
      await app.click(`[aria-label="Configure ${TYPE}"]`)
      await app.click(`[aria-label="Uninstall ${TYPE}"]`)
      await app.click('[aria-label="Confirm uninstall"]')
      await app.vm.$router.push('/signals/home')
      await settle()

      expect(app.find('[data-story]').exists()).toEqual(false)
      expect(shownTitles()).toContain('Regulator approves cancer test breakthrough')
    })
  })

  story('explains why Home has individual articles when there are no matches', async () => {
    await start({ lines: [INSTALLED, entry('b1', 'beta', '11', 'Library opens downtown'), entry('c1', 'gamma', '13', 'Team wins final')] })

    expect(app.text()).toContain('If nothing matches yet, you still see individual articles.')
    expect(shownTitles()).toContain('Parliament passes budget')
    expect(app.find('[data-story]').exists()).toEqual(false)
  })

  describe('Opening it', () => {
    beforeEach(async () => {
      await start()
      await openStory()
    })

    story('lists each source from negative to positive, with its own headline', () => {
      const rows = app.findAll('[data-story-source]')

      expect(rows.map((row) => row.find('[data-tone]').text())).toEqual(['Slightly negative', 'Neutral', 'Slightly positive'])
      expect(rows[1].text()).toContain('alpha')
      expect(rows[1].text()).toContain('Regulator approves unproven cancer test')
      expect(app.text()).toContain('Tone is a guess')
      expect(rows[1].find('[aria-label="Open alpha"]').classes()).not.toContain('bg-primary')
    })

    story('marks a loaded word', () => {
      expect(app.findAll('mark').map((mark) => mark.text())).toEqual(['unproven'])
      expect(app.find('[data-marks-note]').exists()).toEqual(true)
    })

    story('opens a source in the reader, then comes back to the story', async () => {
      await app.click('[aria-label="Open gamma"]')
      expect(app.find('[aria-label="Content for c1"]').text()).toEqual('The whole gamma article.')
      expect(app.findAll('[data-sheet]')).toHaveLength(1)

      await app.click('[data-reader-done]')
      expect(readEntries()).toEqual(['c1'])
      expect(app.findAll('[data-story-source]')).toHaveLength(3)
    })

    story('links to a source that has no text', () => {
      expect(app.find('[aria-label="Open beta"]').attributes('href')).toEqual('https://beta.com/b1')
    })

    story('saves one of its entries', async () => {
      await app.click('[data-story-source] [aria-label="Save a1"]')

      expect(app.vm.queries.savedEntriesForIdentity(app.vm.identity).map(({ id }) => id)).toEqual(['a1'])
    })

    story('marks every source as read when it is done', async () => {
      await app.click('[data-story-done]')
      await settle()

      expect(readEntries()).toEqual(['a1', 'b1', 'c1'])
      expect(shownTitles()).not.toContain('Regulator approves cancer test breakthrough')
    })
  })

  story('marks the whole story as read and unread from its card', async () => {
    // Read entries sort last, so the rest are read for it to stay on the page.
    const others = ['top', ...OTHERS.map((_, index) => `o${index}`)]

    await start({ lines: [INSTALLED, ...others.map((id) => `4/entries/${id}/markRead/v2.1`)] })
    await app.click('[aria-label="Mark as read story a1"]')
    expect(readEntries()).toEqual(expect.arrayContaining(['a1', 'b1', 'c1']))

    await settle()
    await app.click('[aria-label="Mark as unread story a1"]')
    expect(readEntries()).toEqual(others.sort())
  })

  story('ignores old model scores and shows tone immediately', async () => {
    localStorage.setItem('follow-along-tone-scores', JSON.stringify([['Regulator approves cancer test fraud', 0.9]]))
    await start()
    await openStory()

    expect(app.findAll('[data-tone]').map((label) => label.text())).toEqual(['Slightly negative', 'Neutral', 'Slightly positive'])
    expect(app.find('[data-allow-tone]').exists()).toEqual(false)
  })

  story('counts a source that posts twice once', async () => {
    await start({ lines: [INSTALLED, entry('b2', 'beta', '12', 'Regulator approves cancer test fraud')] })

    expect(app.find('[data-story-kicker]').text()).toContain('3 sources')
    await openStory()
    expect(app.findAll('[data-story-source]')).toHaveLength(4)
  })

  story('leaves a feed page as it was', async () => {
    await start({ path: '/https://alpha.com/rss' })

    expect(app.find('[data-story]').exists()).toEqual(false)
    expect(shownTitles()).toEqual(['Regulator approves unproven cancer test'])
  })
})
