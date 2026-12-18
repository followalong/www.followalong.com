const SAVED = '/signals/saved'

const DESTINATIONS = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/following', label: 'Feeds', icon: 'feeds' },
  { to: SAVED, label: 'Saved', icon: 'saved' },
  { to: '/marketplace', label: 'Marketplace', icon: 'marketplace' },
  { to: '/settings', label: 'You', icon: 'you' }
]

// A sub-page keeps its parent tab lit.
const UNDER_YOU = ['/settings', '/help', '/about', '/terms', '/privacy', '/storage', '/add-ons']

const OWNED_BY = {
  '/': (path) => path === '/' || (path.startsWith('/signals') && path !== SAVED),
  '/following': (path) => /^\/story-coverage\/?$/.test(path) || path.startsWith('/following') || path.startsWith('/http'),
  [SAVED]: (path) => path === SAVED,
  '/marketplace': (path) => /^\/marketplace\/?$/i.test(path),
  '/settings': (path) => UNDER_YOU.some((prefix) => path.startsWith(prefix))
}

export default DESTINATIONS

export { DESTINATIONS, OWNED_BY }
