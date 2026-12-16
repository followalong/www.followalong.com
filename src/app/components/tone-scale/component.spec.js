import { mount } from '@vue/test-utils'
import { describe, test, expect } from 'vitest'
import ToneScale from './component.vue'

const source = (name, tone) => ({ source: name, name, image: '', tone })
const scale = (...sources) => mount(ToneScale, { props: { sources } })
const slotText = (el, slot) => el.find(`[data-slot="${slot}"]`).text()

describe('ToneScale', () => {
  test('places each source by its tone, and says it in words', () => {
    const el = scale(source('Ars', -0.9), source('CBC', 0), source('Hill', 0.4))

    expect(slotText(el, 0)).toContain('Negative: Ars')
    expect(slotText(el, 2)).toContain('Neutral: CBC')
    expect(slotText(el, 3)).toContain('Slightly positive: Hill')
  })

  test('stacks the sources that would overlap, with a count', () => {
    const el = scale(source('A', 0), source('B', 0.1), source('C', -0.1), source('D', 0.9))

    expect(el.findAll('[data-more]').map((more) => more.text())).toEqual(['+2'])
    expect(slotText(el, 2)).toContain('Neutral: A, B, C')
  })

  test('is a plain row when any tone is missing', () => {
    const el = scale(source('A', 0.9), source('B', undefined))

    expect(el.find('[data-tone-line]').exists()).toEqual(false)
    expect(el.text()).not.toMatch(/negative|neutral|positive/i)
    expect(el.find('[data-source-row]').text()).toContain('B')
  })
})
