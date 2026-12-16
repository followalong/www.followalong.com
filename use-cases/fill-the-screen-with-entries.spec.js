import { mountApp, describe, story, vi } from './helper.js'

const URL = 'https://one.example/rss.xml'
const SCREEN = 800

const seed = (count) => ({
  abc123: {
    config: {},
    data: `
      0/identities/abc123/create/v2.1
      1/signals/134/create/v2.1 {"data":{"title":"Home","permalink":"home","order":"0"}}
      2/feeds/543/create/v2.1 {"url":"${URL}","data":{"title":"Feed One"}}
      ${Array.from({ length: count }, (_, i) => `${i + 3}/entries/e${i}/create/v2.1 {"feedId":"543","data":{"guid":"g${i}","title":"Entry ${i}"}}`).join('\n')}
    `
  }
})

describe('Fill the screen with entries', () => {
  let app
  let cardHeight
  let observers

  const cards = () => app.findAll('article').length

  // jsdom lays nothing out, so the page is as tall as its cards say it is and
  // the observer reports each time that changes, as a browser does.
  const settle = async () => {
    let seen = null

    while (seen !== document.body.scrollHeight) {
      seen = document.body.scrollHeight
      observers.forEach((report) => report())
      await app.wait()
    }
  }

  const open = async (count, height) => {
    cardHeight = height
    app = await mountApp({ path: '/', state: seed(count) })
    await settle()
  }

  beforeEach(() => {
    app = null
    observers = new Set()

    vi.stubGlobal('innerHeight', SCREEN)
    vi.stubGlobal('requestAnimationFrame', (draw) => setTimeout(draw, 16))
    vi.stubGlobal('ResizeObserver', class {
      constructor (report) { this.report = report }
      observe () { observers.add(this.report) }
      disconnect () { observers.delete(this.report) }
    })

    Object.defineProperty(document.body, 'scrollHeight', {
      configurable: true,
      get: () => app ? cards() * cardHeight : SCREEN * 10
    })
  })

  afterEach(() => {
    app.unmount()
    delete document.body.scrollHeight
    vi.unstubAllGlobals()
  })

  story('loads short entries until the page runs past the screen', async () => {
    await open(40, 100)

    expect(cards()).toEqual(16)
  })

  story('stops when there are no more entries', async () => {
    await open(6, 100)

    expect(cards()).toEqual(6)
  })

  story('loads one page when its entries already run past the screen', async () => {
    await open(40, 400)

    expect(cards()).toEqual(4)
  })

  story('shows a fifth entry that arrives while four fit on the screen', async () => {
    await open(4, 100)

    app.vm.commands.track(app.vm.identity, 'entries', null, 'create', {
      feedId: '543',
      data: { guid: 'later', title: 'Arrived later' }
    })
    app.vm.commands.showNewEntries(app.vm.identity)
    await app.wait()

    expect(cards()).toEqual(5)
  })

  story('loads more when the window grows taller', async () => {
    await open(40, 400)

    vi.stubGlobal('innerHeight', 1500)
    window.dispatchEvent(new Event('resize'))
    await app.wait()

    expect(cards()).toEqual(8)
  })

  story('stops watching when I leave the list', async () => {
    await open(40, 400)
    await app.vm.$router.push('/about')
    await app.wait()

    expect(observers.size).toEqual(0)
  })
})
