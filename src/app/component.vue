<template>
  <div
    v-if="!isLoading"
    class="min-h-screen w-full max-w-app mx-auto flex flex-col bg-page"
  >
    <AppBar
      :title="title"
      :back="back"
      :history-back="searchFeed && !!$route.params.feedUrl"
    >
      <template #nav>
        <div class="hidden md:block px-4 pb-2">
          <NavTabs
            on="chrome"
            :home-path="homePath"
            class="justify-between"
            @reselect="returnToTop"
          />
        </div>
      </template>
      <template #action>
        <!-- A page that has actions of its own hands the shell a way to open
 them; the bar outlives the page, so the page takes it back on the way out. -->
        <button
          v-if="pageMenu"
          type="button"
          aria-label="Feed menu"
          class="h-touch w-touch flex items-center justify-center text-chrome-icon"
          @click="pageMenu()"
        >
          <span class="h-slot w-slot rounded-full bg-white/10 flex items-center justify-center">
            <svg
              class="h-4 w-4"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M3 6h14M3 10h14M3 14h14" />
            </svg>
          </span>
        </button>

        <button
          ref="searchButton"
          data-search-opener
          type="button"
          aria-label="Open search"
          class="h-touch w-touch -mr-2 flex items-center justify-end text-chrome-icon"
          @click="openSearch($event.currentTarget)"
        >
          <span class="h-slot w-slot rounded-full bg-white/10 flex items-center justify-center">
            <svg
              class="h-4 w-4"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <circle
                cx="9"
                cy="9"
                r="6"
              />
              <path d="M14 14l4 4" />
            </svg>
          </span>
        </button>
      </template>
    </AppBar>

    <SearchPanel
      v-if="searchQuery !== null"
      :key="searchVisit"
      :app="app"
      :identity="identity"
      :initial-query="searchQuery"
      @close="closeSearch"
      @search="onSearch"
      @open-entry="openSearchEntry"
    />

    <EntryReader
      v-if="searchEntry"
      :app="app"
      :identity="identity"
      :open="readingSearchEntry"
      :entry-id="`${searchEntry.id}`"
      :title="queries.titleForEntry(searchEntry)"
      :meta="searchEntryMeta"
      :content="searchEntryHtml"
      :link="queries.linkForEntry(searchEntry) || ''"
      @close="closeSearchEntry"
      @skip="closeSearchEntry"
      @done="finishSearchEntry"
    />

    <main
      ref="main"
      tabindex="-1"
      class="flex-1 w-full pb-tab-bar md:pb-0"
    >
      <router-view
        :app="app"
        :identity="identity"
        @play="play"
      />
    </main>

    <PipPlayer
      v-if="playing"
      :title="queries.titleForEntry(playing)"
      :history="playHistory"
      :now-playing-id="`${playing.id}`"
      @close="playing = null"
      @select="play(playingEntries[$event.id])"
    >
      <iframe
        v-if="playingIsEmbed"
        :src="playingSrc"
        class="h-full w-full"
        frameborder="0"
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
        allowfullscreen
      />
      <video
        v-else
        ref="pipVideo"
        :src="playingSrc"
        class="h-full w-full"
        controls
        autoplay
        playsinline
        @play="commands.keepScreenAwake(screen)"
        @pause="commands.letScreenSleep(screen)"
        @ended="commands.letScreenSleep(screen)"
      />
    </PipPlayer>

    <Sheet
      :open="!!handoff"
      title="Set up this device"
      @close="handoff = null"
    >
      <p class="text-body text-ink-secondary">
        This code came from another device that is backing up to
        {{ handoff && handoff.d && handoff.d.bucket }}. Setting up reads that
        backup and makes this device the same identity.
      </p>

      <p
        v-if="appLink"
        class="mt-3 text-body text-ink-secondary"
      >
        If this phone or Mac has the Follow Along app, open the code there.
        Set it up sets up this browser instead.
      </p>

      <p
        v-if="handoffError"
        class="mt-3 text-body text-danger"
      >
        {{ handoffError }}
      </p>

      <template #footer>
        <Button
          class="flex-1"
          aria-label="Set it up"
          @click="setUp"
        >
          {{ settingUp ? 'Setting up…' : 'Set it up' }}
        </Button>
        <a
          v-if="appLink"
          data-app-link
          :href="appLink"
          aria-label="Open in the app"
          class="flex-1 rounded-lg px-4 py-2.5 text-body font-semibold text-center border border-hairline-outline text-ink-body"
        >
          Open in the app
        </a>
      </template>
    </Sheet>

    <NavTabs
      on="surface"
      :home-path="homePath"
      class="fixed bottom-0 inset-x-0 mx-auto w-full max-w-app z-30 border-t border-hairline-strong bg-white pt-3 pb-tab-bar-foot md:hidden"
      @reselect="returnToTop"
    />
  </div>
</template>

<script>
import AppBar from './components/app-bar/component.vue'
import NavTabs from './components/nav-tabs/component.vue'
import SearchPanel from './components/search-panel/component.vue'
import EntryReader from './components/entry-reader/component.vue'
import PipPlayer from './components/pip-player/component.vue'
import Sheet from './components/sheet/component.vue'
import Button from './components/button/component.vue'
import { decodeHandoff, encodeHandoff } from '../queries/handoff.js'
import links, { holdLinks, releaseLinks } from '../queries/links.js'
import openPage from './open-page.js'
import saveFile from './save-file.js'
import shareLink from './share-link.js'
import AppBadge from './app-badge.js'
import ScrollRead from './scroll-read.js'
import Commands from '../commands/index.js'
import MultiEventStore from '../state/multi-event-store.js'
import VERSION from '../state/version.js'
import runners from '../state/runners.js'
import Queries from '../queries/index.js'
import WakeLock from '../adapters/wake-lock.js'
import KeychainAdapter from '../adapters/keychain.js'
import Registry from '../adapters/registry.js'
import { clearOldTone } from '../adapters/addons/tone.js'
import buildFetch from '../adapters/fetch.js'
import { AwsClient } from 'aws4fetch'

const POLL_INTERVAL = 5 * 60 * 1000
let POLL_TIMEOUT
let POLL_IN_FLIGHT = null

// Every page gets its title and, on a sub-page, its back target from here, so
// the bar stays pixel-identical instead of each view rolling its own header.
const PAGES = {
  '/': { title: 'Follow Along' },
  '/following': { title: 'Feeds you follow' },
  '/story-coverage': { title: 'Story Coverage', back: '/following' },
  '/marketplace': { title: 'Add-ons', back: '/signals/home' },
  '/settings': { title: 'You' },
  '/help': { title: 'Help', back: '/settings' },
  '/help/keyboard': { title: 'Keyboard guide', back: '/help' },
  '/about': { title: 'About', back: '/settings' },
  '/terms': { title: 'Terms', back: '/settings' },
  '/privacy': { title: 'Privacy', back: '/settings' },
  '/add-ons': { title: 'Add-ons', back: '/settings' },
  '/storage': { title: 'Your own storage', back: '/settings' }
}

export default {
  components: {
    AppBar,
    NavTabs,
    SearchPanel,
    EntryReader,
    PipPlayer,
    Sheet,
    Button
  },
  props: {
    state: {
      type: Object,
      default: () => new MultiEventStore('follow-along', VERSION, runners)
    },
    fetch: {
      type: Function,
      default: buildFetch((url, options) => window.fetch(url, options))
    },
    automaticFetch: {
      type: Boolean,
      default: true
    },
    confirm: {
      type: Function,
      default: (question) => {
        return new Promise((resolve, reject) => {
          window.confirm(question) ? resolve() : reject(new Error('Not confirmed'))
        })
      }
    },
    scrollTo: {
      type: Function,
      default: (...args) => window.scrollTo(...args)
    },
    wakeLock: {
      type: Object,
      default: () => new WakeLock({ navigator: window.navigator, document: window.document })
    },
    prompt: {
      type: Function,
      default: (question) => window.prompt(question)
    },
    copyToClipboard: {
      type: Function,
      default: (text) => navigator.clipboard.writeText(text)
    },
    keychainName: {
      type: String,
      default: KeychainAdapter.DEFAULT_NAME
    },
    // Handed in by main.js, which takes it off the URL before the first
    // navigation can lose it.
    handoffHash: {
      type: String,
      default: ''
    },
    // A SigV4 signer over the browser's own fetch. Small enough to bundle
    // with everything else, so a bucket costs no extra request.
    awsClient: {
      type: Function,
      default: (config) => new AwsClient(config)
    },
    // How often an open window asks the bucket what another device wrote, and
    // how long it rests after an answer before asking again.
    // The browser's own fetch, for the hosted account. Not `fetch` above,
    // which answers in the shape a feed poll reads.
    hostedFetch: {
      type: Function,
      default: (url, init) => window.fetch(url, init)
    },
    // The add-on registry's own fetch, which no feed proxy sits in front of.
    registryFetch: {
      type: Function,
      default: (url) => window.fetch(url)
    },
    openPage: {
      type: Function,
      default: openPage
    },
    // (name, text) => a promise of whether the file left: a download, or the
    // share sheet on a phone and in the native builds.
    saveFile: {
      type: Function,
      default: saveFile
    },
    // (title, url, { copy }) => a promise of 'shared', 'cancelled' or 'copied'.
    shareLink: {
      type: Function,
      default: shareLink
    },
    // The App Store, where the iOS build's StoreKit plugin puts it. Its
    // presence is how the app knows it is the iOS build; everywhere else null.
    storekit: {
      type: Object,
      default: () => (window.__TAURI__ && window.__TAURI__.storekit) || null
    },
    // Only the iOS build has StoreKit and the native badge commands.
    appBadge: {
      type: Object,
      default: () => new AppBadge({
        invoke: window.__TAURI__ && window.__TAURI__.storekit ? window.__TAURI__.core.invoke : null,
        browser: window.navigator,
        storage: window.localStorage
      })
    },
    scrollRead: {
      type: Object,
      default: () => new ScrollRead({ storage: window.localStorage })
    },
    pullEveryMs: {
      type: Number,
      default: 60000
    },
    pullGapMs: {
      type: Number,
      default: 5000
    }
  },
  data () {
    window.followAlong = this
    const keychain = new KeychainAdapter({ prompt: this.prompt, name: this.keychainName })
    const queries = new Queries({
      fetch: this.fetch,
      state: this.state,
      awsClient: this.awsClient,
      hostedFetch: this.hostedFetch,
      registry: new Registry({ fetch: this.registryFetch })
    })
    const commands = new Commands({
      fetch: this.fetch,
      state: this.state,
      queries,
      keychain,
      scrollTo: this.scrollTo,
      wakeLock: this.wakeLock,
      copyToClipboard: this.copyToClipboard,
      hostedFetch: this.hostedFetch,
      storekit: this.storekit,
      pullEveryMs: this.pullEveryMs,
      pullGapMs: this.pullGapMs
    })

    // A pending account takeover can finish behind the page, on a pull or at
    // boot, and the identity it adopts is the one to read from then on.
    commands.onAdopt = (identity) => this.setIdentity(identity)

    return {
      app: this,
      queries,
      commands,
      isLoading: true,
      identity: null,
      pageTitle: '',
      pageMenu: null,
      searchOpener: null,
      searchQuery: null,
      searchVisit: 0,
      searchFeed: false,
      searchEntry: null,
      readingSearchEntry: false,
      handoff: decodeHandoff(this.handoffHash),
      handoffError: '',
      links,
      settingUp: false,
      playing: null,
      playHistory: [],
      playingEntries: {},
      // Names the picture-in-picture window as one of the things that can be
      // playing, so closing it hands back only what it took.
      screen: {}
    }
  },
  computed: {
    homePath () {
      const signal = this.identity && this.queries.defaultSignalForIdentity(this.identity)
      return signal ? `/signals/${this.queries.permalinkForSignal(signal)}` : ''
    },

    searchEntryMeta () {
      const feed = this.queries.feedForIdentity(this.identity, this.searchEntry.feedId)
      const title = feed ? `${this.queries.titleForFeed(feed)} · ` : ''

      return `${title}${this.queries.niceDateForEntry(this.searchEntry)}`
    },

    searchEntryHtml () {
      if (!this.readingSearchEntry) return ''

      const content = this.queries.contentForEntry(this.searchEntry)

      return content ? this.queries.linkify(content) : ''
    },

    // The same code, addressed to the native app. Only a browser offers it,
    // and only while the sheet is open: the code is a secret.
    appLink () {
      return this.handoff && !window.__TAURI__ ? `followalong://www.followalong.com/#${encodeHandoff(this.handoff)}` : ''
    },

    page () {
      return PAGES[this.$route.path] || {}
    },
    title () {
      if (this.page.title) return this.page.title

      // A view showing something the shell cannot look up — a feed that is not
      // followed yet — names the page itself.
      if (this.pageTitle) return this.pageTitle

      const { signal, feedUrl } = this.$route.params

      if (signal) {
        const found = this.queries.signalForIdentity(this.identity, signal)
        const title = found && this.queries.titleForSignal(found)

        // "Home" beside a house-shaped logo says nothing, so the default
        // river carries the app's name. A signal someone renamed keeps theirs.
        if (!title || title === 'Home') return 'Follow Along'

        return title
      }

      if (feedUrl) {
        const feed = this.queries.feedForIdentityByUrl(this.identity, feedUrl)

        return (feed && this.queries.titleForFeed(feed)) || 'Feed'
      }

      return 'Follow Along'
    },
    playingSrc () {
      return this.playing ? this.queries.videoForEntry(this.playing) : ''
    },
    // Anything that is not a plain file has to go in an iframe.
    playingIsEmbed () {
      return !/mp4|ogg/.test(this.playingSrc)
    },
    tabTitle () {
      return this.queries.tabTitleForIdentity(this.identity)
    },
    appBadgeCount () {
      return this.queries.appBadgeCountForIdentity(this.identity, Boolean(this.storekit))
    },
    back () {
      if (this.page.back) return this.page.back

      return this.$route.params.feedUrl ? '/following' : ''
    }
  },
  watch: {
    tabTitle: {
      immediate: true,
      handler (title) { document.title = title }
    },

    appBadgeCount: {
      immediate: true,
      handler (count) { this.appBadge.show(count) }
    },

    '$route.path' () {
      this.pageTitle = ''
    },

    // A setup link that arrives while the app runs, read once, like the one
    // the app booted with.
    'links.handoff' (hash) {
      if (!hash) return

      this.handoff = decodeHandoff(hash)
      this.handoffError = ''
      links.handoff = ''
    },

    identity (val) {
      if (val && this.queries.usesRegistry(val)) this.commands.refreshRegistry()

      if (val && this.automaticFetch) {
        setTimeout(() => this.pollFeeds(), 10)
      }
    },

    // A file player says when it starts and stops, so it takes the screen for
    // itself. An embed is another origin and says nothing at all, so its
    // window being open is the only signal there is.
    playing (val) {
      if (!val) {
        this.commands.notePlaying(this.identity, null, this.screen)

        return this.commands.letScreenSleep(this.screen)
      }

      if (this.playingIsEmbed) this.commands.keepScreenAwake(this.screen)
    }
  },
  // The device already holds everything, so the bucket is asked behind the
  // painted app rather than in front of it. Waiting on the network to confirm
  // a copy that is already here bought nothing and cost the whole load.
  mounted () {
    clearOldTone()
    holdLinks()
    this.stopSearchHistory = this.$router.afterEach((to, from, failure) => {
      if (!failure) this.restoreSearch()
    })

    // A merge re-folds the log, so the identity held here is re-pointed at
    // the one that replaced it.
    this.stopPulling = this.commands.pullWhileOpen(() => this.identity, () => {
      const id = (this.identity || {}).id
      const fresh = this.queries.allIdentities().find((identity) => identity.id === id)

      if (fresh) this.setIdentity(fresh)
    })

    return this.commands.restoreFromLocal()
      .then(() => {
        if (!this.queries.allIdentities().length) {
          this.commands.addIdentity({})
        }

        this.isLoading = false
        this.setIdentity(this.queries.allIdentities()[0])
        this.restoreSearch()
        this.$nextTick(() => releaseLinks(this.$router))

        // Before anything can start a backup, so the config still describes
        // the run that died rather than this one.
        this.commands.noteRunStarted(this.identity, this.$route.path)
        this.watchForTheEnd()

        // Merging re-folds the log, which replaces every projection object,
        // and the identity held here is one of them.
        return this.commands.restoreFromRemote()
          .then(() => this.setIdentity(this.queries.allIdentities()[0]))
      })
  },
  unmounted () {
    this.gone = true

    // The sweep reschedules itself forever, and the timeout is module state
    // that outlives any one shell. Left running it wakes up every five minutes
    // to fetch feeds for an app that is not there.
    clearTimeout(POLL_TIMEOUT)
    POLL_IN_FLIGHT = null

    document.removeEventListener('visibilitychange', this.onVisibility)
    window.removeEventListener('pagehide', this.onPageHide)
    this.stopPulling()
    this.stopSearchHistory()
  },
  methods: {
    returnToTop () {
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      this.scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' })
    },

    // A run cannot report its own death, so it says goodbye on the way out and
    // anything that never said it was killed. iOS often gives only the
    // visibility change, so both are listened for.
    watchForTheEnd () {
      // Reached from a promise in `mounted`, which can settle after the shell
      // has gone. `unmounted` has already run its removals by then, so adding
      // the listeners here would leave them behind for good.
      if (this.gone) return

      this.onVisibility = () => {
        if (document.visibilityState === 'hidden') return this.commands.noteRunEnded(this.identity)

        return this.commands.noteRunResumed(this.identity)
      }
      this.onPageHide = () => this.commands.noteRunEnded(this.identity)

      document.addEventListener('visibilitychange', this.onVisibility)
      window.addEventListener('pagehide', this.onPageHide)
    },

    // The code carries the bucket's credentials, so it leaves the address bar
    // the moment it has been used.
    setUp () {
      this.settingUp = true
      this.handoffError = ''

      return this.commands.setUpFromHandoff(this.handoff)
        .then((identity) => {
          this.handoff = null
          this.setIdentity(identity)

          return this.$router.replace('/')
        })
        .catch((e) => { this.handoffError = e.message })
        .then(() => { this.settingUp = false })
    },

    // A sweep works through the feeds in series, so one over a long list is
    // still running when anything asks for another. Every feed it has not
    // reached yet still looks outdated, so a second sweep would ask for all of
    // them again: the copy from the bucket landing is enough to start one.
    pollFeeds () {
      // Asked from a timer every time, and more than one of them can be
      // pending: the identity watcher sets its own alongside the sweep's.
      // Refusing here covers all of them.
      if (this.gone) return Promise.resolve()

      const id = (this.identity || {}).id

      if (POLL_IN_FLIGHT && POLL_IN_FLIGHT.id === id) {
        return POLL_IN_FLIGHT.promise
      }

      clearTimeout(POLL_TIMEOUT)

      const done = () => {
        POLL_IN_FLIGHT = null

        // A sweep that was in flight when the shell went would otherwise
        // schedule the next one on its way out, and a timeout cleared on the
        // way out cannot catch one set after it.
        if (this.gone) return

        POLL_TIMEOUT = setTimeout(() => this.pollFeeds(), POLL_INTERVAL)
      }

      const promise = this.commands.fetchOutdatedFeeds(this.identity).then(done, done)

      POLL_IN_FLIGHT = { id, promise }

      return promise
    },
    // The window outlives the page it was started from, so the entry and its
    // history live on the shell rather than in any one view.
    play (entry) {
      this.playingEntries[entry.id] = entry
      this.playing = entry

      this.commands.notePlaying(this.identity, {
        kind: this.playingIsEmbed ? 'youtube' : 'video',
        title: this.queries.titleForEntry(entry)
      }, this.screen)
      this.playHistory = [
        { id: `${entry.id}`, title: this.queries.titleForEntry(entry), duration: '' },
        ...this.playHistory.filter((item) => item.id !== `${entry.id}`)
      ].slice(0, 6)
    },

    openSearch (opener) {
      this.searchOpener = opener
      this.searchQuery = ''
    },

    restoreSearch () {
      const { searchQuery, searchFeed } = this.$router.options.history.state
      this.searchFeed = searchFeed === true
      this.searchQuery = searchQuery ?? null
      this.searchOpener = null
      this.searchVisit++
    },

    rememberSearch (query) {
      const history = this.$router.options.history
      if (history.state.position != null) {
        history.replace(history.location, { ...history.state, searchQuery: query })
      }
    },

    async closeSearch (restoreFocus = true) {
      const opener = this.searchOpener || this.$refs.searchButton
      if (this.$router.options.history.state.searchQuery != null) this.rememberSearch(null)
      this.searchQuery = null
      if (!restoreFocus) return

      await this.$nextTick()
      if (opener?.isConnected) opener.focus()
    },

    async onSearch (address, query) {
      if (!address) return this.closeSearch()

      const history = this.$router.options.history
      const { position, searchQuery = null } = history.state
      this.rememberSearch(query)

      try {
        const failure = await this.$router.push({
          path: `/${address}`,
          // Back must restore search even if the feed is already on screen.
          force: true,
          state: { searchFeed: true }
        })
        if (!failure) {
          await this.$nextTick()
          const main = this.$refs.main
          if (main) main.focus({ preventScroll: true })
        }
      } finally {
        if (history.state.position === position && history.state.searchQuery === query) {
          this.rememberSearch(searchQuery)
        }
      }
    },

    openSearchEntry (entry) {
      this.closeSearch(false)
      this.searchEntry = entry
      this.readingSearchEntry = true
    },

    closeSearchEntry () {
      this.readingSearchEntry = false
      this.$nextTick(() => this.$refs.searchButton?.focus())
    },

    finishSearchEntry () {
      const entry = this.queries.entryForIdentity(this.identity, this.searchEntry.id)

      this.closeSearchEntry()

      if (entry && !this.queries.isEntryRead(entry)) {
        this.commands.markEntryAsReadForIdentity(this.identity, entry)
      }
    },

    setIdentity (identity) {
      this.identity = identity
    }
  }
}
</script>

<style lang="scss">
@import"./index.scss";
</style>
