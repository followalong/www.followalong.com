<template>
  <div>
    <NewBar
      :app="app"
      :identity="identity"
      :entries="existingEntries"
    />

    <header class="flex flex-col gap-4 px-4 py-4 border-b border-hairline-strong">
      <div
        v-if="feed"
        class="min-w-0"
      >
        <h2 class="break-words text-xl font-bold text-ink-body">
          {{ menuTitle }}
        </h2>
        <p
          v-if="!existingFeed && url !== menuTitle"
          class="break-all text-meta text-ink-muted"
        >
          {{ url }}
        </p>
        <p
          v-if="existingFeed"
          class="mt-2 text-meta font-semibold text-ink-body"
        >
          Following
        </p>
      </div>

      <div
        v-if="fetchError"
        class="rounded-card border border-danger-border bg-danger-bg px-3 py-2 text-meta text-danger"
      >
        <div role="status">
          {{ fetchError }}
          <span v-if="discoveryFailed">
            Paste the feed's own link. It often ends in /feed, /rss or .xml.
          </span>
        </div>
        <button
          v-if="timedOut"
          type="button"
          class="mt-2 min-h-touch rounded-field border border-danger-border px-3 font-bold"
          @click="fetchNow"
        >
          Retry
        </button>
      </div>

      <p
        v-else-if="fetching && !feed"
        role="status"
        class="text-meta text-ink-muted"
      >
        {{ resolving ? 'Looking for a feed on this page…' : 'Looking for a feed at this address…' }}
      </p>

      <!-- A shared link lands here on a feed nobody follows, and following it
 is the reason for the visit, so it is a tap rather than two. -->
      <div v-if="remoteFeed && !existingFeed">
        <button
          type="button"
          :aria-label="`Follow ${app.queries.titleForFeed(feed)}`"
          :aria-describedby="remoteEntries.length ? 'feed-save-note' : null"
          class="w-full rounded-field bg-primary px-3 py-2 text-field font-bold text-white min-h-touch"
          @click="toggleFollow"
        >
          Follow
        </button>
        <p
          v-if="remoteEntries.length"
          id="feed-save-note"
          class="mt-2 text-meta text-ink-muted"
        >
          Follow this feed to save articles.
        </p>
      </div>

      <SearchBox
        v-if="feed || remoteFeed"
        v-model="filter"
        scope="scoped"
        :hint="`${entries.length} items`"
      />
    </header>

    <Sheet
      :open="menuOpen"
      :title="menuTitle"
      @close="menuOpen = false"
    >
      <Card :padded="false">
        <ListRow
          v-if="existingFeed"
          title="Following"
          meta="tap to unfollow"
          action
          :aria-label="`Unfollow ${app.queries.titleForFeed(feed)}`"
          @click="toggleFollow"
        >
          <template #trailing>
            <span />
          </template>
        </ListRow>
        <ListRow
          title="Fetch now"
          :meta="fetchMeta"
          action
          aria-label="Fetch feed"
          @click="fetchNow"
        >
          <template #trailing>
            <span />
          </template>
        </ListRow>
        <ListRow
          v-if="existingFeed && unreadEntries.length"
          title="Catch me up"
          :meta="`${unreadEntries.length} unread`"
          action
          aria-label="Catch up on feed"
          @click="catchUpOnFeed"
        >
          <template #trailing>
            <span />
          </template>
        </ListRow>
        <ListRow
          v-if="existingFeed"
          :title="`${app.queries.isFeedPaused(existingFeed) ? 'Unp' : 'P'}ause`"
          :meta="app.queries.isFeedPaused(existingFeed) ? 'not being checked' : 'stop checking it'"
          action
          :aria-label="`${app.queries.isFeedPaused(existingFeed) ? 'Unp' : 'P'}ause feed`"
          @click="togglePause"
        >
          <template #trailing>
            <span />
          </template>
        </ListRow>
        <ListRow
          v-if="existingFeed"
          title="Stories only"
          :meta="app.queries.isFeedStoriesOnly(existingFeed) ? 'only in Story Coverage' : 'show only in Story Coverage'"
          action
          aria-label="Stories only"
          :aria-pressed="app.queries.isFeedStoriesOnly(existingFeed)"
          @click="toggleStoriesOnly"
        >
          <template #trailing>
            <span />
          </template>
        </ListRow>
        <ListRow
          title="Copy URL"
          :meta="copiedUrl ? 'Copied' : url"
          action
          aria-label="Copy feed URL"
          @click="copyUrl"
        >
          <template #trailing>
            <span />
          </template>
        </ListRow>
      </Card>
    </Sheet>

    <div class="flex flex-col gap-0">
      <div role="status">
        <p
          v-if="allEntries.length && !entries.length"
          class="px-4 py-4 text-meta text-ink-muted"
        >
          No entries match this filter.
        </p>
      </div>
      <FeedEntry
        v-for="entry in entries"
        :key="`entry-${entry.id}`"
        :app="app"
        :identity="identity"
        :entry="entry"
        :feed="feed"
        :savable="!!existingFeed"
        @play="$emit('play', $event)"
      />
    </div>

    <UndoToast
      v-if="undone.length"
      :message="`${undone.length} marked as read`"
      @undo="undo"
      @close="undone = []"
    >
      <router-link
        v-if="nextFeed"
        :to="`/${app.queries.urlForFeed(nextFeed)}`"
        class="min-h-touch font-semibold underline"
      >
        Next unread feed →
      </router-link>
      <span v-else>All caught up</span>
    </UndoToast>
  </div>
</template>

<script>
import ago from '../../ago.js'
import TimeoutError from '../../../adapters/timeout-error.js'
import { NoFeedFoundError } from '../../../commands/index.js'
import FeedEntry from '../../components/feed-entry/component.vue'
import NewBar from '../../components/new-bar/component.vue'
import SearchBox from '../../components/search-box/component.vue'
import Sheet from '../../components/sheet/component.vue'
import Card from '../../components/card/component.vue'
import UndoToast from '../../components/undo-toast/component.vue'
import ListRow from '../../components/list-row/component.vue'

export default {
  components: {
    FeedEntry,
    NewBar,
    SearchBox,
    Sheet,
    Card,
    ListRow,
    UndoToast
  },

  props: ['app', 'identity'],

  emits: ['play'],

  data () {
    return {
      remoteFeed: null,
      liveFetchError: null,
      filter: '',
      copiedUrl: false,
      menuOpen: false,
      fetching: false,
      resolving: false,
      // Entries the last Catch me up changed, for Undo.
      undone: [],
      nextFeed: null
    }
  },

  computed: {
    discoveryFailed () {
      return this.liveFetchError instanceof NoFeedFoundError
    },

    timedOut () {
      return this.liveFetchError instanceof TimeoutError
    },

    // A followed feed keeps its last failure in the store, so the reason it is
    // empty survives a reload; an unfollowed one has only this visit to go on.
    fetchError () {
      if (this.fetching) return null
      if (this.timedOut) return 'The feed check timed out.'
      if (this.liveFetchError?.name === 'AbortError') return 'The feed check was canceled.'

      return this.liveFetchError?.message || this.app.queries.fetchErrorForFeed(this.existingFeed)
    },

    existingFeed () {
      return this.app.queries.feedForIdentityByUrl(this.identity, this.url)
    },

    feed () {
      return this.existingFeed || this.remoteFeed
    },

    url () {
      // fullPath, not the param, so a feed URL keeps its query string — but
      // only while the feed route is the one matched.
      if (!this.$route.params.feedUrl) return ''

      return this.$route.fullPath.replace(/^\//, '')
    },

    remoteEntries () {
      if (!this.remoteFeed) {
        return []
      }

      return this.app.queries.sortEntriesByTime(this.remoteFeed.entries || [])
    },

    existingEntries () {
      return this.existingFeed ? this.app.queries.entriesForFeed(this.identity, this.existingFeed) : []
    },

    allEntries () {
      if (!this.existingFeed) {
        return this.remoteEntries
      }

      return this.app.queries.filterNonNewEntries(
        this.identity,
        this.existingEntries
      )
    },

    entries () {
      const needle = this.filter.trim().toLowerCase()

      if (!needle) return this.allEntries

      return this.allEntries.filter((entry) => {
        return `${this.app.queries.titleForEntry(entry)}`.toLowerCase().includes(needle)
      })
    },

    menuTitle () {
      return this.feed ? this.app.queries.titleForFeed(this.feed) : 'This feed'
    },

    fetchMeta () {
      if (this.fetching) return 'checking...'
      if (this.fetchError) return 'last try failed'

      return this.checkedAgo()
    },

    unreadEntries () {
      return this.app.queries.unreadEntries(this.existingEntries)
    },

    // The address is the fallback name, because a link someone shared may
    // never produce a feed to name and the bar is the only thing left saying
    // which one failed.
    title () {
      if (!this.feed) return this.url

      let title = this.app.queries.titleForFeed(this.feed)

      if (this.app.queries.isFeedPaused(this.feed)) {
        title += ' ⏸︎'
      }

      return title
    }
  },

  watch: {
    title: {
      immediate: true,
      handler (value) {
        this.app.pageTitle = value
      }
    },

    // Leaving the feed route empties the url; there is nothing to fetch then.
    url (value) {
      if (value) this.fetchFeed()
    }
  },

  // Marked as seen after the feed answers, not before. Asking takes time, so
  // marking first left every article the answer brought stamped later than the
  // mark, and a feed opened for the first time held all of it behind the
  // new-items bar and read as empty. The bar is for what arrives while someone
  // is reading, not for what they opened the page to see.
  mounted () {
    this.app.pageMenu = this.openMenu
    this.app.commands.showNewEntries(this.identity)
    this.fetchNow()
  },

  // The bar belongs to the shell and outlives this page, so a menu left
  // behind would open a sheet for a feed nobody is looking at.
  unmounted () {
    this.app.pageMenu = null
  },

  methods: {
    openMenu () {
      this.menuOpen = true
    },

    copyUrl () {
      return Promise.resolve(this.app.commands.copyToClipboard(this.url || this.app.queries.urlForFeed(this.feed)))
        .then(() => { this.copiedUrl = true })
        .catch(() => {})
    },

    checkedAgo () {
      const at = this.existingFeed && this.app.queries.lastUpdatedForFeed(this.existingFeed)

      if (!at) return 'never checked'

      return `checked ${ago(at)}`
    },

    toggleFollow () {
      if (this.existingFeed) {
        const preview = {
          url: this.url,
          data: this.existingFeed.data,
          entries: this.existingEntries.map(({ id, data }) => ({ id, data }))
        }

        this.app.commands.removeFeedFromIdentity(this.identity, this.existingFeed)
        this.menuOpen = false
        this.fetchFeed(preview)
        return
      }

      this.app.commands.addFeedToIdentity(this.identity, this.remoteFeed.url, this.remoteFeed.data, this.remoteFeed.entries.map((e) => e.data))
      this.app.commands.showNewEntries(this.identity)
    },

    toggleStoriesOnly () {
      if (this.app.queries.isFeedStoriesOnly(this.existingFeed)) {
        return this.app.commands.unmarkFeedStoriesOnlyForIdentity(this.identity, this.existingFeed)
      }

      this.app.commands.markFeedStoriesOnlyForIdentity(this.identity, this.existingFeed)
    },

    togglePause () {
      if (this.app.queries.isFeedPaused(this.existingFeed)) {
        this.app.commands.unpauseFeedForIdentity(this.identity, this.existingFeed)
        return
      }

      this.app.commands.pauseFeedForIdentity(this.identity, this.existingFeed)
    },

    catchUpOnFeed () {
      this.undone = this.app.commands.markEntriesAsReadForIdentity(this.identity, this.existingEntries)
      this.nextFeed = this.app.queries.nextUnreadFeedForIdentity(this.identity, this.feed)
    },

    undo () {
      this.app.commands.markStoryAsUnreadForIdentity(this.identity, this.undone)
      this.undone = []
    },

    // Whatever arrives is shown rather than held behind the new-items bar. The
    // bar exists so a background poll cannot move the page under someone who
    // is reading it; a reader who just asked for the new items is the one case
    // where that protection reads as the button having done nothing.
    fetchNow () {
      return Promise.resolve(this.fetchFeed())
        .then(() => this.app.commands.showNewEntries(this.identity))
    },

    // Deliberately never consults the backoff that the poll respects: asking
    // by hand is what a reader does about a feed that has stopped answering,
    // and a feed that has stopped answering is the one in backoff.
    fetchFeed (fallback = null) {
      this.remoteFeed = fallback
      this.liveFetchError = null
      this.fetching = true
      this.resolving = false

      // The feed route is a single record, so walking from one feed to the
      // next reuses this component while the request for the one we left is
      // still in flight. Whatever it answers with describes a feed nobody is
      // looking at any more, and writing it here put one feed's entries and
      // failures under another feed's name. Only the newest ask may write.
      const asking = {}

      this.asking = asking

      const stillWanted = () => this.asking === asking

      if (this.existingFeed) {
        return this.app.commands.fetchFeed(this.identity, this.existingFeed)
          .catch((e) => { if (stillWanted()) this.liveFetchError = e })
          .then(() => { if (stillWanted()) this.fetching = false })
      }

      return this.app.commands.fetchUrl(this.identity, 'rss', this.url)
        .then((response) => {
          if (!stillWanted()) return

          const { data } = response
          if (!stillWanted()) return
          if (response.status >= 400) throw new Error(`Feed request failed (${response.status})`)

          // A page, not a feed. Most people paste a site's address; the site
          // says where its feed is, and that feed's page is where this ends.
          if (data.html) {
            this.resolving = true

            return this.app.commands.resolveFeedUrl(this.identity, this.url, response)
              .then((feedUrl) => { if (stillWanted()) this.$router.replace(`/${feedUrl}`) })
          }

          const entries = (data.entry || data.item) || []

          delete data.entry
          delete data.item

          this.remoteFeed = Object.assign({}, {
            url: this.url,
            data,
            entries: entries.map((data) => { return { id: data.id, data } })
          })
        })
        .catch((e) => {
          if (stillWanted()) this.liveFetchError = e
        })
        .then(() => { if (stillWanted()) this.fetching = false })
    }
  }
}
</script>
