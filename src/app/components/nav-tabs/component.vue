<template>
  <nav
    :class="on === 'chrome' ? 'flex gap-1' : 'grid auto-cols-fr grid-flow-col'"
    aria-label="Primary"
  >
    <NavItem
      v-for="destination in DESTINATIONS"
      :key="destination.to"
      :to="destination.to"
      :label="destination.label"
      :icon="destination.icon"
      :active="OWNED_BY[destination.to]($route.path)"
      :reselect-path="destination.to === '/' ? homePath : ''"
      :on="on"
      @reselect="$emit('reselect')"
    />
  </nav>
</template>

<script>
import NavItem from '../nav-item/component.vue'
import { DESTINATIONS, OWNED_BY } from './destinations.js'

export default {
  components: { NavItem },
  props: {
    homePath: { type: String, default: '' },
    on: {
      type: String,
      default: 'surface',
      validator: (value) => ['chrome', 'surface'].includes(value)
    }
  },
  emits: ['reselect'],
  data: () => ({ DESTINATIONS, OWNED_BY })
}
</script>
