import { mountApp, describe, story } from './helper.js'

describe('Get help', () => {
  let app

  beforeEach(async () => {
    app = await mountApp()

    await app.click('[aria-label="You"]')
    await app.click('[aria-label="Help"]')
  })

  story('shows a way to connect via email', () => {
    expect(app.text()).toContain('followalong@protonmail.com')
  })

  story('offers a site address first and an RSS link when no feed is found', () => {
    const help = app.text()
    expect(help).toMatch(/How to follow something.*paste a site address or feed link.*If FollowAlong finds no feed, look for an RSS link/s)
  })

  story('opens the keyboard reading guide from Help', async () => {
    await app.click('a[href="/help/keyboard"]')

    expect(app.text()).toContain('Read FollowAlong with the keyboard')
    expect(app.findAll('tbody th').map(key => key.text())).toEqual([
      'j', 'k', 'g', 'G', 'o or Enter', 'v', 's', 'm', 'Shift+A', '/', 'r', '?'
    ])
  })
})
