<template>
  <PageBody>
    <div
      v-if="entries.length"
      class="flex flex-col gap-0"
    >
      <FeedEntry
        v-for="entry in entries"
        :key="entry.id"
        :app="app"
        :identity="identity"
        :entry="entry"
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
  </PageBody>
</template>

<script>
import PageBody from '../../components/page-body/component.vue'
import FeedEntry from '../../components/feed-entry/component.vue'
import EmptyState from '../../components/empty-state/component.vue'

export default {
  components: { PageBody, FeedEntry, EmptyState },

  props: ['app', 'identity'],

  emits: ['play'],

  computed: {
    entries () {
      return this.app.queries.recentlyReadForIdentity(this.identity)
    },

    emptyText () {
      return this.app.scrollRead.on
        ? 'Articles you open or scroll past on Home show up here, newest first.'
        : 'Articles you open on Home show up here, newest first.'
    }
  }
}
</script>
