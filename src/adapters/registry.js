/* global globalThis */
import { isManifest } from './addons/manifest.js'

const URL = 'https://raw.githubusercontent.com/followalong/marketplace/main/addons.json'
const VERSION = 1
const CACHE_KEY = 'follow-along-addon-registry'

// The add-ons in a registry file, or null for a file this app cannot read.
const parse = (text) => {
  let file

  try {
    file = JSON.parse(text)
  } catch (e) {
    return null
  }

  if (!file || file.version !== VERSION || !Array.isArray(file.addons)) return null

  return file.addons
    .filter(isManifest)
    .filter(({ id }, index, all) => all.findIndex((other) => other.id === id) === index)
}

const readCache = () => {
  try {
    return globalThis.localStorage.getItem(CACHE_KEY)
  } catch (e) {
    return null
  }
}

const writeCache = (text) => {
  try {
    globalThis.localStorage.setItem(CACHE_KEY, text)
  } catch (e) {}
}

class Registry {
  constructor ({ fetch }) {
    this.fetch = fetch
    this.manifests = []
    this.revision = 0
    this._take(readCache())
  }

  // Never rejects: a registry that cannot be read leaves the last good copy.
  refresh () {
    return Promise.resolve()
      .then(() => this.fetch(URL))
      .then((response) => response.ok ? response.text() : null)
      .then((text) => { if (this._take(text)) writeCache(text) })
      .catch(() => {})
  }

  _take (text) {
    const manifests = text === this._text ? null : parse(text)

    if (!manifests) return false

    this._text = text
    this.manifests = manifests
    this.revision++

    return true
  }
}

export default Registry
export { parse }
