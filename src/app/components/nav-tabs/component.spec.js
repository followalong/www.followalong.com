import { mount } from '@vue/test-utils'
import { describe, test, expect } from 'vitest'
import NavTabs from './component.vue'
import { DESTINATIONS } from './destinations.js'

const stubs = { RouterLink: { template: '<slot :href="to" />', props: ['to', 'custom'] } }

const tabs = (path = '/', props = {}) => {
  return mount(NavTabs, {
    props,
    global: { stubs, mocks: { $route: { path } } }
  })
}

const lit = (path) => tabs(path).findAllComponents({ name: 'NavItem' })
  .filter((item) => item.props('active'))
  .map((item) => item.props('label'))

describe('NavTabs', () => {
  test('offers Marketplace between Saved and You', () => {
    expect(DESTINATIONS.map((d) => d.label)).toEqual(['Home', 'Feeds', 'Saved', 'Marketplace', 'You'])
    const links = tabs().findAll('a')
    expect(links).toHaveLength(5)
    expect(links[3].text()).toBe('Marketplace')
    expect(links[3].attributes('aria-label')).toBe('Marketplace')
    expect(links[3].attributes('href')).toBe('/marketplace')
  })

  test('marks only Marketplace current on its route', () => {
    for (const path of ['/marketplace', '/marketplace/', '/Marketplace']) {
      const current = tabs(path).findAll('[aria-current="page"]')
      expect(current.map((link) => link.attributes('aria-label'))).toEqual(['Marketplace'])
    }
  })

  test('marks the destination matching the route', () => {
    expect(lit('/following')).toEqual(['Feeds'])
    expect(lit('/signals/saved')).toEqual(['Saved'])
  })

  test('treats a feed page as Feeds', () => {
    expect(lit('/https://changelog.followalong.com/feed.xml')).toEqual(['Feeds'])
  })

  test('treats the pages under You as You', () => {
    ['/help', '/about', '/terms', '/privacy', '/storage', '/add-ons'].forEach((path) => {
      expect(lit(path)).toEqual(['You'])
    })
  })

  test('keeps Home active on the river and its signals, not on Saved', () => {
    expect(lit('/')).toEqual(['Home'])
    expect(lit('/signals/home')).toEqual(['Home'])
    expect(lit('/signals/watch')).toEqual(['Home'])
    expect(lit('/settings')).toEqual(['You'])
  })

  test('passes the ground through to every item', () => {
    tabs('/', { on: 'chrome' }).findAllComponents({ name: 'NavItem' }).forEach((item) => {
      expect(item.props('on')).toEqual('chrome')
    })
  })
})
