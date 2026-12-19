// Every outline with an xmlUrl is a feed, wherever it sits. Folders are the
// outlines around it, and this app has signals rather than folders, so they
// are walked through and forgotten.
const feedsFromOpml = (text) => {
  const doc = new DOMParser().parseFromString(`${text || ''}`, 'text/xml')

  const feeds = Array.from(doc.querySelectorAll('outline[xmlUrl]')).map((outline) => {
    const url = outline.getAttribute('xmlUrl')

    return { url, title: outline.getAttribute('title') || outline.getAttribute('text') || url }
  })

  if (!feeds.length) throw new Error('That does not look like an OPML file.')

  return feeds
}

const escape = (value) => `${value}`
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;')

// [{ url, title, link }] as OPML 2.0, flat: this app has no folders to keep.
export const toOpml = (feeds) => {
  const outlines = feeds.map(({ url, title, link }) => {
    const site = link ? ` htmlUrl="${escape(link)}"` : ''

    return `    <outline type="rss" text="${escape(title)}" title="${escape(title)}" xmlUrl="${escape(url)}"${site}/>`
  })

  return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head><title>FollowAlong feeds</title></head>
  <body>
${outlines.join('\n')}
  </body>
</opml>
`
}

export default feedsFromOpml
