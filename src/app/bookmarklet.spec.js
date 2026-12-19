import { describe, test, expect, vi } from 'vitest'
import { followUrl, bookmarkletHref, showBookmarklet } from './bookmarklet.js'

const ORIGIN = 'https://www.followalong.com'
const PAGE = 'https://x.com/p?a=1&b=2#top'
const EXPECTED = 'https://www.followalong.com/?feedUrl=https%3A%2F%2Fx.com%2Fp%3Fa%3D1%26b%3D2'

describe('the Follow from any page bookmarklet', () => {
  test('builds the FollowAlong address, keeping the query and dropping the hash', () => {
    expect(followUrl(ORIGIN, PAGE)).toEqual(EXPECTED)
  })

  test('the link opens that address in a new tab', () => {
    const href = bookmarkletHref(ORIGIN)
    const open = vi.fn()

    expect(href.startsWith('javascript:')).toBe(true)
    // eslint-disable-next-line no-new-func
    new Function('window', 'location', decodeURIComponent(href.slice('javascript:'.length)))({ open }, { href: PAGE })

    expect(open).toHaveBeenCalledWith(EXPECTED, '_blank')
  })

  test('shows only on a desktop browser', () => {
    const win = (fine, tauri) => ({ __TAURI__: tauri, matchMedia: () => ({ matches: fine }) })

    expect(showBookmarklet(win(true))).toBe(true)
    expect(showBookmarklet(win(false))).toBe(false)
    expect(showBookmarklet(win(true, {}))).toBe(false)
  })
})
