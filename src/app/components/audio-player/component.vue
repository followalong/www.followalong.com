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
      controls
      preload="none"
      class="w-full"
      @play="onPlay"
      @pause="onStop"
      @ended="onStop"
      @error="onStop"
    >
      <source
        :src="src"
        @error="onStop"
      >
    </audio>
  </div>
</template>

<script>
export default {
  props: ['app', 'identity', 'entry'],
  // Names this card as one of the things that can be playing. A feed page
  // mounts one per episode and a video window opens over them, so every
  // player needs to be told apart from every other.
  data: () => ({ playing: false, screen: {} }),
  computed: {
    src () {
      return this.app.queries.audioForEntry(this.entry)
    }
  },
  unmounted () {
    this.onStop()
  },
  methods: {
    onPlay () {
      this.playing = true
      this.app.commands.keepScreenAwake(this.screen)
      this.app.commands.notePlaying(this.identity, {
        kind: 'audio',
        title: this.app.queries.titleForEntry(this.entry)
      }, this.screen)
    },

    // Only the player that took the screen gives it back. A feed page mounts
    // one of these per episode, and the other thirty-nine leaving the page
    // must not turn the screen off under the one that is playing.
    onStop () {
      if (!this.playing) return

      this.playing = false
      this.app.commands.letScreenSleep(this.screen)
      this.app.commands.notePlaying(this.identity, null, this.screen)
    }
  }
}
</script>
