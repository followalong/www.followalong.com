/* global globalThis */
import { webcrypto } from 'crypto'

// jsdom ships crypto.getRandomValues but no subtle; the app only ever uses
// globalThis.crypto, so give the test environment the real thing.
if (!globalThis.crypto || !globalThis.crypto.subtle) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true })
}

// jsdom lays nothing out, so it has no ResizeObserver and nothing to report.
globalThis.ResizeObserver = class {
  observe () {}
  disconnect () {}
}

// jsdom has the dialog element but does not implement its modal lifecycle.
HTMLDialogElement.prototype.showModal = function () { this.open = true }
HTMLDialogElement.prototype.close = function () { this.open = false }
