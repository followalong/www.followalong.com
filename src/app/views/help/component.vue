<template>
  <PageBody>
    <ArticleCard :parts="PARTS" />

    <Card :padded="false">
      <ListRow
        title="Read FollowAlong with the keyboard"
        to="/help/keyboard"
      />
    </Card>

    <Card>
      <h2 class="text-card font-bold text-ink">
        Ask us
      </h2>
      <p class="text-body text-ink-secondary mt-2">
        Email
        <a
          href="mailto:followalong@protonmail.com"
          target="_blank"
          class="text-primary font-semibold"
        >followalong@protonmail.com</a>.
        One person reads it, and answers.
      </p>
    </Card>

    <Card :padded="false">
      <ListRow
        title="Terms"
        meta="the subscription, and what you agree to"
        to="/terms"
        aria-label="Terms"
      />
      <ListRow
        title="Privacy"
        meta="what is stored, where, and what is not"
        to="/privacy"
        aria-label="Privacy"
      />
    </Card>
  </PageBody>
</template>

<script>
import PageBody from '../../components/page-body/component.vue'
import Card from '../../components/card/component.vue'
import ListRow from '../../components/list-row/component.vue'
import ArticleCard from '../../components/article-card/component.vue'

// The questions a new reader has, answered before they have to ask.
const PARTS = [
  {
    title: 'How to follow something',
    body: [
      'Open search from the top bar and paste a site address or feed link. FollowAlong looks for the site\'s feed. If it finds one, the feed preview opens. Tap Follow to add it.',
      'If FollowAlong finds no feed, look for an RSS link in the site\'s footer or under an RSS icon. Paste that link into search. Feed links often end in /feed, /rss or .xml. Not every site offers a feed.',
      'YouTube: paste any channel, video or playlist link. FollowAlong finds the channel\'s feed. Podcasts: the show\'s page usually offers an RSS link.'
    ]
  },
  {
    title: 'Reading and keeping',
    body: [
      'Tap a title to read the entry here. Done marks it read and takes it off Home. Mark all as read clears Home in one tap, and Undo puts it back. The bookmark keeps it under Saved.',
      'A feed\'s own page has a menu in the top bar: fetch it now, catch up on everything unread, pause it, or unfollow it.'
    ]
  },
  {
    title: 'Keeping it on every device',
    body: [
      'Sign in on the You page. The same email on another device shows the same feeds. Or connect storage of your own under Your own storage.'
    ]
  }
]

export default {
  components: { PageBody, Card, ListRow, ArticleCard },
  props: ['app', 'identity'],
  data: () => ({ PARTS })
}
</script>
