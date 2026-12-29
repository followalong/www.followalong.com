<template>
  <Sheet
    :open="open"
    :title="title"
    narrow
    wrap
    @close="$emit('close')"
  >
    <div class="flex items-center gap-2 -mt-1 mb-3">
      <p
        data-reader-meta
        class="text-meta text-ink-muted flex-1"
      >
        {{ meta }}
      </p>
      <button
        data-reader-smaller
        type="button"
        aria-label="Smaller text"
        class="rounded-lg px-2 py-1 text-meta font-semibold border border-hairline-outline text-ink-body disabled:opacity-40"
        :disabled="size === 0"
        @click="setSize(size - 1)"
      >
        A−
      </button>
      <button
        data-reader-larger
        type="button"
        aria-label="Larger text"
        class="rounded-lg px-2 py-1 text-meta font-semibold border border-hairline-outline text-ink-body disabled:opacity-40"
        :disabled="size === 2"
        @click="setSize(size + 1)"
      >
        A+
      </button>
    </div>

    <div
      v-if="hasContent"
      class="prose"
      :class="sizeClass"
      :aria-label="`Content for ${entryId}`"
      v-html="content"
    />
    <div
      v-else
      class="prose"
      :class="sizeClass"
    >
      <p>This feed did not include article text.</p>
      <p v-if="link">
        <a
          data-reader-source
          :href="link"
          target="_blank"
        >Open original article</a>
      </p>
      <p v-else>
        The original link is unavailable.
      </p>
    </div>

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
      <div
        v-if="link && app && app.shareLink"
        class="flex items-center gap-x-2 gap-y-1 flex-wrap"
      >
        <Button
          data-reader-share
          variant="secondary"
          class="min-h-touch"
          :aria-disabled="activeShare !== null"
          :aria-describedby="shareFailed ? shareErrorId : null"
          @click="share"
        >
          {{ shareLabel }}
        </Button>
        <p
          :id="shareErrorId"
          role="alert"
          class="text-meta text-ink-body"
          :class="{ 'sr-only': !shareFailed }"
        >
          {{ shareFailed ? 'Could not share the link.' : '' }}
        </p>
      </div>
      <Button
        data-reader-skip
        variant="secondary"
        @click="$emit('skip', $event)"
      >
        Skip →
      </Button>
      <a
        v-if="link && hasContent"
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
import Sheet, { instantSheets } from '../sheet/component.vue'
import Button from '../button/component.vue'

// A reader swap reuses the same Back entry, even on engines with slow popstate.
let readerHistoryInTransit = false
let readerSequence = 0

export function finishReaderSwap () {
  if (!readerHistoryInTransit) return

  readerHistoryInTransit = false
  history.back()
}

const SIZE_KEY = 'follow-along-text-size'
const SIZE_CLASSES = ['text-[15px]', '', 'text-[20px]']
const savedSize = () => {
  const size = typeof localStorage === 'undefined' ? null : localStorage.getItem(SIZE_KEY)

  return ['0', '1', '2'].includes(size) ? Number(size) : 1
}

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
    return {
      copied: false,
      shareFailed: false,
      shareErrorId: `reader-share-error-${++readerSequence}`,
      activeShare: null,
      pushed: false,
      size: savedSize()
    }
  },
  computed: {
    hasContent () {
      return Boolean(this.content?.trim())
    },
    shareLabel () {
      if (this.shareFailed) return 'Retry share'

      return this.copied ? 'Link copied' : 'Share'
    },
    sizeClass () {
      return SIZE_CLASSES[this.size]
    },

    entry () {
      if (!this.savable || !this.app || !this.identity) return null

      return this.app.queries.entryForIdentity(this.identity, this.entryId)
    },

    saved () {
      return this.app.queries.isEntrySaved(this.entry)
    }
  },
  // Back on a phone or browser means "close the reader", not "leave Home".
  // The entry copies the router's state so the router sees the same page.
  watch: {
    entryId: 'resetShare',
    link: 'resetShare',
    open: {
      immediate: true,
      handler (value) {
        if (!value) this.resetShare()

        if (value && !this.pushed) {
          if (!readerHistoryInTransit) history.pushState({ ...history.state }, '')
          readerHistoryInTransit = false
          window.addEventListener('popstate', this.onBack)
          this.pushed = true
        } else if (!value && this.pushed) {
          this.release()
          if (instantSheets.value) readerHistoryInTransit = true
          else history.back()
        }
      }
    }
  },
  unmounted () {
    this.resetShare()
    if (this.pushed) {
      this.release()
      history.back()
    }
  },
  methods: {
    setSize (size) {
      this.size = size
      if (typeof localStorage !== 'undefined') localStorage.setItem(SIZE_KEY, String(size))
    },
    resetShare () {
      this.activeShare = null
      this.copied = false
      this.shareFailed = false
    },

    async share () {
      if (!this.open || this.activeShare !== null) return

      this.resetShare()
      const attempt = Symbol('share')
      this.activeShare = attempt

      try {
        const result = await this.app.shareLink(this.title, this.link, { copy: this.app.copyToClipboard })
        if (this.activeShare === attempt) this.copied = result === 'copied'
      } catch {
        if (this.activeShare === attempt) this.shareFailed = true
      } finally {
        if (this.activeShare === attempt) this.activeShare = null
      }
    },

    onBack () {
      this.release()
      this.$emit('close')
    },

    release () {
      window.removeEventListener('popstate', this.onBack)
      this.pushed = false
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
