import { expect, test } from 'vitest'
import router from './index.js'

const scroll = router.options.scrollBehavior

test('a new page starts at the top', () => {
  expect(scroll({ fullPath: '/a' }, { fullPath: '/b' }, null)).toEqual({ top: 0, behavior: 'smooth' })
})

test('Back to the same page, as when a reader closes, keeps the scroll', () => {
  expect(scroll({ fullPath: '/signals/home' }, { fullPath: '/signals/home' }, { left: 0, top: 3588 })).toBe(false)
})

test('a /go/ link counts one visit for its name and opens Home', async () => {
  const calls = []
  globalThis.fetch = (url, options) => calls.push([url, options]) && Promise.resolve({ ok: true })

  await router.push('/go/fedi-1')

  expect(router.currentRoute.value.fullPath).toBe('/')
  expect(calls).toEqual([['https://sync.followalong.com/v1/visits', {
    method: 'POST',
    keepalive: true,
    headers: { 'content-type': 'application/json' },
    body: '{"name":"fedi-1"}'
  }]])
})
