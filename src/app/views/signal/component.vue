<template>
  <div>
    <div
      v-if="isHome"
      class="flex min-h-touch items-center justify-between px-4 pt-3"
    >
      <h2 class="text-lg font-bold text-ink">
        Unread
      </h2>
      <button
        v-if="app.queries.unreadEntriesForSignalLength(identity, signal)"
        type="button"
        aria-label="Mark all as read"
        class="min-h-touch text-body font-semibold text-primary"
        @click="markAllRead"
      >
        Mark all as read
      </button>
    </div>

    <UndoToast
      v-if="swiped"
      :key="swipeCount"
      :message="swiped.message"
      @undo="undoSwipe"
      @close="swiped = null"
    />

    <UndoToast
      v-if="undone.length"
      :message="`${undone.length} marked as read`"
      @undo="undo"
      @close="undone = []"
    />

    <NewBar
      v-if="!isSaved"
      :app="app"
      :identity="identity"
      :entries="entries"
    />

    <section
      v-if="showIntro"
      data-intro
      class="flex items-start gap-2 border-b border-hairline px-4 py-2"
    >
      <div class="flex flex-1 flex-wrap items-center gap-x-3">
        <p class="text-body text-ink-secondary">
          Follow a feed to see new entries here.
        </p>
        <button
          type="button"
          aria-label="Paste a feed link"
          class="min-h-touch text-body font-semibold text-primary"
          @click="app.openSearch($event.currentTarget)"
        >
          Paste a feed link
        </button>
      </div>
      <button
        type="button"
        aria-label="Dismiss intro"
        class="h-touch w-touch -mr-2 flex-none text-ink-subtle"
        @click="dismissIntro"
      >
        ✕
      </button>
    </section>

    <div
      v-if="isHome"
      class="border-b border-hairline px-4 py-3"
    >
      <router-link
        to="/marketplace"
        class="text-body font-semibold text-primary"
      >
        Browse add-ons
      </router-link>
      <p
        v-if="hasStories && !groupingStories && !stories.length"
        class="mt-1 text-meta text-ink-secondary"
      >
        Story Coverage groups recent articles from different sources you follow when they cover the same story.
        If nothing matches yet, you still see individual articles.
      </p>
    </div>

    <div
      v-if="isSaved && entries.length"
      class="border-b border-hairline px-4 py-3"
    >
      <label
        for="saved-title-filter"
        class="mb-1 block text-body font-semibold text-ink"
      >Filter by title</label>
      <div class="flex items-center gap-2">
        <input
          id="saved-title-filter"
          ref="titleFilter"
          v-model="titleFilter"
          type="search"
          autocomplete="off"
          class="min-h-touch min-w-0 flex-1 rounded-field border border-hairline-strong bg-white px-3 text-field text-ink focus:border-primary"
        >
        <button
          v-if="titleFilter"
          type="button"
          aria-label="Clear title filter"
          class="min-h-touch min-w-[44px] px-2 text-body font-semibold text-primary"
          @click="clearTitleFilter"
        >
          Clear
        </button>
      </div>
    </div>

    <div
      v-if="app.queries.signalHasCards(signal)"
      class="flex flex-col gap-0"
    >
      <Card
        v-for="card in signalCards"
        :key="`card-${card.title}`"
        as="article"
      >
        <h2 class="text-card font-bold text-ink">
          {{ card.title }}
        </h2>
        <p
          v-if="card.description"
          class="text-meta text-ink-muted mt-1"
        >
          {{ card.description }}
        </p>
        <div
          v-if="card.content"
          class="prose mt-3"
          v-html="card.content"
        />
      </Card>
    </div>

    <div
      v-else-if="shownItems.length"
      class="flex flex-col gap-0"
    >
      <div
        v-for="(item, index) in shownItems"
        :key="`entry-${item[0].id}`"
        :ref="(el) => watchPassing(el, item)"
        :data-selected="index === selected"
        :class="[
          index === selected && 'outline outline-2 -outline-offset-2 outline-primary',
          isHome && swipe.id === item[0].id && swipe.dx && 'overflow-clip'
        ]"
        class="relative"
        @click="selected = index"
      >
        <button
          v-if="isHome && olderThan(item).length"
          type="button"
          aria-label="More actions"
          class="absolute bottom-1 right-2 z-10 h-touch w-touch text-ink-subtle"
          @click.stop="menuFor = item"
        >
          ⋯
        </button>
        <StoryCard
          v-if="item.length > 1"
          :app="app"
          :identity="identity"
          :entries="item"
        />
        <div
          v-if="isHome && swipe.id === item[0].id && swipe.dx"
          aria-hidden="true"
          data-swipe-cue
          class="pointer-events-none absolute inset-y-0 flex items-center justify-center overflow-hidden bg-surface text-meta font-semibold text-ink"
          :class="swipe.dx > 0 ? 'left-0' : 'right-0'"
          :style="{ width: `${Math.min(Math.abs(swipe.dx), swipe.width)}px` }"
        >
          {{ swipe.dx > 0 ? 'Read' : 'Save' }}
        </div>
        <div
          v-if="item.length === 1"
          data-swipe-row
          class="touch-pan-y touch-pinch-zoom"
          :class="swipe.id === item[0].id ? '' : 'transition-transform'"
          :style="swipe.id === item[0].id && swipe.dx ? { transform: `translateX(${swipe.dx}px)` } : null"
          @touchstart="swipeStart(item[0], $event)"
          @touchmove="swipeMove"
          @touchend="swipeEnd($event)"
          @touchcancel="swipe = {}"
          @click.capture="swipeClick"
        >
          <FeedEntry
            :app="app"
            :identity="identity"
            :entry="item[0]"
            :skip-to-next="isHome ? skipReader : null"
            @play="$emit('play', $event)"
          />
        </div>
      </div>
    </div>

    <EmptyState
      v-else-if="isSaved && entries.length"
      role="status"
    >
      No saved articles match.
    </EmptyState>

    <EmptyState v-else-if="isSaved">
      Nothing saved yet. Use the bookmark on an entry to keep it here.
    </EmptyState>

    <EmptyState v-else-if="missingSignal">
      There is nothing here.
    </EmptyState>

    <!-- Nothing followed is not caught up: nothing has started. The intro
 says the same thing while it is up, so it says it alone. -->
    <EmptyState v-else-if="!followsAnything && !showIntro">
      You follow nothing yet. Paste a feed link to start.
      <template #action>
        <Button
          aria-label="Paste a feed link"
          @click="app.openSearch($event.currentTarget)"
        >
          Paste a feed link
        </Button>
      </template>
    </EmptyState>

    <EmptyState v-else-if="!signalCards.length && followsAnything">
      You're all caught up!
      <span
        v-if="lastChecked"
        data-last-checked
        class="mt-2 block text-meta text-ink-muted"
      >
        Most recent feed check: {{ lastChecked }}.
      </span>
    </EmptyState>

    <div
      v-if="isHome"
      class="px-4 py-6 text-center"
    >
      <router-link
        to="/recently-read"
        aria-label="Recently read"
        class="text-body font-semibold text-primary"
      >
        Recently read
      </router-link>
    </div>

    <Sheet
      :open="!!menuFor"
      title="Entry actions"
      @close="menuFor = null"
    >
      <button
        v-if="menuFor"
        type="button"
        aria-label="Mark older as read"
        class="min-h-touch w-full text-left text-body font-semibold text-primary"
        @click="markOlderRead"
      >
        Mark older as read ({{ olderThan(menuFor).length }})
      </button>
    </Sheet>

    <Sheet
      :open="shortcutsOpen"
      title="Keyboard shortcuts"
      @close="shortcutsOpen = false"
    >
      <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-body text-ink">
        <template
          v-for="[keys, does] in shortcuts"
          :key="does"
        >
          <dt class="flex gap-1">
            <kbd
              v-for="key in keys"
              :key="key"
              class="rounded border border-inactive-track px-1.5 font-mono"
            >{{ key }}</kbd>
          </dt>
          <dd>{{ does }}</dd>
        </template>
      </dl>
    </Sheet>
  </div>
</template>

<script>
import FeedEntry from '../../components/feed-entry/component.vue'
import { finishReaderSwap } from '../../components/entry-reader/component.vue'
import StoryCard from '../../components/story-card/component.vue'
import NewBar from '../../components/new-bar/component.vue'
import Card from '../../components/card/component.vue'
import EmptyState from '../../components/empty-state/component.vue'
import Button from '../../components/button/component.vue'
import Sheet, { instantSheets } from '../../components/sheet/component.vue'
import UndoToast from '../../components/undo-toast/component.vue'
import PullToRefresh from 'pulltorefreshjs'
import openPage from '../../open-page.js'
import ago from '../../ago.js'
import { tapHaptic } from '../../haptic.js'
import { RIVER_PAGE } from '../../../queries/index.js'
import { CHANGELOG_URL } from '../../../commands/seed.js'

const DISTANCE_FROM_BOTTOM = 500

// px before a drag picks an axis; share of row width a swipe must pass.
const SWIPE_LOCK = 10
const SWIPE_THRESHOLD = 0.3
// Shared with the data layer, which reads it to decide whether a sweep may
// show what it brought.
const LIMIT = RIVER_PAGE
// Lets a sweep write its entries before they are looked through once.
const GROUP_AFTER_MS = 100
// The keys readByKey handles; it returns true for each.
export const SHORTCUTS = [
  [['j'], 'Next entry (also in the reader)'],
  [['k'], 'Previous entry (also in the reader)'],
  [['g'], 'Go to the first entry'],
  [['G'], 'Last entry'],
  [['o', 'Enter'], 'Open entry'],
  [['v'], 'Open original'],
  [['s'], 'Save entry (also in the reader)'],
  [['m'], 'Mark entry read or unread'],
  [['Shift+A'], 'Mark all as read'],
  [['/'], 'Search'],
  [['r'], 'Refresh'],
  [['h'], 'Recently read'],
  [['?'], 'Show these shortcuts']
]

export default {
  components: {
    Button,
    Card,
    EmptyState,
    FeedEntry,
    NewBar,
    Sheet,
    StoryCard,
    UndoToast
  },

  props: ['app', 'identity'],

  emits: ['play'],

  data () {
    return {
      limit: LIMIT,
      titleFilter: '',
      shortcuts: SHORTCUTS,
      shortcutsOpen: false,
      // Ids of the entries in each story. Found after the list is drawn.
      stories: [],
      groupingStories: true,
      // Entries the last Mark all as read changed, for Undo.
      undone: [],
      swiped: null,
      swipeCount: 0,
      // The row whose menu is open.
      menuFor: null,
      swipe: {},
      // The entry j and k move to, by its place in shownItems.
      selected: -1
    }
  },

  computed: {
    signal () {
      return this.app.queries.signalForIdentity(this.identity, this.$route.params.signal)
    },

    entries () {
      if (this.isSaved) return this.app.queries.savedEntriesForIdentity(this.identity)

      return this.app.queries.entriesForSignal(this.identity, this.signal)
    },

    // A permalink that resolves to nothing used to fall through to the
    // unfiltered river, so /signals/saved showed everything.
    missingSignal () {
      return !!this.$route.params.signal && !this.signal
    },

    // Filtering the whole river is the expensive part of a river render, and
    // it costs the same whether four cards are on screen or four hundred. Kept
    // apart from the slice so scrolling only re-slices.
    riverEntries () {
      if (this.isSaved) {
        const needle = this.titleFilter.trim().toLowerCase()
        if (!needle) return this.entries

        return this.entries.filter((entry) => {
          const title = this.app.queries.titleForEntry(entry)
          return String(title ?? '').toLowerCase().includes(needle)
        })
      }

      if (this.missingSignal) return []

      const entries = this.app.queries.filterNonNewEntries(this.identity, this.entries)

      return this.isHome ? this.app.queries.filterMutedEntries(this.identity, entries) : entries
    },

    isHome () {
      return this.$route.params.signal === 'home'
    },

    isSaved () {
      return this.$route.params.signal === 'saved'
    },

    hasStories () {
      return this.isHome && !!this.app.queries.storyAddonForIdentity(this.identity)
    },

    // What the river draws: each item is a story's entries, oldest first, or
    // one entry. A story stands where its first entry would.
    riverItems () {
      const stories = this.hasStories ? this.stories : []

      if (!stories.length) return this.riverEntries.map((entry) => [entry])

      const byId = new Map(this.riverEntries.map((entry) => [entry.id, entry]))
      const storyOf = new Map()

      stories.forEach((ids) => {
        const entries = ids.map((id) => byId.get(id)).filter(Boolean)

        entries.forEach(({ id }) => storyOf.set(id, entries))
      })

      return [...new Set(this.riverEntries.map((entry) => storyOf.get(entry.id) || [entry]))]
    },

    shownItems () {
      return this.riverItems.slice(0, this.limit)
    },

    // On the river only: a saved list is not where someone meets the app.
    showIntro () {
      return this.isHome && !this.followsOwnFeed && this.app.queries.hintIsShown(this.identity, 'intro')
    },

    followsOwnFeed () {
      return this.app.queries.feedsForIdentity(this.identity).some((feed) => feed.url !== CHANGELOG_URL)
    },

    followsAnything () {
      return this.app.queries.feedsForIdentity(this.identity).length > 0
    },

    // The latest check across followed feeds. A refresh writes it, so the
    // line moves then; it does not tick while idle.
    lastChecked () {
      const times = this.app.queries.feedsForIdentity(this.identity)
        .map((feed) => this.app.queries.lastUpdatedForFeed(feed))
        .filter(Boolean)

      return times.length ? ago(Math.max(...times)) : null
    },

    signalCards () {
      return this.app.queries.cardsForIdentityForSignal(this.identity, this.signal)
    },

    // Names the list by ids, which survive a fold. The signal object does
    // not: a sync that merges anything rebuilds it, and watching the object
    // read every such sync as a change of list.
    listKey () {
      return `${(this.identity || {}).id}/${this.$route.params.signal}/${(this.signal || {}).id}`
    }
  },

  watch: {
    riverEntries: { immediate: true, handler: 'findStories' },
    hasStories: 'findStories',

    titleFilter () {
      this.limit = LIMIT
      this.selected = -1
    },

    // A different list, read from its own beginning.
    listKey () {
      this.titleFilter = ''
      this.limit = LIMIT
      this.selected = -1
      this.scrollPastAt = new WeakMap()
      this.app.commands.showNewEntries(this.identity)
      this.app.commands.scrollToTop()
    },

    // Entries past the limit arrive without changing the list's size.
    'riverItems.length': {
      handler: 'infiniteScroll',
      flush: 'post'
    }
  },

  created () {
    this.scrollPastAt = new WeakMap()
    this.itemOf = new WeakMap()
    this.lastScrollY = window.scrollY
    this.jumped = false
    this.passObserver = new IntersectionObserver(this.markPassed)
  },

  mounted () {
    this.app.commands.showNewEntries(this.identity)
    window.addEventListener('scroll', this.noteJump)
    window.addEventListener('scroll', this.infiniteScroll)
    window.addEventListener('resize', this.infiniteScroll)
    window.addEventListener('keydown', this.readByKey)
    // A frame later, because growing the list inside the observer's own
    // callback is reported as a loop error.
    this.sizeObserver = new ResizeObserver(() => requestAnimationFrame(this.infiniteScroll))
    this.sizeObserver.observe(this.$el)
    this.startPullToRefresh()
  },

  unmounted () {
    window.removeEventListener('scroll', this.noteJump)
    this.passObserver.disconnect()
    window.removeEventListener('scroll', this.infiniteScroll)
    window.removeEventListener('resize', this.infiniteScroll)
    window.removeEventListener('keydown', this.readByKey)
    this.sizeObserver.disconnect()
    this.endPullToRefresh()
    clearTimeout(this.finding)
  },

  methods: {
    clearTitleFilter () {
      this.titleFilter = ''
      this.$refs.titleFilter.focus()
    },

    findStories () {
      clearTimeout(this.finding)

      if (!this.hasStories) return

      this.groupingStories = true
      this.finding = setTimeout(() => {
        this.stories = this.app.queries.storiesForEntries(this.identity, this.riverEntries)
        this.groupingStories = false
      }, GROUP_AFTER_MS)
    },

    startPullToRefresh () {
      PullToRefresh.init({
        mainElement: 'body',
        onRefresh: () => this.refresh()
      })
    },

    refresh () {
      setTimeout(() => this.app.commands.fetchFeedsForIdentity(this.identity), 100)
    },

    endPullToRefresh () {
      PullToRefresh.destroyAll()
    },

    // Also run when the list or the window changes size: a page that fits on
    // the screen never scrolls.
    infiniteScroll () {
      if (this.limit >= this.riverItems.length) return

      const documentHeight = document.body.scrollHeight
      const windowHeight = window.innerHeight || document.documentElement.clientHeight
      const windowScrolled = Math.max(window.pageYOffset || 0, document.documentElement.scrollTop)

      if (documentHeight - windowScrolled - windowHeight < DISTANCE_FROM_BOTTOM) {
        this.limit += LIMIT
      }
    },

    watchPassing (el, item) {
      if (!el || !this.isHome) return
      this.itemOf.set(el, item)
      this.passObserver.observe(el)
    },

    // A restored place, the Home key or an anchor moves more than a screen
    // at once; what it skips over was not read.
    noteJump () {
      this.jumped = window.scrollY === this.readerScrollY || Math.abs(window.scrollY - this.lastScrollY) > window.innerHeight
      this.readerScrollY = undefined
      this.lastScrollY = window.scrollY
    },

    markPassed (records) {
      if (!this.app.scrollRead.on) return

      records.forEach(({ target, isIntersecting, boundingClientRect, rootBounds }) => {
        if (!rootBounds) return
        if (isIntersecting) {
          // A layout shift can move the card without covering this scroll distance.
          this.scrollPastAt.set(target, this.lastScrollY + boundingClientRect.bottom - rootBounds.top)
          return
        }
        const scrollPastAt = this.scrollPastAt.get(target)
        this.scrollPastAt.delete(target)
        if (scrollPastAt === undefined || this.lastScrollY < scrollPastAt || this.jumped) return
        if (boundingClientRect.bottom > rootBounds.top) return

        const item = this.itemOf.get(target)

        if (this.app.queries.unreadEntries(item).length) {
          this.app.commands.markStoryAsReadForIdentity(this.identity, item)
        }
      })
    },

    readByKey (event) {
      if (!this.isHome || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.repeat && (event.key === 's' || event.key === 'm')) return
      if (event.target.closest?.('input, textarea, select, [contenteditable]')) return
      if (event.key === '?' && this.shortcutsOpen) {
        this.shortcutsOpen = false
        return true
      }
      const dialogs = [...document.querySelectorAll('dialog[open], [role="dialog"]:not(dialog)')]
      const dialog = dialogs[0]
      // Only the selected row's own reader: j and k read on into the next row.
      const reading = dialogs.length === 1 && this.selectedElement()?.contains(dialog)

      if (dialog && !(reading && ['j', 'k', 'G', 's'].includes(event.key))) return

      if (event.key === 'j' || event.key === 'k' || event.key === 'g' || event.key === 'G') {
        if (!this.shownItems.length) return

        const was = this.selected
        const next = event.key === 'g' ? 0 : event.key === 'G' ? this.shownItems.length - 1 : was + (event.key === 'j' ? 1 : -1)

        this.moveSelection(next, was, reading ? dialog : null)
      } else if ((event.key === 'o' || (event.key === 'Enter' && !event.target.closest?.('button, a'))) && this.selectedElement()) {
        event.preventDefault()
        const opener = this.selectedElement().querySelector('button, a')

        if (opener) opener.click()
      } else if (event.key === '?') {
        this.shortcutsOpen = true
      } else if (event.key === 's' && this.selectedElement()) {
        const star = this.selectedElement().querySelector('button[aria-label^="Save"], button[aria-label^="Unsave"]')

        if (star) star.click()
      } else if (event.key === '/') {
        event.preventDefault()
        this.app.openSearch(document.querySelector('[data-search-opener]'))
      } else if (event.key === 'm' && this.shownItems[this.selected]) {
        const item = this.shownItems[this.selected]

        if (this.app.queries.unreadEntries(item).length) {
          this.app.commands.markStoryAsReadForIdentity(this.identity, item)
        } else {
          this.app.commands.markStoryAsUnreadForIdentity(this.identity, item)
        }
      } else if (event.key === 'v') {
        const link = this.selectedElement() && this.app.queries.linkForEntry(this.shownItems[this.selected][0])

        if (link) openPage(link)
      } else if (event.key === 'r') {
        this.refresh()
      } else if (event.key === 'h') {
        this.$router.push('/recently-read')
      } else if (event.key === 'A' && event.shiftKey && this.app.queries.unreadEntriesForSignalLength(this.identity, this.signal)) {
        this.markAllRead()
      } else {
        return false
      }
      return true
    },

    skipReader (entry, dialog) {
      const index = this.shownItems.findIndex(([first]) => first.id === entry.id)

      this.moveSelection(index + 1, index, dialog, { closeAtEnd: true })
    },

    moveSelection (next, was, dialog, { closeAtEnd = false } = {}) {
      if (dialog && instantSheets.value) return

      if (next >= this.shownItems.length && this.limit < this.riverItems.length) this.limit += LIMIT
      this.selected = Math.max(0, Math.min(next, this.shownItems.length - 1))
      if (dialog && this.selected !== was) {
        this.readOn(dialog, this.selected)
      } else if (dialog && closeAtEnd) {
        dialog.querySelector('[data-sheet-close]').click()
      }
      this.$nextTick(() => {
        const row = this.selectedElement()
        if (!row) return

        const before = window.scrollY
        row.scrollIntoView({ block: 'nearest' })
        // Follow the reader without treating that movement as reading the river.
        if (closeAtEnd && window.scrollY !== before) this.readerScrollY = window.scrollY
      })
    },

    readOn (dialog, index) {
      instantSheets.value = true
      // A frame later: Vue drops a click in the same millisecond a freshly
      // loaded row attached its listener.
      requestAnimationFrame(async () => {
        const row = this.$el?.querySelectorAll('[data-selected]')[index]
        const opener = row?.querySelector('[data-read-cue], [data-story-open]')

        dialog.querySelector('[data-sheet-close]').click()
        // The close click bubbles to its row, which selects it again.
        this.selected = index
        await this.$nextTick()

        // Focused first, so Esc hands focus back to this row.
        if (opener) {
          opener.focus({ preventScroll: true })
          opener.click()
        }
        await this.$nextTick()
        finishReaderSwap()
        instantSheets.value = false
      })
    },

    selectedElement () {
      return this.$el.querySelector('[data-selected="true"]')
    },

    // Every entry the Unread count counts, muted and held-back ones too, or
    // the count cannot reach 0.
    markAllRead () {
      this.undone = this.app.commands.markEntriesAsReadForIdentity(this.identity, this.entries)
    },

    // Older than a story's oldest entry, so the story itself stays unread.
    olderThan (item) {
      const oldest = item.length > 1 ? this.app.queries.sortEntriesByTime(item)[item.length - 1] : item[0]
      return this.app.queries.olderUnreadEntries(this.entries, oldest)
    },

    markOlderRead () {
      this.undone = this.app.commands.markEntriesAsReadForIdentity(this.identity, this.olderThan(this.menuFor))
      this.menuFor = null
    },

    undo () {
      this.app.commands.markStoryAsUnreadForIdentity(this.identity, this.undone)
      this.undone = []
    },

    // Touch only, so mouse drags on the desktop do nothing.
    swipeStart (entry, event) {
      if (event.touches.length !== 1) {
        this.swipe = {}
        return
      }

      const { clientX, clientY } = event.touches[0]
      this.swipe = { id: entry.id, entry, x: clientX, y: clientY, dx: 0, axis: null, width: event.currentTarget.offsetWidth }
    },

    swipeMove (event) {
      if (!this.swipe.id) return
      if (event.touches.length !== 1) {
        this.swipe = {}
        return
      }

      const dx = event.touches[0].clientX - this.swipe.x
      const dy = event.touches[0].clientY - this.swipe.y

      if (!this.swipe.axis && Math.max(Math.abs(dx), Math.abs(dy)) > SWIPE_LOCK) {
        this.swipe.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      }

      if (this.swipe.axis === 'x') this.swipe.dx = dx
    },

    swipeEnd () {
      const { entry, axis, dx, width } = this.swipe

      this.swipe = { suppressClick: axis === 'x' }
      if (axis !== 'x' || Math.abs(dx) < width * SWIPE_THRESHOLD) return

      const { commands, queries } = this.app
      let apply, restore, message
      if (this.isHome && dx < 0) {
        const wasSaved = queries.isEntrySaved(entry)
        apply = wasSaved ? 'unsaveEntryForIdentity' : 'saveEntryForIdentity'
        restore = wasSaved ? 'saveEntryForIdentity' : 'unsaveEntryForIdentity'
        message = wasSaved ? 'Removed from Saved' : 'Saved'
      } else {
        const wasRead = queries.isEntryRead(entry)
        apply = wasRead ? 'markEntryAsUnreadForIdentity' : 'markEntryAsReadForIdentity'
        restore = wasRead ? 'markEntryAsReadForIdentity' : 'markEntryAsUnreadForIdentity'
        message = wasRead ? 'Marked as unread' : 'Marked as read'
      }
      commands[apply](this.identity, entry)
      this.swiped = { entry, restore, message }
      this.swipeCount++
      if (this.isHome) tapHaptic()
    },

    swipeClick (event) {
      if (!this.swipe.suppressClick) return

      event.stopPropagation()
      event.preventDefault()
      this.swipe = {}
    },

    undoSwipe () {
      const { entry, restore } = this.swiped
      this.app.commands[restore](this.identity, entry)
      this.swiped = null
    },

    dismissIntro () {
      this.app.commands.hideHintForIdentity(this.identity, 'intro')
    }

  }
}
</script>
