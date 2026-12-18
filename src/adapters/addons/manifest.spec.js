import { describe, test, expect } from 'vitest'
import ManifestAddon, { isManifest, typeForManifest } from './manifest.js'

const MANIFEST = {
  id: 'key-sentences-en',
  title: 'Key Sentences (English)',
  description: 'Shows the sentences that say the most.',
  preview: 'Two key sentences per entry',
  labels: ['English'],
  engine: 'summarize',
  options: { sentences: 1, lead: 0, stopWords: ['the'] }
}

const meta = (html) => new ManifestAddon({ manifest: MANIFEST }, { type: typeForManifest(MANIFEST) })
  .entryMeta({}, { rawContentForEntry: () => html })

describe('isManifest', () => {
  const changed = (change) => isManifest({ ...MANIFEST, ...change })
  const options = (change) => changed({ options: { ...MANIFEST.options, ...change } })

  test('takes a whole one', () => {
    expect(isManifest(MANIFEST)).toEqual(true)
  })

  test('refuses anything that is not an object', () => {
    [null, undefined, 'x', 3, []].forEach((value) => expect(isManifest(value)).toEqual(false))
  })

  test('refuses one with a missing or mistyped field', () => {
    Object.keys(MANIFEST).forEach((key) => {
      expect(changed({ [key]: undefined })).toEqual(false)
      expect(changed({ [key]: 7 })).toEqual(false)
    })
    expect(changed({ labels: [7] })).toEqual(false)
    expect(changed({ id: 'Not An Id' })).toEqual(false)
  })

  test('refuses an engine this app does not have', () => {
    ['translate', 'constructor', 'toString'].forEach((engine) => expect(changed({ engine })).toEqual(false))
  })

  test('refuses options out of range', () => {
    [0, 6, 1.5, '2'].forEach((sentences) => expect(options({ sentences })).toEqual(false))
    ;[-1, 2, '0'].forEach((lead) => expect(options({ lead })).toEqual(false))
    ;['the', [1]].forEach((stopWords) => expect(options({ stopWords })).toEqual(false))
  })
})

describe('ManifestAddon', () => {
  test.each(['key-sentences-en', 'stories-en'])('keeps the registry identity of a repaired %s record', (id) => {
    const type = `manifest:${id}`
    const addon = new ManifestAddon({}, { id, type: 'EntrySummarizer', manifestType: type })

    expect(addon).toMatchObject({ id, type, title: id })
    expect(addon.rss).toBeUndefined()
    expect(addon.save).toBeUndefined()
  })

  test('summarizes an entry without joining its blocks', () => {
    const html = '<h2>Kitten news</h2><p>Kitten tracker update arrived</p><p>Kitten tracker maps a kitten.</p><p>Parking costs extra money.</p>'

    expect(meta(html).content).toEqual('<p>Kitten tracker maps a kitten.</p>')
  })

  test('hands markup an entry only wrote about back as text', () => {
    const html = '<p>Kitten trackers use &lt;img src=x onerror=alert(1)&gt; tags.</p><p>Parking costs extra money.</p>'

    expect(meta(html).content).toContain('&lt;img src=x')
  })

  test('says nothing about an entry too short to summarize', () => {
    expect(meta('<p>Kittens purr loudly.</p>')).toBeUndefined()
  })

  test('does nothing when the registry no longer has it', () => {
    const addon = new ManifestAddon({}, { id: '1', type: 'manifest:gone' })

    expect(addon).toMatchObject({ id: '1', type: 'manifest:gone', title: 'gone' })
    expect(addon.entryMeta).toBeUndefined()
    expect(addon.rss).toBeUndefined()
  })
})

describe('a stories manifest', () => {
  const OPTIONS = { hours: 48, similarity: 0.35, sharedWords: 2, stopWords: ['the'], loadedWords: ['unproven'] }
  const options = (change) => isManifest({ ...MANIFEST, engine: 'stories', options: { ...OPTIONS, ...change } })

  test('takes whole options and refuses ones out of range', () => {
    expect(options()).toEqual(true)
    ;[{ hours: 0 }, { similarity: 0.1 }, { sharedWords: 1 }, { sharedWords: 2.5 }, { stopWords: 'the' }, { loadedWords: undefined }]
      .forEach((change) => expect(options(change)).toEqual(false))
  })
})
