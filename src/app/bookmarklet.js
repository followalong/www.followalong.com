// Home's ?feedUrl= decodes the address and opens its feed preview.
export function followUrl (origin, pageUrl) {
  return `${origin}/?feedUrl=${encodeURIComponent(pageUrl.split('#')[0])}`
}

export function bookmarkletHref (origin) {
  const body = `window.open(${JSON.stringify(origin + '/?feedUrl=')}+encodeURIComponent(location.href.split('#')[0]),'_blank')`

  return 'javascript:' + encodeURIComponent(body)
}

// A bookmarks bar exists only in a desktop browser, not in the native apps.
export function showBookmarklet (win) {
  return !win.__TAURI__ && !!win.matchMedia?.('(hover: hover) and (pointer: fine)').matches
}
