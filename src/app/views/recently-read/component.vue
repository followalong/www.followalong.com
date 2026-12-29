<template>
  <PageBody>
    <div
      v-if="entries.length"
      ref="rows"
      class="flex flex-col gap-0"
    >
      <FeedEntry
        v-for="entry in visibleEntries"
        :key="entry.id"
        :app="app"
        :identity="identity"
        :entry="entry"
        tabindex="-1"
        show-read-at
        @play="$emit('play', $event)"
      />
    </div>

    <EmptyState v-else>
      {{ emptyText }}
      <template #action>
        <router-link
          to="/"
          class="text-primary font-semibold"
        >
          Go to Home
        </router-link>
      </template>
    </EmptyState>

    <button
      v-if="entries.length > limit"
      type="button"
      class="w-full py-3 text-primary font-semibold"
      data-show-older-entries
      @click="showOlderEntries"
    >
      Show older entries
    </button>
  </PageBody>
</template>

<script>
import PageBody from '../../components/page-body/component.vue'
import FeedEntry from '../../components/feed-entry/component.vue'
import EmptyState from '../../components/empty-state/component.vue'

const PAGE_SIZE = 50

export default {
  components: { PageBody, FeedEntry, EmptyState },

  props: ['app', 'identity'],

  emits: ['play'],

  data: () => ({ limit: PAGE_SIZE }),

  computed: {
    entries () {
      return this.app.queries.recentlyReadForIdentity(this.identity)
    },

    visibleEntries () {
      return this.entries.slice(0, this.limit)
    },

    emptyText () {
      return this.app.scrollRead.on
        ? 'Articles you open or scroll past on Home show up here, newest first.'
        : 'Articles you open on Home show up here, newest first.'
    }
  },

  methods: {
    async showOlderEntries (event) {
      const firstNewIndex = this.limit
      const button = event.currentTarget
      const hadFocus = document.activeElement === button
      this.limit += PAGE_SIZE
      await this.$nextTick()

      const firstNewRow = this.$refs.rows?.children[firstNewIndex]
      if (hadFocus && !button.isConnected && firstNewRow) {
        firstNewRow.focus()
      }
    }
  }
}
</script>
