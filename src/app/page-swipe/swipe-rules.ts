// The rules of the drag that leads from the list to Birdle and back on a touch screen (since
// December 2026; PageSwipe is what follows them). They are plain functions of what a touch is and
// of the page as it stands, so that each can be held by itself.
//
// A drag is a door: it leads where the band's door leads. What is its own is who may use it (one
// finger), where it may begin, when a touch is taken for one, and how it ends.

/** The two pages a drag leads between. */
export type SwipePage = 'list' | 'puzzle'

/**
 * Where Birdle lies from the list: to its right, as its door stands to the right of "Cards" in the
 * band. So on the list a finger that goes left takes the list with it and Birdle comes in from the
 * right, and on Birdle a finger that goes right brings the list back in from the left, which is the
 * way the frame of a bird's two maps turns as well (a finger that goes left brings the next view).
 * This one word turns it: with 'left', a finger that goes right on the list brings Birdle.
 */
export const BIRDLE_LIES: 'right' | 'left' = 'right'

/**
 * The strip at either side of the window in which no drag begins, in CSS pixels: a touch that
 * begins there is the browser's or the phone's own, for its Back and Forward. It is twice the room
 * the page keeps at its sides on a phone (12px), so a touch on the page's own margin is never a
 * drag's beginning. What a given phone takes for its own gesture there was not measured.
 */
export const EDGE_STRIP = 24

/** How far a finger has gone, in CSS pixels, before a touch is taken for a drag or left to the browser. */
export const SLOP = 10

/** How much further across than along a finger has to have gone for a drag: half as far again, the measure of the maps' frame. */
export const ACROSS = 1.5

/** The share of the window's width past which a drag that is let go is carried across. */
export const CARRIED_FROM = 1 / 3

/** A flick: a finger let go at this speed or more, in CSS pixels a millisecond, having gone `FLICK_WAY` at the least. */
export const FLICK = 0.5
export const FLICK_WAY = 24

/**
 * How long a finger may rest before it moves, in milliseconds, and still begin a drag. A finger that
 * rests longer is pressing long: the browser selects a word or opens its own menu.
 */
export const RESTED = 500

/**
 * From this scale of the page on, the page is zoomed in: a visitor has made it larger with two
 * fingers, and the window shows a part of it. One finger then moves that part, sideways as well,
 * which is the browser's own, so no drag begins on a zoomed page. A hundredth above 1, because a
 * pinch seldom ends at 1 to the last digit, and a page that much larger has nothing out of sight.
 */
export const ZOOMED_FROM = 1.01

/**
 * How long after a drag's finger was let go the browser's own press for that touch may still
 * come, in milliseconds: the mouse events and the click a browser makes of a touch that it takes
 * for a tap. They are not the visitor's press of what lay under the finger (`sameTouch`).
 */
export const PRESS_WITHIN = 700

/** The longest the slide after the finger is let go takes, in milliseconds, and the shortest. */
export const SLIDE = 280
export const SLIDE_LEAST = 120

/** The way a finger goes on `page` to bring the other page: -1 to the left, 1 to the right. */
export function wayOn(page: SwipePage, birdle: 'right' | 'left' = BIRDLE_LIES): -1 | 1 {
  const toBirdle = birdle === 'right' ? -1 : 1
  return page === 'list' ? toBirdle : toBirdle === -1 ? 1 : -1
}

/** A touch as it begins: the kind of pointer, whether it is the first one down, and where across a window of `width` it is. */
export interface Beginning { kind: string, primary: boolean, x: number, width: number }

/**
 * Why a touch that begins is no drag's beginning, by the touch alone, in a word: null where it may
 * be one. One finger on a touch screen: a mouse and a pen have the band's doors (`kind`), and a
 * second finger is no first one (`second`). Not within the strip at either side of the window (`side`).
 */
export function notAFinger(touch: Beginning): 'kind' | 'second' | 'side' | null {
  if (touch.kind !== 'touch')
    return 'kind'
  if (!touch.primary)
    return 'second'
  if (touch.x < EDGE_STRIP || touch.x > touch.width - EDGE_STRIP)
    return 'side'
  return null
}

/** Whether a page whose visual viewport says `scale` is zoomed in. A browser without one has none: its page is not. */
export function zoomedIn(scale: number | undefined): boolean {
  return (scale ?? 1) >= ZOOMED_FROM
}

/**
 * Why a touch on `target` is left alone, by where it lands inside the page (`root`, the app's own
 * element), in a word: null where a drag may begin there. Not outside the page (`outside`). A text
 * field moves its own text or caret under a finger (`field`). A box that scrolls by itself,
 * sideways like the rail of the chips or up and down like the list of birds to guess from, is the
 * browser's to move (`scrolls`). And a box that says something of touches itself (`touch-action`)
 * has its own use for a finger, as the frame of a bird's two maps has (`touches`).
 */
export function keepsOff(target: Element | null, root: Element): 'outside' | 'field' | 'scrolls' | 'touches' | null {
  if (!target || !root.contains(target))
    return 'outside'
  if (target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))
    return 'field'
  const view = target.ownerDocument.defaultView
  for (let at: Element | null = target; at && at !== root; at = at.parentElement) {
    const style = view.getComputedStyle(at)
    if (/auto|scroll/.test(style.overflowX) || /auto|scroll/.test(style.overflowY))
      return 'scrolls'
    if (style.touchAction && style.touchAction !== 'auto')
      return 'touches'
  }
  return null
}

/**
 * Whether anything lies over the page: a card's page or any other dialog or list of Material's
 * (a pane in the overlay's container), a page that a dialog holds still, a sheet that is shown as
 * a modal dialog (Birdle's two), or a box that is shown as a popover (the language picker's panel,
 * the box of a note). No drag begins under one.
 */
export function somethingOver(document: Document): boolean {
  if (document.documentElement.classList.contains('cdk-global-scrollblock'))
    return true
  const over = '.cdk-overlay-container .cdk-overlay-pane, .cdk-overlay-container .cdk-overlay-backdrop, dialog[open], [popover].shown'
  if (document.querySelector(over))
    return true
  try {
    return !!document.querySelector('[popover]:popover-open')
  } catch {
    // A browser that does not know the popover has none open.
    return false
  }
}

/**
 * What a touch that has gone (`across`, `along`) from where it began is: a drag of ours, the
 * browser's (a scroll, a long press, a move the other way), or still open. `way` is the way a
 * finger goes on this page to bring the other one, and `rested` how long the finger was down
 * before it had gone this far, in milliseconds.
 */
export function taken(across: number, along: number, way: -1 | 1, rested: number): 'ours' | 'theirs' | 'open' {
  if (Math.max(Math.abs(across), Math.abs(along)) < SLOP)
    return 'open'
  if (rested > RESTED || Math.abs(across) < ACROSS * Math.abs(along) || Math.sign(across) !== way)
    return 'theirs'
  return 'ours'
}

/**
 * Whether an event that follows a drag's end is the browser's own press for the touch that was the
 * drag. A browser takes a touch that went no further than its own tap region for a tap, and then
 * sends the mouse events and the click of one after the finger is let go. That region can be wider
 * than `SLOP` (the tests' browser clicks after 14px of way), so a touch can be a drag of ours and
 * a tap of the browser's at once. `press` is the event: its kind, its count of presses (`detail`,
 * 0 for a click that a key or a script made) and the pointer it names, where it names one; `drag`
 * is the pointer that was the drag's, and `since` how long ago its finger was let go, in
 * milliseconds. A new touch or a mouse's press begins with a `pointerdown` of its own, after
 * which nothing is the drag's any more: the caller forgets the drag there.
 */
export function sameTouch(press: { type: string, detail: number, pointer?: number }, drag: number, since: number): boolean {
  if (since > PRESS_WITHIN)
    return false
  if (press.type === 'click' && press.detail < 1)
    return false
  return press.pointer === undefined || press.pointer === drag
}

/**
 * How a drag ends when the finger is let go: carried across, or sprung back. `gone` is how far the
 * page has followed the finger, in the drag's own way (never less than 0), `speed` the finger's
 * speed at the end in that way, in CSS pixels a millisecond (less than 0 for a finger that was
 * going back), and `width` the window's.
 */
export function ending(gone: number, speed: number, width: number): 'across' | 'back' {
  if (speed <= -FLICK)
    return 'back'
  if (gone >= width * CARRIED_FROM)
    return 'across'
  return speed >= FLICK && gone >= FLICK_WAY ? 'across' : 'back'
}

/** How long the slide over `rest` pixels of a window `width` wide takes, in milliseconds. */
export function slideTime(rest: number, width: number): number {
  return Math.round(Math.min(SLIDE, Math.max(SLIDE_LEAST, SLIDE * rest / Math.max(1, width))))
}
