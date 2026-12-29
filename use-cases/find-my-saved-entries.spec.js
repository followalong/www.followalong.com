import { mountApp, reloadApp, describe, responses, story } from './helper.js'
import { RIVER_PAGE } from '../src/queries/index.js'

const seed = `
  0/identities/abc123/create/v2.1 {"name":"My Account"}
  1/signals/134/create/v2.1 {"data":{"title":"Home","permalink":"home","order":"0"}}
  2/feeds/543/create/v2.1 {"url":"https://foo.bar/rss.xml","data":{"title":"Feed title"}}
  3/entries/kept/create/v2.1 {"feedId":"543","data":{"guid":"1","title":"Kept entry","content":"This is the full article with more than enough text to open in the reader. This is the full article with more than enough text to open in the reader."}}
  4/entries/other/create/v2.1 {"feedId":"543","data":{"guid":"2","title":"Ordinary entry"}}
`

describe('Find my saved entries', () => {
  let app

  const save = async () => {
    await app.click('[aria-label="Save Kept entry"]')
  }

  beforeEach(async () => {
    app = await mountApp({
      fetch: responses(Array(2).fill('<feed><title>Feed title</title></feed>')),
      state: { abc123: { config: {}, data: seed } }
    })
  })

  story('is a tab of its own, and the You page does not repeat it', async () => {
    expect(app.find('[aria-label="Saved"][aria-current="page"]').exists()).toEqual(false)

    await app.click('[aria-label="Saved"]')

    expect(app.find('[aria-label="Saved"][aria-current="page"]').exists()).toEqual(true)
    expect(app.find('[aria-label="Home"][aria-current="page"]').exists()).toEqual(false)

    await app.click('[aria-label="You"]')

    expect(app.find('[aria-label="Saved entries"]').exists()).toEqual(false)
  })

  story('shows what was saved and nothing else', async () => {
    await save()
    await app.click('[aria-label="Saved"]')

    const titles = app.findAll('[aria-label="Entry title"]').map((el) => el.text())

    expect(titles).toEqual(['Kept entry'])
  })

  story('saves from the reader and shows Saved when reopened after reload', async () => {
    await app.click('[aria-label="Read Kept entry"]')
    expect(app.get('[role="dialog"]').attributes('aria-label')).toBe('Kept entry')
    expect(app.get('[data-reader-save]').text()).toBe('Save')
    await app.click('[data-reader-save]')
    expect(app.get('[data-reader-save]').text()).toBe('Saved')
    await app.click('[data-sheet-close]')

    app = await reloadApp(app, { path: '/signals/saved' })
    await app.click('[aria-label="Read Kept entry"]')
    expect(app.get('[data-reader-save]').attributes('aria-pressed')).toBe('true')
    await app.click('[data-reader-save]')
    expect(app.text()).toContain('Nothing saved')
  })

  story('opens a saved article after unfollowing its source and reloading', async () => {
    await save()
    await app.vm.$router.push('/https://foo.bar/rss.xml')
    await app.wait()
    await app.click('[aria-label="Feed menu"]')
    await app.click('[aria-label="Unfollow Feed title"]')

    app = await reloadApp(app, { path: '/signals/saved' })
    const { queries, identity } = app.vm

    expect(queries.feedForIdentity(identity, '543')).toBeUndefined()
    expect(queries.entryForIdentity(identity, 'other')).toBeUndefined()
    expect(app.findAll('[aria-label="Entry title"]').map((el) => el.text())).toEqual(['Kept entry'])
    await app.click('[aria-label="Read Kept entry"]')
    expect(app.get('[role="dialog"]').text()).toContain('This is the full article with more than enough text to open in the reader.')
    expect(app.get('[data-reader-save]').attributes('aria-pressed')).toBe('true')
  })

  story('says so when nothing is saved rather than showing everything', async () => {
    await app.vm.$router.push('/signals/saved')
    await app.wait()

    expect(app.findAll('[aria-label="Entry title"]')).toHaveLength(0)
    expect(app.text()).toContain('Nothing saved')
    expect(app.find('#saved-title-filter').exists()).toBe(false)
  })
})

describe('Filter saved entries', () => {
  story('finds older saved titles, keeps the filter after reading, and clears in save order', async () => {
    const extra = Array.from({ length: RIVER_PAGE }, (_, index) => {
      const seq = 10 + index * 2
      return `${seq}/entries/extra${index}/create/v2.1 {"feedId":"543","data":{"guid":"extra${index}","title":"Extra ${index}"}}
        ${seq + 1}/entries/extra${index}/save/v2.1 {"at":${seq + 1}}`
    }).join('\n')
    const app = await mountApp({
      path: '/signals/saved',
      state: {
        abc123: {
          config: {},
          data: `${seed}
            5/entries/kept/save/v2.1 {"at":5}
            6/entries/kept/read/v2.1 {"at":6}
            ${extra}`
        }
      }
    })
    const titles = () => app.findAll('[aria-label="Entry title"]').map((el) => el.text())
    const firstPage = titles()
    expect(firstPage).toHaveLength(RIVER_PAGE)
    expect(firstPage).not.toContain('Kept entry')

    const filter = app.get('#saved-title-filter')
    const decisions = () => app.vm.queries.savedEntriesForIdentity(app.vm.identity)
      .map(({ id, savedAt, readAt }) => [id, savedAt, readAt])
    const before = decisions()

    await filter.setValue('  ePT  ')
    expect(titles()).toEqual(['Kept entry'])
    expect(decisions()).toEqual(before)

    await app.click('[aria-label="Read Kept entry"]')
    expect(app.get('[role="dialog"]').attributes('aria-label')).toBe('Kept entry')
    await app.click('[data-sheet-close]')
    expect(filter.element.value).toBe('  ePT  ')
    expect(titles()).toEqual(['Kept entry'])

    await filter.setValue('Ordinary')
    expect(titles()).toEqual([])
    expect(app.text()).toContain('No saved articles match.')
    await app.click('[aria-label="Clear title filter"]')
    expect(filter.element.value).toBe('')
    const restored = [...firstPage, 'Kept entry']
    expect(titles()).toEqual(restored)
    await filter.setValue('   ')
    expect(titles().slice(0, RIVER_PAGE)).toEqual(firstPage)
    expect(decisions()).toEqual(before)
  })

  story('finds saved titles from Stories only and unfollowed feeds', async () => {
    const app = await mountApp({
      path: '/signals/saved',
      state: {
        abc123: {
          config: {},
          data: `${seed}
            5/feeds/543/storiesOnly/v2.1 {"at":5}
            6/entries/kept/save/v2.1 {"at":6}
            7/feeds/gone/create/v2.1 {"url":"https://gone.example/rss","data":{"title":"Gone feed"}}
            8/entries/gone/create/v2.1 {"feedId":"gone","data":{"guid":"gone","title":"Another kept article"}}
            9/entries/gone/save/v2.1 {"at":9}
            10/feeds/gone/delete/v2.1`
        }
      }
    })

    await app.get('#saved-title-filter').setValue('kept')
    expect(app.findAll('[aria-label="Entry title"]').map((el) => el.text()))
      .toEqual(['Another kept article', 'Kept entry'])
  })
})
