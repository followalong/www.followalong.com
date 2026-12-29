import { expect, test, vi } from 'vitest'
import { tapHaptic } from './haptic.js'

test('does not invoke haptics on desktop', () => {
  const invoke = vi.fn()
  tapHaptic({ __TAURI__: { core: { invoke } } })
  expect(invoke).not.toHaveBeenCalled()
})

test('never throws when the plugin throws or rejects', async () => {
  const invoke = vi.fn()
    .mockImplementationOnce(() => { throw new Error('Unavailable') })
    .mockRejectedValueOnce(new Error('Unavailable'))
  const win = { __TAURI__: { storekit: {}, core: { invoke } } }
  expect(() => tapHaptic(win)).not.toThrow()
  tapHaptic(win)
  await Promise.resolve()
  expect(invoke).toHaveBeenCalledTimes(2)
})
