import { mount } from '@vue/test-utils'
import { describe, test, expect } from 'vitest'
import SourceAvatar from './component.vue'

describe('SourceAvatar', () => {
  test('falls back to the initial when the picture does not load', async () => {
    const el = mount(SourceAvatar, { props: { name: 'The Hill', image: 'https://a.com/x.jpg' } })

    await el.get('img').trigger('error')

    expect(el.find('img').exists()).toEqual(false)
    expect(el.text()).toEqual('H')
  })
})
