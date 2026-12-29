import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import FeedEntry from './component.vue'

function render (title) {
  const queries = {
    readingTimeForEntry: () => 0,
    excerptForEntry: () => '',
    titleForEntry: () => title,
    hasContentForEntry: () => false,
    niceDateForEntry: () => 'Today',
    dateForEntry: () => '',
    isEntrySaved: () => false,
    isEntryRead: () => false,
    feedForIdentity: () => null,
    metasForEntryForIdentity: () => [],
    videoForEntry: () => null,
    audioForEntry: () => null,
    imageForEntry: () => null
  }

  return mount(FeedEntry, {
    props: { app: { queries, commands: {} }, identity: {}, entry: { id: 6363, data: {} } },
    global: { stubs: { RouterLink: true, AudioPlayer: true } }
  })
}

test('names the read and save controls with the title', () => {
  const wrapper = render('Entry title')

  expect(wrapper.find('[aria-label="Mark as read Entry title"]').exists()).toBe(true)
  expect(wrapper.find('[aria-label="Save Entry title"]').exists()).toBe(true)
})

test('names the controls of an untitled entry without its id', () => {
  const wrapper = render('')

  expect(wrapper.find('[aria-label="Mark as read untitled entry"]').exists()).toBe(true)
  expect(wrapper.html()).not.toContain('6363')
})
