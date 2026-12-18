/* global globalThis */
const POSITIVE = new Set('achieve achievement award breakthrough celebrate champion cure gain happy improve praise relief rescue success triumph victory win wins won'.split(' '))
const NEGATIVE = new Set('abuse attack crisis danger dead death defeat disaster fail failed fraud harm hate killed killing loss murder racist scandal stolen tragedy violence war worst'.split(' '))

const scoreFor = (title) => {
  const words = title.toLowerCase().match(/[a-z]+/g) || []
  const score = words.reduce((sum, word) => sum + Number(POSITIVE.has(word)) - Number(NEGATIVE.has(word)), 0)

  return Math.sign(score) / 2
}

// Evenly spaced, so that no source sits where its words say it does not.
const TONES = ['Negative', 'Slightly negative', 'Neutral', 'Slightly positive', 'Positive']
const SOME = 0.25
const STRONG = 0.6

const slotFor = (score) => {
  if (Math.abs(score) <= SOME) return 2

  return 2 + Math.sign(score) * (Math.abs(score) > STRONG ? 2 : 1)
}

// Try both stores independently. A later start can retry a failed removal.
const clearOldTone = async (device = globalThis) => {
  try {
    device.localStorage.removeItem('follow-along-tone')
    device.localStorage.removeItem('follow-along-tone-scores')
  } catch (e) {}

  try {
    if (device.caches) await device.caches.delete('follow-along-tone')
  } catch (e) {}
}

export { TONES, slotFor, scoreFor, clearOldTone }
