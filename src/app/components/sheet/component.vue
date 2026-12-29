<template>
  <!-- appear, because a sheet is no longer always mounted closed and opened
 later: one built already open would otherwise snap its scrim on rather than
 fade it in. Mounted closed there is nothing to appear, so this costs the
 usual case nothing. -->
  <Transition
    appear
    :css="!instant"
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="opacity-0"
    leave-active-class="transition duration-150 ease-in"
    leave-to-class="opacity-0"
  >
    <dialog
      v-if="open"
      ref="dialog"
      data-sheet-scrim
      role="dialog"
      :aria-label="title"
      class="fixed inset-0 my-0 mx-auto h-full max-h-none w-full max-w-app border-0 p-0 z-50 bg-chrome/70 text-inherit backdrop:bg-transparent flex flex-col justify-end"
      @cancel.prevent="$emit('close')"
      @click.self="$emit('close')"
      @keydown="moveTabFocus"
    >
      <Transition
        appear
        :css="!instant"
        enter-active-class="transition duration-200 ease-out"
        enter-from-class="translate-y-4 opacity-0"
        leave-active-class="transition duration-150 ease-in"
        leave-to-class="translate-y-4 opacity-0"
      >
        <section
          ref="sheet"
          data-sheet
          tabindex="-1"
          :style="dragStyle"
          :class="`bg-surface-sheet rounded-t-sheet max-h-sheet w-full flex flex-col px-5 pt-3.5 ${$slots.footer ? '' : 'pb-safe-bottom'}`"
        >
          <!-- The bar is 4px tall, which is nothing to aim a thumb at, so the
 grab area is the full width of the sheet and the padding either side of it.
 The negative margins keep that off the layout. touch-none stops the browser
 claiming the gesture as a scroll before the handler sees it. -->
          <div
            data-sheet-handle
            class="-mx-5 -my-2 px-5 py-2 touch-none cursor-grab active:cursor-grabbing"
            @pointerdown="startDrag"
            @pointermove="onDrag"
            @pointerup="endDrag"
            @pointercancel="cancelDrag"
          >
            <div
              data-sheet-grabber
              class="mx-auto h-1 w-9 rounded-sm bg-inactive-track"
              aria-hidden="true"
            />
          </div>

          <!-- A reading sheet keeps its title, body and actions on one measure,
 so the column does not start in three different places. -->
          <div :class="`flex-1 min-h-0 flex flex-col ${narrow ? 'w-full max-w-read mx-auto' : ''}`">
            <header
              class="flex gap-2.5 mt-4"
              :class="wrap ? 'items-start' : 'items-center'"
            >
              <h2
                class="flex-1 min-w-0 text-lg font-bold text-ink"
                :class="wrap ? 'break-words' : 'truncate'"
              >
                {{ title }}
              </h2>
              <button
                data-sheet-close
                type="button"
                aria-label="Close"
                class="h-touch w-touch flex-none -mr-3 text-ink-subtle text-card"
                @click="$emit('close')"
              >
                ✕
              </button>
            </header>

            <div class="flex-1 overflow-y-auto py-2">
              <slot />
            </div>

            <footer
              v-if="$slots.footer"
              class="flex gap-2.5 pt-4 pb-sheet-foot"
              :class="{ 'flex-wrap': wrap }"
            >
              <slot name="footer" />
            </footer>
          </div>
        </section>
      </Transition>
    </dialog>
  </Transition>
</template>

<script>
import { ref } from 'vue'

// Set while j/k swap one reader for the next, so the swap does not fade.
export const instantSheets = ref(false)

// Distance alone decides, with no velocity rule. Reading a clock would mean
// mocking one in a spec, and a clock mocked after the component is mounted
// stops its events arriving: vue-test-utils stamps every triggered event
// _vts = Date.now() + 1, Vue drops any event whose _vts is at or behind the
// time the handler was attached, and a mock installed after mount puts each
// one decades behind it. Nothing throws — the handler simply never runs. A
// swipe worth calling a swipe clears 72px anyway.
const CLOSE_DISTANCE = 72
const SETTLE_MS = 160

// How many sheets are open. There is more than one on the page: a feed mounts
// a reader per card and the shell keeps its own, so the page belongs to
// whichever of them is still open rather than to whichever moved last.
let OPEN_SHEETS = 0

export default {
  props: {
    open: { type: Boolean, default: false },
    title: { type: String, default: '' },
    // Reading content sits on a measure rather than the sheet's full width.
    narrow: { type: Boolean, default: false },
    wrap: { type: Boolean, default: false }
  },
  emits: ['close'],
  data: () => ({ opener: null, dragging: false, settling: false, from: 0, offset: 0, holding: false }),
  computed: {
    instant: () => instantSheets.value,

    // Only while the sheet is being moved by hand. An inline transform that
    // outlived the drag would beat the leave transition's own translate and
    // the sheet would vanish instead of sliding out.
    dragStyle () {
      if (!this.dragging && !this.settling) return undefined

      return {
        transform: `translateY(${this.offset}px)`,
        transition: this.dragging ? 'none' : 'transform 150ms ease-out'
      }
    }
  },

  watch: {
    open: {
      immediate: true,
      handler (value) {
        this.lockPage(value)

        if (value) {
          this.opener = document.activeElement
          this.$nextTick(() => this.takeFocus())
          return
        }

        this.releaseFocus()
      }
    }
  },
  beforeUnmount () {
    const sheet = this.$refs.sheet
    const main = sheet?.closest('main')
    const needsFallback = main && sheet.contains(document.activeElement)

    this.releaseFocus()
    if (needsFallback) {
      this.$nextTick(() => {
        if (document.activeElement === document.body) main.focus({ preventScroll: true })
      })
    }
  },
  unmounted () {
    this.lockPage(false)
    clearTimeout(this.settleTimer)
  },
  methods: {
    takeFocus () {
      const dialog = this.$refs.dialog
      const sheet = this.$refs.sheet

      if (!this.open || !dialog?.isConnected) return

      dialog.showModal()
      const field = sheet.querySelector('input:not([type="hidden"]):not(:disabled), textarea:not(:disabled), select:not(:disabled)')
      const first = field?.getClientRects().length ? field : sheet.querySelector('[data-sheet-close]')
      first.focus({ preventScroll: true })
    },

    releaseFocus () {
      const dialog = this.$refs.dialog
      if (dialog?.open) {
        const hadFocus = dialog.contains(document.activeElement)
        dialog.close()
        // The scrim can still fade out after the next reader opens.
        dialog.setAttribute('inert', '')
        if (hadFocus && this.opener?.isConnected) this.opener.focus({ preventScroll: true })
      }
      this.opener = null
    },

    moveTabFocus (event) {
      if (event.key !== 'Tab' || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return

      const sheet = this.$refs.sheet
      const stops = Array.from(sheet.querySelectorAll(
        'a[href], button, input, select, textarea, summary, audio[controls], video[controls], iframe, [tabindex], [contenteditable="true"]'
      )).filter((element) => element.tabIndex >= 0 &&
        !element.matches(':disabled') && !element.closest('[inert]') &&
        element.getClientRects().length && getComputedStyle(element).visibility === 'visible')
      // Positive tabindex values precede the natural order.
      stops.sort((a, b) => (a.tabIndex || Infinity) - (b.tabIndex || Infinity))

      // WebKit can skip buttons and links in its default Tab order.
      event.preventDefault()
      const index = stops.indexOf(document.activeElement)
      const next = event.shiftKey
        ? stops[index - 1] || stops[stops.length - 1]
        : stops[index + 1] || stops[0]
      const target = next || sheet
      target.focus()
    },

    startDrag (event) {
      if (event.button !== 0) return

      this.dragging = true
      this.settling = false
      this.from = event.clientY
      this.offset = 0

      // Keeps the moves coming if the finger leaves the handle, which it does
      // immediately — the handle is 20px tall and the gesture is ten times it.
      if (event.target.setPointerCapture && event.pointerId !== undefined) {
        event.target.setPointerCapture(event.pointerId)
      }
    },

    onDrag (event) {
      if (!this.dragging) return

      // Down only. Dragging up would lift the sheet off the bottom edge and
      // show the page through the gap.
      this.offset = Math.max(0, event.clientY - this.from)
    },

    endDrag () {
      if (!this.dragging) return

      if (this.offset > CLOSE_DISTANCE) {
        this.dragging = false
        this.offset = 0
        this.$emit('close')
        return
      }

      this.settle()
    },

    // A drag the browser takes over — a system gesture, a pointer that went
    // away — must put the sheet back rather than strand it mid-screen.
    cancelDrag () {
      if (this.dragging) this.settle()
    },

    settle () {
      this.dragging = false
      this.settling = true
      this.offset = 0

      clearTimeout(this.settleTimer)
      this.settleTimer = setTimeout(() => { this.settling = false }, SETTLE_MS)
    },

    // Without this the page behind scrolls under the sheet, which detaches
    // the sticky bar and loses your place in the river.
    //
    // Counted rather than set, because this sheet is not the only one. The
    // `open` watcher is immediate, so every closed sheet on a page used to
    // announce itself by handing the page back: measured on a feed of 645
    // entries that was 647 writes to body.style during one mount, any one of
    // which would have freed the page under a sheet that was open.
    lockPage (locked) {
      if (typeof document === 'undefined' || locked === this.holding) return

      this.holding = locked
      OPEN_SHEETS += locked ? 1 : -1

      document.body.style.overflow = OPEN_SHEETS > 0 ? 'hidden' : ''
    }
  }
}
</script>
