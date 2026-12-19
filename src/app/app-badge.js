// The iOS app icon's number: the Home unread count, the one the tab title
// shows. It stays on this device and is off until the reader turns it on;
// iOS asks for permission then, and only once. 'denied' remembers a no, so
// the app does not ask again.
const KEY = 'follow-along-app-badge'

export default class AppBadge {
  constructor ({ invoke, storage }) {
    this.invoke = invoke
    this.storage = storage
  }

  get available () {
    return !!this.invoke
  }

  get on () {
    return this.storage.getItem(KEY) === 'on'
  }

  get denied () {
    return this.storage.getItem(KEY) === 'denied'
  }

  // Answers whether the badge is on now.
  async turnOn () {
    if (!this.available || this.denied) return false

    const granted = await this.invoke('allow_badge').catch(() => false)

    this.storage.setItem(KEY, granted ? 'on' : 'denied')

    return !!granted
  }

  turnOff () {
    this.storage.removeItem(KEY)

    return this.show(0)
  }

  show (count) {
    if (!this.available) return Promise.resolve()

    return this.invoke('set_badge', { count: this.on ? count : 0 }).catch(() => {})
  }
}
