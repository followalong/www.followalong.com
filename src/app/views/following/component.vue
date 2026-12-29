<template>
  <PageBody>
    <div class="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
      <router-link
        to="/story-coverage"
        class="inline-flex min-h-touch items-center font-semibold text-primary underline"
      >
        Story Coverage
      </router-link>
      <Button
        class="min-h-touch"
        @click="app.openSearch($event.currentTarget)"
      >
        Find a feed
      </Button>
    </div>

    <div
      v-if="allFeeds.length"
      class="flex items-center gap-2"
    >
      <div class="flex-1 min-w-0">
        <SearchBox
          v-model="filter"
          scope="feeds"
          aria-label="Filter feeds"
          :hint="`${feeds.length} ${feeds.length === 1 ? 'feed' : 'feeds'}`"
          show-hint-while-filtering
        />
      </div>
      <FilterChip
        v-if="quietFeeds.length || quietOnly"
        :selected="quietOnly"
        @select="quietOnly = !quietOnly"
      >
        Quiet · {{ quietFeeds.length }}
      </FilterChip>
    </div>

    <Card
      v-if="feeds.length"
      :padded="false"
    >
      <FeedRow
        v-for="feed in feeds"
        :key="feed.id"
        :app="app"
        :identity="identity"
        :feed="feed"
      />
    </Card>

    <EmptyState
      v-if="!allFeeds.length"
      data-empty-feeds
    >
      <p>Follow a site or podcast to start reading.</p>
      <div class="mt-2 flex flex-wrap items-center justify-center gap-4">
        <Button
          class="min-h-touch"
          @click="app.openSearch($event.currentTarget)"
        >
          Find a feed
        </Button>
        <router-link
          to="/settings?import=1"
          class="inline-flex min-h-touch items-center font-semibold text-primary underline"
        >
          Import OPML
        </router-link>
      </div>
    </EmptyState>

    <EmptyState v-else-if="!feeds.length && quietOnly && quietFeeds.length">
      No quiet feeds match “{{ filter }}”.
    </EmptyState>

    <EmptyState v-else-if="!feeds.length && quietOnly">
      No quiet feeds.
    </EmptyState>

    <EmptyState v-else-if="!feeds.length">
      No feeds match “{{ filter }}”.
    </EmptyState>

    <Card v-if="showBookmarklet">
      <h2 class="font-semibold">
        Follow from any page
      </h2>
      <p class="mt-1">
        Drag this to your bookmarks bar. Click it on any site to follow it.
      </p>
      <a
        :href="bookmarkletHref"
        target="_blank"
        class="mt-2 inline-flex min-h-touch items-center font-semibold text-primary underline"
        @click.prevent
      >Follow on FollowAlong</a>
    </Card>
  </PageBody>
</template>

<script>
import FeedRow from '../../components/feed-row/component.vue'
import PageBody from '../../components/page-body/component.vue'
import Card from '../../components/card/component.vue'
import EmptyState from '../../components/empty-state/component.vue'
import SearchBox from '../../components/search-box/component.vue'
import Button from '../../components/button/component.vue'
import FilterChip from '../../components/filter-chip/component.vue'
import { bookmarkletHref, showBookmarklet } from '../../bookmarklet.js'

export default {
  components: {
    FeedRow,
    PageBody,
    Card,
    EmptyState,
    SearchBox,
    Button,
    FilterChip
  },

  props: ['app', 'identity'],

  data: () => ({
    filter: '',
    quietOnly: false,
    bookmarkletHref: bookmarkletHref('https://www.followalong.com'),
    showBookmarklet: showBookmarklet(window)
  }),

  computed: {
    // Alphabetical, which is the only order somebody can predict in a list of
    // a hundred. Ordering by what was waiting moved every other feed whenever
    // one of them published, so the list was never twice the same.
    allFeeds () {
      return this.app.queries.feedsForIdentity(this.identity)
    },

    quietFeeds () {
      return this.allFeeds.filter((feed) => this.app.queries.quietMonthsForFeed(this.identity, feed))
    },

    feeds () {
      const filter = this.filter.trim().toLowerCase()
      const feeds = this.quietOnly ? this.quietFeeds : this.allFeeds

      if (!filter) return feeds

      return feeds.filter((feed) => {
        const { queries } = this.app
        return [queries.titleForFeed(feed), queries.linkForFeed(feed), queries.urlForFeed(feed)]
          .some((value) => (value || '').toLowerCase().includes(filter))
      })
    }
  }
}
</script>
