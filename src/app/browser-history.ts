import { BrowserPlatformLocation, LocationChangeEvent, LocationChangeListener } from '@angular/common'
import { Injectable } from '@angular/core'
import { ListPlace } from './list-place'

// The browser's own two functions, taken when this file is first run. Everything this site writes
// to the address, the view and the router's `/card/<id>` alike, goes through these two and through
// nothing else: that is where an entry gets its mark (below).
const pushState = history.pushState
const replaceState = history.replaceState

// The mark an entry of the history carries when the visitor reached it from a page of this site:
// the entry before it is then that page, and going one step back stays on the site. Every entry
// the site adds has it, because the site adds an entry only from one of its own pages. An entry
// the browser made has none: the page a visit starts on, whatever came before it. The mark is part
// of the entry's own state, which the browser keeps with the entry, so it is still there after a
// reload and when Back or Forward comes to the entry again. A card is closed by it (WayBackService).
const FROM_SITE = 'fromSite'

/** `state` with the mark, or without it. */
function marked(state: unknown, fromSite: boolean): unknown {
  const had = !!(state as Record<string, unknown> | null)?.[FROM_SITE]
  if (fromSite === had)
    return state
  const rest: Record<string, unknown> = { ...(state as object) }
  delete rest[FROM_SITE]
  return fromSite ? { ...rest, [FROM_SITE]: true } : rest
}

// What the daily puzzle's entry carries of the list that was left for it (since December 2026): the
// list's query as the address had it, and where the list stood. The puzzle's address is plain, so
// this is where the list that a door of the band leads back to is kept: on the entry, beside the
// mark, so that it is still there after a reload of the puzzle and when Back or Forward comes to
// the entry again, and gone with the tab. It was in the tab's history before, in the address of the
// list's own entry: nothing is kept that the browser did not hold. No other entry has it.
const LIST_LEFT = 'listLeft'

/** The list that was left for the daily puzzle: its query as the address had it, and where it stood, where a list was on the page. */
export interface ListLeft { search: string, place: ListPlace | null }

/** `state` with what the entry the visitor is at keeps of the list that was left for it, where it keeps something. */
function carried(state: unknown): unknown {
  const kept = (history.state as Record<string, unknown> | null)?.[LIST_LEFT]
  return kept === undefined ? state : { ...(state as object), [LIST_LEFT]: kept }
}

/** The browser's history, written to with the functions the browser made. */
export const ownHistory = {
  /** Adds an entry for `url`. The entry before it is the page this is called on, a page of the site. */
  push(state: unknown, url: string) {
    pushState.call(history, marked(state, true), '', url)
  },
  /**
   * Puts `url` in place of the current entry, which is still reached from where it was reached
   * from, and still keeps the list that was left for it: the router hands a state of its own.
   */
  replace(state: unknown, url: string) {
    replaceState.call(history, carried(marked(state, ownHistory.fromSite())), '', url)
  },
  /** Whether the visitor reached the entry they are at from a page of this site. */
  fromSite(): boolean {
    return !!(history.state as Record<string, unknown> | null)?.[FROM_SITE]
  },
  /** Keeps on the entry the visitor is at the list that was left for it. The address stays as it is. */
  keepList(left: ListLeft) {
    replaceState.call(history, { ...(history.state as object), [LIST_LEFT]: left }, '')
  },
  /**
   * The list that was left for the entry the visitor is at, as the entry keeps it; null on an entry
   * that keeps none. What a browser hands back is read as data: a place that is not whole is none.
   * With `state`, what an entry with that state keeps: the state the browser hands over with a step
   * of the history is the state of the entry the step leads to.
   */
  listLeft(state: unknown = history.state): ListLeft | null {
    const kept = (state as Record<string, unknown> | null)?.[LIST_LEFT] as Partial<ListLeft> | null | undefined
    if (!kept || typeof kept.search !== 'string')
      return null
    const place = kept.place
    const whole = !!place && Number.isFinite(place.y) && Number.isFinite(place.cards) && typeof place.filters === 'boolean'
    return { search: kept.search, place: whole ? { y: place.y, cards: place.cards, filters: place.filters } : null }
  },
}

/**
 * Listens so as to hear an event of the window before any listener that is added later, whichever
 * way that one listens. Browsers do not agree on the order here: for an event of the window itself
 * Chromium calls the listeners in the order they were added, and the DOM standard has the ones that
 * ask for the capturing phase called first, in that order. A capturing listener that is added while
 * the page starts is ahead of a later one either way. Returns what takes the listener off again.
 */
export function hearFirst(target: EventTarget, name: string, listener: (event: Event) => void): VoidFunction {
  target.addEventListener(name, listener, true)
  return () => target.removeEventListener(name, listener, true)
}

/**
 * Calls `listener` when the visitor has gone Back or Forward. The router has heard the event by
 * then, because its listener was added before (SitePlatformLocation).
 */
export function onBackOrForward(target: EventTarget, listener: () => void) {
  hearFirst(target, 'popstate', () => listener())
}

/**
 * Calls `listener` when the browser shows the page again as the visitor left it: they followed a
 * link away and pressed Back, and the browser had kept the page.
 */
export function onShownAgain(target: EventTarget, listener: () => void) {
  target.addEventListener('pageshow', event => {
    if ((event as PageTransitionEvent).persisted)
      listener()
  })
}

/**
 * The router's way to the browser's history. Angular's own, but for two things: it writes through
 * `ownHistory` (above), and it listens for Back and Forward the way ViewAddressService does
 * (hearFirst), so that the two are called in the order they were added, the router first, in
 * every browser.
 */
@Injectable()
export class SitePlatformLocation extends BrowserPlatformLocation {
  override onPopState(fn: LocationChangeListener): VoidFunction {
    return hearFirst(window, 'popstate', event => fn(event as unknown as LocationChangeEvent))
  }

  override onHashChange(fn: LocationChangeListener): VoidFunction {
    return hearFirst(window, 'hashchange', event => fn(event as unknown as LocationChangeEvent))
  }

  override pushState(state: unknown, _title: string, url: string) {
    ownHistory.push(state, url)
  }

  override replaceState(state: unknown, _title: string, url: string) {
    ownHistory.replace(state, url)
  }
}
