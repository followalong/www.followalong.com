<template>
  <button
    v-if="newEntriesLength"
    type="button"
    aria-label="Show new items"
    class="sticky top-below-bar z-30 block w-full bg-accent-tint px-4 py-3 text-left text-body font-semibold text-accent-ink border-b border-hairline transition-colors"
    @click="show"
  >
    {{ newEntriesLength }} new item{{ newEntriesLength === 1 ? '' : 's' }} — show now
  </button>
</template>

<script>
// Sticky, not fixed: it keeps its place in the column and covers no entry.
// z-30 sits under the app bar (z-40) and sheets (z-50).
export default {
  props: ['app', 'identity', 'entries'],

  computed: {
    newEntriesLength () {
      return this.app.queries.filterNewEntries(this.identity, this.entries).length
    }
  },

  methods: {
    // The one place the jump belongs: somebody asking to see what arrived is
    // asking to be taken to it.
    show () {
      this.app.commands.showNewEntries(this.identity)
      this.app.commands.scrollToTop()
    }
  }
}
</script>
