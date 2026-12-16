// Groups entries about one story by the uncommon words their headlines share.
// A wrong group is worse than a missed one, so every doubt leaves them apart.
const WORD = /[\p{L}\p{N}][\p{L}\p{N}']*/gu
const WHOLE_WORD = /([\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*)/u

const HOUR = 60 * 60 * 1000
const TITLE_WEIGHT = 2

// A word in more entries than this says nothing about which story it is.
const COMMON_SHARE = 0.02
const COMMON_FLOOR = 10

// English prose runs near 40% stop words, and other languages under 5%.
const ENGLISH_SHARE = 0.12

const wordsIn = (text) => text.toLowerCase().replace(/’/g, "'").match(WORD) || []

const stem = (word) => word.replace(/'s$/, '').replace(/ies$/, 'y').replace(/(\w{3})s$/, '$1')

const termsIn = (text, stopWords) => {
  return new Set(wordsIn(text).filter((word) => word.length > 1 && !stopWords.has(word)).map(stem))
}

const sameList = (a, b) => a.length === b.length && a.every((item, index) => item === b[index])

const countSources = (items) => new Set(items.map(({ source }) => source)).size

// Items are { id, source, title, text, time }. Answers with the groups that
// two or more sources share, each oldest first.
const group = (items, termsOf, { hours, similarity, sharedWords }) => {
  const uses = new Map()

  items.forEach((item) => termsOf(item).all.forEach((term) => uses.set(term, (uses.get(term) || 0) + 1)))

  const common = Math.max(COMMON_FLOOR, items.length * COMMON_SHARE)

  const docs = items.map((item) => {
    const { all, title } = termsOf(item)
    const weights = new Map()
    let sum = 0

    all.forEach((term) => {
      const weight = Math.log(items.length / uses.get(term)) * (title.has(term) ? TITLE_WEIGHT : 1)

      weights.set(term, weight)
      sum += weight * weight
    })

    return { item, weights, size: Math.sqrt(sum), rare: [...title].filter((term) => uses.get(term) <= common) }
  })

  const likeness = (a, b) => {
    const [few, many] = a.weights.size < b.weights.size ? [a, b] : [b, a]
    let dot = 0

    few.weights.forEach((weight, term) => { dot += weight * (many.weights.get(term) || 0) })

    return dot / (a.size * b.size)
  }

  const groups = []
  const byTerm = new Map()

  docs.forEach((doc) => {
    // How many uncommon headline words this shares with each earlier entry.
    const shared = new Map()

    doc.rare.forEach((term) => (byTerm.get(term) || []).forEach((other) => shared.set(other, (shared.get(other) || 0) + 1)))

    let best = null
    let bestScore = 0

    new Set([...shared.keys()].map((other) => other.group)).forEach((candidate) => {
      if (doc.item.time - candidate[0].item.time > hours * HOUR) return
      if (!candidate.every((member) => shared.get(member) >= sharedWords)) return

      const score = Math.min(...candidate.map((member) => likeness(doc, member)))

      if (score >= similarity && score > bestScore) {
        best = candidate
        bestScore = score
      }
    })

    if (!best) groups.push(best = [])

    best.push(doc)
    doc.group = best
    doc.rare.forEach((term) => byTerm.has(term) ? byTerm.get(term).push(doc) : byTerm.set(term, [doc]))
  })

  return groups.map((docs) => docs.map(({ item }) => item)).filter((items) => countSources(items) > 1)
}

// The finder remembers each item's words, and its last answer: marking an
// entry as read asks again about the same items.
export default (options) => {
  const stopWords = new Set(options.stopWords)
  const known = new WeakMap()
  let last = { items: [], groups: [] }

  const termsOf = (item) => {
    if (!known.has(item)) {
      const title = termsIn(item.title, stopWords)

      known.set(item, { title, all: new Set([...title, ...termsIn(item.text, stopWords)]) })
    }

    return known.get(item)
  }

  return (found) => {
    const items = found.filter(({ time, title }) => time && title)
      .sort((a, b) => a.time - b.time || (a.id < b.id ? -1 : 1))

    if (!sameList(items, last.items)) last = { items, groups: group(items, termsOf, options) }

    return last.groups
  }
}

// The headline cut into parts that join back to the whole.
const partsOf = (title, words) => {
  return title.split(WHOLE_WORD)
    .map((text, index) => ({ text, marked: index % 2 === 1 && words.has(text.toLowerCase().replace(/’/g, "'")) }))
    .filter(({ text }) => text)
}

const isEnglish = ({ language, title, text }, { stopWords }) => {
  if (language) return /^en\b/i.test(language)

  const words = wordsIn(`${title} ${text}`)

  return words.filter((word) => stopWords.includes(word)).length > words.length * ENGLISH_SHARE
}

export { isEnglish, partsOf }
