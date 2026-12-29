import { mount, flushPromises } from '@vue/test-utils'
import { describe, test, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import EntryReader from './component.vue'
import shareArticle from '../../share-link.js'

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

  const nextArticle = {
    entryId: '6364',
    title: 'Another article',
    link: 'https://example.com/another'
  }
  const reopen = async (wrapper) => {
    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })
  }

  test('clears copy confirmation when reopening the same article', async () => {
    const wrapper = reader({
      link: 'https://example.com/post',
      app: { shareLink: vi.fn().mockResolvedValue('copied') }
    })

    await wrapper.get('[data-reader-share]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-reader-share]').text()).toBe('Link copied')

    await reopen(wrapper)
    expect(wrapper.get('[data-reader-share]').text()).toBe('Share')
  })

  test('clears copy confirmation and shares the new article', async () => {
    const shareLink = vi.fn().mockResolvedValue('copied')
    const copyToClipboard = vi.fn()
    const wrapper = reader({ link: 'https://example.com/post', app: { shareLink, copyToClipboard } })
    const button = wrapper.get('[data-reader-share]')

    await button.trigger('click')
    await flushPromises()
    expect(button.text()).toBe('Link copied')

    await wrapper.setProps(nextArticle)
    expect(button.text()).toBe('Share')
    await button.trigger('click')
    await flushPromises()
    expect(shareLink).toHaveBeenLastCalledWith(nextArticle.title, nextArticle.link, { copy: copyToClipboard })
    expect(button.text()).toBe('Link copied')
  })

  test.each([
    ['switching articles', wrapper => wrapper.setProps(nextArticle)],
    ['reopening the same article', reopen],
    ['returning to the original article', async wrapper => {
      await wrapper.setProps(nextArticle)
      await wrapper.setProps({
        entryId: '6363',
        title: 'Twitter is done. Long live RSS.',
        link: 'https://example.com/post'
      })
    }]
  ])('ignores a late copy after %s', async (_change, navigate) => {
    let finishCopy
    const shareLink = vi.fn(() => new Promise(resolve => { finishCopy = resolve }))
    const wrapper = reader({ link: 'https://example.com/post', app: { shareLink } })

    await wrapper.get('[data-reader-share]').trigger('click')
    await navigate(wrapper)
    finishCopy('copied')
    await flushPromises()
    expect(wrapper.get('[data-reader-share]').text()).toBe('Share')
  })

  test('ignores a copy that finishes while the reader is closed', async () => {
    let finishCopy
    const shareLink = vi.fn(() => new Promise(resolve => { finishCopy = resolve }))
    const wrapper = reader({ link: 'https://example.com/post', app: { shareLink } })

    await wrapper.get('[data-reader-share]').trigger('click')
    await wrapper.setProps({ open: false })
    finishCopy('copied')
    await flushPromises()
    await wrapper.setProps({ open: true })
    expect(wrapper.get('[data-reader-share]').text()).toBe('Share')
  })

  test('drops Share when the entry has no link', () => {
    expect(reader({ app: { shareLink: vi.fn() } }).find('[data-reader-share]').exists()).toBe(false)
  })

  test('shows a failed share and retries with the current title and original link', async () => {
    const share = vi.fn().mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce()
    const link = 'https://example.com/post'
    const wrapper = reader({ link, app: { shareLink: (title, url) => shareArticle(title, url, { share }) } })
    const button = wrapper.get('[data-reader-share]')

    await button.trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('Could not share the link.')
    expect(button.text()).toBe('Retry share')

    await wrapper.setProps({ title: 'Updated title' })
    await button.trigger('click')
    await flushPromises()
    expect(share).toHaveBeenLastCalledWith({ title: 'Updated title', url: link })
    expect(wrapper.get('[role="alert"]').text()).toBe('')
    expect(button.text()).toBe('Share')
  })

  test.each([
    () => Promise.reject(new Error('Clipboard unavailable')),
    () => { throw new Error('Clipboard unavailable') }
  ])('shows clipboard failure and confirms a successful retry', async (failCopy) => {
    const copyToClipboard = vi.fn().mockImplementationOnce(failCopy).mockResolvedValueOnce()
    const wrapper = reader({
      link: 'https://example.com/post',
      app: { shareLink: shareArticle, copyToClipboard }
    })
    const button = wrapper.get('[data-reader-share]')

    await button.trigger('click')
    await flushPromises()
    expect(button.text()).toBe('Retry share')
    expect(wrapper.get('[role="alert"]').text()).toBe('Could not share the link.')

    await button.trigger('click')
    await flushPromises()
    expect(button.text()).toBe('Link copied')
    expect(wrapper.get('[role="alert"]').text()).toBe('')
  })

  test('clears a prior failure when a retry is cancelled or the article changes', async () => {
    const failure = new Error('Unavailable')
    const shareLink = vi.fn()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce('cancelled')
      .mockRejectedValueOnce(failure)
    const wrapper = reader({ link: 'https://example.com/post', app: { shareLink } })
    const button = wrapper.get('[data-reader-share]')

    await button.trigger('click')
    await flushPromises()
    expect(button.text()).toBe('Retry share')
    await button.trigger('click')
    await flushPromises()
    expect(button.text()).toBe('Share')
    expect(wrapper.get('[role="alert"]').text()).toBe('')

    await button.trigger('click')
    await flushPromises()
    expect(button.text()).toBe('Retry share')
    await wrapper.setProps({ entryId: '6364' })
    expect(button.text()).toBe('Share')
    expect(wrapper.get('[role="alert"]').text()).toBe('')
  })

  test.each(['link change', 'reopen'])('ignores a pending share after %s', async (change) => {
    let rejectShare
    const shareLink = vi.fn(() => new Promise((resolve, reject) => { rejectShare = reject }))
    const wrapper = reader({ link: 'https://example.com/post', app: { shareLink } })

    await wrapper.get('[data-reader-share]').trigger('click')
    expect(wrapper.get('[data-reader-share]').attributes('aria-disabled')).toBe('true')
    await wrapper.get('[data-reader-share]').trigger('click')
    expect(shareLink).toHaveBeenCalledTimes(1)

    if (change === 'reopen') {
      await wrapper.setProps({ open: false })
      await wrapper.setProps({ open: true })
    } else {
      await wrapper.setProps({ link: 'https://example.com/another' })
    }
    rejectShare(new Error('Unavailable'))
    await flushPromises()
    expect(wrapper.get('[data-reader-share]').text()).toBe('Share')
    expect(wrapper.get('[role="alert"]').text()).toBe('')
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
