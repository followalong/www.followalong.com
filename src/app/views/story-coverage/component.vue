<template>
  <PageBody v-if="identity">
    <Card as="section">
      <h2 class="text-card font-bold text-ink">
        World news starter set
      </h2>
      <p class="mt-1 text-ink-muted">
        Compare English-language coverage from the feeds you follow. These sources are a place to start.
      </p>
      <ul class="my-3 list-disc space-y-1 pl-5">
        <li
          v-for="source in sources"
          :key="source.url"
        >
          {{ source.title }}
          <span
            v-if="!missing.includes(source)"
            class="text-meta text-ink-muted"
          > · Following</span>
        </li>
      </ul>
      <div
        v-if="canEnable"
        class="flex flex-wrap gap-2"
      >
        <Button
          v-if="missing.length"
          @click="enableAndFollow"
        >
          Enable coverage and follow {{ missingSources }}
        </Button>
        <Button
          variant="secondary"
          @click="enable"
        >
          Enable coverage with my existing feeds
        </Button>
      </div>
      <Button
        v-else-if="enabled && missing.length"
        :disabled="fetching"
        @click="followMissing"
      >
        Follow {{ missingSources }}
      </Button>
    </Card>

    <Card
      v-if="storiesOnlyFeeds.length"
      as="section"
      data-stories-only-feeds
    >
      <h2 class="text-card font-bold text-ink">
        Stories only feeds
      </h2>
      <p class="mt-1 text-ink-muted">
        These feeds appear only here. Open one to show it everywhere again.
      </p>
      <ul class="mt-3 space-y-1">
        <li
          v-for="feed in storiesOnlyFeeds"
          :key="feed.id"
        >
          <router-link
            :to="`/${queries.urlForFeed(feed)}`"
            class="font-semibold text-primary underline"
          >
            {{ queries.titleForFeed(feed) }}
          </router-link>
        </li>
      </ul>
    </Card>

    <div role="status">
      <EmptyState v-if="!enabled && checkingRegistry">
        Checking for Story Coverage…
      </EmptyState>
      <EmptyState v-else-if="!enabled && !canEnable">
        The Story Coverage add-on is unavailable. Try opening this page again later.
      </EmptyState>
      <EmptyState v-if="fetching === 'follow'">
        Loading articles from the starter sources…
      </EmptyState>
      <EmptyState v-else-if="failed.length || fetching === 'retry'">
        <span v-if="failed.length">
          Could not load: {{ failed.map(({ source }) => source.title).join(', ') }}.
        </span>
        <span
          v-if="fetching === 'retry'"
          class="block"
        >
          Retrying failed starter sources…
        </span>
        <template #action>
          <Button
            variant="secondary"
            :disabled="!!fetching"
            @click="retryFailed"
          >
            Retry
          </Button>
        </template>
      </EmptyState>
      <EmptyState v-if="enabled && !fetching && !stories.length">
        No matching stories yet. Check back when your feeds have new articles.
      </EmptyState>
    </div>

    <StoryCard
      v-for="entries in stories"
      :key="entries[0].id"
      :app="app"
      :identity="identity"
      :entries="entries"
    />
  </PageBody>
</template>

<script>
import sources from '../../../adapters/addons/story-sources.js'
import { typeForManifest } from '../../../adapters/addons/manifest.js'
import Button from '../../components/button/component.vue'
import Card from '../../components/card/component.vue'
import EmptyState from '../../components/empty-state/component.vue'
import PageBody from '../../components/page-body/component.vue'
import StoryCard from '../../components/story-card/component.vue'

const WEEK = 7 * 24 * 60 * 60 * 1000

export default {
  components: { Button, Card, EmptyState, PageBody, StoryCard },
  props: ['app', 'identity'],
  data: () => ({ sources, checkingRegistry: true, fetching: null }),
  computed: {
    queries () {
      return this.app.queries
    },
    enabled () {
      return this.identity && this.queries.storyAddonForIdentity(this.identity)
    },
    manifest () {
      return this.queries.registry.manifests.find(({ id, engine }) => id === 'stories-en' && engine === 'stories')
    },
    canEnable () {
      return !this.enabled && this.manifest
    },
    starterFeeds () {
      const followed = new Map(this.queries.allFeedsForIdentity(this.identity).map((feed) => [this.queries.urlForFeed(feed), feed]))
      return this.sources.map((source) => ({ source, feed: followed.get(source.url) }))
    },
    missing () {
      return this.starterFeeds.filter(({ feed }) => !feed).map(({ source }) => source)
    },
    missingSources () {
      const count = this.missing.length
      return `${count} ${count === this.sources.length ? '' : 'missing '}${count === 1 ? 'source' : 'sources'}`
    },
    storiesOnlyFeeds () {
      return this.queries.storiesOnlyFeedsForIdentity(this.identity)
    },
    failed () {
      return this.starterFeeds.filter(({ feed }) => this.queries.fetchErrorForFeed(feed))
    },
    stories () {
      if (!this.enabled) return []

      const cutoff = Date.now() - WEEK
      const entries = this.queries.allFeedsForIdentity(this.identity)
        .flatMap((feed) => this.queries.entriesForFeed(this.identity, feed))
        .filter((entry) => this.queries.dateForEntry(entry).getTime() >= cutoff)
      const byId = new Map(entries.map((entry) => [entry.id, entry]))

      return this.queries.storiesForEntries(this.identity, entries)
        .map((ids) => ids.map((id) => byId.get(id)))
        .sort((a, b) => this.queries.dateForEntry(b[b.length - 1]) - this.queries.dateForEntry(a[a.length - 1]))
    }
  },
  async mounted () {
    await this.app.commands.refreshRegistry()
    this.checkingRegistry = false
  },
  methods: {
    enable () {
      if (!this.canEnable) return

      this.app.commands.saveAddonForIdentity(this.identity, { type: typeForManifest(this.manifest) })
    },
    enableAndFollow () {
      this.enable()
      if (this.enabled) return this.followMissing()
    },
    async followMissing () {
      if (this.fetching) return

      const identity = this.identity
      const missing = this.missing

      this.fetching = 'follow'
      try {
        this.app.commands.followFeedsForIdentity(identity, missing, { storiesOnly: true })
        const added = new Set(missing.map(({ url }) => url))
        const feeds = this.queries.allFeedsForIdentity(identity).filter((feed) => added.has(this.queries.urlForFeed(feed)))

        await this.fetchStarterFeeds(identity, feeds)
      } finally {
        this.fetching = null
      }
    },
    async retryFailed () {
      if (this.fetching || !this.failed.length) return

      this.fetching = 'retry'
      try {
        await this.fetchStarterFeeds(this.identity, this.failed.map(({ feed }) => feed))
      } finally {
        this.fetching = null
      }
    },
    async fetchStarterFeeds (identity, feeds) {
      for (const feed of feeds) {
        await this.app.commands.fetchFeed(identity, feed)
          .catch((error) => console.warn(`Could not fetch ${this.queries.urlForFeed(feed)}`, error))
      }
    }
  }
}
</script>
