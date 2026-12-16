<template>
  <span
    :class="`relative flex items-center justify-center rounded-full overflow-hidden flex-none font-extrabold text-white ${tile}`"
    aria-hidden="true"
  >
    {{ initial }}
    <img
      v-if="image && !broken"
      :src="image"
      alt=""
      loading="lazy"
      decoding="async"
      class="absolute inset-0 h-full w-full object-cover"
      @error="broken = true"
    >
  </span>
</template>

<script>
// None of these is a colour the tone scale uses.
const TILES = ['bg-chrome', 'bg-ink', 'bg-ink-secondary', 'bg-accent-ink', 'bg-chrome-deep']

// A source's picture for this story, over a tile with its initial, which
// shows when there is no picture or it does not load.
export default {
  props: {
    name: { type: String, required: true },
    image: { type: String, default: '' }
  },
  data: () => ({ broken: false }),
  computed: {
    initial () {
      return [...this.name.replace(/^the\s+/i, '')][0].toUpperCase()
    },

    tile () {
      const sum = [...this.name].reduce((total, letter) => total + letter.codePointAt(0), 0)

      return TILES[sum % TILES.length]
    }
  },
  watch: {
    image () {
      this.broken = false
    }
  }
}
</script>
