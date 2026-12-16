// "feeds.bbc.co.uk" and "www.bbc.co.uk" are one site. Some countries put a
// level such as co or com before the name.
const SECOND_LEVEL = /^(ac|co|com|edu|gov|net|org)$/

export default (url) => {
  let host

  try {
    host = new URL(url).hostname
  } catch (e) {
    return ''
  }

  const parts = host.split('.')
  const isLong = parts.length > 2 && parts[parts.length - 1].length === 2 && SECOND_LEVEL.test(parts[parts.length - 2])

  return parts.slice(isLong ? -3 : -2).join('.')
}

const letters = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

// Feed titles wrap the name of the source in others: "Home - CBSNews.com".
const sourceName = (title, site) => {
  if (!site) return title

  const label = site.split('.')[0].replace(/-/g, '')
  const name = title.split(/\s+[-–—|>»]\s+|\s*:\s+/)
    .map((part) => part.trim().replace(/\.(com|org|net)$/i, ''))
    .find((part) => {
      const plain = letters(part)

      return plain.length > 2 && part.length <= 20 && (plain.startsWith(label) || label.startsWith(plain))
    })

  return name || site
}

export { sourceName }
