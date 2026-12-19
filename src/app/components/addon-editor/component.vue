<template>
  <Card>
    <div class="flex items-center gap-2">
      <h2 class="flex-1 text-sm font-bold text-ink">
        {{ addon.title }}
      </h2>
      <StatusPill
        v-for="label in app.queries.labelsForAddon(addon)"
        :key="`${addon.id}-label-${label}`"
        status="tag"
      >
        {{ label }}
      </StatusPill>
    </div>

    <p class="text-chip text-ink-secondary mt-1.5 leading-snug">
      {{ addon.preview }}
    </p>
    <p
      v-if="groupsStories"
      class="text-chip text-ink-secondary mt-1.5 leading-snug"
    >
      Find grouped stories on Home when recent articles from different sources you follow cover the same story.
    </p>

    <div class="flex flex-wrap items-center gap-2 mt-3">
      <StatusPill
        v-if="addon.id"
        status="installed"
        class="!rounded-lg !px-3 !py-1.5 !text-chip"
      >
        Installed ✓
      </StatusPill>

      <Button
        :variant="addon.id ? 'secondary' : 'primary'"
        :aria-label="`Configure ${addonKey}`"
        class="!py-1.5 !px-3 !text-chip"
        @click="modalOpen = true"
      >
        {{ buttonText }}
      </Button>
      <router-link
        v-if="addon.id && groupsStories"
        to="/signals/home"
        class="px-2 py-1.5 text-chip font-semibold text-primary"
      >
        Go to Home
      </router-link>
    </div>

    <Sheet
      :open="modalOpen"
      :title="confirmingUninstall ? `Uninstall ${addon.title}?` : addon.title"
      @close="modalOpen = false"
    >
      <p
        v-if="confirmingUninstall"
        class="text-sm text-ink-secondary"
      >
        This removes the add-on and its settings.
      </p>
      <form
        v-else
        :id="formId"
        class="flex flex-col gap-4"
        :aria-label="`Save ${addonKey}`"
        @submit.prevent="save"
      >
        <div
          class="prose prose-sm"
          v-html="app.queries.sanitizeCopy(addon.description)"
        />

        <TextField
          v-for="(field, key) in addon.fields"
          :key="`field-${key}`"
          v-model="newAdapterConfig.data[key]"
          :label="field.label"
          :aria-label="`Configure ${addonKey} ${key}`"
          :name="`input-${key}`"
          :type="field.type"
          :autocomplete="field.autocomplete"
          :required="field.required"
          :placeholder="field.placeholder"
        />
        <label
          v-if="mutesWords"
          class="flex items-center gap-2 text-sm"
        >
          <input
            v-model="newAdapterConfig.data.enabled"
            type="checkbox"
            name="input-enabled"
          >
          Mute words on Home
        </label>
      </form>

      <template #footer>
        <template v-if="confirmingUninstall">
          <Button
            ref="cancelUninstall"
            variant="secondary"
            aria-label="Cancel uninstall"
            class="flex-1"
            @click="cancelUninstall"
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            aria-label="Confirm uninstall"
            class="flex-1"
            @click="uninstall"
          >
            Uninstall
          </Button>
        </template>
        <template v-else>
          <Button
            v-if="!addon.id || hasFields"
            type="submit"
            :form="formId"
            class="flex-1"
            @click="save"
          >
            {{ mutesWords && addon.id ? 'Save' : submitText }}
          </Button>
          <Button
            v-if="addon.id"
            ref="uninstall"
            variant="destructive"
            :aria-label="`Uninstall ${addonKey}`"
            @click="requestUninstall"
          >
            Uninstall
          </Button>
        </template>
      </template>
    </Sheet>
  </Card>
</template>

<script>
import Sheet from '../sheet/component.vue'
import Button from '../button/component.vue'
import StatusPill from '../status-pill/component.vue'
import Card from '../card/component.vue'
import TextField from '../text-field/component.vue'

export default {
  components: {
    Sheet,
    Button,
    StatusPill,
    Card,
    TextField
  },
  props: ['app', 'identity', 'addon', 'buttonText', 'submitText'],
  data () {
    return {
      modalOpen: false,
      confirmingUninstall: false,
      newAdapterConfig: { data: {} }
    }
  },
  computed: {
    addonKey () {
      return this.addon.type
    },
    formId () {
      return `addon-form-${this.addonKey}`
    },
    hasFields () {
      return Object.keys(this.addon.fields).length
    },
    mutesWords () {
      return this.addonKey === 'manifest:mute-words'
    },
    groupsStories () {
      return this.app.queries.isFunctionSupportedByAddon(this.addon, 'stories')
    }
  },
  watch: {
    modalOpen () {
      this.confirmingUninstall = false
      this.newAdapterConfig = { id: this.addon.id, type: this.addon.type, data: Object.assign({}, this.addon.data) }
    }
  },
  methods: {
    save () {
      this.app.commands.saveAddonForIdentity(this.identity, this.newAdapterConfig)
      this.modalOpen = false

      // From the marketplace, to what is now installed. Anywhere else the
      // form sits on, the reader stays.
      if (this.$route.path === '/marketplace') this.$router.push('/add-ons')
    },

    async requestUninstall () {
      this.confirmingUninstall = true
      await this.$nextTick()
      if (this.$refs.cancelUninstall) this.$refs.cancelUninstall.$el.focus()
    },

    async cancelUninstall () {
      this.confirmingUninstall = false
      await this.$nextTick()
      if (this.$refs.uninstall) this.$refs.uninstall.$el.focus()
    },

    uninstall () {
      if (!this.modalOpen || !this.confirmingUninstall) return

      this.modalOpen = false
      this.app.commands.removeAddonFromIdentity(this.identity, this.addon)
    }
  }
}
</script>
