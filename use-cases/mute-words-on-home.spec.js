import { mountApp, describe, story } from './helper.js'

const TYPE = 'manifest:mute-words'
const manifest = {
  id: 'mute-words',
  title: 'Mute Words',
  description: 'Hide entries on Home.',
  preview: 'Mute words on Home',
  labels: ['Standard'],
  engine: 'mute-words',
  options: {}
}

const entry = (id, title, description) => {
  return `2/entries/${id}/create/v2.1 ${JSON.stringify({ feedId: '543', data: { guid: id, title, description } })}`
}

const state = {
  abc123: {
    config: {},
    data: [
      '0/identities/abc123/create/v2.1',
      '1/signals/home/create/v2.1 {"data":{"title":"Home","permalink":"home","order":0}}',
      '1/feeds/543/create/v2.1 {"url":"https://foo.bar/rss.xml","data":{"title":"Feed title"}}',
      entry('e1', 'BREAKING: a new story'),
      entry('e2', 'Feed body match', '<p>Try the caf&#233;!</p>'),
      entry('e3', 'Record-breakingly fast', '<a href="https://foo.bar/breaking">Unrelated</a>')
    ].join('\n')
  }
}

describe('Mute Words on Home', () => {
  story('installs, filters only Home, and restores entries when disabled', async () => {
    localStorage.clear()
    const registryFetch = async () => ({ ok: true, text: async () => JSON.stringify({ version: 1, addons: [manifest] }) })
    const app = await mountApp({ path: '/marketplace', registryFetch, state, attachTo: document.body })
    const go = async (path) => {
      await app.vm.$router.push(path)
      await app.wait()
    }
    const titles = () => app.findAll('article h2').map((h2) => h2.text())
    const configure = () => app.click(`[aria-label="Configure ${TYPE}"]`)
    const save = async () => {
      app.get(`button[form="addon-form-${TYPE}"]`).element.click()
      await app.wait()
    }
    const words = () => app.find(`[aria-label="Configure ${TYPE} words"]`)
    const enabled = () => app.find('input[name="input-enabled"]')

    expect(app.text()).toContain('Standard')
    await configure()
    await words().setValue(' breaking, CAFE\u0301, ')
    await save()
    expect(app.vm.queries.addonsForIdentity(app.vm.identity).filter((addon) => addon.type === TYPE)).toHaveLength(1)
    await go('/signals/home')
    expect(titles()).toEqual(['Record-breakingly fast'])

    await go('/https://foo.bar/rss.xml')
    expect(titles()).toHaveLength(3)

    await go('/add-ons')
    await configure()
    await enabled().setValue(false)
    await save()
    await go('/signals/home')
    expect(titles()).toHaveLength(3)

    await go('/add-ons')
    await configure()
    expect(words().element.value).toBe(' breaking, CAFE\u0301, ')
    await enabled().setValue(true)
    await save()
    await go('/signals/home')
    expect(titles()).toEqual(['Record-breakingly fast'])
  })
})
