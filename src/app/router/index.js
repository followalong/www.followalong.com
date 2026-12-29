import { createRouter, createWebHistory, createMemoryHistory } from 'vue-router'
import Home from '../views/home/component.vue'
import Feed from '../views/feed/component.vue'
import Following from '../views/following/component.vue'
import StoryCoverage from '../views/story-coverage/component.vue'
import Help from '../views/help/component.vue'
import KeyboardHelp from '../views/keyboard-help/component.vue'
import About from '../views/about/component.vue'
import Settings from '../views/settings/component.vue'
import Signal from '../views/signal/component.vue'
import Marketplace from '../views/marketplace/component.vue'
import Storage from '../views/storage/component.vue'
import Terms from '../views/terms/component.vue'
import RecentlyRead from '../views/recently-read/component.vue'
import Privacy from '../views/privacy/component.vue'
import { countVisit } from '../../adapters/hosted.js'

const routes = [
  {
    path: '/settings',
    component: Settings,
    props: true
  },
  {
    path: '/about',
    component: About,
    props: true
  },
  {
    path: '/help',
    component: Help,
    props: true
  },
  {
    path: '/help/keyboard',
    component: KeyboardHelp
  },
  {
    path: '/terms',
    component: Terms,
    props: true
  },
  {
    path: '/privacy',
    component: Privacy,
    props: true
  },
  {
    path: '/marketplace',
    component: Marketplace,
    props: true
  },
  {
    path: '/storage',
    component: Storage,
    props: true
  },
  {
    path: '/following',
    component: Following,
    props: true
  },
  {
    path: '/story-coverage',
    component: StoryCoverage,
    props: true
  },
  {
    path: '/recently-read',
    component: RecentlyRead,
    props: true
  },
  {
    path: '/signals/:signal',
    component: Signal,
    props: true
  },
  {
    // The same page as the marketplace, arriving with Installed already on.
    path: '/add-ons',
    component: Marketplace,
    props: true
  },
  {
    // A tracked link from a post or ad: counts one click for the name, then Home.
    path: '/go/:name',
    redirect: (to) => {
      countVisit({ fetch: window.fetch, name: to.params.name })

      return '/'
    }
  },
  {
    path: '/:feedUrl(.*)',
    component: Feed,
    props: true
  },
  {
    path: '/',
    component: Home,
    props: true
  }
]

const router = createRouter({
  history: typeof window !== 'undefined' ? createWebHistory() : createMemoryHistory(),
  // Back within one page only closes an overlay, such as the reader.
  scrollBehavior (to, from, savedPosition) {
    if (savedPosition && to.fullPath === from.fullPath) return false

    return { top: 0, behavior: 'smooth' }
  },
  routes
})

export default router

export {
  routes
}
