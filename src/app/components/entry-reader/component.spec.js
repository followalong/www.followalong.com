import { mount, flushPromises } from '@vue/test-utils'
import { describe, test, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import EntryReader from './component.vue'

const reader = (props) => {
  return mount(EntryReader, {
    props: {
      open: true,
      entryId: '6363',
      title: 'Twitter is done. Long live RSS.',
      meta: 'Changelog · 08:27 AM',
      content: '<p>It is not just Twitter.</p>',
      ...props
    },
    attachTo: document.body
  })
}

describe('EntryReader', () => {
  // Unmount calls history.back(), which jsdom runs during the next test.
  let back
  beforeAll(() => { back = vi.spyOn(history, 'back').mockImplementation(() => {}) })
  afterAll(() => back.mockRestore())

  test('stays shut until opened', () => {
    expect(reader({ open: false }).find('[data-sheet]').exists()).toBe(false)
  })

  test('sets the content in the reading serif', () => {
    const body = reader().get('[aria-label="Content for 6363"]')

    expect(body.classes()).toContain('prose')
    expect(body.html()).toContain('It is not just Twitter.')
  })

  test('offers Done, Skip and Source', async () => {
    const wrapper = reader({ link: 'https://example.com/post' })

    expect(wrapper.get('[data-reader-source]').attributes('href')).toEqual('https://example.com/post')

    await wrapper.get('[data-reader-done]').trigger('click')
    await wrapper.get('[data-reader-skip]').trigger('click')

    expect(wrapper.emitted('done')).toHaveLength(1)
    expect(wrapper.emitted('skip')).toHaveLength(1)
  })

  test('drops Source when the entry has no link', () => {
    expect(reader().find('[data-reader-source]').exists()).toBe(false)
  })

  test('closes from the sheet', async () => {
    const wrapper = reader()

    await wrapper.get('[data-sheet-close]').trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
  })
  test('shares the title and link and confirms a copy', async () => {
    const shareLink = vi.fn(() => Promise.resolve('copied'))
    const copyToClipboard = vi.fn()
    const wrapper = reader({ link: 'https://example.com/post', app: { shareLink, copyToClipboard } })

    await wrapper.get('[data-reader-share]').trigger('click')
    await flushPromises()

    expect(shareLink).toHaveBeenCalledWith('Twitter is done. Long live RSS.', 'https://example.com/post', { copy: copyToClipboard })
    expect(wrapper.get('[data-reader-share]').text()).toEqual('Link copied')
  })

  test('says nothing when the share sheet is cancelled', async () => {
    const wrapper = reader({ link: 'https://example.com/post', app: { shareLink: () => Promise.resolve('cancelled') } })

    await wrapper.get('[data-reader-share]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-reader-share]').text()).toEqual('Share')
  })

  test('drops Share when the entry has no link', () => {
    expect(reader({ app: { shareLink: vi.fn() } }).find('[data-reader-share]').exists()).toBe(false)
  })

  test('Back closes the reader and leaves the page where it was', async () => {
    const before = history.length
    const wrapper = reader({ open: false })
    await wrapper.setProps({ open: true })
    expect(history.length).toBe(before + 1)

    window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }))

    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })

  test('closing another way takes back its history entry', async () => {
    const back = vi.spyOn(history, 'back').mockImplementation(() => {})
    const wrapper = reader({ open: false })
    await wrapper.setProps({ open: true })
    await wrapper.setProps({ open: false })

    expect(back).toHaveBeenCalledTimes(1)
    back.mockRestore()
    wrapper.unmount()
  })

  describe('text size', () => {
    const body = (w) => w.get('[aria-label="Content for 6363"]')

    beforeEach(() => localStorage.clear())

    test('A+ and A- step the body size and stop at Large and Small', async () => {
      const wrapper = reader()

      expect(body(wrapper).classes()).not.toContain('text-[20px]')
      await wrapper.get('[data-reader-larger]').trigger('click')
      expect(body(wrapper).classes()).toContain('text-[20px]')
      expect(wrapper.get('[data-reader-larger]').attributes('disabled')).toBeDefined()

      await wrapper.get('[data-reader-smaller]').trigger('click')
      await wrapper.get('[data-reader-smaller]').trigger('click')
      expect(body(wrapper).classes()).toContain('text-[15px]')
      expect(wrapper.get('[data-reader-smaller]').attributes('disabled')).toBeDefined()
    })

    test('keeps the size after a reload', async () => {
      await reader().get('[data-reader-larger]').trigger('click')

      expect(body(reader()).classes()).toContain('text-[20px]')
    })

    test('leaves the meta line its size', async () => {
      const wrapper = reader()

      await wrapper.get('[data-reader-larger]').trigger('click')

      expect(wrapper.get('[data-reader-meta]').classes()).toContain('text-meta')
      expect(wrapper.get('[data-reader-meta]').classes()).not.toContain('text-[20px]')
    })
  })
})
