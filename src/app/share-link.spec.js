import { describe, test, expect, vi } from 'vitest'
import shareLink from './share-link.js'

describe('shareLink', () => {
  test('opens the share sheet with the title and link', async () => {
    const share = vi.fn(() => Promise.resolve())
    const copy = vi.fn()

    expect(await shareLink('A post', 'https://example.com/post', { share, copy })).toEqual('shared')
    expect(share).toHaveBeenCalledWith({ title: 'A post', url: 'https://example.com/post' })
    expect(copy).not.toHaveBeenCalled()
  })

  test('answers cancelled when the reader backs out of the sheet', async () => {
    const share = () => Promise.reject(Object.assign(new Error('no'), { name: 'AbortError' }))

    expect(await shareLink('A post', 'https://example.com/post', { share, copy: vi.fn() })).toEqual('cancelled')
  })

  test('copies the link where no share sheet exists', async () => {
    const copy = vi.fn(() => Promise.resolve())

    expect(await shareLink('A post', 'https://example.com/post', { copy, share: undefined })).toEqual('copied')
    expect(copy).toHaveBeenCalledWith('https://example.com/post')
  })
})
