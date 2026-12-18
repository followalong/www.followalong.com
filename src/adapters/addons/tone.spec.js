/* global globalThis */
import { scoreFor, clearOldTone, TONES, slotFor } from './tone.js'

beforeEach(() => localStorage.clear())

test('scores whole words, ignoring case and balancing matches', () => {
  expect(scoreFor('Team WINS!')).toEqual(0.5)
  expect(scoreFor('War and fraud')).toEqual(-0.5)
  expect(scoreFor('Relief after attack')).toEqual(0)
  expect(scoreFor('Awarded for hardware')).toEqual(0)
  expect(scoreFor('')).toEqual(0)
  expect([-0.5, 0, 0.5].map((score) => TONES[slotFor(score)])).toEqual(['Slightly negative', 'Neutral', 'Slightly positive'])
})

test('clears only legacy tone data', async () => {
  localStorage.setItem('follow-along-tone', '"on"')
  localStorage.setItem('follow-along-tone-scores', '[["Team wins",-1]]')
  localStorage.setItem('other', 'keep')
  const deleted = []
  const caches = { delete: async (key) => deleted.push(key) }

  await clearOldTone({ localStorage, caches })

  expect(localStorage.getItem('follow-along-tone')).toBeNull()
  expect(localStorage.getItem('follow-along-tone-scores')).toBeNull()
  expect(localStorage.getItem('other')).toEqual('keep')
  expect(deleted).toEqual(['follow-along-tone'])
})

test('tries each store even when the other is unavailable', async () => {
  const deleted = []
  await clearOldTone({
    get localStorage () { throw new Error('Storage blocked') },
    caches: { delete: async (key) => deleted.push(key) }
  })
  expect(deleted).toEqual(['follow-along-tone'])

  localStorage.setItem('follow-along-tone', '"on"')
  await clearOldTone({ localStorage, caches: { delete: async () => { throw new Error('Cache blocked') } } })
  expect(localStorage.getItem('follow-along-tone')).toBeNull()
  await clearOldTone(globalThis)
})
