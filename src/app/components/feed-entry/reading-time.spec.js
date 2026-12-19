import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import Queries from '../../../queries/index.js'
import FeedEntry from './component.vue'

const words = (n) => Array.from({ length: n }, () => 'word').join(' ')

function render (data) {
  const real = new Queries({})
  const queries = {
    readingTimeForEntry: (entry) => real.readingTimeForEntry(entry),
    excerptForEntry: () => '',
    titleForEntry: () => data.title || '',
    hasContentForEntry: () => false,
    niceDateForEntry: () => 'Today',
    dateForEntry: () => '',
    isEntrySaved: () => false,
    isEntryRead: () => false,
    feedForIdentity: () => null,
    metasForEntryForIdentity: () => [],
    videoForEntry: () => null,
    audioForEntry: () => data.audio || null,
    imageForEntry: () => null
  }

  return mount(FeedEntry, {
    props: { app: { queries, commands: {} }, identity: {}, entry: { id: 1, data } },
    global: { stubs: { RouterLink: true, AudioPlayer: true } }
  })
}

test('shows the reading time in the meta line of a long entry', () => {
  expect(render({ 'content:encoded': `<p>${words(460)}</p>` }).text()).toContain('· 2 min read')
})

test('shows no reading time on a title-only entry', () => {
  expect(render({ title: 'Just a title' }).text()).not.toContain('min read')
})

test('shows no reading time on an audio entry', () => {
  expect(render({ 'content:encoded': words(460), audio: 'a.mp3' }).text()).not.toContain('min read')
})
