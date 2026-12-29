import { mountApp, reloadApp, describe, story, test, event, responses } from './helper.js'

test('requires following before saving either article in an RSS preview', async () => {
  const path = '/https://foo.bar/rss.xml'
  const rss = `<rss version="2.0"><channel>
    <title>Preview feed</title>
    <item><guid>first</guid><title>First article</title></item>
    <item><guid>second</guid><title>Second article</title></item>
  </channel></rss>`
  const preview = () => ({ path, fetch: responses([rss]) })
  const savedPath = '/signals/saved'
  const saveNote = 'Follow this feed to save articles.'
  let app = await mountApp(preview())
  const titles = () => app.findAll('[aria-label="Entry title"]').map((el) => el.text())

  expect(titles().sort()).toEqual(['First article', 'Second article'])
  expect(app.findAll('button[aria-label^="Save "]')).toHaveLength(0)
  expect(app.text()).toContain(saveNote)

  await app.click('[aria-label="Follow Preview feed"]')
  expect(app.text()).not.toContain(saveNote)
  expect(app.findAll('button[aria-label^="Save "]')).toHaveLength(2)

  const saveButton = (title) => {
    const card = app.findAll('article').find((article) => article.find('[aria-label="Entry title"]').text() === title)
    return card.find('button[aria-label^="Save "]')
  }

  const firstLabel = saveButton('First article').attributes('aria-label')
  const secondLabel = saveButton('Second article').attributes('aria-label')
  expect(firstLabel).not.toBe(secondLabel)
  await app.click(`[aria-label="${firstLabel}"]`)
  expect(app.find(`button[aria-label="Unsave ${firstLabel.slice(5)}"]`).exists()).toBe(true)
  expect(saveButton('Second article').exists()).toBe(true)

  app = await reloadApp(app, { path: savedPath })
  expect(titles()).toEqual(['First article'])

  await app.vm.$router.push(path)
  await app.wait()
  await app.click(`[aria-label="${secondLabel}"]`)
  app = await reloadApp(app, { path: savedPath })
  expect(titles().sort()).toEqual(['First article', 'Second article'])
})

describe('Save an entry for later', () => {
  const entryId = '6363'

  let app

  beforeEach(async () => {
    app = await mountApp({
      state: {
        abc123: {
          config: {},
          data: `
            0/identities/abc123/create/v2.1
            1/signals/134/create/v2.1 {"data":{"title":"Home","permalink":"home","order":"0"}}
            2/signals/135/create/v2.3 {"data":{"title":"Saved","permalink":"saved","order":"5","filter":"(queries) => { return (entry) => queries.isEntrySaved(entry) }"}}
            3/feeds/543/create/v2.1 {"url":"https://foo.bar/rss.xml","data":{"title":"Feed title"}}
            4/entries/${entryId}/create/v2.1 {"feedId":"543","data":{"guid":"987","title":"Entry title"}}
            5/entries/6364/create/v2.1 {"feedId":"543","data":{"guid":"988","title":"Not saved"}}
          `
        }
      }
    })

    await app.click('[aria-label="Save Entry title"]')
  })

  story('toggles the marker', () => {
    expect(app.findAll('[aria-label="Unsave Entry title"]').length).toEqual(1)
  })

  test('collects it under the Saved signal', async () => {
    await app.vm.$router.push('/signals/saved')
    await app.wait()

    const titles = app.findAll('[aria-label="Entry title"]').map((el) => el.text())

    expect(titles).toEqual(['Entry title'])
  })

  test('lets me take it back out again', async () => {
    await app.click('[aria-label="Unsave Entry title"]')

    expect(app.findAll('[aria-label="Save Entry title"]').length).toEqual(1)

    await app.vm.$router.push('/signals/saved')
    await app.wait()

    expect(app.findAll('[aria-label="Entry title"]').length).toEqual(0)
  })

  event('entries.save', {
    objectId: entryId
  }, () => { return { app } })
})
