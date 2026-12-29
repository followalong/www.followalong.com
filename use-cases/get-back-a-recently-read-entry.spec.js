import { mountApp, describe, story, vi } from './helper.js'

const seed = `
  0/identities/abc123/create/v2.1
  1/signals/134/create/v2.1 {"data":{"title":"Home","permalink":"home","order":"0"}}
  2/feeds/543/create/v2.1 {"url":"https://foo.bar/rss.xml","data":{"title":"Feed title"}}
  3/entries/old/create/v2.1 {"feedId":"543","data":{"guid":"1","title":"Read long ago"}}
  4/entries/new/create/v2.1 {"feedId":"543","data":{"guid":"2","title":"Passed by mistake"}}
  5/entries/old/markRead/v2.1
`

const titles = (app) => app.findAll('[aria-label="Entry title"]').map((el) => el.text())

describe('Get back a recently read entry', () => {
  let app

  beforeEach(async () => {
    app = await mountApp({ state: { abc123: { config: {}, data: seed } } })
  })

  story('lists the last entry read first', async () => {
    await app.click('[aria-label="Mark as read Passed by mistake"]')
    await app.click('[aria-label="Recently read"]')

    expect(titles(app)).toEqual(['Passed by mistake', 'Read long ago'])
  })

  story('shows when each entry was read, newest first', async () => {
    app = await mountApp({ state: { abc123: { config: {}, data: seed.replace(/.*markRead.*/, '') } } })
    await app.click('[aria-label="Mark as read Read long ago"]')
    vi.setSystemTime(Date.now() + 5 * 60000)
    await app.click('[aria-label="Mark as read Passed by mistake"]')
    await app.click('[aria-label="Recently read"]')

    const rows = app.findAll('article').map((el) => el.text())

    expect(rows[0]).toContain('Passed by mistake')
    expect(rows[0]).toContain('Read just now')
    expect(rows[1]).toContain('Read long ago')
    expect(rows[1]).toContain('Read 5 min ago')
  })

  story('Home rows show no read time', async () => {
    expect(app.text()).not.toMatch(/Read (just now|\d+ min ago)/)
  })

  story('h on Home opens the list', async () => {
    await app.click('[aria-label="Mark as read Passed by mistake"]')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }))
    await app.wait()

    expect(titles(app)).toEqual(['Passed by mistake', 'Read long ago'])
  })

  story('Mark unread puts the entry back on Home', async () => {
    await app.click('[aria-label="Mark as read Passed by mistake"]')
    await app.click('[aria-label="Recently read"]')
    await app.click('[aria-label="Mark as unread Passed by mistake"]')

    expect(titles(app)).toEqual(['Read long ago'])

    await app.vm.$router.push('/')
    await app.wait()

    expect(app.find('[aria-label="Mark as read Passed by mistake"]').exists()).toEqual(true)
  })

  describe('older entries', () => {
    const button = 'button[data-show-older-entries]'

    const open = async (count, tie = false) => {
      const entries = Array.from({ length: count }, (_, index) => {
        const data = { guid: `batch-${index}`, title: `Batch ${index}`, content: '<p>Article text</p>' }
        const time = 1000 - (tie && index === 50 ? 49 : index)
        return `${10 + index}/entries/batch-${index}/create/v2.1 ${JSON.stringify({ feedId: '543', data })}
${time}/entries/batch-${index}/markRead/v2.1`
      }).join('\n')
      const base = seed.split('\n').slice(0, 4).join('\n')
      app = await mountApp({ state: { abc123: { config: {}, data: `${base}\n${entries}` } } })
      await app.click('[aria-label="Recently read"]')
    }

    const batchTitles = (count) => Array.from({ length: count }, (_, index) => `Batch ${index}`)

    story('has no button when exactly 50 entries are read', async () => {
      await open(50)
      expect(titles(app)).toEqual(batchTitles(50))
      expect(app.find(button).exists()).toBe(false)
    })

    story('reveals the 51st entry and keeps its actions available', async () => {
      await open(51)
      const expected = batchTitles(51)
      expect(titles(app)).toEqual(expected.slice(0, 50))
      expect(app.find(button).text()).toBe('Show older entries')
      await app.click(button)
      expect(titles(app)).toEqual(expected)
      expect(app.find(button).exists()).toBe(false)

      await app.click('[aria-label="Read Batch 50"]')
      expect(app.find('[role="dialog"]').text()).toContain('Article text')
      await app.click('[aria-label="Mark as unread Batch 50"]')
      expect(titles(app)).toEqual(expected.slice(0, 50))
      await app.vm.$router.push('/')
      await app.wait()
      expect(titles(app)).toContain('Batch 50')
    })

    story('reveals 50 at a time and preserves tied read times at a batch boundary', async () => {
      await open(102, true)
      const expected = batchTitles(102)
      expect(titles(app)).toEqual(expected.slice(0, 50))
      await app.click(button)
      expect(titles(app)).toEqual(expected.slice(0, 100))
      await app.click(button)
      expect(titles(app)).toEqual(expected)
      expect(app.find(button).exists()).toBe(false)
    })
  })

  describe('when nothing is read', () => {
    const open = async () => {
      app = await mountApp({ state: { abc123: { config: {}, data: seed.replace(/.*markRead.*/, '') } } })
      await app.vm.$router.push('/recently-read')
      await app.wait()
    }

    afterEach(() => localStorage.clear())

    story('says what shows up here and links back to Home', async () => {
      await open()

      expect(app.text()).toContain('Articles you open or scroll past on Home show up here, newest first.')
      expect(app.find('[data-empty-state] a[href="/"]').text()).toEqual('Go to Home')
    })

    story('leaves out scrolling when mark-read-on-scroll is off', async () => {
      localStorage.setItem('follow-along-scroll-read', 'off')
      await open()

      expect(app.text()).toContain('Articles you open on Home show up here, newest first.')
      expect(app.text()).not.toContain('scroll past')
    })
  })
})
