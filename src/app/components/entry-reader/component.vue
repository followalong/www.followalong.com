<template>
  <Sheet
    :open="open"
    :title="title"
    narrow
    wrap
    @close="$emit('close')"
  >
    <p class="text-meta text-ink-muted -mt-1 mb-3">
      {{ meta }}
    </p>

    <div
      class="prose"
      :aria-label="`Content for ${entryId}`"
      v-html="content"
    />

    <template #footer>
      <Button
        data-reader-done
        class="flex-1"
        @click="$emit('done')"
      >
        Mark read &amp; close
      </Button>
      <Button
        v-if="entry"
        data-reader-save
        variant="secondary"
        :aria-pressed="saved"
        @click="toggleSave"
      >
        {{ saved ? 'Saved' : 'Save' }}
      </Button>
      <Button
        v-if="link && app && app.shareLink"
        data-reader-share
        variant="secondary"
        @click="share"
      >
        {{ copied ? 'Link copied' : 'Share' }}
      </Button>
      <Button
        data-reader-skip
        variant="secondary"
        @click="$emit('skip')"
      >
        Skip →
      </Button>
      <a
        v-if="link"
        data-reader-source
        :href="link"
        target="_blank"
        class="rounded-lg px-4 py-2.5 text-body font-semibold border border-hairline-outline text-ink-body"
      >
        Source ↗
      </a>
    </template>
  </Sheet>
</template>

<script>
import Sheet from '../sheet/component.vue'
import Button from '../button/component.vue'

export default {
  components: { Sheet, Button },
  props: {
    app: { type: Object, default: null },
    identity: { type: Object, default: null },
    savable: { type: Boolean, default: true },
    open: { type: Boolean, default: false },
    entryId: { type: String, required: true },
    title: { type: String, default: '' },
    meta: { type: String, default: '' },
    content: { type: String, default: '' },
    link: { type: String, default: '' }
  },
  emits: ['close', 'done', 'skip'],
  data () {
    return { copied: false }
  },
  computed: {
    entry () {
      if (!this.savable || !this.app || !this.identity) return null

      return this.app.queries.entryForIdentity(this.identity, this.entryId)
    },

    saved () {
      return this.app.queries.isEntrySaved(this.entry)
    }
  },
  methods: {
    share () {
      return this.app.shareLink(this.title, this.link, { copy: this.app.copyToClipboard }).then((result) => {
        this.copied = result === 'copied'
      })
    },
    toggleSave () {
      if (this.saved) {
        this.app.commands.unsaveEntryForIdentity(this.identity, this.entry)
      } else {
        this.app.commands.saveEntryForIdentity(this.identity, this.entry)
      }
    }
  }
}
</script>
