import { mountApp, describe, story, vi } from './helper.js'

const IDENTITY = '0/identities/abc123/create/v2.1 {"name":"My Account"}'
const FEED = '1/feeds/f1/create/v2.1 {"url":"https://example.com/feed.xml","data":{"title":"Tom & Jerry","link":"https://example.com/"}}'

describe('Export feeds as OPML', () => {
  let app
  let saveFile

  const mount = async (data) => {
    saveFile = vi.fn(() => Promise.resolve(true))
    app = await mountApp({ saveFile, state: { abc123: { config: {}, data } } })
    await app.click('[aria-label="You"]')
  }

  story('saves my feeds as an OPML file another reader can import', async () => {
    await mount(`${IDENTITY}\n${FEED}`)
    await app.click('[aria-label="Export feeds"]')
    await app.until(() => saveFile.mock.calls.length)

    const [name, text] = saveFile.mock.calls[0]

    expect(name).toBe('followalong-feeds.opml')
    expect(text).toContain('xmlUrl="https://example.com/feed.xml"')
    expect(text).toContain('title="Tom &amp; Jerry"')
    expect(text).toContain('htmlUrl="https://example.com/"')
  })

  story('says there is nothing to export with no feeds', async () => {
    await mount(IDENTITY)

    expect(app.text()).toContain('No feeds to export yet')
    await app.click('[aria-label="Export feeds"]')
    expect(saveFile).not.toHaveBeenCalled()
  })
})
