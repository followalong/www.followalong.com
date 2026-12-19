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

    <SearchBox
      v-if="allFeeds.length"
      v-model="filter"
      scope="feeds"
      aria-label="Filter feeds"
      :hint="`${feeds.length} feeds`"
    />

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
import { bookmarkletHref, showBookmarklet } from '../../bookmarklet.js'

export default {
  components: {
    FeedRow,
    PageBody,
    Card,
    EmptyState,
    SearchBox,
    Button
  },

  props: ['app', 'identity'],

  data: () => ({
    filter: '',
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

    feeds () {
      const filter = this.filter.trim().toLowerCase()

      if (!filter) return this.allFeeds

      return this.allFeeds.filter((feed) => {
        return this.app.queries.titleForFeed(feed).toLowerCase().includes(filter)
      })
    }
  }
}
</script>
