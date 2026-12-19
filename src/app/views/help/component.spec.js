import { mount } from '@vue/test-utils'
import { describe, test, expect } from 'vitest'
import Help from './component.vue'

const help = () => mount(Help, { global: { stubs: { RouterLink: true } } })

describe('Help', () => {
  test('tells readers to paste any YouTube link', () => {
    const text = help().text()

    expect(text).toContain('YouTube: paste any channel, video or playlist link. FollowAlong finds the channel\'s feed.')
    expect(text).not.toContain('channel_id=')
  })
})
