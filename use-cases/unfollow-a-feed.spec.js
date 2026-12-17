import { mountApp, describe, responses, story, event } from './helper.js'

describe('Unfollow a feed', () => {
  const expectedFeed = {
    id: '8734ncvmn',
    title: 'Feed Title',
    url: 'https://foo.bar/feed.xml',
    entries: [{
      id: 'bvc544',
      title: 'Entry title'
    }]
  }

  let app
  let finishRefresh

  beforeEach(async () => {
    const refresh = new Promise((resolve) => { finishRefresh = resolve })
    app = await mountApp({
      path: `/${expectedFeed.url}`,
      fetch: responses([
        `<feed><title>${expectedFeed.title}</title></feed>`, // Autofetch
        refresh
      ]),
      state: {
        abc123: {
          config: {},
          data: `
            0/identities/abc123/create/v2.1
            1/feeds/${expectedFeed.id}/create/v2.1 {"url":"${expectedFeed.url}","data":{"title":"${expectedFeed.title}"}}
            2/entries/${expectedFeed.entries[0].id}/create/v2.1 {"feedId":"${expectedFeed.id}","data":{"guid":"987","title":"${expectedFeed.entries[0].title}"}}
          `
        }
      }
    })

    await app.click('[aria-label="Feed menu"]')
    await app.click(`[aria-label="Unfollow ${expectedFeed.title}"]`)
  })

  // Unfollowing puts the feed back to a stranger, so the page offers to
  // follow it again without the menu, exactly as a shared link would.
  story('closes the menu and offers Follow while the preview refreshes', async () => {
    expect(app.find('[role="dialog"]').exists()).toBe(false)
    expect(app.find(`[aria-label="Follow ${expectedFeed.title}"]`).text()).toContain('Follow')
    expect(app.text()).toContain(expectedFeed.entries[0].title)

    finishRefresh({ status: 200, body: '<feed><title>Refreshed feed</title></feed>' })
    await app.wait()

    expect(app.find('[aria-label="Follow Refreshed feed"]').exists()).toBe(true)
  })

  story('can follow again when the preview refresh fails', async () => {
    finishRefresh({ status: 500, body: '' })
    await app.wait()
    await app.click(`[aria-label="Follow ${expectedFeed.title}"]`)

    expect(app.vm.queries.feedForIdentityByUrl(app.vm.identity, expectedFeed.url)).toBeTruthy()
    expect(app.text()).toContain(expectedFeed.entries[0].title)
  })

  event('feeds.delete', {
    objectId: expectedFeed.id
  }, () => { return { app } })

  event('entries.delete', {
    objectId: expectedFeed.entries[0].id
  }, () => { return { app } })
})
