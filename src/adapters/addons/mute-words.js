import { plainText } from '../../queries/presenters/excerpt.js'

const normalize = (text) => text.normalize('NFC')
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const word = '\\p{L}\\p{M}\\p{N}\\p{Pc}'

export default function muteWords ({ words, enabled }) {
  if (enabled === false || typeof words !== 'string') return

  const terms = words.split(',').map((term) => normalize(term.trim())).filter(Boolean)
  if (!terms.length) return

  const pattern = new RegExp(`(?:^|[^${word}])(?:${terms.map(escape).join('|')})(?![${word}])`, 'iu')

  return (entry, queries) => {
    const matches = (text) => pattern.test(normalize(plainText(text)))

    return matches(queries.titleForEntry(entry) || '') || matches(queries.rawContentForEntry(entry))
  }
}
