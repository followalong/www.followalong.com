<template>
  <div>
    <article
      data-story
      :class="`bg-white border-b border-hairline px-4 py-3.5 ${isRead ? 'opacity-70' : ''}`"
    >
      <div class="flex items-center justify-between gap-2.5">
        <span
          data-story-kicker
          class="rounded-pill bg-accent-tint px-2.5 py-1 text-tiny font-bold text-accent-ink"
        >{{ kicker }}</span>
        <DoneCircle
          :done="isRead"
          :subject="`story ${id}`"
          @toggle="toggleRead"
        />
      </div>

      <button
        type="button"
        :aria-label="`Open story ${id}`"
        class="block w-full text-left"
        @click="open"
      >
        <h2 class="mt-1.5 font-serif text-2xl font-bold leading-tight text-ink">
          {{ title }}
        </h2>
        <ToneScale :sources="sources" />
      </button>
    </article>

    <!-- It steps aside for the reader and comes back after it, so there is
 only ever one sheet for Escape to close. -->
    <Sheet
      v-if="everOpened"
      :open="isOpen && !reading"
      title="Story"
      narrow
      @close="isOpen = false"
    >
      <StorySources
        :app="app"
        :title="title"
        :sources="sources"
        :rows="rows"
        @read="read"
        @save="toggleSave"
      />
      <template #footer>
        <Button
          data-story-done
          class="flex-1"
          @click="finish"
        >
          Done ✓
        </Button>
      </template>
    </Sheet>

    <EntryReader
      v-if="lastRead"
      :app="app"
      :identity="identity"
      :open="reading"
      :entry-id="`${lastRead.entry.id}`"
      :title="lastRead.title"
      :meta="`${lastRead.name} · ${app.queries.niceDateForEntry(lastRead.entry)}`"
      :content="reading ? app.queries.linkify(app.queries.contentForEntry(lastRead.entry)) : ''"
      :link="app.queries.linkForEntry(lastRead.entry) || ''"
      @close="reading = false"
      @skip="reading = false"
      @done="finishReading"
    />
  </div>
</template>

<script>
import Button from '../button/component.vue'
import DoneCircle from '../done-circle/component.vue'
import EntryReader from '../entry-reader/component.vue'
import Sheet from '../sheet/component.vue'
import StorySources from '../story-sources/component.vue'
import ToneScale from '../tone-scale/component.vue'
import { TONES, slotFor } from '../../../adapters/addons/tone.js'

// One story on Home, in place of the entries that report it. `entries` are
// oldest first, so the headline does not change as more sources report it.
export default {
  components: { Button, DoneCircle, EntryReader, Sheet, StorySources, ToneScale },
  props: ['app', 'identity', 'entries'],
  data: () => ({ isOpen: false, everOpened: false, reading: false, lastRead: null }),
  computed: {
    id () {
      return this.entries[0].id
    },

    rows () {
      return this.app.queries.rowsForStory(this.identity, this.entries)
    },

    title () {
      return this.rows[0].title
    },

    // A source that posted twice stands where its first headline does.
    sources () {
      return this.rows.filter(({ source }, index) => this.rows.findIndex((row) => row.source === source) === index)
    },

    kicker () {
      const count = `${this.sources.length} sources`

      if (this.sources.some(({ tone }) => tone === undefined)) return count

      const slots = this.sources.map(({ tone }) => slotFor(tone))
      const [from, to] = [Math.min(...slots), Math.max(...slots)].map((slot) => TONES[slot].toLowerCase())

      return from === to ? `${count}, all ${from}` : `${count}, from ${from} to ${to}`
    },

    isRead () {
      return !this.app.queries.unreadEntries(this.entries).length
    },

    headlinesToJudge () {
      return this.rows.filter(({ english, tone }) => english && tone === undefined).map(({ title }) => title)
    }
  },
  watch: {
    headlinesToJudge: {
      immediate: true,
      handler (titles) {
        if (titles.length) this.app.commands.judgeTone(titles)
      }
    }
  },
  methods: {
    open () {
      this.everOpened = true
      this.isOpen = true
    },

    finish () {
      this.isOpen = false
      this.app.commands.markStoryAsReadForIdentity(this.identity, this.entries)
    },

    toggleRead () {
      if (this.isRead) {
        this.app.commands.markStoryAsUnreadForIdentity(this.identity, this.entries)
        return
      }

      this.app.commands.markStoryAsReadForIdentity(this.identity, this.entries)
    },

    read (row) {
      this.lastRead = row
      this.reading = true
    },

    finishReading () {
      this.reading = false
      this.app.commands.markStoryAsReadForIdentity(this.identity, [this.lastRead.entry])
    },

    toggleSave (entry) {
      if (this.app.queries.isEntrySaved(entry)) {
        this.app.commands.unsaveEntryForIdentity(this.identity, entry)
        return
      }

      this.app.commands.saveEntryForIdentity(this.identity, entry)
    }
  }
}
</script>
