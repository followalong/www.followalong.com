import { mount } from '@vue/test-utils'
import { describe, test, expect, afterEach, vi } from 'vitest'
import Sheet, { instantSheets } from './component.vue'

// Open sheets are counted across every sheet on the page, so one left mounted
// by a test holds the page still for the next one.
const mounted = []

const sheet = (options = {}) => {
  const wrapper = mount(Sheet, {
    props: { open: true, title: 'CORSAnywhere Proxy', ...options.props },
    slots: options.slots,
    attachTo: document.body
  })

  mounted.push(wrapper)

  return wrapper
}

afterEach(() => {
  while (mounted.length) {
    try { mounted.pop().unmount() } catch (e) { /* already gone */ }
  }
})

describe('Sheet', () => {
  test('drops its fades while instantSheets is set, so j/k can swap readers', async () => {
    const wrapper = sheet()
    const css = () => wrapper.findAll('transition-stub').map((t) => t.attributes('css'))
    expect(css()).toEqual(['true', 'true'])

    instantSheets.value = true
    await wrapper.vm.$nextTick()
    expect(css()).toEqual(['false', 'false'])
    instantSheets.value = false
  })

  test('renders nothing while closed', () => {
    expect(sheet({ props: { open: false } }).find('[data-sheet]').exists()).toBe(false)
  })

  test('dims the app behind it', () => {
    expect(sheet().get('[data-sheet-scrim]').classes()).toContain('bg-chrome/70')
  })

  test('is a rounded-top surface with a centred grabber', () => {
    const wrapper = sheet()

    expect(wrapper.get('[data-sheet]').classes()).toContain('rounded-t-sheet')
    expect(wrapper.get('[data-sheet]').classes()).toContain('bg-surface-sheet')
    expect(wrapper.get('[data-sheet-grabber]').classes()).toContain('mx-auto')
  })

  test('closes from the ✕', async () => {
    const wrapper = sheet()

    await wrapper.get('[data-sheet-close]').trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  test('closes on escape', async () => {
    const wrapper = sheet()

    const cancel = new Event('cancel', { cancelable: true })
    wrapper.get('dialog').element.dispatchEvent(cancel)
    await wrapper.vm.$nextTick()

    expect(cancel.defaultPrevented).toBe(true)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  test('takes body and footer slots', () => {
    const wrapper = sheet({ slots: { default: '<p>Body</p>', footer: '<button>Save</button>' } })

    expect(wrapper.text()).toContain('Body')
    expect(wrapper.text()).toContain('Save')
  })

  test('holds the page still while it is open', () => {
    const wrapper = sheet()

    expect(document.body.style.overflow).toEqual('hidden')

    wrapper.unmount()

    expect(document.body.style.overflow).toEqual('')
  })

  // A feed page mounts a closed sheet per card, and the shell keeps one of its
  // own. Whoever is last to close must not hand the page back while another is
  // still open, and a closed one must not hand back a page it never took.
  test('leaves the page held while another sheet is still open', async () => {
    const first = sheet()
    await first.vm.$nextTick()
    const second = sheet()
    await second.vm.$nextTick()

    expect(document.querySelectorAll('dialog[open]')).toHaveLength(2)

    second.unmount()

    expect(first.get('dialog').element.open).toBe(true)
    expect(document.body.style.overflow).toEqual('hidden')

    first.unmount()

    expect(document.body.style.overflow).toEqual('')
  })

  test('a closed sheet going away does not free the page under an open one', () => {
    const open = sheet()
    const closed = sheet({ props: { open: false } })

    closed.unmount()

    expect(document.body.style.overflow).toEqual('hidden')

    open.unmount()

    expect(document.body.style.overflow).toEqual('')
  })

  test('closing and reopening the same sheet counts once either way', async () => {
    const wrapper = sheet()

    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })
    await wrapper.setProps({ open: true })

    expect(document.body.style.overflow).toEqual('hidden')

    wrapper.unmount()

    expect(document.body.style.overflow).toEqual('')
  })

  test('takes focus when it opens', async () => {
    const wrapper = sheet()

    await wrapper.vm.$nextTick()

    expect(wrapper.get('[data-sheet]').element.contains(document.activeElement)).toBe(true)
  })

  test('wraps Tab in both directions and includes links added after opening', async () => {
    const wrapper = sheet({ slots: { default: '<p>Loading</p>' } })
    await wrapper.vm.$nextTick()

    const close = wrapper.get('[data-sheet-close]').element
    const content = wrapper.get('p').element
    content.innerHTML = '<a href="#article">Article link</a><button>Save</button><button disabled>Disabled</button><button hidden>Hidden</button>'
    const link = content.querySelector('a')
    const save = content.querySelector('button')
    for (const stop of [close, link, save]) stop.getClientRects = () => [{ width: 1, height: 1 }]

    const tab = (shiftKey) => {
      const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true })
      document.activeElement.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
    }

    expect(document.activeElement).toBe(close)
    tab(false)
    expect(document.activeElement).toBe(link)
    tab(true)
    expect(document.activeElement).toBe(close)
    tab(true)
    expect(document.activeElement).toBe(save)
    tab(false)
    expect(document.activeElement).toBe(close)
  })

  describe('swiping the handle down', () => {
    const drag = async (wrapper, distance, pointerType = 'mouse') => {
      const handle = wrapper.get('[data-sheet-handle]')

      await handle.trigger('pointerdown', { button: 0, clientY: 0, pointerId: 1, pointerType })
      await handle.trigger('pointermove', { clientY: distance })
      await handle.trigger('pointerup', { clientY: distance })
    }

    const offset = (wrapper) => wrapper.get('[data-sheet]').attributes('style') || ''

    test.each([1, 2])('ignores mouse button %i on the handle', async (button) => {
      const wrapper = sheet()
      const handle = wrapper.get('[data-sheet-handle]')
      const capture = vi.fn()
      handle.element.setPointerCapture = capture
      const initialOffset = offset(wrapper)

      await handle.trigger('pointerdown', { button, clientY: 0, pointerId: 1, pointerType: 'mouse' })
      await handle.trigger('pointermove', { clientY: 120 })
      const movedOffset = offset(wrapper)
      await handle.trigger('pointerup', { button, clientY: 120 })

      expect(capture).not.toHaveBeenCalled()
      expect(movedOffset).toBe(initialOffset)
      expect(wrapper.emitted('close')).toBeUndefined()
    })

    test('follows the finger down', async () => {
      const wrapper = sheet()

      await wrapper.get('[data-sheet-handle]').trigger('pointerdown', { button: 0, clientY: 0, pointerId: 1, pointerType: 'touch' })
      await wrapper.get('[data-sheet-handle]').trigger('pointermove', { clientY: 90 })

      expect(offset(wrapper)).toContain('translateY(90px)')
    })

    // Dragging up would lift the sheet off the bottom of the screen and show
    // the page through the gap.
    test('does not follow it up', async () => {
      const wrapper = sheet()

      await wrapper.get('[data-sheet-handle]').trigger('pointerdown', { button: 0, clientY: 0, pointerId: 1 })
      await wrapper.get('[data-sheet-handle]').trigger('pointermove', { clientY: -90 })

      expect(offset(wrapper)).toContain('translateY(0px)')
    })

    test.each(['mouse', 'touch'])('closes when dragged far enough by %s', async (pointerType) => {
      const wrapper = sheet()

      await drag(wrapper, 120, pointerType)

      expect(wrapper.emitted('close')).toHaveLength(1)
    })

    test.each([20, 72])('snaps back from a drag of %i px', async (distance) => {
      const wrapper = sheet()

      await drag(wrapper, distance)

      expect(wrapper.emitted('close')).toBeUndefined()
      expect(offset(wrapper)).toContain('translateY(0px)')
    })

    test('ignores a move that no press started', async () => {
      const wrapper = sheet()

      await wrapper.get('[data-sheet-handle]').trigger('pointermove', { clientY: 200 })

      expect(offset(wrapper)).not.toContain('translateY(200px)')
    })

    // A drag the browser takes over — a system gesture, a lost pointer — has
    // to put the sheet back rather than leave it stranded mid-screen.
    test('puts it back when the drag is cancelled', async () => {
      const wrapper = sheet()

      await wrapper.get('[data-sheet-handle]').trigger('pointerdown', { button: 0, clientY: 0, pointerId: 1, pointerType: 'touch' })
      await wrapper.get('[data-sheet-handle]').trigger('pointermove', { clientY: 150 })
      await wrapper.get('[data-sheet-handle]').trigger('pointercancel')

      expect(wrapper.emitted('close')).toBeUndefined()
      expect(offset(wrapper)).toContain('translateY(0px)')
    })
  })

  test('gives focus back to whatever opened it', async () => {
    const opener = document.createElement('button')
    document.body.appendChild(opener)
    opener.focus()

    const wrapper = sheet()
    await wrapper.vm.$nextTick()
    await wrapper.setProps({ open: false })
    await wrapper.vm.$nextTick()

    expect(document.activeElement).toBe(opener)

    opener.remove()
  })
})
