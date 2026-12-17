<template>
  <dialog
    ref="dialog"
    data-search-panel
    aria-label="Global search"
    class="fixed inset-0 mx-auto h-full max-h-none w-full max-w-app bg-chrome open:flex flex-col pt-safe-top backdrop:bg-transparent"
    @cancel.prevent="$emit('close')"
    @keydown="wrapTab"
  >
    <div class="w-full flex items-center gap-3 px-4 py-3">
      <button
        type="button"
        aria-label="Close search"
        class="h-slot w-slot flex-none rounded-full bg-white/10 text-chrome-icon text-base font-bold"
        @click="$emit('close')"
      >
        ←
      </button>

      <form
        aria-label="Search"
        class="flex-1"
        @submit.prevent="$emit('search', address, q)"
      >
        <SearchBox
          ref="box"
          v-model="q"
          scope="global"
          aria-label="Search input"
          autofocus
        />
      </form>
    </div>

    <div
      data-search-results
      tabindex="-1"
      class="flex-1 bg-page overflow-y-auto pb-safe-bottom"
    >
      <div>
        <p
          v-if="!q.trim()"
          class="px-4 py-5 text-body text-ink-secondary"
        >
          Paste an RSS URL to follow something new, or type to search the feeds
          and entries you already have.
        </p>

        <template v-else>
          <template v-if="address">
            <h2 :class="HEADING">
              Open as a feed
            </h2>
            <ListRow
              :title="q.trim()"
              meta="Try this address"
              :to="`/${address}`"
              @click.capture="openFeed($event, address)"
            />
          </template>

          <template v-if="matchingFeeds.length">
            <h2 :class="HEADING">
              Your feeds
            </h2>
            <ListRow
              v-for="feed in matchingFeeds"
              :key="`search-feed-${feed.id}`"
              :title="app.queries.titleForFeed(feed)"
              :meta="`${app.queries.entriesForFeed(identity, feed).length} items`"
              :to="`/${app.queries.urlForFeed(feed)}`"
              @click.capture="openFeed($event, app.queries.urlForFeed(feed))"
            />
          </template>

          <template v-if="matchingEntries.length">
            <h2 :class="HEADING">
              In your entries
            </h2>
            <ListRow
              v-for="entry in matchingEntries"
              :key="`search-entry-${entry.id}`"
              :title="app.queries.titleForEntry(entry)"
              :meta="metaFor(entry)"
              action
              @click="$emit('open-entry', entry)"
            />
          </template>

          <p
            v-if="!address && !matchingFeeds.length && !matchingEntries.length"
            class="px-4 py-5 text-body text-ink-secondary"
          >
            Nothing matches “{{ q.trim() }}”. Paste an RSS URL to follow something
            new.
          </p>
        </template>
      </div>
    </div>
  </dialog>
</template>

<script>
import SearchBox from '../search-box/component.vue'
import ListRow from '../list-row/component.vue'

const HEADING = 'px-4 pt-5 pb-2 text-tiny font-bold tracking-widest uppercase text-ink-subtle'
const LIMIT = 20

export default {
  components: { SearchBox, ListRow },
  props: {
    app: { type: Object, default: null },
    identity: { type: Object, default: null },
    initialQuery: { type: String, default: '' }
  },
  emits: ['search', 'close', 'open-entry'],
  data () {
    return { q: this.initialQuery, HEADING }
  },
  computed: {
    needle () {
      return this.q.trim().toLowerCase()
    },

    address () {
      const input = this.q.trim()
      if (!input || /\s/.test(input)) return ''

      const hasScheme = /^https?:\/\//i.test(input)
      const address = hasScheme ? input : `https://${input}`

      if (!hasScheme && !/^[^/:?#@\\]+\.[^/:?#@\\]+(?::\d+)?(?:[/?#]|$)/.test(input)) return ''

      try {
        return new URL(address).href
      } catch {
        return ''
      }
    },

    feeds () {
      if (!this.app || !this.identity) return []

      return this.app.queries.feedsForIdentity(this.identity) || []
    },

    matchingFeeds () {
      return this.feeds.filter((feed) => {
        return `${this.app.queries.titleForFeed(feed)}`.toLowerCase().includes(this.needle)
      })
    },

    // Stops at the twentieth match rather than titling all of them first: a
    // keystroke used to read every entry title in the identity to throw all
    // but twenty away.
    matchingEntries () {
      if (!this.app || !this.identity) return []

      const entries = this.app.queries.entriesForIdentity(this.identity) || []
      const found = []

      for (let i = 0; i < entries.length && found.length < LIMIT; i++) {
        const title = `${this.app.queries.titleForEntry(entries[i])}`.toLowerCase()

        if (title.includes(this.needle)) found.push(entries[i])
      }

      return found
    }
  },
  mounted () {
    this.$refs.dialog.showModal()
    this.$refs.box.focus()
  },
  beforeUnmount () {
    this.$refs.dialog.close()
  },
  methods: {
    openFeed (event, address) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

      // A normal click uses the search navigation before RouterLink handles it.
      event.preventDefault()
      this.$emit('search', address, this.q)
    },

    wrapTab (event) {
      if (event.key !== 'Tab') return

      const stops = this.$refs.dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href]')
      const first = stops[0]
      const last = stops[stops.length - 1]
      const boundary = event.shiftKey ? first : last

      if (event.target !== boundary) return

      event.preventDefault()
      const next = event.shiftKey ? last : first
      next.focus()
    },

    feedFor (entry) {
      return this.app.queries.feedForIdentity(this.identity, entry.feedId)
    },

    metaFor (entry) {
      const feed = this.feedFor(entry)
      const title = feed ? `${this.app.queries.titleForFeed(feed)} · ` : ''

      return `${title}${this.app.queries.niceDateForEntry(entry)}`
    }
  }
}
</script>
