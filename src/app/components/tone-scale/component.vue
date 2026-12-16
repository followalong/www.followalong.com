<template>
  <div
    v-if="judged"
    data-tone-scale
    class="mt-5"
  >
    <div class="relative grid grid-cols-5">
      <span
        data-tone-line
        class="absolute inset-x-0 top-6 h-1.5 rounded-sm bg-gradient-to-r from-warning via-inactive-track to-following"
        aria-hidden="true"
      />
      <div
        v-for="(stack, slot) in stacks"
        :key="slot"
        :data-slot="slot"
        class="relative flex flex-col items-center min-w-0"
      >
        <template v-if="stack.length">
          <span class="relative">
            <SourceAvatar
              :name="stack[0].name"
              :image="stack[0].image"
              :class="`h-14 w-14 text-xl border-4 ${BORDERS[slot]}`"
            />
            <span
              v-if="stack.length > 1"
              data-more
              class="absolute -right-1.5 -top-1 rounded-pill bg-ink px-1.5 py-0.5 text-tiny font-bold text-white"
              aria-hidden="true"
            >+{{ stack.length - 1 }}</span>
          </span>
          <span class="mt-1 w-full px-0.5 text-center text-tiny font-bold text-ink line-clamp-2">
            {{ stack[0].name }}
          </span>
          <span class="sr-only">
            {{ TONES[slot] }}: {{ stack.map(({ name }) => name).join(', ') }}
          </span>
        </template>
      </div>
    </div>
    <div
      class="mt-2 flex justify-between text-tiny text-ink-muted"
      aria-hidden="true"
    >
      <span>Negative</span><span>Neutral</span><span>Positive</span>
    </div>
  </div>

  <div
    v-else
    data-source-row
    class="mt-4 flex flex-wrap gap-x-4 gap-y-2"
  >
    <span
      v-for="source in sources"
      :key="source.source"
      class="flex items-center gap-2 min-w-0 text-meta font-semibold text-ink"
    >
      <SourceAvatar
        :name="source.name"
        :image="source.image"
        class="h-8 w-8 text-sm"
      />
      <span class="truncate">{{ source.name }}</span>
    </span>
  </div>
</template>

<script>
import SourceAvatar from '../source-avatar/component.vue'
import { TONES, slotFor } from '../../../adapters/addons/tone.js'

const BORDERS = ['border-warning', 'border-warning', 'border-inactive', 'border-following', 'border-following']

// Where each source sits from negative to positive. One source without a
// tone makes it a plain row: a missing tone is not a neutral one.
export default {
  components: { SourceAvatar },
  props: {
    sources: { type: Array, required: true }
  },
  data: () => ({ BORDERS, TONES }),
  computed: {
    judged () {
      return this.sources.every(({ tone }) => tone !== undefined)
    },

    stacks () {
      return TONES.map((_, slot) => this.sources.filter(({ tone }) => slotFor(tone) === slot))
    }
  }
}
</script>
