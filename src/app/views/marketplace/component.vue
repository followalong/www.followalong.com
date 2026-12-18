<template>
  <div>
    <div class="flex gap-2 overflow-x-auto px-4 py-3 border-b border-hairline">
      <FilterChip
        v-for="category in categories"
        :key="category.key"
        :selected="category.key === selected"
        :aria-label="`Show ${category.label.toLowerCase().replace(/ \(\d+\)$/, '')} add-ons`"
        class="flex-none"
        @select="selected = category.key"
      >
        {{ category.label }}
      </FilterChip>
    </div>

    <EmptyState v-if="!groups.length">
      No add-ons here yet.
    </EmptyState>

    <div class="max-w-app">
      <section
        v-for="group in groups"
        :key="group.title"
      >
        <h2
          v-if="group.title"
          class="px-4 pt-4 pb-2 text-meta font-bold text-ink"
        >
          {{ group.title }}
        </h2>
        <AddonEditor
          v-for="addon in group.addons"
          :key="addon.type"
          :app="app"
          :identity="identity"
          :addon="addon"
          :button-text="addon.id ? 'Configure' : 'Install'"
          :submit-text="addon.id ? 'Save &amp; enable' : 'Install'"
        />
      </section>
    </div>
  </div>
</template>

<script>
import AddonEditor from '../../components/addon-editor/component.vue'
import EmptyState from '../../components/empty-state/component.vue'
import FilterChip from '../../components/filter-chip/component.vue'

const ALL = 'all'
const INSTALLED = 'installed'
const READING = 'reading'

export default {
  components: {
    AddonEditor,
    EmptyState,
    FilterChip
  },

  props: ['app', 'identity'],

  data () {
    // Installed add-ons and the marketplace are one page; /add-ons is just
    // this page arriving with the Installed filter already on.
    return { selected: this.$route.path === '/add-ons' ? INSTALLED : ALL }
  },

  computed: {
    addons () {
      return this.app.queries.availableAddonAdaptersForIdentity(this.identity)
    },

    installedCount () {
      return this.addons.filter((addon) => addon.id).length
    },

    reading () {
      return this.addons.filter((addon) => this.app.queries.isFunctionSupportedByAddon(addon, 'stories'))
    },

    categories () {
      const labels = this.addons
        .flatMap((addon) => this.app.queries.labelsForAddon(addon))
        .filter((label, index, all) => all.indexOf(label) === index)

      return [
        { key: ALL, label: 'All' },
        { key: INSTALLED, label: `Installed (${this.installedCount})` },
        ...(this.reading.length ? [{ key: READING, label: 'Reading' }] : []),
        ...labels.map((label) => ({ key: label, label }))
      ]
    },

    groups () {
      if (this.selected === ALL) {
        return [
          { title: 'Reading', addons: this.reading },
          { title: this.reading.length ? 'Other add-ons' : '', addons: this.addons.filter((addon) => !this.reading.includes(addon)) }
        ].filter((group) => group.addons.length)
      }

      if (this.selected === READING) return this.reading.length ? [{ title: 'Reading', addons: this.reading }] : []

      const addons = this.addons.filter((addon) => this.selected === INSTALLED
        ? addon.id
        : this.app.queries.labelsForAddon(addon).includes(this.selected))

      return addons.length ? [{ title: '', addons }] : []
    }
  },

  created () {
    this.app.commands.refreshRegistry()
  }
}
</script>
