import { flushPromises, mount } from '@vue/test-utils'
import { describe, test, expect, vi } from 'vitest'
import AudioPlayer from './component.vue'
import WakeLock from '../../../adapters/wake-lock'

const player = (src, commands = { keepScreenAwake: vi.fn(), letScreenSleep: vi.fn(), notePlaying: vi.fn() }) => {
  return mount(AudioPlayer, {
    props: {
      app: { queries: { audioForEntry: () => src, titleForEntry: () => 'An episode' }, commands },
      identity: {},
      entry: { id: '1' }
    }
  })
}

describe('AudioPlayer', () => {
  test.each(['audio', 'source'])('retries the same episode after an error on %s', async (target) => {
    const src = 'https://foo.bar/ep14.mp3'
    const wrapper = player(src)
    const other = player('https://foo.bar/ep15.mp3')
    document.body.append(wrapper.element)
    const audio = wrapper.get('audio')
    audio.element.load = vi.fn()
    audio.element.play = vi.fn().mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce()
    other.get('audio').element.load = vi.fn()
    other.get('audio').element.play = vi.fn()

    audio.element.tabIndex = 0
    audio.element.focus()
    await wrapper.get(target).trigger('error')
    expect(document.activeElement).toBe(audio.element)
    expect(wrapper.get('[role="status"]').text()).toBe('This episode could not play.')
    expect(audio.element.load).not.toHaveBeenCalled()
    expect(audio.element.play).not.toHaveBeenCalled()

    const retry = wrapper.get('button')
    expect(retry.text()).toBe('Retry')
    retry.element.focus()
    await retry.trigger('click')
    expect(wrapper.get('[role="status"]').text()).toBe('This episode could not play.')

    await retry.trigger('click')
    expect(audio.element.load).toHaveBeenCalledTimes(2)
    expect(audio.element.play).toHaveBeenCalledTimes(2)
    expect(wrapper.get('audio').element).toBe(audio.element)
    expect(wrapper.get('source').attributes('src')).toBe(src)
    await audio.trigger('playing')
    expect(wrapper.get('[role="status"]').text()).toBe('')
    expect(document.activeElement).toBe(retry.element)
    await retry.trigger('blur')
    expect(wrapper.find('button').exists()).toBe(false)
    expect(other.get('audio').element.load).not.toHaveBeenCalled()
    expect(other.get('audio').element.play).not.toHaveBeenCalled()
    wrapper.unmount()
    other.unmount()
  })

  test.each(['unmount', 'resume'])('hands playback and the screen lock to another episode before %s', async (action) => {
    const sentinel = { release: vi.fn(), addEventListener: vi.fn() }
    const request = vi.fn().mockResolvedValue(sentinel)
    const lock = new WakeLock({ navigator: { wakeLock: { request } } })
    const app = {
      queries: { audioForEntry: entry => entry.src, titleForEntry: () => 'An episode' },
      commands: { keepScreenAwake: lock.hold.bind(lock), letScreenSleep: lock.release.bind(lock), notePlaying: vi.fn() }
    }
    const episode = id => {
      const wrapper = mount(AudioPlayer, {
        props: { app, identity: {}, entry: { id, src: `https://foo.bar/${id}.mp3` } }
      })
      const audio = wrapper.get('audio')
      let paused = true
      Object.defineProperty(audio.element, 'paused', { get: () => paused })
      const pause = vi.spyOn(audio.element, 'pause').mockImplementation(() => { paused = true })
      const load = vi.spyOn(audio.element, 'load').mockImplementation(() => {})
      const play = () => {
        paused = false
        return audio.trigger('play')
      }
      return { wrapper, audio, pause, load, play }
    }
    const first = episode('first')
    const second = episode('second')

    await first.play()
    await flushPromises()
    first.audio.element.currentTime = 42
    await second.play()
    expect(first.pause).toHaveBeenCalledTimes(1)
    expect(first.audio.element.currentTime).toBe(42)

    if (action === 'resume') {
      await first.play()
      await first.audio.trigger('pause') // The event from the first switch arrives after playback resumes.
      await second.audio.trigger('pause')
      await first.play()
      expect(second.pause).toHaveBeenCalledTimes(1)
      expect(first.pause).toHaveBeenCalledTimes(1)
      expect(first.audio.element.currentTime).toBe(42)
      second.wrapper.unmount()
    } else {
      await first.audio.trigger('pause')
      first.wrapper.unmount()
      expect(second.pause).not.toHaveBeenCalled()
    }

    for (const { audio, load } of [first, second]) {
      expect(audio.element.controls).toBe(true)
      expect(audio.element.preload).toBe('none')
      expect(load).not.toHaveBeenCalled()
    }
    expect(request).toHaveBeenCalledTimes(1)
    expect(sentinel.release).not.toHaveBeenCalled()
    const active = action === 'resume' ? first : second
    active.wrapper.unmount()
    expect(sentinel.release).toHaveBeenCalledTimes(1)
  })

  test.each(['audio', 'source'])('cleans up playback once after an error on %s and can play again', async (target) => {
    const wrapper = player('https://foo.bar/ep14.mp3')
    const { app: { commands }, identity } = wrapper.props()
    const audio = wrapper.get('audio')

    await audio.trigger('play')
    const [[owner]] = commands.keepScreenAwake.mock.calls
    await wrapper.get(target).trigger('error')
    expect(commands.letScreenSleep).toHaveBeenCalledTimes(1)
    expect(commands.letScreenSleep.mock.calls[0][0]).toBe(owner)
    expect(commands.notePlaying.mock.calls[1]).toEqual([identity, null, owner])
    expect(commands.notePlaying.mock.calls[1][2]).toBe(owner)

    await wrapper.get(target).trigger('error')
    await audio.trigger('pause')
    expect(commands.letScreenSleep).toHaveBeenCalledTimes(1)
    expect(commands.notePlaying).toHaveBeenCalledTimes(2)

    await audio.trigger('play')
    expect(commands.keepScreenAwake).toHaveBeenCalledTimes(2)
    expect(commands.keepScreenAwake.mock.calls[1][0]).toBe(owner)
    expect(commands.notePlaying.mock.calls[2]).toEqual([identity, { kind: 'audio', title: 'An episode' }, owner])
    await wrapper.get(target).trigger('error')
    wrapper.unmount()
    expect(commands.letScreenSleep).toHaveBeenCalledTimes(2)
    expect(commands.notePlaying).toHaveBeenCalledTimes(4)
  })

  test('leaves another player alone when an error occurs before play', async () => {
    const active = player('https://foo.bar/ep14.mp3')
    const { app: { commands }, identity } = active.props()
    const idle = player('https://foo.bar/ep15.mp3', commands)

    await active.get('audio').trigger('play')
    const [[owner]] = commands.keepScreenAwake.mock.calls
    await idle.get('audio').trigger('error')
    await idle.get('source').trigger('error')
    idle.unmount()

    expect(commands.letScreenSleep).not.toHaveBeenCalled()
    expect(commands.notePlaying.mock.calls).toEqual([[identity, { kind: 'audio', title: 'An episode' }, owner]])
    active.unmount()
  })

  test('plays whatever the entry carries', () => {
    expect(player('https://foo.bar/ep14.mp3').get('audio source').attributes('src'))
      .toEqual('https://foo.bar/ep14.mp3')
  })

  test('is nothing at all for an entry with no audio', () => {
    expect(player(undefined).find('audio').exists()).toBe(false)
  })

  // A feed page mounts one of these per episode and each is a real media
  // element on the device, so nothing is fetched until someone presses play.
  test('asks for none of it up front', () => {
    expect(player('https://foo.bar/ep14.mp3').get('audio').attributes('preload')).toEqual('none')
  })

  // A feed page mounts one of these per episode. The thirty-nine that were
  // never playing must not hand back a screen the one that is playing took.
  test('gives the screen back only if it was the one that took it', async () => {
    const commands = { keepScreenAwake: vi.fn(), letScreenSleep: vi.fn(), notePlaying: vi.fn() }
    const wrapper = mount(AudioPlayer, {
      props: {
        app: { queries: { audioForEntry: () => 'https://foo.bar/ep14.mp3', titleForEntry: () => 'An episode' }, commands },
        identity: {},
        entry: { id: '1' }
      }
    })

    wrapper.unmount()
    expect(commands.letScreenSleep).not.toHaveBeenCalled()
  })

  test('gives the screen back when it goes while playing', async () => {
    const commands = { keepScreenAwake: vi.fn(), letScreenSleep: vi.fn(), notePlaying: vi.fn() }
    const wrapper = mount(AudioPlayer, {
      props: {
        app: { queries: { audioForEntry: () => 'https://foo.bar/ep14.mp3', titleForEntry: () => 'An episode' }, commands },
        identity: {},
        entry: { id: '1' }
      }
    })

    await wrapper.get('audio').trigger('play')
    expect(commands.keepScreenAwake).toHaveBeenCalled()

    wrapper.unmount()
    expect(commands.letScreenSleep).toHaveBeenCalled()
  })
})
