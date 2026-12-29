import { mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import Following from './component.vue'

function render (feeds) {
  const app = {
    queries: {
      feedsForIdentity: () => feeds,
      titleForFeed: (feed) => feed.title,
      quietMonthsForFeed: (identity, feed) => feed.quiet || 0,
      thumbnailForFeed: () => null,
      isFeedPaused: () => false,
      unreadEntriesForFeedLength: () => 0,
      lastEntryForFeed: () => null,
      niceDateForEntry: () => '',
      linkForFeed: (feed) => feed.site,
      urlForFeed: (feed) => feed.url
    },
    openSearch: () => {}
  }

  return mount(Following, {
    props: { app, identity: {} },
    global: { stubs: { RouterLink: { template: '<a v-bind="$attrs"><slot /></a>' } } }
  })
}

const rows = (wrapper) => wrapper.findAll('[aria-label^="Visit"]').map((row) => row.text())
const chip = (wrapper) => wrapper.findAll('button').find((b) => b.text().startsWith('Quiet'))

test('shows the matching feed count while filtering and after clearing', async () => {
  const wrapper = render([
    { id: 'a', title: 'Alpha' },
    { id: 'b', title: 'Beta' },
    { id: 'c', title: 'Gamma' }
  ])
  const input = wrapper.get('input')
  const hint = () => wrapper.get('label > span').text()

  expect(hint()).toBe('3 feeds')
  await input.setValue('beta')
  expect(hint()).toBe('1 feed')
  await input.setValue('zzz')
  expect(hint()).toBe('0 feeds')
  await wrapper.get('button[aria-label="Clear search"]').trigger('click')
  expect(hint()).toBe('3 feeds')
})

test('finds feeds by site address, feed address, or title', async () => {
  const wrapper = render([
    { id: 'a', title: 'Field Notes', site: 'https://Orchard.example', url: 'https://Feeds.example/Field.xml' },
    { id: 'b', title: 'Beta' }
  ])
  const input = wrapper.get('input')

  await input.setValue('  ORCHARD.EXAMPLE  ')
  expect(rows(wrapper)).toEqual([expect.stringContaining('Field Notes')])
  await input.setValue('https://feeds.example/field.xml')
  expect(rows(wrapper)).toEqual([expect.stringContaining('Field Notes')])
  await input.setValue('bEtA')
  expect(rows(wrapper)).toEqual([expect.stringContaining('Beta')])
  await input.setValue('undefined')
  expect(rows(wrapper)).toEqual([])
  await input.setValue('')
  expect(rows(wrapper)).toHaveLength(2)
})

test('intersects address matches with Quiet and preserves Quiet when cleared', async () => {
  const wrapper = render([
    { id: 'a', title: 'Alpha', site: 'https://orchard.example', quiet: 4 },
    { id: 'b', title: 'Beta', url: 'https://orchard.example/feed.xml' },
    { id: 'c', title: 'Gamma', quiet: 3 }
  ])
  const input = wrapper.get('input')

  await input.setValue('orchard.example')
  expect(rows(wrapper)).toHaveLength(2)
  await chip(wrapper).trigger('click')
  expect(rows(wrapper)).toEqual([expect.stringContaining('Alpha')])
  expect(wrapper.get('label > span').text()).toBe('1 feed')
  await input.setValue('')
  expect(rows(wrapper)).toEqual([expect.stringContaining('Alpha'), expect.stringContaining('Gamma')])
})

test('labels quiet feeds and only them', () => {
  const wrapper = render([{ id: 'a', title: 'Alpha', quiet: 4 }, { id: 'b', title: 'Beta' }])
  const [alpha, beta] = rows(wrapper)

  expect(alpha).toContain('Quiet for 4 months')
  expect(beta).not.toContain('Quiet for')
})

test('the Quiet chip shows only quiet feeds and combines with the text filter', async () => {
  const wrapper = render([
    { id: 'a', title: 'Alpha', quiet: 4 },
    { id: 'b', title: 'Beta' },
    { id: 'c', title: 'Gamma', quiet: 3 }
  ])

  expect(chip(wrapper).text()).toBe('Quiet · 2')
  await chip(wrapper).trigger('click')
  expect(chip(wrapper).attributes('aria-pressed')).toBe('true')
  expect(rows(wrapper)).toHaveLength(2)
  rows(wrapper).forEach((row) => expect(row).toMatch(/Quiet for \d+ months/))

  await wrapper.get('input').setValue('gam')
  expect(rows(wrapper)).toHaveLength(1)

  await chip(wrapper).trigger('click')
  expect(rows(wrapper)).toHaveLength(1)
  await wrapper.get('input').setValue('')
  expect(rows(wrapper)).toHaveLength(3)
})

test('hides the chip when no feed is quiet', () => {
  const wrapper = render([{ id: 'b', title: 'Beta' }])
  expect(chip(wrapper)).toBeUndefined()
  expect(wrapper.get('label > span').text()).toBe('1 feed')
})

test('hides the filter when there are no followed feeds', () => {
  const wrapper = render([])
  expect(wrapper.find('input[aria-label="Filter feeds"]').exists()).toBe(false)
  expect(wrapper.find('[data-empty-feeds]').exists()).toBe(true)
})

test('with the chip on and a nonmatching search, names the search', async () => {
  const wrapper = render([{ id: 'a', title: 'Alpha', quiet: 4 }, { id: 'b', title: 'Beta' }])

  await chip(wrapper).trigger('click')
  await wrapper.get('input').setValue('beta')
  expect(chip(wrapper).text()).toBe('Quiet · 1')
  expect(rows(wrapper)).toHaveLength(0)
  expect(wrapper.text()).toContain('No quiet feeds match “beta”.')
  expect(wrapper.text()).not.toContain('No quiet feeds.')

  await wrapper.get('button[aria-label="Clear search"]').trigger('click')
  expect(chip(wrapper).attributes('aria-pressed')).toBe('true')
  expect(rows(wrapper)).toHaveLength(1)
})

test('with the chip off, a nonmatching search uses the normal message', async () => {
  const wrapper = render([{ id: 'a', title: 'Alpha', quiet: 4 }])

  await wrapper.get('input').setValue('zzz')
  expect(wrapper.text()).toContain('No feeds match “zzz”.')
})
