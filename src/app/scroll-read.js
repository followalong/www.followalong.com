// Whether Home marks an entry read once it scrolls past the top. It stays
// on this device and is on until the reader turns it off.
const KEY = 'follow-along-scroll-read'

export default class ScrollRead {
  constructor ({ storage }) {
    this.storage = storage
  }

  get on () {
    return this.storage.getItem(KEY) !== 'off'
  }

  turn (on) {
    if (on) this.storage.removeItem(KEY)
    else this.storage.setItem(KEY, 'off')
  }
}
