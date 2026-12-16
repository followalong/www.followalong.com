import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import Tone, { TONES, slotFor } from './tone.js'

describe('Tone', () => {
  let workers

  const createWorker = () => {
    const worker = { postMessage: vi.fn(), terminate: vi.fn() }

    workers.push(worker)

    return worker
  }

  const tone = () => new Tone({ createWorker })
  const say = (data) => workers[workers.length - 1].onmessage({ data })

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    workers = []
  })

  afterEach(() => vi.useRealTimers())

  test('loads nothing until this device allows it', () => {
    const one = tone()

    one.want(['Bad news'])
    expect(workers).toHaveLength(0)

    one.allow()
    expect(one.status).toEqual('loading')
    expect(workers[0].postMessage).toHaveBeenCalledWith('Bad news')
  })

  test('loads nothing while there is nothing to judge', () => {
    tone().allow()
    expect(workers).toHaveLength(0)
  })

  test('asks about a headline once, and remembers the answer after a restart', () => {
    const one = tone()

    one.allow()
    one.want(['Bad news'])
    one.want(['Bad news'])
    expect(workers[0].postMessage).toHaveBeenCalledTimes(1)

    say({ title: 'Bad news', score: -0.9 })

    const next = tone()

    next.want(['Bad news'])
    expect(next.scoreFor('Bad news')).toEqual(-0.9)
    expect(workers).toHaveLength(1)
  })

  test('says how far the download is', () => {
    const one = tone()

    one.allow()
    one.want(['Bad news'])
    say({ progress: 43 })

    expect(one.progress).toEqual(43)
  })

  test('does not load again by itself after loading closed the app', () => {
    const one = tone()

    one.allow()
    one.want(['Bad news'])
    say({ downloaded: true })

    const reopened = tone()

    reopened.want(['Bad news'])
    expect(reopened.status).toEqual('off')
    expect(workers).toHaveLength(1)
  })

  test('tries again at the next start when the app closed during the download', () => {
    const one = tone()

    one.allow()
    one.want(['Bad news'])
    say({ progress: 43 })

    expect(tone().status).toEqual('on')
  })

  test('stops after a failure until it is asked again', () => {
    const one = tone()

    one.allow()
    one.want(['Bad news'])
    say({ failed: 'offline' })
    one.want(['More news'])

    expect(one.status).toEqual('failed')
    expect(workers).toHaveLength(1)

    one.allow()
    expect(workers[1].postMessage).toHaveBeenCalledTimes(2)
  })

  test('lets the model go when there is nothing left to judge', () => {
    const one = tone()

    one.allow()
    one.want(['Bad news'])
    say({ title: 'Bad news', score: -0.9 })
    vi.runAllTimers()
    expect(workers[0].terminate).toHaveBeenCalled()

    one.want(['More news'])
    expect(workers).toHaveLength(2)
  })

  test('forgets its scores and its permission', () => {
    const one = tone()

    one.allow()
    one.want(['Bad news'])
    say({ title: 'Bad news', score: -0.9 })
    one.forget()

    expect(one.scoreFor('Bad news')).toBeUndefined()
    expect(tone().status).toEqual('off')
    expect(tone().scoreFor('Bad news')).toBeUndefined()
  })
})

describe('slotFor', () => {
  test('names the tone of a score', () => {
    expect([-0.9, -0.3, -0.25, 0, 0.25, 0.3, 0.9].map((score) => TONES[slotFor(score)]))
      .toEqual(['Negative', 'Slightly negative', 'Neutral', 'Neutral', 'Neutral', 'Slightly positive', 'Positive'])
  })
})
