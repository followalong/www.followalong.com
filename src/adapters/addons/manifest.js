import Adapter from './adapter.js'
import summarize from './summarize.js'
import { textByBlock } from '../../queries/presenters/excerpt.js'

const PREFIX = 'manifest:'
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/

const isText = (value) => typeof value === 'string' && value.trim() !== ''
const isTextList = (value) => Array.isArray(value) && value.every(isText)
const isWithin = (value, min, max) => typeof value === 'number' && value >= min && value <= max

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// The code a manifest can name. The registry holds only settings for it.
const ENGINES = new Map([
  ['summarize', {
    accepts: ({ sentences, lead, stopWords }) => {
      return Number.isInteger(sentences) && isWithin(sentences, 1, 5) && isWithin(lead, 0, 1) && isTextList(stopWords)
    },

    actions: (options) => ({
      entryMeta (entry, helpers) {
        const picked = summarize(textByBlock(helpers.rawContentForEntry(entry)), options)

        return picked.length ? { content: `<p>${escape(picked.join(' '))}</p>` } : undefined
      }
    })
  }]
])

const isManifest = (value) => {
  const { id, title, description, preview, labels, engine, options } = value || {}

  return isText(id) && ID.test(id) &&
    [title, description, preview].every(isText) &&
    isTextList(labels) &&
    ENGINES.has(engine) &&
    !!options && ENGINES.get(engine).accepts(options)
}

const typeForManifest = ({ id }) => `${PREFIX}${id}`
const isManifestType = (type) => `${type}`.startsWith(PREFIX)

// Installed, but not in the registry's list. It has to show up to be
// uninstalled, and has no actions, so nothing is ever handed to it.
const missing = (type) => ({
  title: type.slice(PREFIX.length),
  preview: 'Not in the registry right now, so it does nothing',
  description: 'This add-on is not in the registry right now, so it does nothing. You can uninstall it.',
  labels: []
})

class ManifestAddon extends Adapter {
  constructor ({ manifest, ...adapterOptions }, addon) {
    super(adapterOptions, addon)

    const { title, description, preview, labels, engine, options } = manifest || missing(addon.type)

    this.type = addon.type
    this.title = title
    this.description = description
    this.preview = preview
    this.labels = labels.concat('Registry')
    this.fields = {}

    if (engine) Object.assign(this, ENGINES.get(engine).actions(options))
  }
}

export default ManifestAddon
export { isManifest, isManifestType, typeForManifest }
