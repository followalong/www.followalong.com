<template>
  <label class="flex items-center gap-2 h-9 bg-white border border-hairline-strong rounded-field px-3 focus-within:border-primary">
    <svg
      class="h-3.5 w-3.5 flex-none text-ink-subtle"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <circle
        cx="7"
        cy="7"
        r="4.75"
      />
      <path d="M10.5 10.5 14 14" />
    </svg>
    <input
      ref="input"
      v-bind="$attrs"
      v-model="query"
      :placeholder="PLACEHOLDERS[scope]"
      type="text"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      class="flex-1 min-w-0 bg-transparent text-field leading-none text-ink placeholder:text-ink-subtle outline-none"
    >
    <button
      v-if="modelValue"
      type="button"
      aria-label="Clear search"
      class="flex-none text-ink-subtle text-field leading-none px-1 -mr-1"
      @click="clear"
    >
      ✕
    </button>
    <span
      v-if="hint && (!modelValue || showHintWhileFiltering)"
      class="flex-none text-tiny text-ink-faint"
    >{{ hint }}</span>
  </label>
</template>

<script>
// Finding is one thing and narrowing what is already on screen is another, and
// the two lists you can narrow are worth naming so the box says what it filters.
const PLACEHOLDERS = {
  global: 'Search or RSS URL…',
  scoped: 'Filter these entries…',
  feeds: 'Filter these feeds…'
}

export default {
  // Labels and the like belong on the control, not the wrapper.
  inheritAttrs: false,
  props: {
    modelValue: {
      type: String,
      default: ''
    },
    scope: {
      type: String,
      default: 'global',
      validator: (value) => Object.keys(PLACEHOLDERS).includes(value)
    },
    hint: {
      type: String,
      default: ''
    },
    showHintWhileFiltering: Boolean
  },
  emits: ['update:modelValue'],
  data: () => ({ PLACEHOLDERS }),
  computed: {
    query: {
      get () {
        return this.modelValue
      },
      set (value) {
        this.$emit('update:modelValue', value)
      }
    }
  },
  methods: {
    clear () {
      this.$emit('update:modelValue', '')
      if (this.scope === 'global') this.focus()
    },

    focus () {
      this.$refs.input.focus()
    }
  }
}
</script>
