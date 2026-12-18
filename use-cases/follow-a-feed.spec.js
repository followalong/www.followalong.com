import { mountApp, describe, responses, story, event } from './helper.js'

describe('Find a feed from Feeds', () => {
  story('shows the preview and adds the followed feed to Feeds', async () => {
    const app = await mountApp({
      attachTo: document.body,
      fetch: responses(['<feed><title>Example news</title></feed>'])
    })

    try {
      await app.click('[aria-label="Feeds"]')
      const findFeed = app.findAll('button').find(button => button.text() === 'Find a feed')
      expect(findFeed?.isVisible()).toBe(true)
      await findFeed.trigger('click')
      const address = 'https://example.com/news.xml'
      await app.get('[aria-label="Search input"]').setValue(address)
      await app.submit('[aria-label="Search"]')

      expect(document.activeElement).toBe(app.get('main').element)
      expect(app.get('main h2').text()).toBe('Example news')
      expect(app.get('main header').text()).toContain(address)
      const follow = app.get('[aria-label="Follow Example news"]')
      expect(follow.isVisible()).toBe(true)
      await follow.trigger('click')
      expect(app.findAll('main header p').some(label => label.text() === 'Following' && label.isVisible())).toBe(true)

      await app.click('[aria-label="Feeds"]')
      expect(app.get('[aria-label="Visit Example news feed"]').isVisible()).toBe(true)
      expect(app.findAll('button').some(button => button.text() === 'Find a feed' && button.isVisible())).toBe(true)
    } finally {
      app.unmount()
    }
  })
})

describe('Follow a feed', () => {
  const expectedFeed = {
    title: 'Feed Title',
    url: 'https://foo.bar/feed.xml',
    entries: [{
      title: 'Entry title'
    }]
  }

  let app

  beforeEach(async () => {
    app = await mountApp({
      path: `/${expectedFeed.url}`,
      fetch: responses([`<feed><title>${expectedFeed.title}</title><entry><id>123</id><title>${expectedFeed.entries[0].title}</title></entry></feed>`])
    })

    await app.click(`[aria-label="Follow ${expectedFeed.title}"]`)
  })

  story('follows the feed', async () => {
    await app.click('[aria-label="Feed menu"]')

    expect(app.find(`[aria-label="Unfollow ${expectedFeed.title}"]`).text()).toContain('Following')
  })

  // A shared link lands on a feed nobody follows, and following it is the
  // whole reason for the visit, so it does not hide behind the menu.
  story('offers to follow without opening anything', async () => {
    app = await mountApp({
      path: `/${expectedFeed.url}`,
      fetch: responses([`<feed><title>${expectedFeed.title}</title></feed>`])
    })

    expect(app.findAll(`[aria-label="Follow ${expectedFeed.title}"]`).length).toEqual(1)
  })

  story('stops offering once I follow it', () => {
    expect(app.findAll(`[aria-label="Follow ${expectedFeed.title}"]`).length).toEqual(0)
  })

  event('feeds.create', {
    data: {
      url: expectedFeed.url,
      data: {
        title: expectedFeed.title
      }
    }
  }, () => { return { app } })

  event('entries.create', {
    data: {
      data: {
        title: expectedFeed.entries[0].title
      }
    }
  }, () => { return { app } })
})
