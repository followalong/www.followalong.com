import { mount } from '@vue/test-utils'
import { describe, test, expect } from 'vitest'
import NewBar from './component.vue'

const app = (count) => ({
  queries: { filterNewEntries: () => Array.from({ length: count }) },
  commands: {}
})

describe('NewBar', () => {
  test('sticks under the app bar, below its stacking layer', () => {
    const el = mount(NewBar, { props: { app: app(2), identity: {}, entries: [] } }).get('button')

    expect(el.classes()).toEqual(expect.arrayContaining(['sticky', 'top-below-bar', 'z-30']))
    expect(el.text()).toContain('2 new items')
  })
})
