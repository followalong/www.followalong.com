import { expect, test } from 'vitest'
import router from './index.js'

const scroll = router.options.scrollBehavior

test('a new page starts at the top', () => {
  expect(scroll({ fullPath: '/a' }, { fullPath: '/b' }, null)).toEqual({ top: 0, behavior: 'smooth' })
})

test('Back to the same page, as when a reader closes, keeps the scroll', () => {
  expect(scroll({ fullPath: '/signals/home' }, { fullPath: '/signals/home' }, { left: 0, top: 3588 })).toBe(false)
})
