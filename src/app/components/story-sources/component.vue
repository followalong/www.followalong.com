<template>
  <div>
    <h3 class="font-serif text-2xl font-bold leading-tight text-ink">
      {{ title }}
    </h3>

    <ToneScale :sources="sources" />

    <ul class="mt-5 flex flex-col gap-3">
      <li
        v-for="row in ordered"
        :key="row.entry.id"
        data-story-source
        :class="`flex items-start border-l-4 rounded-r-card bg-surface-sunken ${judged ? BORDERS[slotFor(row.tone)] : 'border-hairline-outline'}`"
      >
        <component
          :is="linkFor(row) ? 'a' : 'button'"
          :type="linkFor(row) ? undefined : 'button'"
          :href="linkFor(row)"
          target="_blank"
          :aria-label="`Open ${row.name}`"
          class="block flex-1 min-w-0 py-3 pl-3.5 text-left"
          @click="linkFor(row) || $emit('read', row)"
        >
          <span class="flex items-center gap-2 text-meta text-ink-muted">
            <SourceAvatar
              :name="row.name"
              class="h-5 w-5 text-micro"
            />
            <span class="truncate font-bold text-ink">{{ row.name }}</span>
            <span class="flex-none">{{ app.queries.niceDateForEntry(row.entry) }}</span>
          </span>
          <span class="mt-1.5 block text-card font-semibold text-ink">
            <component
              :is="part.marked ? 'mark' : 'span'"
              v-for="(part, index) in row.parts"
              :key="index"
              :class="part.marked ? 'rounded bg-accent px-0.5 text-ink' : ''"
            >{{ part.text }}</component>
          </span>
          <span
            v-if="judged"
            data-tone
            :class="`mt-1.5 block text-meta font-bold ${WORDS[slotFor(row.tone)]}`"
          >{{ TONES[slotFor(row.tone)] }}</span>
        </component>

        <SaveStar
          :saved="app.queries.isEntrySaved(row.entry)"
          :subject="`${row.entry.id}`"
          class="mt-2"
          @toggle="$emit('save', row.entry)"
        />
      </li>
    </ul>

    <p
      v-if="hasMarks"
      data-marks-note
      class="mt-4 text-meta text-ink-muted"
    >
      A highlighted word is loaded: it judges as well as tells.
    </p>

    <p
      v-if="judged"
      data-tone-note
      class="mt-2 text-meta text-ink-muted"
    >
      Tone is a guess by a small model that reads only the headline. It finds
      bad news better than good news.
    </p>
    <p
      v-else-if="isEnglish && tone.status === 'loading'"
      data-tone-loading
      class="mt-4 text-meta text-ink-muted"
    >
      Getting the tone model: {{ tone.progress }}%
    </p>
    <div
      v-else-if="isEnglish && tone.status !== 'on'"
      class="mt-4"
    >
      <p class="text-meta text-ink-muted">
        {{ tone.status === 'failed' ? 'The tone model did not load.' : 'This device does not have the tone model. It is a 140 MB download, once.' }}
      </p>
      <AppButton
        data-allow-tone
        variant="secondary"
        class="mt-2"
        @click="app.commands.allowTone()"
      >
        {{ tone.status === 'failed' ? 'Try again' : 'Show the tone' }}
      </AppButton>
    </div>
  </div>
</template>

<script>
import Button from '../button/component.vue'
import SaveStar from '../save-star/component.vue'
import SourceAvatar from '../source-avatar/component.vue'
import ToneScale from '../tone-scale/component.vue'
import { TONES, slotFor } from '../../../adapters/addons/tone.js'

const BORDERS = ['border-warning', 'border-warning', 'border-inactive', 'border-following', 'border-following']
const WORDS = ['text-warning', 'text-warning', 'text-ink-muted', 'text-following', 'text-following']

// An opened story: every source's own headline, each opening its entry.
export default {
  // Not as Button: `:is="'button'"` above would then draw one.
  components: { AppButton: Button, SaveStar, SourceAvatar, ToneScale },
  props: ['app', 'title', 'sources', 'rows'],
  emits: ['read', 'save'],
  data: () => ({ BORDERS, WORDS, TONES, slotFor }),
  computed: {
    tone () {
      return this.app.queries.tone
    },

    judged () {
      return this.rows.every(({ tone }) => tone !== undefined)
    },

    // As the scale reads, once there is one.
    ordered () {
      return this.judged ? this.rows.slice().sort((a, b) => a.tone - b.tone) : this.rows
    },

    isEnglish () {
      return this.rows.every(({ english }) => english)
    },

    hasMarks () {
      return this.rows.some(({ parts }) => parts.some(({ marked }) => marked))
    }
  },
  methods: {
    // Only for an entry with no text of its own to read here.
    linkFor ({ entry }) {
      return this.app.queries.hasContentForEntry(entry) ? undefined : this.app.queries.linkForEntry(entry) || undefined
    }
  }
}
</script>
