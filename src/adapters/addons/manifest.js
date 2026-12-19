import Adapter from './adapter.js'
import summarize from './summarize.js'
import stories, { isEnglish, partsOf } from './stories.js'
import muteWords from './mute-words.js'
import { textByBlock } from '../../queries/presenters/excerpt.js'

const PREFIX = 'manifest:'
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/
const STORY_DESCRIPTION = '<p>When two or more sources you follow report the same story, Home shows it once with every source under it. It marks loaded words in headlines.</p><p>Tone is a guess based on positive and negative words in English headlines. This runs on your device and needs no separate download.</p>'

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
  }],

  ['mute-words', {
    accepts: (options) => typeof options === 'object' && !Array.isArray(options) && !Object.keys(options).length,
    fields: {
      words: { type: 'text', label: 'Words to mute (separate with commas)' }
    },
    actions: (options, data) => ({ mutesEntry: muteWords(data) })
  }],

  ['stories', {
    accepts: ({ hours, similarity, sharedWords, stopWords, loadedWords }) => {
      return isWithin(hours, 1, 168) && isWithin(similarity, 0.2, 1) &&
        Number.isInteger(sharedWords) && isWithin(sharedWords, 2, 5) &&
        isTextList(stopWords) && isTextList(loadedWords)
    },

    actions: (options) => {
      const loadedWords = new Set(options.loadedWords)

      return {
        stories: stories(options),
        partsOf: (title) => partsOf(title, loadedWords),
        isEnglish: (item) => isEnglish(item, options)
      }
    }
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
const typeForAddon = (addon) => isManifestType(addon.manifestType) ? addon.manifestType : addon.type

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

    const type = typeForAddon(addon)
    const { title, description, preview, labels, engine, options } = manifest || missing(type)

    this.type = type
    this.title = title
    this.description = engine === 'stories' ? STORY_DESCRIPTION : description
    this.preview = preview
    this.labels = labels.concat('Registry')
    this.fields = {}

    if (engine === 'mute-words') this.data.enabled = this.data.enabled !== false
    if (engine) {
      const definition = ENGINES.get(engine)

      this.fields = definition.fields || {}
      Object.assign(this, definition.actions(options, this.data))
    }
  }
}

export default ManifestAddon
export { isManifest, isManifestType, typeForAddon, typeForManifest }
