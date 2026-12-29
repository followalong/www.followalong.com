<template>
  <div
    v-if="src"
    class="-mt-1 p-4"
  >
    <!-- A feed page mounts one of these per episode, and each one is a real
 media element on the device. The default is to fetch every file's headers on
 sight, which turns opening a podcast into as many downloads as it has
 episodes; nothing is asked for until someone presses play. -->
    <audio
      :key="src"
      ref="audio"
      controls
      preload="none"
      class="w-full"
      @play="onPlay"
      @playing="failed = false"
      @pause="onPause"
      @ended="onStop"
      @error="onError"
    >
      <source
        :src="src"
        @error="onError"
      >
    </audio>
    <p
      role="status"
      :class="{ 'mt-2': failed }"
    >
      {{ failed ? 'This episode could not play.' : '' }}
    </p>
    <button
      v-if="failed || retryFocused"
      type="button"
      class="mt-1 min-h-[44px] rounded px-3 underline"
      @click="retry"
      @focus="retryFocused = true"
      @blur="retryFocused = false"
    >
      Retry
    </button>
  </div>
</template>

<script>
let activeAudio = null

export default {
  props: ['app', 'identity', 'entry'],
  // Names this card as one of the things that can be playing. A feed page
  // mounts one per episode and a video window opens over them, so every
  // player needs to be told apart from every other.
  data: () => ({ playing: false, screen: {}, failed: false, retryFocused: false, attempt: 0 }),
  computed: {
    src () {
      return this.app.queries.audioForEntry(this.entry)
    }
  },
  watch: {
    src () {
      this.attempt++
      this.failed = false
      this.retryFocused = false
      this.onStop()
    }
  },
  beforeUnmount () {
    this.attempt++
    this.onStop()
  },
  methods: {
    onError () {
      this.failed = true
      this.onStop()
    },

    async retry () {
      if (!this.failed) return

      const audio = this.$refs.audio
      const attempt = ++this.attempt
      try {
        audio.load()
        await audio.play()
      } catch {
        if (attempt === this.attempt) this.onError()
      }
    },

    onPlay (event) {
      const audio = event.currentTarget
      if (activeAudio && activeAudio.element === audio) return

      const previous = activeAudio
      activeAudio = { element: audio, owner: this.screen }
      this.playing = true
      this.app.commands.keepScreenAwake(this.screen)
      this.app.commands.notePlaying(this.identity, {
        kind: 'audio',
        title: this.app.queries.titleForEntry(this.entry)
      }, this.screen)
      if (previous) previous.element.pause()
    },

    onPause (event) {
      // A queued pause can arrive after the same episode has resumed.
      if (event.currentTarget.paused) this.onStop()
    },

    // Only the player that took the screen gives it back. A feed page mounts
    // one of these per episode, and the other thirty-nine leaving the page
    // must not turn the screen off under the one that is playing.
    onStop () {
      if (!this.playing) return

      if (activeAudio && activeAudio.owner === this.screen) activeAudio = null
      this.playing = false
      this.app.commands.letScreenSleep(this.screen)
      this.app.commands.notePlaying(this.identity, null, this.screen)
    }
  }
}
</script>
