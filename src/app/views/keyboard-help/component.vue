<template>
  <PageBody>
    <Card
      as="article"
      class="text-body text-ink-secondary leading-relaxed"
    >
      <h1 class="text-card font-bold text-ink">
        Read FollowAlong with the keyboard
      </h1>
      <p class="mt-2">
        You can read your feeds without a mouse. These shortcuts work on Home in the web and desktop apps.
      </p>

      <h2 class="mt-6 text-card font-bold text-ink">
        Your first minute
      </h2>
      <ol class="mt-2 list-decimal pl-5">
        <li>Press <kbd>j</kbd> to select the first entry.</li>
        <li>Press <kbd>o</kbd> to read it.</li>
        <li>Press <kbd>j</kbd> again to go to the next entry.</li>
      </ol>
      <p class="mt-2">
        On Home, close the reader and press <kbd>?</kbd> to see the shortcuts.
      </p>

      <h2 class="mt-6 text-card font-bold text-ink">
        The keys
      </h2>
      <table class="mt-2 w-full text-left">
        <thead>
          <tr>
            <th
              scope="col"
              class="pr-4 text-ink"
            >
              Key
            </th>
            <th
              scope="col"
              class="text-ink"
            >
              What it does
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="[key, action] in shortcuts"
            :key="key"
            class="border-t border-hairline-soft"
          >
            <th
              scope="row"
              class="py-1 pr-4 font-normal text-ink"
            >
              <kbd>{{ key }}</kbd>
            </th>
            <td class="py-1">
              {{ action }}
            </td>
          </tr>
        </tbody>
      </table>

      <h2 class="mt-6 text-card font-bold text-ink">
        Tips
      </h2>
      <ul class="mt-2 list-disc pl-5">
        <li>Press <kbd>s</kbd> to save an entry for later. Then press <kbd>j</kbd> to move on.</li>
        <li>Did you press <kbd>Shift+A</kbd> by mistake? Select Undo to restore the unread entries.</li>
      </ul>
    </Card>
  </PageBody>
</template>

<script>
import PageBody from '../../components/page-body/component.vue'
import Card from '../../components/card/component.vue'

const shortcuts = [
  ['j', 'Go to the next entry. This also works in the reader.'],
  ['k', 'Go to the previous entry. This also works in the reader.'],
  ['g', 'Go to the first entry.'],
  ['G', 'Go to the last entry shown. This also works in the reader.'],
  ['o or Enter', 'Open the selected entry.'],
  ['v', 'Open the original article.'],
  ['s', 'Save or unsave the entry. This also works in the reader.'],
  ['m', 'Mark the entry read or unread.'],
  ['Shift+A', 'Mark all entries as read.'],
  ['/', 'Open Search.'],
  ['r', 'Refresh your feeds.'],
  ['?', 'Show the shortcuts.']
]

export default {
  components: { PageBody, Card },
  inheritAttrs: false,
  data: () => ({ shortcuts })
}
</script>
