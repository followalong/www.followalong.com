/* global globalThis */
import MODEL_CACHE from './tone-cache.js'

// The tone of a headline, judged by a small model in a worker on this device.
const SCORES = 'follow-along-tone-scores'
const STATE = 'follow-along-tone'

const KEEP_SCORES = 1000

// The model holds a few hundred megabytes while its worker lives.
const IDLE_MS = 30000

// Evenly spaced, so that no source sits where its words say it does not.
const TONES = ['Negative', 'Slightly negative', 'Neutral', 'Slightly positive', 'Positive']
const SOME = 0.25
const STRONG = 0.6

const slotFor = (score) => {
  if (Math.abs(score) <= SOME) return 2

  return 2 + Math.sign(score) * (Math.abs(score) > STRONG ? 2 : 1)
}

const createWorker = () => new Worker(new URL('./tone.worker.js', import.meta.url), { type: 'module' })

const read = (key, otherwise) => {
  try {
    return JSON.parse(globalThis.localStorage.getItem(key)) || otherwise
  } catch (e) {
    return otherwise
  }
}

const write = (key, value) => {
  try {
    globalThis.localStorage.setItem(key, JSON.stringify(value))
  } catch (e) {}
}

// `status` is what the reader sees: off, on, loading or failed. On disk there
// is only whether this device may load the model. An add-on syncs to every
// device, and each one has to agree to the download for itself.
class Tone {
  constructor (options = {}) {
    this.createWorker = options.createWorker || createWorker
    this.scores = new Map(read(SCORES, []))
    this.waiting = new Set()
    this.progress = 0
    this.worker = null
    this.status = read(STATE, '') === 'on' ? 'on' : 'off'
  }

  scoreFor (title) {
    return this.scores.get(title)
  }

  allow () {
    this.status = 'on'
    write(STATE, 'on')
    this._start()
  }

  want (titles) {
    titles.filter((title) => !this.scores.has(title) && !this.waiting.has(title)).forEach((title) => {
      this.waiting.add(title)
      if (this.worker) this.worker.postMessage(title)
    })

    if (this.status === 'on') this._start()
  }

  forget () {
    this._stop()
    this.waiting.clear()
    this.scores.clear()
    this.status = 'off'

    try {
      [SCORES, STATE].forEach((key) => globalThis.localStorage.removeItem(key))
      globalThis.caches.delete(MODEL_CACHE).catch(() => {})
    } catch (e) {}
  }

  _start () {
    if (this.worker || !this.waiting.size) return

    try {
      this.worker = this.createWorker()
    } catch (e) {
      return this._fail()
    }

    this.status = 'loading'
    this.progress = 0
    this.worker.onmessage = ({ data }) => this._hear(data)
    this.worker.onerror = () => this._fail()
    this.waiting.forEach((title) => this.worker.postMessage(title))
  }

  _hear ({ title, score, progress, downloaded, failed }) {
    if (failed) return this._fail()
    if (progress !== undefined) this.progress = progress

    // A phone that runs out of memory here kills the page and opens it again,
    // which would load the model again. So permission is put down first and
    // picked up once the model has answered.
    if (downloaded) {
      this.progress = 100
      write(STATE, '')
    }

    if (title === undefined) return

    this.status = 'on'
    this.waiting.delete(title)
    this.scores.set(title, score)
    write(STATE, 'on')
    write(SCORES, [...this.scores].slice(-KEEP_SCORES))

    clearTimeout(this.idle)
    if (!this.waiting.size) this.idle = setTimeout(() => this._stop(), IDLE_MS)
  }

  _fail () {
    this._stop()
    this.status = 'failed'
  }

  _stop () {
    clearTimeout(this.idle)
    if (this.worker) this.worker.terminate()
    this.worker = null
  }
}

export default Tone
export { TONES, slotFor }
