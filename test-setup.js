/* global globalThis */
import { webcrypto } from 'crypto'
import { enableAutoUnmount } from '@vue/test-utils'
import { afterEach } from 'vitest'

// jsdom ships crypto.getRandomValues but no subtle; the app only ever uses
// globalThis.crypto, so give the test environment the real thing.
if (!globalThis.crypto || !globalThis.crypto.subtle) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true })
}

// jsdom lays nothing out, so it has no ResizeObserver or IntersectionObserver.
globalThis.ResizeObserver = class {
  observe () {}
  disconnect () {}
}
globalThis.IntersectionObserver = globalThis.ResizeObserver

// jsdom has the dialog element but does not implement its modal lifecycle.
HTMLDialogElement.prototype.showModal = function () { this.open = true }
HTMLDialogElement.prototype.close = function () { this.open = false }

// Unmount every wrapper after its test, so window listeners and timers do
// not keep the worker open past teardown.
enableAutoUnmount(afterEach)
