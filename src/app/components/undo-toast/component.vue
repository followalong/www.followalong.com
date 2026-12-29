<template>
  <div
    role="status"
    data-undo-toast
    class="fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-md items-center gap-3 rounded-lg bg-ink px-4 py-2 text-body text-surface shadow-lg"
  >
    <span class="flex-1">{{ message }}</span>
    <slot />
    <button
      type="button"
      class="min-h-touch font-semibold"
      @click="$emit('undo')"
    >
      Undo
    </button>
  </div>
</template>

<script>
export default {
  props: {
    message: { type: String, required: true }
  },

  emits: ['undo', 'close'],

  watch: {
    message () { this.start() }
  },

  mounted () { this.start() },

  beforeUnmount () { clearTimeout(this.timer) },

  methods: {
    start () {
      clearTimeout(this.timer)
      this.timer = setTimeout(() => this.$emit('close'), 5000)
    }
  }
}
</script>
