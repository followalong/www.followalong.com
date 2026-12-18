import { mountApp, reloadApp, describe, story } from './helper.js'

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
    await app.click('[aria-label="Save kept"]')
  }

  beforeEach(async () => {
    app = await mountApp({ state: { abc123: { config: {}, data: seed } } })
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
    await app.click('[aria-label="Read kept"]')
    expect(app.get('[role="dialog"]').attributes('aria-label')).toBe('Kept entry')
    expect(app.get('[data-reader-save]').text()).toBe('Save')
    await app.click('[data-reader-save]')
    expect(app.get('[data-reader-save]').text()).toBe('Saved')
    await app.click('[data-sheet-close]')

    app = await reloadApp(app, { path: '/signals/saved' })
    await app.click('[aria-label="Read kept"]')
    expect(app.get('[data-reader-save]').attributes('aria-pressed')).toBe('true')
    await app.click('[data-reader-save]')
    expect(app.text()).toContain('Nothing saved')
  })

  story('says so when nothing is saved rather than showing everything', async () => {
    await app.vm.$router.push('/signals/saved')
    await app.wait()

    expect(app.findAll('[aria-label="Entry title"]')).toHaveLength(0)
    expect(app.text()).toContain('Nothing saved')
  })
})
