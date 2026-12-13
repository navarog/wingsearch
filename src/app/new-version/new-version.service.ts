import { DOCUMENT } from '@angular/common'
import { Injectable, InjectionToken, NgZone, inject, signal } from '@angular/core'
import { SwUpdate } from '@angular/service-worker'
import { Store } from '@ngrx/store'
import { FILTERS_BESIDE } from '../search/filters-beside'
import { scroll } from '../store/app.actions'
import { AppState } from '../store/app.interfaces'

// How a new version of the site reaches a visitor whose browser has the one before.
//
// The site's service worker answers every load of the page from its own store, so that the site
// opens without a connection. It looks for a new version only once it has had nothing to do for
// five seconds, fetches it behind the page, and serves it from the next load on. Nothing told the
// visitor: a refresh showed the old page again, and so did the next one where it came within those
// seconds. This part asks the worker for a new version itself, listens for the worker's word that one
// is ready, and then either loads the page again by itself, where nothing would be lost by it, or
// shows a small sign with one button (new-version-sign.component.ts). It is alive only where the
// worker is: a development build, a browser without service workers and a window in which the
// worker is not registered are as they were, with no sign, no asking and no error.

/** A page younger than this, counted from the start of its navigation, takes a new version by itself: it was only just opened. */
export const YOUNG_PAGE = 10_000
/** No reload by itself within this long of a key: the visitor is typing or working the page. */
export const QUIET_AFTER_KEY = 5_000
/** A tab that comes back to the front asks for a new version, and no more than once in this time. */
export const ASK_AGAIN_AFTER = 60_000
/** A tab that stays open in front asks this often. */
export const ASK_EVERY = 30 * 60_000
/** After a reload by itself, no other by itself for this long, whatever the version: no loop on a host with a new version at every look. */
export const ONE_BY_ITSELF_IN = 5 * 60_000
/** A worker that says twice within this time that it cannot recover is taken off. */
export const SAME_TROUBLE = 10 * 60_000
/** After a reload of its own a page looks this often whether the visitor's place is back, in milliseconds, */
export const BRINGS_BACK_EVERY = 50
/** and this many times, which is eight seconds in a tab that is in front. */
export const BRINGS_BACK_STEPS = 160
/** The place that was kept is the page's only this long: a reload that took longer starts where the browser puts it. */
export const PLACE_HOLDS = 30_000

/** The one key this part keeps, in the tab's own storage: gone when the tab closes. */
export const KEPT_KEY = 'wingsearch.new-version'

/**
 * Which kind of reload was made: by the page itself, by a press on the sign, or for a worker that
 * cannot recover (the second time without the worker).
 */
export type ReloadKind = 'by-itself' | 'pressed' | 'cannot-recover' | 'worker-off'

/** Where the visitor was: the address, how far down the page, how many cards the list had drawn and how far down a card's page. */
export interface Place { at: string, y: number, cards: number, page: number }

/**
 * What is kept over a reload: the version the reload was made for (the hash the worker gives it), which
 * kind of reload it was and when, and the visitor's place, which is used once. Nothing of it is of the
 * visitor, and nothing of it leaves the browser.
 */
export interface Kept { hash: string, kind: ReloadKind, at: number, place?: Place }

/** What this part reads of the browser and does to it. A spec stands in for each, or it loads the specs' page again. */
export interface VersionBrowser {
  /** Loads the page again at its own address. */
  reload(): void
  /** Milliseconds since the page's navigation began. */
  age(): number
  /** The time of day, in milliseconds. */
  now(): number
  /** Whether the tab is hidden. */
  hidden(): boolean
  /** The browser's service workers, where it has any. */
  workers(): ServiceWorkerContainer | undefined
}
export const VERSION_BROWSER = new InjectionToken<VersionBrowser>('what the new version reads of the browser', {
  providedIn: 'root',
  factory: () => ({
    reload: () => window.location.reload(),
    age: () => performance.now(),
    now: () => Date.now(),
    hidden: () => document.visibilityState === 'hidden',
    workers: () => navigator.serviceWorker,
  }),
})

/**
 * What is open on a page and would be closed by a reload: a sheet, a fold, a list, a note's box.
 * The button of the filters is none: they are looked at by themselves.
 */
const OPEN = 'dialog[open], details[open], [aria-expanded="true"]:not([aria-controls="site-filters"])'
/** A layer over the page that a reload brings back, because the address names it: a card's page and the place that asks for a drawing. */
const NAMED_BY_THE_ADDRESS = '.card-page-panel, .draw-ask-panel'
/** A field whose letters a visitor types. */
const FIELD = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]'

@Injectable({ providedIn: 'root' })
export class NewVersion {
  private updates = inject(SwUpdate, { optional: true })
  private browser = inject(VERSION_BROWSER)
  private document = inject(DOCUMENT)
  private zone = inject(NgZone)
  private store = inject<Store<{ app: AppState }>>(Store, { optional: true })

  /** Whether a new version waits for the visitor's press. The sign is drawn while it does. */
  readonly waits = signal(false)
  /** The signs that are in the page, the last of them on top: a card's page has one of its own, over the list's. */
  readonly signs = signal<readonly object[]>([])
  /** Whether a screen reader was told: once for a page, whichever sign shows. */
  told = false

  private following = false
  private leaving = false
  private latest = ''
  private asked = -Infinity
  private lastKey = -Infinity
  private drawn = 0
  private more = 0

  /** Starts listening and asking. Does nothing where the worker is not, and nothing the second time. */
  follow(): void {
    if (this.following || !this.updates?.isEnabled)
      return
    this.following = true
    const updates = this.updates
    const win = this.document.defaultView as Window
    updates.versionUpdates.subscribe(event => {
      if (event.type === 'VERSION_READY')
        this.ready(event.latestVersion.hash)
    })
    updates.unrecoverable.subscribe(() => void this.cannotRecover())
    this.store?.select(({ app }) => app).subscribe(app => {
      this.drawn = app.displayedCards.length
      this.more = app.displayedCardsHidden.length
    })
    // Outside Angular's zone: a timer inside it keeps the app from settling, and the worker is
    // registered only once the app has settled.
    this.zone.runOutsideAngular(() => {
      this.document.addEventListener('keydown', () => { this.lastKey = this.browser.age() }, { capture: true, passive: true })
      // The tab comes back to the front, also out of the browser's store of pages gone back from.
      this.document.addEventListener('visibilitychange', () => {
        if (!this.browser.hidden())
          this.ask(ASK_AGAIN_AFTER)
      })
      win.addEventListener('pageshow', event => {
        if (event.persisted)
          this.ask(ASK_AGAIN_AFTER)
      })
      win.setInterval(() => {
        if (!this.browser.hidden())
          this.ask()
      }, ASK_EVERY)
      // Once after the start, where a worker controls the page: this is what makes one plain
      // refresh enough. On a first visit no worker does yet, and the one that takes control then
      // has just read the newest version itself.
      this.ask()
      this.bringBack()
    })
  }

  /** Asks the worker to look for a new version. Silent where it cannot: without a connection the worker says that there is none. */
  private ask(notWithin = 0): void {
    const now = this.browser.age()
    if (now - this.asked < notWithin || !this.browser.workers()?.controller)
      return
    this.asked = now
    this.updates?.checkForUpdate().catch(() => undefined)
  }

  /** The worker has a new version ready: the next load of the page is of it. */
  private ready(hash: string): void {
    if (this.leaving)
      return
    this.latest = hash
    if (this.takesItByItself(hash))
      this.reload('by-itself')
    else
      this.zone.run(() => this.waits.set(true))
  }

  /** A press on the sign's button: the page is loaded again at its own address. */
  refresh(): void {
    this.reload('pressed')
  }

  /**
   * Whether the page loads again by itself for the version `hash`: only a page that was only just
   * opened or whose tab is hidden, never while the visitor types, never where something of the
   * page would be lost, at most once for a version, and never soon after another such reload.
   */
  private takesItByItself(hash: string): boolean {
    if (this.waits())
      return false
    const kept = this.kept()
    if (kept && (kept.hash === hash || kept.kind === 'by-itself' && this.browser.now() - kept.at < ONE_BY_ITSELF_IN))
      return false
    if (this.browser.age() >= YOUNG_PAGE && !this.browser.hidden())
      return false
    return !this.typing() && this.losesNothing()
  }

  /** Whether a field has the keyboard, or a key was pressed a moment ago. */
  private typing(): boolean {
    const active = this.document.activeElement
    return !!active?.matches(FIELD) || this.browser.age() - this.lastKey < QUIET_AFTER_KEY
  }

  /**
   * Whether a reload would bring the page back as it is. The address holds the search, the filters
   * and an open card, the browser keeps the language, the display and Birdle's game, and the place is
   * kept here. What a reload does not bring back, and what is looked for: letters in a field that the
   * address does not hold, anything that is open over the page or in it, the filters shown or hidden
   * otherwise than a page shows them when it opens, and the list's place behind a card's page.
   */
  private losesNothing(): boolean {
    const doc = this.document
    const win = doc.defaultView as Window
    const address = this.address(win)
    for (const field of Array.from(doc.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'))) {
      if (/^(checkbox|radio|button|submit|reset|hidden|range|file)$/.test(field.type))
        continue
      const letters = field.value.trim()
      if (letters && !address.includes(letters))
        return false
    }
    if (doc.querySelector(OPEN) || this.popoverOpen(doc))
      return false
    if (Array.from(doc.querySelectorAll('.cdk-overlay-pane')).some(pane => !pane.matches(NAMED_BY_THE_ADDRESS)))
      return false
    const filters = doc.getElementById('site-filters')
    if (filters && (filters.offsetParent !== null) !== (win.innerWidth >= FILTERS_BESIDE))
      return false
    return !(doc.querySelector('.card-page-panel') && this.pinnedAt(doc) > 0)
  }

  /** The address as a visitor reads it, for a look at whether it holds a field's letters. */
  private address(win: Window): string {
    const written = win.location.pathname + win.location.search + win.location.hash
    try {
      return decodeURIComponent(written)
    } catch {
      return written
    }
  }

  private popoverOpen(doc: Document): boolean {
    try {
      return !!doc.querySelector(':popover-open')
    } catch {
      // A browser that does not know the selector has no such box.
      return false
    }
  }

  /** How far down the list stands behind a dialog that pins it: the dialog holds the page at its top and keeps the place as an offset. */
  private pinnedAt(doc: Document): number {
    const page = doc.documentElement
    return page.classList.contains('cdk-global-scrollblock') ? Math.round(-parseFloat(page.style.top || '0')) || 0 : 0
  }

  /** Where the visitor is. */
  private place(): Place {
    const doc = this.document
    const win = doc.defaultView as Window
    const pinned = doc.documentElement.classList.contains('cdk-global-scrollblock')
    return {
      at: win.location.pathname + win.location.search,
      y: pinned ? this.pinnedAt(doc) : Math.round(win.scrollY),
      cards: this.drawn,
      page: Math.round(doc.querySelector('.card-page-panel .card-page')?.scrollTop ?? 0),
    }
  }

  /**
   * Writes down what the reload is for and where the visitor is, and loads the page again. The mark
   * comes first: it is what keeps a second reload from following. Where the browser refuses to keep
   * it, the page does not load again by itself: the sign then, and a press loads it.
   */
  private reload(kind: ReloadKind): void {
    const marked = this.keep({ hash: this.latest, kind, at: this.browser.now(), place: this.place() })
    if (!marked && kind !== 'pressed') {
      this.zone.run(() => this.waits.set(true))
      return
    }
    this.leaving = true
    this.browser.reload()
  }

  /**
   * The worker says that it cannot recover: a file of the version it serves this page is neither
   * in its store nor on the host any more. One reload by itself. If the page meets the same again
   * soon after, the worker is taken off with its stores and the page is loaded once more, from the
   * host, with no worker in between. Never a third load by itself. The app registers its worker
   * anew at that start, as on a first visit.
   */
  private async cannotRecover(): Promise<void> {
    if (this.leaving)
      return
    const kept = this.kept()
    const again = !!kept && this.browser.now() - kept.at < SAME_TROUBLE
    if (again && kept.kind === 'worker-off')
      return
    const off = again && kept.kind === 'cannot-recover'
    // Without the mark the next page would not know of this one: nothing by itself then.
    const mark: Kept = off
      ? { hash: '', kind: 'worker-off', at: this.browser.now() }
      : { hash: '', kind: 'cannot-recover', at: this.browser.now(), place: this.place() }
    if (!this.keep(mark))
      return
    this.leaving = true
    if (off)
      await this.takeWorkerOff()
    this.browser.reload()
  }

  /** Takes the site's worker off: its registration for the site's folder, and the stores it keeps under that folder's name. */
  private async takeWorkerOff(): Promise<void> {
    try {
      const registration = await this.browser.workers()?.getRegistration()
      if (!registration)
        return
      const folder = new URL(registration.scope).pathname
      await registration.unregister()
      const stores = (this.document.defaultView as Window).caches
      for (const name of await stores.keys()) {
        if (name.startsWith(`ngsw:${folder}:`))
          await stores.delete(name)
      }
    } catch {
      // The page is loaded again all the same.
    }
  }

  /**
   * After a reload this part made: the same cards and the same place. A browser brings a page back
   * to where it stood only as far as the page is long when it loads, and the list draws its cards
   * as it is scrolled: far down, the place was lost. So the list is asked for as many cards as it
   * had drawn, and the page and a card's page are put where they stood, once they are that long.
   *
   * It looks again every twentieth of a second, `BRINGS_BACK_STEPS` times: the list begins anew when
   * a language's file arrives after the page, and a card's page grows as its parts come. A tab that
   * is hidden runs its timers seldom, so the steps are counted and not the time, and one is taken at
   * once when the tab comes to the front. It ends when the visitor touches the page.
   */
  private bringBack(): void {
    const kept = this.kept()
    const place = kept?.place
    if (!kept || !place)
      return
    // Used once: a reload of the visitor's own is the browser's to put right, as it was.
    this.keep({ hash: kept.hash, kind: kept.kind, at: kept.at })
    const doc = this.document
    const win = doc.defaultView as Window
    if (place.at !== win.location.pathname + win.location.search || this.browser.now() - kept.at > PLACE_HOLDS)
      return
    let left = BRINGS_BACK_STEPS
    let timer = 0
    const touched = ['wheel', 'touchstart', 'pointerdown', 'keydown']
    const stop = () => {
      left = 0
      win.clearTimeout(timer)
      touched.forEach(type => win.removeEventListener(type, stop, true))
      doc.removeEventListener('visibilitychange', step)
    }
    const step = () => {
      win.clearTimeout(timer)
      if (left-- <= 0)
        return stop()
      const across = this.across(doc)
      // As many cards as the list had drawn, a page of the list at a time, as a scroll takes them.
      const lacks = () => !!across && this.drawn > 0 && this.drawn < place.cards && this.more > 0
      for (let pages = 0; lacks() && pages < 100; pages++) {
        const before = this.drawn
        this.zone.run(() => this.store?.dispatch(scroll({ across })))
        if (this.drawn === before)
          break
      }
      const pinned = doc.documentElement.classList.contains('cdk-global-scrollblock')
      if (place.y && !pinned && Math.abs(win.scrollY - place.y) > 1 && doc.documentElement.scrollHeight - win.innerHeight >= place.y)
        win.scrollTo(0, place.y)
      const page = doc.querySelector('.card-page-panel .card-page:not(.arriving)')
      if (place.page && page && Math.abs(page.scrollTop - place.page) > 1 && page.scrollHeight - page.clientHeight >= place.page)
        page.scrollTop = place.page
      timer = win.setTimeout(step, BRINGS_BACK_EVERY)
    }
    touched.forEach(type => win.addEventListener(type, stop, { capture: true, passive: true }))
    doc.addEventListener('visibilitychange', step)
    step()
  }

  /** How many cards stand in a row of the list, as its own stylesheet lays it out now: 0 while it is not laid out. */
  private across(doc: Document): number {
    const grid = doc.querySelector('app-display .card-grid')
    const columns = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ') : []
    return columns.every(column => column.endsWith('px')) ? columns.length : 0
  }

  /** What the tab's storage holds of this part, or nothing: also where the storage is refused or holds something else. */
  private kept(): Kept | null {
    try {
      const kept = JSON.parse(this.document.defaultView?.sessionStorage.getItem(KEPT_KEY) ?? 'null')
      return kept && typeof kept.hash === 'string' && typeof kept.kind === 'string' && typeof kept.at === 'number' ? kept : null
    } catch {
      return null
    }
  }

  /** Keeps `kept` in the tab's storage, and says whether the storage took it. */
  private keep(kept: Kept): boolean {
    try {
      const storage = (this.document.defaultView as Window).sessionStorage
      storage.setItem(KEPT_KEY, JSON.stringify(kept))
      return storage.getItem(KEPT_KEY) !== null
    } catch {
      return false
    }
  }
}
