// The app icon uses the same unread count as the tab title.
const KEY = 'follow-along-app-badge'

export default class AppBadge {
  constructor ({ invoke, browser, storage }) {
    this.invoke = invoke
    this.browser = browser
    this.storage = storage
  }

  get available () {
    return !!this.invoke ||
      (typeof this.browser?.setAppBadge === 'function' && typeof this.browser?.clearAppBadge === 'function')
  }

  get on () {
    return this.storage.getItem(KEY) === 'on'
  }

  get denied () {
    return !!this.invoke && this.storage.getItem(KEY) === 'denied'
  }

  // Answers whether the badge is on now.
  async turnOn () {
    if (!this.available || this.denied) return false

    const granted = !this.invoke || await this.invoke('allow_badge').catch(() => false)

    this.storage.setItem(KEY, granted ? 'on' : 'denied')

    return !!granted
  }

  turnOff () {
    this.storage.removeItem(KEY)

    return this.show(0)
  }

  async show (count) {
    if (!this.available) return

    const unread = this.on ? count : 0
    try {
      if (this.invoke) {
        await this.invoke('set_badge', { count: unread })
      } else if (unread > 0) {
        await this.browser.setAppBadge(unread)
      } else {
        await this.browser.clearAppBadge()
      }
    } catch {}
  }
}
