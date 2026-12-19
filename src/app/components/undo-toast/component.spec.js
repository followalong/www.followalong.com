import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import UndoToast from './component.vue'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('offers Undo for 5 seconds, then closes', async () => {
  const wrapper = mount(UndoToast, { props: { message: '8 marked as read' } })

  expect(wrapper.get('[role="status"]').text()).toContain('8 marked as read')
  await wrapper.get('button').trigger('click')
  expect(wrapper.emitted('undo')).toHaveLength(1)

  vi.advanceTimersByTime(5000)
  expect(wrapper.emitted('close')).toHaveLength(1)
})

test('restarts the 5 seconds when the message changes', async () => {
  const wrapper = mount(UndoToast, { props: { message: 'first' } })
  vi.advanceTimersByTime(4000)
  await wrapper.setProps({ message: 'second' })
  vi.advanceTimersByTime(4000)
  expect(wrapper.emitted('close')).toBeUndefined()
  vi.advanceTimersByTime(1000)
  expect(wrapper.emitted('close')).toHaveLength(1)
})
