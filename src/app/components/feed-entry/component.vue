<template>
  <div>
    <EntryCard
      :title="title"
      :media="media"
      :summary="summary"
      :summary-label="summaryLabel"
      :done="isRead"
      :savable="savable"
      :saved="isSaved"
      :subject="title || 'untitled entry'"
      :readable="hasContent"
      :poster="poster"
      @done="toggleRead"
      @save="toggleSave"
      @read="openReader"
      @play="$emit('play', entry)"
    >
      <template
        v-if="media === 'image'"
        #lead
      >
        <ImagePlayer
          :app="app"
          :identity="identity"
          :entry="entry"
        />
      </template>

      <template #meta>
        <router-link
          v-if="entryFeed"
          :to="`/${app.queries.urlForFeed(entryFeed)}`"
          aria-label="Feed link"
          class="font-semibold"
        >
          {{ app.queries.titleForFeed(entryFeed) }}
        </router-link>
        <span v-if="entryFeed"> · </span>
        <span :title="app.queries.dateForEntry(entry)">
          {{ app.queries.niceDateForEntry(entry) }}
        </span>
        <span v-if="readAgo"> · Read {{ readAgo }}</span>
        <span v-if="kind"> · {{ kind }}</span>
        <span v-if="readingTime"> · {{ readingTime }}</span>
      </template>

      <template
        v-if="audio"
        #player
      >
        <AudioPlayer
          :app="app"
          :identity="identity"
          :entry="entry"
        />
      </template>
    </EntryCard>

    <!-- Built on the first Read and kept afterwards, because a sheet slides
 out rather than vanishing and a component removed on the way to closed has
 nothing left to run the leave transition with. Before this every card on a
 feed carried a reader, a sheet and a transition standing by for a screen
 almost none of them would ever show. -->
    <EntryReader
      v-if="everOpened"
      :app="app"
      :identity="identity"
      :savable="savable"
      :open="reading"
      :entry-id="`${entry.id}`"
      :title="title"
      :meta="readerMeta"
      :content="reading ? html : ''"
      :link="app.queries.linkForEntry(entry) || ''"
      @close="reading = false"
      @skip="skipReading"
      @done="finishReading"
    />
  </div>
</template>

<script>
import EntryCard from '../entry-card/component.vue'
import EntryReader from '../entry-reader/component.vue'
import ago from '../../ago.js'
import AudioPlayer from '../audio-player/component.vue'
import ImagePlayer from '../image-player/component.vue'

export default {
  components: {
    EntryCard,
    EntryReader,
    AudioPlayer,
    ImagePlayer
  },
  props: {
    app: { type: Object, required: true },
    identity: { type: Object, required: true },
    entry: { type: Object, required: true },
    feed: { type: Object, default: null },
    savable: { type: Boolean, default: true },
    showReadAt: { type: Boolean, default: false },
    skipToNext: { type: Function, default: null }
  },
  emits: ['play'],
  data: () => ({ reading: false, everOpened: false }),
  computed: {
    readAgo () {
      return this.showReadAt && this.entry.readAt ? ago(new Date(this.entry.readAt)) : ''
    },

    entryFeed () {
      return this.feed || this.feedFromIdentity
    },

    feedFromIdentity () {
      return this.app.queries.feedForIdentity(this.identity, this.entry.feedId)
    },

    title () {
      return this.app.queries.titleForEntry(this.entry)
    },

    video () {
      return this.app.queries.videoForEntry(this.entry)
    },

    audio () {
      return this.app.queries.audioForEntry(this.entry)
    },

    poster () {
      return this.app.queries.imageForEntry(this.entry) || ''
    },

    // Asked once each, not once per render: the card asks what kind of thing
    // it is, the template asks again for the poster and the audio player, and
    // a river re-renders far more often than an entry changes.
    media () {
      if (this.video) return 'video'
      if (this.audio) return 'audio'
      if (this.poster) return 'image'

      return 'text'
    },

    // Only the reader wants the sanitised body, and only once it is open.
    // Asking here for every card was the single most expensive thing a feed
    // page did.
    content () {
      return this.app.queries.contentForEntry(this.entry)
    },

    hasContent () {
      return this.app.queries.hasContentForEntry(this.entry)
    },

    html () {
      return this.content ? this.app.queries.linkify(this.content) : ''
    },

    // What the Entry Summarizer add-on produced, if it is installed.
    addonSummary () {
      return this.app.queries.metasForEntryForIdentity(this.identity, this.entry)
        .map((meta) => meta.content)
        .join(' ')
    },

    // The add-on hands back markup, and often the whole entry. The card wants
    // two sentences of plain text, so take them here rather than render a wall.
    summary () {
      if (this.media === 'video') return ''

      if (this.addonSummary) return this.app.queries.excerptFrom(this.addonSummary)

      return this.app.queries.excerptForEntry(this.entry)
    },

    summaryLabel () {
      return this.addonSummary ? 'SUMMARY' : ''
    },

    kind () {
      return { video: 'Watch', audio: 'Listen' }[this.media] || ''
    },

    // A show description is not something to read; "min read" beside
    // "Listen" would mislead.
    readingTime () {
      if (this.kind) return ''

      return this.app.queries.readingTimeForEntry(this.entry)
    },

    readerMeta () {
      const feed = this.entryFeed ? `${this.app.queries.titleForFeed(this.entryFeed)} · ` : ''

      return `${feed}${this.app.queries.niceDateForEntry(this.entry)}`
    },

    isSaved () {
      return this.app.queries.isEntrySaved(this.entry)
    },

    isRead () {
      return !!this.app.queries.isEntryRead(this.entry)
    }
  },
  methods: {
    openReader () {
      this.everOpened = true
      this.reading = true
    },

    skipReading (event) {
      if (!this.skipToNext) {
        this.reading = false
        return
      }

      event.stopPropagation()
      this.skipToNext(this.entry, event.currentTarget.closest('[role="dialog"]'))
    },

    finishReading () {
      this.reading = false

      if (!this.isRead) this.toggleRead()
    },

    toggleSave () {
      if (this.isSaved) {
        this.app.commands.unsaveEntryForIdentity(this.identity, this.entry)
        return
      }

      this.app.commands.saveEntryForIdentity(this.identity, this.entry)
    },

    toggleRead () {
      if (this.isRead) {
        this.app.commands.markEntryAsUnreadForIdentity(this.identity, this.entry)
        return
      }

      this.app.commands.markEntryAsReadForIdentity(this.identity, this.entry)
    }
  }
}
</script>
