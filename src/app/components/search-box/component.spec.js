import { mount } from '@vue/test-utils'
import { describe, test, expect } from 'vitest'
import SearchBox from './component.vue'

describe('SearchBox', () => {
  test('offers the global placeholder by default', () => {
    expect(mount(SearchBox).get('input').attributes('placeholder')).toEqual('Search or RSS URL…')
  })

  test('offers the scoped placeholder when filtering a list', () => {
    const el = mount(SearchBox, { props: { scope: 'scoped' } }).get('input')

    expect(el.attributes('placeholder')).toEqual('Filter these entries…')
  })

  test('has only the two sanctioned placeholders', () => {
    expect(SearchBox.props.scope.validator('global')).toBe(true)
    expect(SearchBox.props.scope.validator('scoped')).toBe(true)
    expect(SearchBox.props.scope.validator('anything-else')).toBe(false)
  })

  test('is always the same white rounded field', () => {
    const el = mount(SearchBox, { props: { scope: 'scoped' } }).get('label')

    expect(el.classes()).toContain('bg-white')
    expect(el.classes()).toContain('rounded-field')
    expect(el.classes()).toContain('border-hairline-strong')
  })

  test('emits its value as you type', async () => {
    const wrapper = mount(SearchBox)

    await wrapper.get('input').setValue('changelog')

    expect(wrapper.emitted('update:modelValue').pop()).toEqual(['changelog'])
  })

  test('emits only completed text across consecutive compositions', async () => {
    const wrapper = mount(SearchBox, { props: { modelValue: 'news', scope: 'feeds' } })
    const input = wrapper.get('input')
    const committed = []

    for (const [intermediate, completed] of [['に', '日'], ['日ほ', '日本']]) {
      await input.trigger('compositionstart')
      input.element.value = intermediate
      await input.trigger('input')
      await wrapper.setProps({ hint: intermediate })

      expect(wrapper.emitted('update:modelValue') || []).toEqual(committed)
      expect(input.element.value).toBe(intermediate)

      input.element.value = completed
      await input.trigger('compositionend')
      committed.push([completed])
      expect(wrapper.emitted('update:modelValue')).toEqual(committed)

      await wrapper.setProps({ modelValue: completed })
      await input.trigger('input')
      committed.push([completed])
      expect(wrapper.emitted('update:modelValue')).toEqual(committed)
    }
  })

  test('clears the input and its bound model', async () => {
    const wrapper = mount({
      components: { SearchBox },
      data: () => ({ filter: 'news' }),
      template: '<SearchBox v-model="filter" scope="feeds" />'
    })

    await wrapper.get('[aria-label="Clear search"]').trigger('click')

    expect(wrapper.vm.filter).toBe('')
    expect(wrapper.get('input').element.value).toBe('')
  })

  test.each(['feeds', 'scoped', 'global'])('returns focus to the %s input after clearing', async (scope) => {
    const container = document.createElement('div')
    document.body.append(container)
    const wrapper = mount({
      components: { SearchBox },
      data: () => ({ filter: '', scope }),
      template: '<SearchBox v-model="filter" :scope="scope" />'
    }, { attachTo: container })

    try {
      const input = wrapper.get('input')
      await input.setValue('changelog')
      const clear = wrapper.get('button[aria-label="Clear search"]')
      clear.element.focus()
      expect(document.activeElement).toBe(clear.element)
      await clear.trigger('click')

      expect(wrapper.vm.filter).toBe('')
      expect(input.element.value).toBe('')
      expect(wrapper.find('button[aria-label="Clear search"]').exists()).toBe(false)
      expect(document.activeElement).toBe(input.element)

      await input.setValue('release')
      expect(wrapper.vm.filter).toBe('release')
    } finally {
      wrapper.unmount()
      container.remove()
    }
  })
})
