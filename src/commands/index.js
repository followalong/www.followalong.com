import VERSION from '../state/version.js'
import { encrypt, decrypt, isEncrypted } from '../queries/crypt.js'
import { encodeHandoff } from '../queries/handoff.js'
import feedsFromOpml from '../queries/opml.js'
import UnkeyableEntryError from '../queries/unkeyable-entry-error.js'
import { channelUrlForFeed, ogImage } from '../queries/channel-icon.js'
import { feedUrlInPage } from '../queries/feed-discovery.js'
import fingerprint from './fingerprint.js'
import account from './account.js'
import { sessionsIn, started, closed, resumed, nowPlaying } from '../queries/sessions.js'
import { CHANGELOG_URL, CHANGELOG_FEED, CHANGELOG_ENTRY, DEFAULT_ADDONS, DEFAULT_SIGNALS, SAVED_SIGNAL } from './seed.js'

// Either event introduces the identity. A roll up replaces the whole log
// with one rollup event, so a rolled-up copy has no create left to find.
const IDENTITY_IN_LOG = /\/identities\/([^/\s]+)\/(?:create|rollup)/

// An empty bucket is not a failure to read; anything else is. The difference
// matters because writing over a copy we could not read loses whatever the
// other device put there.
const NOTHING_THERE = /nosuchkey|notfound|no data returned|404/i

// What a rollup holds, and where. Mirrors the runner that folds one.
const INSIDE_A_ROLLUP = [
  { collection: 'identities', of: (data) => (data.identity ? [data.identity] : []) },
  { collection: 'feeds', of: (data) => data.feeds || [] },
  { collection: 'entries', of: (data) => data.entries || [] },
  { collection: 'signals', of: (data) => data.signals || [] },
  { collection: 'addons', of: (data) => data.addons || [] }
]

// The copy we read is not the copy that is there any more.
const MOVED = (e) => e.status === 412 || e.status === 409

// Storage that does not do conditional writes says so in one of three ways: a
// CORS policy that does not allow the header fails the preflight, which
// reaches us as a bare TypeError, and the rest answer 501 or a 400 about it.
const CANNOT = (e) => e.name === 'TypeError' || e.status === 501 || (e.status === 400 && /implemented|supported/i.test(e.message))

// A refusal about the account is not a refusal about the copy. Wrapping one
// in "could not read" would bury the only sentence the reader can act on.
const ACCOUNT = (e) => e.status === 401 || e.status === 402 || e.status === 413 || e.status === 429

const NOT_MODIFIED = 304
// What a feed's first fill leaves unread.
const BACKLOG_KEEP = 10
export class NoFeedFoundError extends Error {
  constructor () {
    super('No feed found at this address.')
    this.name = 'NoFeedFoundError'
  }
}
const SYNC_DEBOUNCE = 1500
const WRITE_ATTEMPTS = 3

class Commands {
  constructor (options) {
    for (const key in options) {
      this[key] = options[key]
    }

    // Who is playing what, right now. A feed page runs a podcast card while a
    // video window is opened and closed over it, so this is more than one
    // thing at a time and the record has to survive the wrong one stopping.
    this._playing = new Map()

    // Identities whose bucket will not take a conditional write. For the
    // session only: a policy can be fixed, and the next run should find out.
    this._unconditional = {}
  }

  addIdentity (identity) {
    identity.name = identity.name || 'My Account'
    identity.id = this.state.createDB(null, {})

    this.keychain.addNone(identity.id)

    this.track(identity, 'identities', identity.id, 'create', identity)

    this.addFeedToIdentity(identity, CHANGELOG_URL, CHANGELOG_FEED, [CHANGELOG_ENTRY()])

    DEFAULT_ADDONS.forEach((addon) => this.saveAddonForIdentity(identity, addon))
    DEFAULT_SIGNALS.forEach((signal) => this.addSignalToIdentity(identity, signal))
  }

  addFeedToIdentity (identity, url, data, entries = [], { storiesOnly = false } = {}) {
    const previous = this.queries.unfollowedFeedWithSavedEntries(identity, url)
    const event = previous
      ? this.track(identity, 'feeds', previous.id, 'refollow', { url, data, storiesOnly }, Math.max(Date.now(), previous.deletedAt + 1))
      : this.track(identity, 'feeds', null, 'create', { url, data })

    const feed = this.queries.feedForIdentity(identity, event.objectId)
    if (storiesOnly && !previous) this.markFeedStoriesOnlyForIdentity(identity, feed)
    entries.forEach((entry) => {
      this.upsertEntryForIdentity(identity, feed, entry)
    })

    if (entries.length) this.catchUpOnFeedForIdentity(identity, feed, { keep: BACKLOG_KEEP, keepSaved: !!previous })
  }

  // Marks the feed's unread entries read, oldest first, keeping the newest
  // `keep` as they are. Catch me up keeps nothing; a feed's first fill keeps
  // BACKLOG_KEEP, so a podcast's years of episodes do not land in the river.
  catchUpOnFeedForIdentity (identity, feed, { keep = 0, keepSaved = false } = {}) {
    this.queries.sortEntriesByTime(this.queries.entriesForFeed(identity, feed))
      .slice(keep)
      .reverse()
      .filter((entry) => !this.queries.isEntryRead(entry) && !(keepSaved && this.queries.isEntrySaved(entry)))
      .forEach((entry) => this.markEntryAsReadForIdentity(identity, entry))
  }

  // Only the feeds are taken. The poll loop fetches their entries later, as
  // it would for a feed followed by hand.
  importOpmlForIdentity (identity, text) {
    return this.followFeedsForIdentity(identity, feedsFromOpml(text))
  }

  // Each address once: one the identity already follows, or that comes twice,
  // is counted and skipped.
  followFeedsForIdentity (identity, feeds, { storiesOnly = false } = {}) {
    const known = new Set(this.queries.allFeedsForIdentity(identity).map((feed) => this.queries.urlForFeed(feed)))
    const report = { followed: 0, skipped: 0 }

    feeds.forEach(({ url, title }) => {
      if (known.has(url)) {
        report.skipped++
        return
      }

      known.add(url)
      report.followed++
      this.addFeedToIdentity(identity, url, { title }, [], { storiesOnly })
    })

    return report
  }

  removeFeedFromIdentity (identity, feed) {
    this.track(identity, 'feeds', feed.id, 'delete', {}, Math.max(Date.now(), (feed.refollowedAt || 0) + 1))

    this.queries.entriesForFeed(identity, feed)
      .filter((entry) => !this.queries.isEntrySaved(entry))
      .forEach((entry) => this.track(identity, 'entries', entry.id, 'delete', {}, Math.max(Date.now(), (entry.restoredAt || 0) + 1)))
  }

  // Diagnostics only, and this device's alone: a note on the device, never
  // through track(), so they never reach the log or another device. A note
  // because the goodbye is written from `pagehide` and has to be on disk
  // before the page goes; the config is not. Nothing here may break the app,
  // so a storage failure costs the diagnostics and nothing else.
  _rememberRun (identity, change) {
    try {
      const runs = sessionsIn(this.state.getNote(identity.id, 'runs'))

      this.state.setNote(identity.id, 'runs', change(runs, this.state.getConfig(identity.id)))
    } catch (e) {}
  }

  noteRunStarted (identity, route) {
    return this._rememberRun(identity, (list, config) => started(list, {
      at: Date.now(),
      route,
      // Read before anything can start a new one, so it describes the run that
      // just died rather than this one.
      wasSyncing: config.syncStatus === 'syncing'
    }))
  }

  noteRunEnded (identity) {
    return this._rememberRun(identity, (list) => closed(list, Date.now()))
  }

  noteRunResumed (identity) {
    return this._rememberRun(identity, (list) => resumed(list))
  }

  // Written once when playback starts and once when it stops. Deliberately not
  // on a timer: how far in is worked out from when the next run starts, which
  // a jettison follows within a second or two, so keeping it accurate costs no
  // writes at all while a video is decoding.
  notePlaying (identity, what, owner) {
    if (what) {
      this._playing.set(owner, {
        kind: what.kind,
        title: `${what.title || ''}`.slice(0, 120),
        at: Date.now()
      })
    } else {
      this._playing.delete(owner)
    }

    // Whatever is still going. Closing a video window over a running episode
    // used to write `null` here and erase the very thing the restart report
    // exists to name.
    const current = Array.from(this._playing.values()).pop() || null

    return this._rememberRun(identity, (list) => nowPlaying(list, current))
  }

  forgetRestarts (identity) {
    return this._rememberRun(identity, () => [])
  }

  track (identity, collectionName, objectId, action, data, time) {
    const event = this.state.track(identity.id, collectionName, objectId, action, data, time, time ? VERSION : undefined)

    this.debouncedSyncIdentity(identity)

    return event
  }

  debouncedSyncIdentity (identity) {
    this._syncTimeouts = this._syncTimeouts || {}

    clearTimeout(this._syncTimeouts[identity.id])

    this._syncTimeouts[identity.id] = setTimeout(() => {
      this.syncIdentity(identity)
    }, SYNC_DEBOUNCE)
  }

  // Another device's changes reach a window left open: on coming back to it,
  // on coming back online, and every pullEveryMs while it shows (no clock
  // without one). A pull is a sync, so a copy that has not moved costs a 304.
  // Asks within pullGapMs of a pull landing become one pull when the gap ends.
  // current: the identity being read now. folded: told when a pull re-folded
  // the log, which replaces every projection object. Answers stop().
  pullWhileOpen (current, folded = () => {}) {
    let resting = null
    let wanted = false

    const pull = (clock) => {
      const identity = current()

      if (document.visibilityState === 'hidden') return
      if (!identity || !this.queries.remoteAdapterForIdentity(identity) || (this._syncing || {})[identity.id]) return
      // A refusal with a reason (not paid, out of space) is asked about again
      // on coming back, not every minute.
      if (clock && this.state.getConfig(identity.id).syncReason) return

      if (resting) {
        wanted = true

        return
      }

      const generation = this.state.generationFor(identity.id)

      this.syncIdentity(identity).then(() => {
        if (this.state.generationFor(identity.id) !== generation) folded()

        resting = setTimeout(() => {
          resting = null

          if (wanted) {
            wanted = false
            pull()
          }
        }, this.pullGapMs)
      })
    }

    const events = [[document, 'visibilitychange'], [window, 'focus'], [window, 'online']]
    const back = () => pull()
    const every = this.pullEveryMs && setInterval(() => pull(true), this.pullEveryMs)

    events.forEach(([target, name]) => target.addEventListener(name, back))

    return () => {
      wanted = false
      clearTimeout(resting)
      clearInterval(every)
      events.forEach(([target, name]) => target.removeEventListener(name, back))
    }
  }

  // One write at a time. The log goes up whole, so a second sync starting
  // while the first is still in the air sends the same megabytes again and
  // races the read that built them; the debounce only stops a second timer,
  // not a second flight. Anything asked for while one is running is remembered
  // and run once at the end, so nothing tracked meanwhile is left behind.
  syncIdentity (identity) {
    this._syncing = this._syncing || {}
    this._syncAgain = this._syncAgain || {}

    const running = this._syncing[identity.id]

    if (running) {
      this._syncAgain[identity.id] = true

      return running
    }

    const settled = () => {
      this._syncing[identity.id] = null

      if (!this._syncAgain[identity.id]) {
        return this.queries.syncStatusForIdentity(identity)
      }

      this._syncAgain[identity.id] = false

      return this.syncIdentity(identity)
    }

    const flight = this._syncNow(identity).then(settled, settled)

    this._syncing[identity.id] = flight

    return flight
  }

  _syncNow (identity) {
    const remote = this.queries.remoteAdapterForIdentity(identity)

    // Nothing to sync to is a state worth reporting, not a silent success.
    if (!remote) {
      this.state.updateConfig(identity.id, { syncStatus: 'off', syncError: '' })

      return Promise.resolve(this.queries.syncStatusForIdentity(identity))
    }

    const account = this.queries.accountForIdentity(identity)

    // Signed in to an account that is not paid up: the only flight is the
    // takeover read, and the log it lands on is the one that then syncs.
    if (account && account.pending) {
      return this._completeTakeover(identity, account)
        .then((signed) => this._syncNow(signed), (e) => this._recordFailedSync(identity, e))
        .then(() => this.queries.syncStatusForIdentity(identity))
    }

    this.state.updateConfig(identity.id, { syncStatus: 'syncing', syncError: '' })

    return this.keyForIdentity(identity)
      .then((key) => this.mergeAndWrite(identity, remote, key, WRITE_ATTEMPTS))
      .then(() => {
        this.state.updateConfig(identity.id, {
          syncStatus: 'saved',
          syncedAt: Date.now(),
          syncError: '',
          syncReason: ''
        })
      })
      .catch((e) => this._recordFailedSync(identity, e))
      .then(() => this.queries.syncStatusForIdentity(identity))
  }

  // Recorded rather than rethrown: this runs on a debounce from every tracked
  // event, and a rejection there has nobody to catch it. The reason is what
  // the service called it, so the screen can offer a renewal for a lapse and
  // nothing for an account that was closed.
  _recordFailedSync (identity, e) {
    // A dead token is not a request to retry: every later one fails the
    // same way, and the reader has to sign in again either way.
    if (e && e.status === 401 && this.queries.accountForIdentity(identity)) {
      return this.signOutOfAccount(identity, e.message)
    }

    this.state.updateConfig(identity.id, {
      syncStatus: 'failed',
      syncError: (e && e.message) || 'Could not save',
      syncReason: (e && e.reason) || ''
    })
  }

  // Read, merge, then write the union. Writing the local log straight over
  // the remote made two devices clobber each other: the log is only read
  // at boot, so whichever one tracked an event last won, and the other's
  // events were gone until it happened to restart.
  //
  // The write is on the condition that the bucket still holds the copy the
  // merge read. When it does not, another device wrote in between, and the
  // answer is to read that and merge again rather than to report anything.
  mergeAndWrite (identity, remote, key, attempts) {
    return this.mergeRemoteInto(identity, remote, key)
      .then((condition) => this.saveUnlessTheBucketHasIt(identity, remote, key, condition))
      .catch((e) => {
        if (!MOVED(e)) throw e
        if (attempts <= 1) throw new Error('The bucket kept changing while this device was writing to it.')

        return this.mergeAndWrite(identity, remote, key, attempts - 1)
      })
  }

  // Folds in whatever the bucket holds that this device has not seen, leaves
  // the config describing the copy that is there now, and answers the
  // condition a write built on this read has to make.
  mergeRemoteInto (identity, remote, key) {
    return Promise.resolve(remote.get(identity, decrypt(key), this.remoteVersionForIdentity(identity)))
      .then((response) => Promise.resolve(this.importRemoteResponse(identity, response)))
      .then(() => {
        const { etag } = this.remoteVersionForIdentity(identity)

        // A bucket that does not show its etag gives us nothing to hold it to.
        return etag ? { 'if-match': etag } : {}
      })
      .catch((e) => {
        if (e && ACCOUNT(e)) throw e

        if (!NOTHING_THERE.test((e && e.message) || '')) {
          throw new Error(`Could not read the copy already there: ${(e && e.message) || 'unknown'}`)
        }

        // An empty bucket is not a copy we are up to date with: there is
        // nothing there and the whole log has to go up.
        return Promise.resolve(this.state.updateConfig(identity.id, { remoteEtag: null, remoteFingerprint: null }))
          .then(() => ({ 'if-none-match': '*' }))
      })
  }

  // Putting the log back when the bucket already holds exactly these bytes is
  // a megabyte of upload to arrive where it already is, and it ran 1.5
  // seconds after every tracked event. The read just before this is what
  // makes the fingerprint one of the bucket as it is now, whether we wrote
  // that copy or another device wrote the very log we hold.
  saveUnlessTheBucketHasIt (identity, remote, key, condition) {
    const file = this.queries.eventsToFile(identity)

    if (fingerprint(file) === this.state.getConfig(identity.id).remoteFingerprint) {
      return Promise.resolve()
    }

    const save = (headers) => Promise.resolve(remote.save(file, encrypt(key), headers))

    // The condition is a safeguard and never a requirement, so storage that
    // will not take it is written to without it, as it always was. Remembered
    // only once the plain write lands: being offline fails both the same way.
    const written = this._unconditional[identity.id]
      ? save({})
      : save(condition).catch((e) => {
        if (!CANNOT(e)) throw e

        return save({}).then((written) => {
          this._unconditional[identity.id] = true

          return written
        })
      })

    // The copy we just wrote is one we obviously already hold, so the next
    // read asks for anything but it instead of fetching it back.
    return written.then((written) => this.rememberRemoteVersion(identity, written && written.etag, file))
  }

  // Failing quietly is right - the app is already painted and there is
  // nothing here to interrupt - but failing invisibly is not. The card
  // reports the last successful write, so without this a device that can no
  // longer reach its bucket goes on saying it is backed up, and for somebody
  // who only reads, no write ever follows to find out.
  restoreIdentityFromRemote (identity) {
    const adapter = this.queries.remoteAdapterForIdentity(identity)

    if (!adapter) return Promise.resolve()

    // What the Apple Account holds goes to the service before the first read,
    // in case it is what lets the read through. Nothing without StoreKit or
    // an account.
    const account = adapter.type === 'HostedAdapter' ? this.queries.accountForIdentity(identity) : null

    // Paid since the last run, perhaps: the takeover read is the only read
    // while the account is pending, and it is a sync.
    if (account && account.pending) return this._postEntitlements(account).catch(() => {}).then(() => this.syncIdentity(identity))

    return this._postEntitlements(account).catch(() => {})
      .then(() => this.keyForIdentity(identity))
      .then((key) => adapter.get(identity, decrypt(key), this.remoteVersionForIdentity(identity)))
      .then((response) => this.importRemoteResponse(identity, response))
      .catch((e) => {
        console.warn('Could not restore identity from remote', e)

        // An empty bucket is not a failure to look in it. We looked, and
        // there is nothing there yet.
        const reason = NOTHING_THERE.test((e && e.message) || '') ? '' : ((e && e.message) || 'unknown')

        return this.state.updateConfig(identity.id, { checkError: reason })
      })
  }

  // Which copy of the log this browser last folded in. Device-local, like the
  // sync status beside it and never in the log itself: it describes one
  // bucket read by one device, and another device inheriting it would skip a
  // read it has never done.
  remoteVersionForIdentity (identity) {
    return { etag: this.state.getConfig(identity.id).remoteEtag }
  }

  // A conditional read that matched carries no body, and it is not an empty
  // bucket: the copy is there and it is the one already folded in. Importing
  // the empty string it comes with would be a merge of nothing, and treating
  // it as a failed read would abort the save that follows.
  importRemoteResponse (identity, response) {
    // Whatever stopped the last read is over, whether the copy had moved on
    // or not.
    this.state.updateConfig(identity.id, { checkError: '' })

    if (!response || response.status === NOT_MODIFIED) {
      return
    }

    return Promise.resolve(this.state.importRaw(identity.id, response.body))
      .then(() => this.mergeDuplicateEntriesForIdentity(identity))
      .then(() => this.rememberRemoteVersion(identity, response.etag, response.body))
  }

  // Only ever recorded for a copy that is now folded in, so the read it
  // skips next time is a read of something this device already has, and the
  // write it skips is of a log the bucket already says.
  rememberRemoteVersion (identity, etag, file) {
    return this.state.updateConfig(identity.id, { remoteEtag: etag || null, remoteFingerprint: fingerprint(file) })
  }

  // An identity with no keychain entry syncs unencrypted, which is what
  // every identity created before the keychain existed expects.
  keyForIdentity (identity) {
    return this.keychain.getKey(identity.id).catch(() => '')
  }

  restoreFromLocal () {
    return this.state.restore()
      .then(() => {
        this.queries.allIdentities().forEach((identity) => {
          this.releaseUnrefusedFailuresForIdentity(identity)
          this.mergeDuplicateEntriesForIdentity(identity)
          this.unifyRollupsForIdentity(identity)
        })
      })
  }

  // A stored failure with no HTTP status behind it never carried a refusal
  // from a server: it is either an error of ours, back when one of those was
  // recorded against the feed, or a host that could not be reached at all.
  // Neither is worth a day of silence without one more attempt, and neither
  // is the case backoff exists to protect — that one is a server refusing us,
  // and it keeps every minute it earned.
  //
  // Once per device. The count is left alone deliberately, so a feed that is
  // genuinely unreachable fails again and returns to the backoff it had
  // rather than starting its climb over each time this runs.
  releaseUnrefusedFailuresForIdentity (identity) {
    if (this.state.getConfig(identity.id).releasedUnrefusedFailures) {
      return
    }

    this.state.updateConfig(identity.id, { releasedUnrefusedFailures: true })

    this.queries.feedsWithUnrefusedFailureForIdentity(identity).forEach((feed) => {
      this.track(identity, 'feeds', feed.id, 'clearFailure')
    })
  }

  // Articles stored twice because two devices each created one before ids
  // were derived from the article itself. After every fold from outside,
  // because a second copy can arrive in any of them, and the poll cannot
  // mend it: the lookup finds one copy and stores nothing. A log with no
  // pairs writes nothing, so repeating it is free.
  //
  // The survivor is the lowest id, which every device agrees on without
  // asking. Choosing by anything local - whichever was folded first, whichever
  // is read - would have two devices delete each other's survivor and lose the
  // article from both.
  mergeDuplicateEntriesForIdentity (identity) {
    const byKey = {}

    this.queries.allEntriesForIdentity(identity).forEach((entry) => {
      let key

      try {
        key = `${entry.feedId}\u0000${this.queries.keyForEntry(entry)}`
      } catch (e) {
        return
      }

      byKey[key] = byKey[key] || []
      byKey[key].push(entry)
    })

    // Above every event already in the log, because a time is the replay
    // order: what is written here has to fold after the creates it is about.
    let floor = this.queries.findAllEvents(identity).reduce((latest, event) => Math.max(latest, event.time || 0), 0) + 1

    for (const key in byKey) {
      const copies = byKey[key]

      if (copies.length < 2) {
        continue
      }

      const survivor = copies.slice(0).sort((a, b) => `${a.id}`.localeCompare(`${b.id}`))[0]

      // Anything either copy was is something the reader did, so it moves
      // across before the copy that lost is deleted.
      if (copies.some((entry) => this.queries.isEntryRead(entry)) && !this.queries.isEntryRead(survivor)) {
        this.track(identity, 'entries', survivor.id, 'markRead', {}, floor++)
      }

      if (copies.some((entry) => this.queries.isEntrySaved(entry)) && !this.queries.isEntrySaved(survivor)) {
        this.track(identity, 'entries', survivor.id, 'save', {}, floor++)
      }

      copies.forEach((entry) => {
        if (entry.id !== survivor.id) {
          this.track(identity, 'entries', entry.id, 'delete', {}, floor++)
        }
      })
    }
  }

  restoreFromRemote () {
    return Promise.all(
      this.queries.allIdentities().map((identity) => this.restoreIdentityFromRemote(identity))
    )
  }

  // The body as the adapter hands it back, through whatever proxy the
  // identity uses. fetchUrl reads it as a feed; a channel page is not one.
  fetchBody (identity, action, url, options = {}) {
    const adapter = this.queries.addonAdapterForActionForIdentity(identity, action)

    return adapter[action](url, options)
  }

  fetchUrl (identity, action, url, options = {}) {
    return this.fetchBody(identity, action, url, options)
      .then((response) => {
        return Object.assign({}, response, { data: this.queries.jsonFromXml(response.body) })
      })
  }

  // The feed at an address: the address itself when it answers as a feed,
  // else the first feed its page names, a YouTube page's channel included.
  // A response already in hand for the address is read rather than asked for
  // again; a channel page is 2.3MB.
  resolveFeedUrl (identity, url, response) {
    return (response ? Promise.resolve(response) : this.fetchUrl(identity, 'rss', url))
      .then(({ data, body }) => {
        if (!data.html) return url

        const found = feedUrlInPage(body, url)

        if (!found) throw new NoFeedFoundError()

        return found
      })
  }

  // A video host's feed names no picture of the channel; its channel page
  // does, as og:image. Asked once per feed, on the poll that follows a feed
  // being fetched, and dated either way so a page with nothing to say is not
  // asked on every sweep. A refusal counts as nothing to say for the same
  // reason. Never records a feed failure: the feed itself answered.
  lookUpIconForFeed (identity, feed) {
    if (!this.queries.feedNeedsIconLookup(feed)) {
      return Promise.resolve()
    }

    const url = channelUrlForFeed(feed.data)

    return (url ? this.fetchBody(identity, 'rss', url) : Promise.resolve({}))
      .then((response) => ogImage(response.body), () => undefined)
      .then((icon) => {
        if (icon) {
          return this.track(identity, 'feeds', feed.id, 'iconFound', { url: icon })
        }

        this.track(identity, 'feeds', feed.id, 'iconNotFound', {})
      })
  }

  fetchFeed (identity, feed) {
    const url = this.queries.urlForFeed(feed)
    const refollowedAt = feed.refollowedAt
    const stillFollowed = () => {
      const current = this.queries.feedForIdentity(identity, feed.id)
      return current && current.refollowedAt === refollowedAt
    }

    return this.fetchUrl(identity, 'rss', url, this.queries.validatorsForFeed(feed))
      // Only the request itself counts as the feed refusing us. An error
      // thrown further down is ours, and recording it here would put the feed
      // into a backoff that doubles to a day, so our own bug would read as
      // the feed having gone quiet.
      .catch((e) => {
        if (stillFollowed()) this.trackFetchFailedForIdentity(identity, feed, e)
        throw e
      })
      .then((response) => {
        if (!stillFollowed()) return

        // The feed told us it has not changed, so there is no body to read and
        // nothing to compare. Keep the validators we asked with.
        if (response.status === NOT_MODIFIED) {
          return this.trackFetchedForIdentity(identity, feed, this.queries.validatorsForFeed(feed))
        }

        const data = response.data || {}

        // A page is not a feed. Asking a site's own address rather than its
        // feed's answers with HTML, which parses into an object like any
        // other document: one channel page was kept as a feed's own record at
        // a megabyte, for a feed that can never hold an article. No feed
        // format has an html root, so this cannot mistake a real one.
        if (data.html) {
          const notAFeed = new Error(`${this.queries.urlForFeed(feed)} answered with a web page, not a feed`)

          notAFeed.reason = 'answered with a web page, not a feed'

          this.trackFetchFailedForIdentity(identity, feed, notAFeed)

          throw notAFeed
        }

        const entries = data.entry || data.item || []

        delete data.entry
        delete data.item

        this.upsertFeedForIdentity(identity, feed, data, response)

        const firstFill = !this.queries.entriesForFeed(identity, feed).length

        let skipped = 0

        entries.forEach((e) => {
          // One item we cannot identify is not a reason to lose the rest of
          // the feed. Letting this escape the loop meant a single item with
          // no guid and no link hid every item after it, on every poll, while
          // the feed went on reading as successfully fetched.
          try {
            this.upsertEntryForIdentity(identity, feed, e, this.queries.lastReadDateForFeed(identity, feed))
          } catch (error) {
            // Only the item's own fault. Anything else thrown here is a bug
            // of ours, and swallowing those is how a feed goes quiet with
            // nothing to say why.
            if (!(error instanceof UnkeyableEntryError)) {
              throw error
            }

            skipped++

            console.warn(`Could not store an entry from ${this.queries.urlForFeed(feed)}`, error)
          }
        })

        this.trackSkippedEntriesForIdentity(identity, feed, skipped)

        if (firstFill) this.catchUpOnFeedForIdentity(identity, feed, { keep: BACKLOG_KEEP })
      })
      .then(() => {
        if (stillFollowed()) return this.lookUpIconForFeed(identity, feed)
      })
  }

  trackFetchedForIdentity (identity, feed, { etag, lastModified } = {}) {
    this.track(identity, 'feeds', feed.id, 'fetched', { etag, lastModified })
  }

  // Only on a change, so a healthy feed writes nothing and a feed that has
  // stopped sending the bad item says so once. A 304 leaves the count alone,
  // because the body it describes is the body we still have.
  trackSkippedEntriesForIdentity (identity, feed, count) {
    if (!count && !this.queries.skippedEntriesForFeed(feed)) {
      return
    }

    this.track(identity, 'feeds', feed.id, 'skippedEntries', { count })
  }

  trackFetchFailedForIdentity (identity, feed, error) {
    this.track(identity, 'feeds', feed.id, 'fetchFailed', {
      count: this.queries.failureCountForFeed(feed) + 1,
      status: error && error.status,
      // Kept only when it says something the host and the status cannot. A
      // page answering in place of a feed was reported as unreachable, which
      // is the one thing it is not, and the reader was left to guess that the
      // address they followed was a site rather than its feed.
      reason: (error && error.reason) || undefined
    })
  }

  // A feed's record is its title, its icon and its validators. The articles
  // are a collection of their own, so carrying them here stores the whole
  // document a second time - and the unwrapping only reaches the top level,
  // so anything nesting its items elsewhere put every one of them on the
  // feed, at up to a megabyte an event.
  carriesItems (data) {
    if (!data || typeof data !== 'object') {
      return false
    }

    if (Array.isArray(data)) {
      return data.some((one) => this.carriesItems(one))
    }

    return Object.keys(data).some((key) => {
      return key === 'item' || key === 'entry' || this.carriesItems(data[key])
    })
  }

  withoutItems (data) {
    if (!data || typeof data !== 'object') {
      return data
    }

    if (Array.isArray(data)) {
      return data.map((one) => this.withoutItems(one))
    }

    const kept = {}

    for (const key in data) {
      if (key === 'item' || key === 'entry') {
        continue
      }

      kept[key] = this.withoutItems(data[key])
    }

    return kept
  }

  upsertFeedForIdentity (identity, feed, data, response = {}) {
    // Recorded on every poll, changed or not: it carries the validators that
    // make the next poll conditional, and clears any failure backoff.
    this.trackFetchedForIdentity(identity, feed, response)

    const lean = this.withoutItems(data)

    // Compared stripped against stripped, because the record being stored is
    // the stripped one: measuring the raw document against it called every
    // feed changed on every poll, since the items are missing from what we
    // keep and look like news every time.
    //
    // A record written before the stripping stays fat, and a stripped document
    // never looks like new data beside it, so nothing would rewrite it and it
    // would sit there for good. Carrying items is a reason to write on its own.
    if (!this.queries.feedChanged(feed, lean) && !this.carriesItems(feed.data)) {
      return
    }

    this.track(identity, 'feeds', feed.id, 'update', { data: lean })
  }

  // Derived from the feed and the article rather than drawn at random, so two
  // devices that meet the same article independently create it under the same
  // id and a merge folds them into one entry instead of keeping both. Feed ids
  // are shared - a second device gets them with the identity - so this agrees
  // across devices.
  idForEntry (feed, key) {
    return `e${fingerprint(`${feed.id}\u0000${key}`).replace(/:/g, '')}`
  }

  upsertEntryForIdentity (identity, feed, data, lastReadDateForFeed = 0) {
    const key = this.queries.keyForEntry({ data })
    const found = this.queries.entryForFeedForIdentity(identity, feed, key)

    if (!found) {
      const id = this.idForEntry(feed, key)
      const deleted = feed.refollowedAt
        ? this.queries.deletedEntryForIdentity(identity, id)
        : undefined
      const event = deleted
        ? this.track(identity, 'entries', id, 'restore', { feedId: feed.id, data }, Math.max(Date.now(), deleted.deletedAt + 1))
        : this.track(identity, 'entries', id, 'create', { feedId: feed.id, data })
      const entry = this.queries.entryForIdentity(identity, event.objectId)

      if (lastReadDateForFeed > this.queries.dateForEntry({ data }).getTime()) {
        this.markEntryAsReadForIdentity(identity, entry)
      }

      return
    }

    if (this.queries.entryChanged(found, data)) {
      this.track(identity, 'entries', found.id, 'update', { data })
    }
  }

  // The new-items bar keeps a sweep from moving the page under a reader. A
  // river short of a page has no reader down it, only someone waiting to see
  // their first articles, so the sweep shows what it brought.
  fetchOutdatedFeeds (identity) {
    const feeds = this.queries.findOutdatedFeedsForIdentity(identity)

    return this._fetchFeedsInSeries(identity, feeds).then(() => {
      if (this.queries.riverIsShortForIdentity(identity)) this.showNewEntries(identity)
    })
  }

  fetchFeedsForIdentity (identity) {
    const feeds = this.queries.feedsToFetchForIdentity(identity)

    return this._fetchFeedsInSeries(identity, feeds)
  }

  _fetchFeedsInSeries (identity, feeds) {
    let promise = Promise.resolve()

    if (!feeds.length) {
      return promise
    }

    feeds.forEach((feed) => {
      promise = promise.then(() => {
        return new Promise((resolve) => {
          // .finally alone re-throws, so every failed fetch became an
          // unhandled rejection and the poll cycle stopped at the first
          // unreachable feed.
          this.fetchFeed(identity, feed)
            .catch((e) => console.warn(`Could not fetch ${this.queries.urlForFeed(feed)}`, e))
            .finally(() => setTimeout(resolve, 0))
        })
      })
    })

    return promise
  }

  forgetIdentity (identity) {
    return this.keychain.remove(identity.id)
      .then(() => this.state.deleteDB(identity.id))
      .then(() => {
        if (!this.queries.allIdentities().length) {
          this.addIdentity({})
        }
      })
  }

  markEntryAsReadForIdentity (identity, entry) {
    this.track(identity, 'entries', entry.id, 'markRead')
  }

  markEntryAsUnreadForIdentity (identity, entry) {
    this.track(identity, 'entries', entry.id, 'markUnread')
  }

  markStoryAsReadForIdentity (identity, entries) {
    this.queries.unreadEntries(entries).forEach((entry) => this.markEntryAsReadForIdentity(identity, entry))
  }

  // Oldest first, so the log reads in the order a reader would have. Returns
  // what it changed: Undo marks only those unread again.
  markEntriesAsReadForIdentity (identity, entries) {
    const changed = this.queries.unreadEntries(entries).slice().reverse()
    changed.forEach((entry) => this.markEntryAsReadForIdentity(identity, entry))
    return changed
  }

  markStoryAsUnreadForIdentity (identity, entries) {
    entries.forEach((entry) => this.markEntryAsUnreadForIdentity(identity, entry))
  }

  // The moment decides, not the order the log is folded in, so it is written
  // down rather than left to be inferred from where the event lands.
  saveEntryForIdentity (identity, entry) {
    this.ensureSavedSignalForIdentity(identity)
    this.track(identity, 'entries', entry.id, 'save', { at: Date.now() })
  }

  unsaveEntryForIdentity (identity, entry) {
    this.track(identity, 'entries', entry.id, 'unsave', { at: Date.now() })
  }

  // Identities created before saving existed have no Saved signal, so give
  // them one the first time they save something rather than migrating on boot.
  ensureSavedSignalForIdentity (identity) {
    if (this.queries.signalForIdentity(identity, SAVED_SIGNAL.permalink)) return

    this.addSignalToIdentity(identity, SAVED_SIGNAL)
  }

  // Marks what has arrived as seen, and nothing else. Jumping to the top used
  // to ride along with it, which meant a feed answering while somebody was
  // reading threw them back to the first article. Whoever wants the jump asks
  // for it, and only the reader tapping the bar does.
  showNewEntries (identity) {
    this.state.updateConfig(identity.id, { lastBackgroundFetch: Date.now() })
  }

  scrollToTop () {
    this.scrollTo({
      top: 0,
      left: 0,
      behavior: 'smooth'
    })
  }

  addSignalToIdentity (identity, data) {
    this.track(identity, 'signals', null, 'create', { data })
  }

  pauseFeedForIdentity (identity, feed) {
    this.track(identity, 'feeds', feed.id, 'pause')
  }

  unpauseFeedForIdentity (identity, feed) {
    this.track(identity, 'feeds', feed.id, 'unpause')
  }

  markFeedStoriesOnlyForIdentity (identity, feed) {
    this.track(identity, 'feeds', feed.id, 'storiesOnly')
  }

  unmarkFeedStoriesOnlyForIdentity (identity, feed) {
    this.track(identity, 'feeds', feed.id, 'unstoriesOnly')
  }

  saveAddonForIdentity (identity, addon) {
    this.track(identity, 'addons', addon.id, 'configure', { type: addon.type, data: addon.data || {} })
  }

  refreshRegistry () {
    return this.queries.registry.refresh()
  }

  removeAddonFromIdentity (identity, addon) {
    this.track(identity, 'addons', addon.id, 'delete')
  }

  // The owner is whoever is playing. More than one thing can be, so the one
  // that asked for the screen is the one that may hand it back.
  keepScreenAwake (owner) {
    return this.wakeLock.hold(owner)
  }

  letScreenSleep (owner) {
    return this.wakeLock.release(owner)
  }

  // The keychain has always known all three strategies; nothing until now
  // let anyone pick between them.
  changeEncryptionForIdentity (identity, strategy) {
    // Not remove-then-add: every add path overwrites both store and memory,
    // and removing first meant a cancelled password prompt left the identity
    // with no keychain entry at all.
    return this.keychain.add(strategy, identity.id)
      .then(() => this.syncIdentity(identity))
  }

  hideHintForIdentity (identity, hint) {
    this.track(identity, 'identities', identity.id, 'hideHint', { hint })
  }

  renameIdentity (identity, name) {
    this.track(identity, 'identities', identity.id, 'update', { name })
  }

  resetIdentity (identity) {
    return this.state.reset(identity.id)
  }

  // What it takes to be you somewhere else: the identity, its feeds, signals
  // and add-ons, and the entries you set aside. Not the entry corpus — that
  // refetches itself from the feeds, and copying thousands of them makes the
  // clipboard useless for the thing it is for.
  portableIdentity (identity) {
    const saved = this.queries.allEntriesForIdentity(identity)
      .filter((entry) => this.queries.isEntrySaved(entry))
      .map((entry) => entry.id)

    return this.queries.findAllEvents(identity)
      .filter((event) => event.collection !== 'entries' || saved.indexOf(event.objectId) !== -1)
      .map((event) => `${event.key} ${this.portableEvent(event) || ''}`.trim())
      .join('\n')
  }

  // A roll up folds every entry into one event, where the filter above cannot
  // see them one at a time.
  portableEvent (event) {
    if (event.action !== 'rollup') return event.toLocal()

    const entries = (event.data.entries || [])
      .filter((entry) => this.queries.isEntrySaved(entry))

    return JSON.stringify(Object.assign({}, event.data, { entries }))
  }

  copyIdentityToClipboard (identity) {
    return this.copyToClipboard(this.portableIdentity(identity))
  }

  // The same copy as a file, named for the identity and the day. A password
  // encrypts it the way a bucket's copy is encrypted.
  identityFile (identity, password) {
    const slug = this.queries.nameForIdentity(identity).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'identity'
    const now = new Date()
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => `${n}`.padStart(2, '0')).join('-')

    return encrypt(password)(this.portableIdentity(identity))
      .then((text) => ({ name: `${slug}-${day}.followalong`, text }))
  }

  // The other half: a file's text, and its password when it has one.
  openIdentityFile (raw, password) {
    const text = `${raw || ''}`.trim()

    if (!text) return Promise.reject(new Error('That file is empty.'))

    if (isEncrypted(text) && !password) {
      return Promise.reject(new Error('Enter the password for this file.'))
    }

    return decrypt(password)(text)
      .catch(() => { throw new Error('That password does not open this file.') })
      .then((plain) => {
        if (!IDENTITY_IN_LOG.test(plain)) throw new Error('That file is not a Follow Along copy.')

        return this.importIdentity(plain)
      })
  }

  // Everything else about the identity is already in the bucket, so the only
  // thing that has to cross the room is how to open it. Small enough to be a
  // picture, which is why this is not the clipboard copy.
  handoffForIdentity (identity) {
    const remote = this.queries.remoteAdapterForIdentity(identity)

    if (!remote) return Promise.resolve('')

    return this.keyForIdentity(identity)
      .then((key) => encodeHandoff({ t: remote.type, d: remote.portableData(), k: key || '' }))
  }

  // The other half: read the bucket the code points at and import what is in
  // it. The identity's own add-ons ride in that log, so this device ends up
  // configured to keep backing up without being told twice.
  setUpFromHandoff (payload) {
    if (!payload || !payload.t) {
      return Promise.reject(new Error('That code is not a Follow Along setup.'))
    }

    const adapter = this.queries.adapterForAddonForIdentity(null, { type: payload.t, data: payload.d })

    return Promise.resolve(adapter.get({}, decrypt(payload.k), {}))
      .then((response) => {
        return this.importIdentity(response && response.body)
          // This device has just folded in that exact copy, so its first sync
          // has nothing to fetch back.
          .then((identity) => Promise.resolve(this.rememberRemoteVersion(identity, response && response.etag, response && response.body)).then(() => identity))
      })
      .then((identity) => this.keychain.addKnown(identity.id, payload.k).then(() => identity))
  }

  importIdentity (raw) {
    const data = `${raw || ''}`.trim()
    const found = data.match(IDENTITY_IN_LOG)

    if (!found) {
      return Promise.reject(new Error('That does not look like a Follow Along backup.'))
    }

    const id = found[1]

    if (this.queries.allIdentities().some((identity) => identity.id === id)) {
      return Promise.reject(new Error('That identity is already on this device.'))
    }

    // Keep the original id: the log's own keys are written against it.
    this.state.createDB(id, {})
    this.keychain.addNone(id)

    return this.state.importRaw(id, data)
      .then(() => this.queries.allIdentities().find((identity) => identity.id === id))
      .then((identity) => {
        this.mergeDuplicateEntriesForIdentity(identity)

        return identity
      })
  }

  // Two snapshots in one log, which happens when one arrives in a merge. They
  // are keyed by object id, so folding both already unions them - but both
  // are then kept for good, and one reader is carrying 4.28MB of them.
  //
  // Dropping the older one is what must not happen: snapshots can each hold
  // objects the other does not, and one reader's older rollup holds 131 feeds
  // that exist in no other event anywhere. So a replacement is written from
  // the folded state, which holds everything all of them held, and only then
  // are they let go.
  unifyRollupsForIdentity (identity) {
    const rollups = this.queries.findAllEvents(identity)
      .filter((event) => event.collection === 'identities' && event.action === 'rollup')

    if (rollups.length < 2) {
      return
    }

    // Uncapped: standing in for other snapshots is not the moment to decide
    // what to throw away, because they are the only copy of what they hold.
    const replacement = this.projectionOfIdentity(identity, this.queries.allEntriesForIdentity(identity))

    if (!this.holdsEverythingIn(replacement, rollups)) {
      return console.warn('Not unifying the rollups: the replacement does not hold everything they do')
    }

    this.track(identity, 'identities', identity.id, 'rollup', replacement)
    this.state.forget(identity.id, rollups.map((event) => event.key))
  }

  // Every object those snapshots introduce has to be in the one replacing
  // them, or letting them go loses it.
  holdsEverythingIn (replacement, rollups) {
    const held = new Set()

    INSIDE_A_ROLLUP.forEach(({ collection, of }) => {
      of(replacement).forEach((object) => object && held.add(`${collection}/${object.id}`))
    })

    return rollups.every((rollup) => {
      return INSIDE_A_ROLLUP.every(({ collection, of }) => {
        return of(rollup.data || {}).every((object) => !object || !object.id || held.has(`${collection}/${object.id}`))
      })
    })
  }

  // The tidy-up: replace the whole log with one event describing where the
  // identity has got to. What it leaves out is gone from this device, so what
  // it keeps is a retention decision and lives with the rule that makes it.
  createProjectionForIdentity (identity) {
    // Read before the reset, because afterwards there is nothing to read.
    const projection = this.projectionOfIdentity(identity)

    return this.resetIdentity(identity)
      .then(() => this.track(identity, 'identities', identity.id, 'rollup', projection))
  }

  // Everything the identity is, as one payload.
  projectionOfIdentity (identity, entries = this.queries.entriesWorthKeepingForIdentity(identity)) {
    return {
      identity,
      feeds: this.queries.feedsForProjection(identity, entries),
      entries,
      signals: this.queries.signalsForIdentityForProjection(identity),
      addons: this.queries.addonsForIdentity(identity)
    }
  }
}

Object.assign(Commands.prototype, account)

export default Commands
