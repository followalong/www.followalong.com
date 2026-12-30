import { mountApp, describe, story, event, vi } from './helper.js'

describe('Uninstall an add-on', () => {
  let app
  const uninstall = '[aria-label="Uninstall CORSAnywhere"]'
  const configure = '[aria-label="Configure CORSAnywhere"]'
  const cancel = '[aria-label="Cancel uninstall"]'
  const deletions = () => app.vm.state.events.filter(({ collection, action }) => collection === 'addons' && action === 'delete')

  beforeEach(async () => {
    app = await mountApp({
      attachTo: document.body,
      state: {
        abc123: {
          config: {},
          data: `
            0/identities/abc123/create/v2.1
            1/addons/777/configure/v2.1 {"type":"CORSAnywhere","data":{"url":"https://foo.bar/"}}
          `
        }
      }
    })

    await app.click('[aria-label="You"]')
    await app.click('[aria-label="Add-ons"]')
  })

  afterEach(() => {
    app.unmount()
    vi.restoreAllMocks()
  })

  story('lists the installed add-on', () => {
    expect(app.text()).toContain('CORSAnywhere Proxy')
  })

  story('is a page under You, not a tab', () => {
    expect(app.find('[aria-label="Page title"]').text()).toEqual('Add-ons')
    const bars = app.findAll('nav[aria-label="Primary"]')
    expect(bars.map((bar) => bar.findAll('[aria-current="page"]').map((tab) => tab.text()))).toEqual([['You'], ['You']])
    expect(app.find('[aria-label="Back"]').exists()).toEqual(true)
  })

  describe('Confirming uninstall', () => {
    let nativeConfirm

    beforeEach(async () => {
      nativeConfirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
      await app.setProps({ confirm: undefined })
      await app.click(configure)
      await app.click(uninstall)
    })

    story('asks inside Configure without deleting or opening a native dialog', () => {
      expect(app.text()).toContain('Uninstall CORSAnywhere Proxy?')
      expect(nativeConfirm).not.toHaveBeenCalled()
      expect(deletions()).toHaveLength(0)
      expect(document.activeElement).toBe(app.find(cancel).element)
    })

    story('keeps the add-on and unsaved edits when canceled', async () => {
      await app.click(cancel)
      await app.find('[aria-label="Configure CORSAnywhere url"]').setValue('https://edited.example/')
      await app.click(uninstall)
      await app.click(cancel)

      expect(deletions()).toHaveLength(0)
      expect(app.vm.queries.addonAdaptersForIdentity(app.vm.identity)).toHaveLength(1)
      expect(app.find('[aria-label="Configure CORSAnywhere url"]').element.value).toBe('https://edited.example/')
      expect(document.activeElement).toBe(app.find(uninstall).element)
    })

    story('clears confirmation when the sheet closes', async () => {
      await app.click('[data-sheet-close]')
      await app.click(configure)

      expect(app.find(cancel).exists()).toBe(false)
      expect(app.find(uninstall).exists()).toBe(true)
      expect(deletions()).toHaveLength(0)
    })

    describe('Removing it', () => {
      beforeEach(() => app.click('[aria-label="Confirm uninstall"]'))

      story('drops it from the list with one delete event', () => {
        expect(app.vm.queries.addonAdaptersForIdentity(app.vm.identity)).toHaveLength(0)
        expect(deletions()).toHaveLength(1)
      })

      event('addons.delete', {
        objectId: '777'
      }, () => { return { app } })
    })
  })
})
