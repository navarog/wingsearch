import { DOCUMENT } from '@angular/common'
import { DestroyRef, Injectable, InjectionToken, Injector, NgZone, inject } from '@angular/core'
import { SwUpdate } from '@angular/service-worker'
import { Store } from '@ngrx/store'
import { scroll } from '../store/app.actions'
import { AppState } from '../store/app.interfaces'
import { ViewAddressService } from '../view-address.service'

// How a new version of the site reaches a visitor whose browser has the one before.
//
// The site's service worker answers every load of the page from its own store, so that the site
// opens without a connection. It looks for a new version only once it has had nothing to do for
// five seconds, fetches it behind the page, and serves it from the next load on. Nothing told the
// page: a refresh showed the old page again, and so did the next one where it came within those
// seconds. This part asks the worker for a new version itself, and when the worker says that one is
// ready the page loads itself anew: once for a version, at its own address, at once, whatever the
// visitor is doing. It shows nothing and asks nothing. What the visitor had stands after it: the
// address holds the search, the filters and an open card, the browser keeps the language, the
// display and Birdle's game, and this part keeps the place in the list and whether the search field
// had the keyboard. It is alive only where the worker is: a development build, a browser without
// service workers and a window in which the worker is not registered are as they were, with no
// asking, no reload and no error.

/** A tab that comes back to the front asks for a new version, and no more than once in this time. */
export const ASK_AGAIN_AFTER = 60_000
/** A tab that stays open in front asks this often. */
export const ASK_EVERY = 30 * 60_000
/**
 * After a load of its own, a page loads itself anew for no version for this long, whatever the
 * version: no loop on a host that has another version at every look. A version that comes within
 * this time is taken the next time the page asks after it.
 */
export const ONE_BY_ITSELF_IN = 5 * 60_000
/** A worker that says twice within this time that it cannot recover is taken off. */
export const SAME_TROUBLE = 10 * 60_000
/** How many versions a tab remembers that it loaded itself anew for: it never does so twice for one of them. */
export const REMEMBERS = 12
/** After a load of its own a page looks this often whether the visitor's place is back, in milliseconds, */
export const BRINGS_BACK_EVERY = 50
/** and this many times, which is eight seconds in a tab that is in front. */
export const BRINGS_BACK_STEPS = 160
/** The place that was kept is the page's only this long: a load that took longer starts where the browser puts it. */
export const PLACE_HOLDS = 30_000

/** The one key this part keeps, in the tab's own storage: gone when the tab closes. */
export const KEPT_KEY = 'wingsearch.new-version'

/** What a load of the page's own was for: a new version, or a worker that cannot recover (the second time without the worker). */
export type ReloadKind = 'new-version' | 'cannot-recover' | 'worker-off'

/**
 * Where the page stood: a number made of its address (`digest`), how far down the page, how many
 * cards the list had drawn and how far down a card's page. The address itself is not kept: it holds
 * the search text and the filters, and all that is asked of it is whether the load ended at the
 * same one.
 */
export interface Place { at: string, y: number, cards: number, page: number }

/**
 * What is kept over a load of the page's own: the versions this tab has loaded itself anew for
 * (the hashes the worker gives them, the newest first), what the last such load was for and when,
 * and, used once, the page's place and whether the search field had the keyboard: a yes or a no.
 * No letter of a search and no address is in it, and nothing of it leaves the browser.
 */
export interface Kept { taken: string[], kind: ReloadKind, at: number, place?: Place, field?: boolean }

/**
 * A number of 32 bits made of a text, written in digits and small letters: the same for the same
 * text, and too little to read the text from. Two texts can share one, which here would put a page
 * back to a place of another address: the load is made at the page's own address, so the two are
 * the same but where the router has turned the address meanwhile.
 */
export function digest(text: string): string {
  let sum = 0x811c9dc5
  for (let at = 0; at < text.length; at++)
    sum = Math.imul(sum ^ text.charCodeAt(at), 0x01000193)
  return (sum >>> 0).toString(36)
}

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

/** The search field of the search row. */
const SEARCH_FIELD = 'app-search .perch input'

@Injectable({ providedIn: 'root' })
export class NewVersion {
  private updates = inject(SwUpdate, { optional: true })
  private browser = inject(VERSION_BROWSER)
  private document = inject(DOCUMENT)
  private zone = inject(NgZone)
  private injector = inject(Injector)
  private store = inject<Store<{ app: AppState }>>(Store, { optional: true })
  private ends: (() => void)[] = []

  private following = false
  private leaving = false
  /** A version that came within `ONE_BY_ITSELF_IN` of a load of the page's own, and waits for the next asking. */
  private waiting = ''
  private asked = -Infinity
  private drawn = 0
  private more = 0

  constructor() {
    inject(DestroyRef).onDestroy(() => this.ends.splice(0).forEach(end => end()))
  }

  /** Starts listening and asking. Does nothing where the worker is not, and nothing the second time. */
  follow(): void {
    if (this.following || !this.updates?.isEnabled)
      return
    this.following = true
    const updates = this.updates
    const doc = this.document
    const win = doc.defaultView as Window
    const ready = updates.versionUpdates.subscribe(event => {
      if (event.type === 'VERSION_READY')
        this.ready(event.latestVersion.hash)
    })
    const lost = updates.unrecoverable.subscribe(() => void this.cannotRecover())
    const cards = this.store?.select(({ app }) => app).subscribe(app => {
      this.drawn = app.displayedCards.length
      this.more = app.displayedCardsHidden.length
    })
    this.ends.push(() => ready.unsubscribe(), () => lost.unsubscribe(), () => cards?.unsubscribe())
    // Outside Angular's zone, for an app that has one: a timer inside the zone is work that Angular
    // waits for before it calls an app settled. The app as it is built has no zone of Angular's (a
    // page of the build makes none), so there this is a plain call.
    this.zone.runOutsideAngular(() => {
      // The tab comes back to the front, also out of the browser's store of pages gone back from.
      const front = () => {
        if (!this.browser.hidden())
          this.ask(ASK_AGAIN_AFTER)
      }
      const shown = (event: PageTransitionEvent) => {
        if (event.persisted)
          this.ask(ASK_AGAIN_AFTER)
      }
      doc.addEventListener('visibilitychange', front)
      win.addEventListener('pageshow', shown)
      const every = win.setInterval(() => {
        if (!this.browser.hidden())
          this.ask()
      }, ASK_EVERY)
      this.ends.push(
        () => doc.removeEventListener('visibilitychange', front),
        () => win.removeEventListener('pageshow', shown),
        () => win.clearInterval(every),
      )
      // Once after the start, where a worker controls the page: this is what makes one plain
      // refresh enough. On a first visit no worker does yet, and the one that takes control then
      // has just read the newest version itself.
      this.ask()
      this.bringBack()
    })
  }

  /** Asks the worker to look for a new version. Silent where it cannot: without a connection the worker says that there is none. */
  private ask(notWithin = 0): void {
    // A version that was held back because the page had only just loaded itself anew: the worker says
    // it once, so it is taken here, the next time the page asks, if that time is over.
    if (this.waiting)
      this.ready(this.waiting)
    const now = this.browser.age()
    if (this.leaving || now - this.asked < notWithin || !this.browser.workers()?.controller)
      return
    this.asked = now
    this.updates?.checkForUpdate().catch(() => undefined)
  }

  /**
   * The worker has a new version ready: the next load of the page is of it, and the page makes that
   * load itself, at once. At most once for a version: a version this tab has loaded itself anew for
   * is never a reason again, whether or not that load brought it. And not within `ONE_BY_ITSELF_IN`
   * of another load of the page's own.
   */
  private ready(hash: string): void {
    if (this.leaving)
      return
    const kept = this.kept()
    if (kept?.taken.includes(hash)) {
      this.waiting = ''
      return
    }
    if (kept && this.browser.now() - kept.at < ONE_BY_ITSELF_IN) {
      this.waiting = hash
      return
    }
    this.waiting = ''
    if (this.mark('new-version', hash, kept))
      this.leave()
  }

  /**
   * Writes down what the load is for, and what the visitor had that neither the address nor the
   * browser keeps. It comes before the load, and it is what keeps a second load from following:
   * where the browser refuses to keep it, the page does not load itself anew at all.
   */
  private mark(kind: ReloadKind, hash: string, kept: Kept | null): boolean {
    const field = this.searchField()
    const before = kept?.taken ?? []
    const taken = hash ? [hash, ...before].slice(0, REMEMBERS) : before
    return this.keep({ taken, kind, at: this.browser.now(), place: this.place(), field })
  }

  /**
   * Loads the page anew. The browser is told not to put the page back where it stood: it does so
   * only as far as the page is long when it loads, and the list takes cards for that scroll of the
   * browser's beside the ones that are asked for here, so that it ended a page of cards longer than
   * it was. The place is put back by this part alone (`bringBack`), which gives the browser its
   * say again.
   */
  private leave(): void {
    this.leaving = true
    try {
      (this.document.defaultView as Window).history.scrollRestoration = 'manual'
    } catch {
      // A browser that does not know it puts the page back as it always did.
    }
    this.browser.reload()
  }

  /**
   * Sees that the address holds the letters of the search field, and says whether that field has
   * the keyboard. The form writes every letter into the address as it is typed, so there is
   * something to do in two cases. A browser holds back the letters that an input method is still
   * putting together, and the form has not heard of them: the end of that is what hands them to
   * the form, which searches for them and writes them, so the field is told that it has ended.
   * And a browser may refuse a write (it limits how often a page may change its address): that
   * write is owed, and is made once more.
   */
  private searchField(): boolean {
    const field = this.document.querySelector<HTMLInputElement>(SEARCH_FIELD)
    if (!field)
      return false
    try {
      const address = this.injector.get(ViewAddressService)
      if (field.value !== address.current.query.main)
        field.dispatchEvent(new Event('compositionend'))
      address.show(address.current, false)
    } catch {
      // The page is loaded anew all the same.
    }
    return this.document.activeElement === field
  }

  /** How far down the list stands behind a dialog that pins it: the dialog holds the page at its top and keeps the place as an offset. */
  private pinnedAt(doc: Document): number {
    const page = doc.documentElement
    return page.classList.contains('cdk-global-scrollblock') ? Math.round(-parseFloat(page.style.top || '0')) || 0 : 0
  }

  /** Where the page stands. */
  private place(): Place {
    const doc = this.document
    const win = doc.defaultView as Window
    const pinned = doc.documentElement.classList.contains('cdk-global-scrollblock')
    return {
      at: digest(win.location.pathname + win.location.search),
      y: pinned ? this.pinnedAt(doc) : Math.round(win.scrollY),
      cards: this.drawn,
      page: Math.round(doc.querySelector('.card-page-panel .card-page')?.scrollTop ?? 0),
    }
  }

  /**
   * The worker says that it cannot recover: a file of the version it serves this page is neither
   * in its store nor on the host any more. One load by itself. If the page meets the same again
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
    if (!this.mark(off ? 'worker-off' : 'cannot-recover', '', kept))
      return
    this.leaving = true
    if (off)
      await this.takeWorkerOff()
    this.leave()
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
   * After a load this part made: the same cards, the same place, and the keyboard in the search
   * field where it was there. A browser brings a page back to where it stood only as far as the
   * page is long when it loads, and the list draws its cards as it is scrolled: far down, the place
   * was lost. So the list is asked for as many cards as it had drawn, and the page and a card's
   * page are put where they stood, once they are that long.
   *
   * It looks again every twentieth of a second, `BRINGS_BACK_STEPS` times: the list begins anew when
   * a language's file arrives after the page, and a card's page grows as its parts come. A tab that
   * is hidden runs its timers seldom, so the steps are counted and not the time, and one is taken at
   * once when the tab comes to the front. The place is given up when the visitor touches the page or
   * presses a key, and the keyboard when the visitor touches the page: a key that is pressed
   * meanwhile is a letter on its way to the field.
   */
  private bringBack(): void {
    const kept = this.kept()
    if (!kept || !kept.place && !kept.field)
      return
    // Used once: a reload of the visitor's own is the browser's to put right, as it was.
    this.keep({ taken: kept.taken, kind: kept.kind, at: kept.at })
    const doc = this.document
    const win = doc.defaultView as Window
    try {
      // The browser's say for the loads that follow; the list sets its own once the router has arrived.
      win.history.scrollRestoration = 'auto'
    } catch {
      // As in `leave`.
    }
    const place = kept.place
    if (!place || place.at !== digest(win.location.pathname + win.location.search) || this.browser.now() - kept.at > PLACE_HOLDS)
      return
    let left = BRINGS_BACK_STEPS
    let timer = 0
    let placed = true
    let keyboard = !!kept.field
    const touches = ['wheel', 'touchstart', 'pointerdown', 'keydown']
    const stop = () => {
      left = 0
      win.clearTimeout(timer)
      touches.forEach(type => win.removeEventListener(type, touched, true))
      doc.removeEventListener('visibilitychange', step)
    }
    const touched = (event: Event) => {
      placed = false
      if (event.type !== 'keydown')
        keyboard = false
      if (!keyboard)
        stop()
    }
    const step = () => {
      win.clearTimeout(timer)
      if (left-- <= 0 || !placed && !keyboard)
        return stop()
      if (keyboard)
        keyboard = !this.keyboardBack(doc)
      if (placed)
        this.placeBack(doc, win, place)
      timer = win.setTimeout(step, BRINGS_BACK_EVERY)
    }
    touches.forEach(type => win.addEventListener(type, touched, { capture: true, passive: true }))
    doc.addEventListener('visibilitychange', step)
    this.ends.push(stop)
    step()
  }

  /** One look at the place: as many cards as the list had drawn, and the page and a card's page where they stood. */
  private placeBack(doc: Document, win: Window, place: Place): void {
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
  }

  /**
   * Gives the search field the keyboard, with the caret after its text, and says whether that is
   * settled: done, or given up because the visitor has put the keyboard somewhere else. Not settled
   * while the field is not in the page yet.
   */
  private keyboardBack(doc: Document): boolean {
    const field = doc.querySelector<HTMLInputElement>(SEARCH_FIELD)
    if (!field)
      return false
    const has = doc.activeElement
    if (has && has !== doc.body && has !== field)
      return true
    field.focus({ preventScroll: true })
    field.setSelectionRange(field.value.length, field.value.length)
    return doc.activeElement === field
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
      const whole = kept && Array.isArray(kept.taken) && kept.taken.every((hash: unknown) => typeof hash === 'string')
        && typeof kept.kind === 'string' && typeof kept.at === 'number'
      return whole ? kept : null
    } catch {
      return null
    }
  }

  /** Keeps `kept` in the tab's storage, and says whether the storage took it. */
  private keep(kept: Kept): boolean {
    try {
      const storage = (this.document.defaultView as Window).sessionStorage
      const written = JSON.stringify(kept)
      storage.setItem(KEPT_KEY, written)
      return storage.getItem(KEPT_KEY) === written
    } catch {
      return false
    }
  }
}
