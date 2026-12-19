// Passes an article on: the share sheet where one exists (the iPhone app, a
// phone), else the link on the clipboard. Only the publisher's link and title
// leave. Answers 'shared', 'cancelled' or 'copied'.
const systemShare = () => navigator.share && ((data) => navigator.share(data))

export default (title, url, { copy, share = systemShare() }) => {
  if (share) {
    return share({ title, url }).then(() => 'shared', (e) => {
      if (e && e.name === 'AbortError') return 'cancelled'

      throw e
    })
  }

  return Promise.resolve(copy(url)).then(() => 'copied')
}
