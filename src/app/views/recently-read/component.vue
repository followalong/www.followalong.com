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
      Nothing read yet.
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
    }
  }
}
</script>
