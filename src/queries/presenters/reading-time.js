import { plainText } from './excerpt.js'

const WORDS_PER_MINUTE = 230
const MIN_WORDS = 50

export default (html) => {
  if (!html) return ''

  const words = plainText(html).split(' ').filter(Boolean).length

  if (words < MIN_WORDS) return ''

  return `${Math.ceil(words / WORDS_PER_MINUTE)} min read`
}
