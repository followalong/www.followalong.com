// Picks the sentences whose words come up most in the rest of the text.
const WORD = /\p{L}[\p{L}\p{N}']*/gu

// A heading or a menu item has no full stop, and is not a sentence.
const ENDS = /\p{STerm}["'”’»)\]]*$/u

const MIN_TERMS = 3

const termsIn = (sentence, stopWords) => {
  const words = sentence.toLowerCase().replace(/’/g, "'").match(WORD) || []

  return new Set(words.filter((word) => !stopWords.has(word)))
}

const sentencesIn = (text) => {
  const segments = new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text)

  return [...new Set([...segments].map(({ segment }) => segment.trim()))].filter((sentence) => ENDS.test(sentence))
}

// `text` holds one block per line. `lead`, 0 to 1, is how much an early
// sentence is favoured. Empty when there is nothing to leave out.
export default (text, { sentences, lead, stopWords }) => {
  if (!Intl.Segmenter) return []

  const ignored = new Set(stopWords)
  const found = sentencesIn(text)
    .map((content) => ({ content, terms: termsIn(content, ignored) }))
    .filter(({ terms }) => terms.size >= MIN_TERMS)

  if (found.length <= sentences) return []

  const uses = new Map()

  found.forEach(({ terms }) => terms.forEach((term) => uses.set(term, (uses.get(term) || 0) + 1)))

  return found
    .map(({ content, terms }, index) => {
      const shared = [...terms].reduce((sum, term) => sum + uses.get(term) - 1, 0)

      return { content, index, score: shared / Math.sqrt(terms.size) * (1 + lead * (1 - index / found.length)) }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, sentences)
    .sort((a, b) => a.index - b.index)
    .map(({ content }) => content)
}
