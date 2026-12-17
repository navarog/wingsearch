import { DOCUMENT } from '@angular/common'
import { Injectable, InjectionToken, Injector, OnDestroy, afterNextRender, inject } from '@angular/core'
import { NavigationEnd, NavigationStart, Router } from '@angular/router'
import { DAILY_PATH } from '../daily/daily-route'
import { ListPlaceService } from '../list-place'
import { SwipePage, ending, keepsOff, notAFinger, sameTouch, slideTime, somethingOver, taken, wayOn, zoomedIn } from './swipe-rules'

/**
 * Said to a page that is drawn beside the page a finger is dragging away: it is not the page yet.
 * The daily puzzle's page reads it, and then does nothing of what it does when its door opens it.
 */
export const DRAWN_BESIDE = new InjectionToken<boolean>('DRAWN_BESIDE')

/** How long the page that came may take to stand before the layer that showed it is taken away all the same, in milliseconds. */
export const STANDS_WITHIN = 9000

/**
 * The class the app's own element carries while the page is zoomed in: its stylesheet then says
 * nothing of touches (app.component.scss), and the browser moves the zoomed page under a finger.
 */
export const ZOOMED_IN = 'zoomed-in'

/** The speed of a finger is read over this much of its way's end, in milliseconds. */
const SPEED_OVER = 100

/** What the shell hands the drag: the page that follows the finger, and the other page to draw beside it. */
export interface SwipeStage {
  /** The app's own element: the page as it is, which follows the finger. */
  root: HTMLElement
  /** The page that is shown: the list's or Birdle's; null on any other (a card's address, the rules question page). */
  page(): SwipePage | null
  /** Draws page `to` into `layer`, which stands beside the page under the finger: the puzzle, or the list as it was left. */
  beside(to: SwipePage, layer: HTMLElement): void
  /** Takes what `beside` drew out again: the drag has sprung back, or the page that came stands. */
  gone(): void
}

interface Touch { id: number, x: number, y: number, at: number, way: -1 | 1, from: SwipePage }
interface Drag {
  id: number, x: number, way: -1 | 1, to: SwipePage, width: number, layer: HTMLElement,
  /** How far the page has followed the finger, in the drag's own way. */
  gone: number,
  /** Where the finger was of late, and when: its speed at the end is read from these. */
  trail: [number, number][],
  slides: Animation[],
  /** The drag was carried across, and the router is on its way to the other page. */
  across: boolean,
}

/**
 * The drag between the list's page and Birdle's, for one finger on a touch screen (since December
 * 2026). It is a second way between the two beside the band's doors, and it is a door: carried
 * across, it is the router's own navigation to the other address, so it adds the entry a door
 * adds, keeps on the puzzle's entry what a door keeps and brings the list back as a door brings it
 * back (ViewAddressService, ListPlaceService). The count is told nothing of a drag: the page it
 * leads to is counted as by any way in, and a door's name is a door's press alone, because only
 * a click, a tap or a key press on a control is counted as its use. A mouse, a pen and the
 * keyboard have the doors.
 *
 * - **Which way.** Birdle lies to the right of the list (`BIRDLE_LIES`): a finger that goes left on
 *   the list brings it, and a finger that goes right on Birdle brings the list back. A finger that
 *   goes the other way moves nothing.
 * - **Where it never begins** (swipe-rules.ts): within a strip at either side of the window, which
 *   is the browser's; in a text field, in a box that scrolls by itself or has its own use for a
 *   finger; while anything lies over the page; with a second finger down; after a finger has
 *   rested; once the browser has begun to scroll the page (`pointercancel`). The app's own element
 *   says `touch-action: pan-y pinch-zoom` (app.component.scss), so the browser scrolls the page up
 *   and down as ever and leaves a finger that goes sideways to the page.
 * - **Not on a page that is zoomed in.** There one finger moves the part of the page that the
 *   window shows, sideways as well, and that is the browser's. A browser does not move a zoomed
 *   page sideways under an element that says `pan-y`, so while the page is zoomed the app's own
 *   element says nothing of touches (`ZOOMED_IN`, told by the visual viewport's `resize`).
 * - **While the finger moves** the page under it follows it by as much as the finger has gone, and
 *   the other page stands beside it, edge to edge, in a layer over the window that does not scroll
 *   with the page, takes no press and is kept from a screen reader. Only `transform` moves them.
 * - **Let go** past a third of the window's width, or sooner with a flick, the drag is carried
 *   across: both slide the rest of the way, the router goes to the other address, and the layer is
 *   taken away in the pass in which the page that came stands at its place. Let go short, or taken
 *   away by the browser, it springs back, and nothing has changed: no address, no entry of the
 *   history, nothing kept, nothing counted.
 * - **A touch that was a drag is no press.** A browser can take a short drag for a tap as well and
 *   send a click for it once the finger is let go: that click, and the mouse events before it, end
 *   here, so that nothing under the finger is pressed or takes the keyboard (`sameTouch`).
 * - **The layer lies over everything of the page** for as long as it stands: the page is a
 *   stacking context of its own for that time (`isolation`), so nothing of it that has a `z-index`
 *   (the search row, Birdle's guess box) is painted over the layer once the page's transform is gone.
 * - **The page that comes does nothing before it is the page** (`DRAWN_BESIDE`).
 * - **With `prefers-reduced-motion: reduce` there is no drag at all.**
 */
@Injectable({ providedIn: 'root' })
export class PageSwipe implements OnDestroy {
  private document = inject(DOCUMENT)
  private router = inject(Router)
  private places = inject(ListPlaceService)
  private injector = inject(Injector)

  private stage: SwipeStage | null = null
  /** A finger that is down and may become a drag. */
  private touch: Touch | null = null
  /** The drag that is ours: from the first move that was taken for it until the page that came stands, or it has sprung back. */
  private drag: Drag | null = null
  /** The slide after the finger was let go runs, or the page that came is being drawn. */
  private busy = false
  private givenUp: ReturnType<typeof setTimeout> | null = null
  private forget: (() => void) | null = null
  private seen = false
  /** The pointer of a drag whose finger was let go, and when: the browser's own press for that touch is no press. */
  private letGo: { id: number, at: number } | null = null
  /** Takes back everything `follow` began to listen to. */
  private unfollow: (() => void) | null = null

  /** Whether a finger has touched the page in this page view: only then is anything kept for a drag. */
  get touched(): boolean {
    return this.seen
  }

  /** Whether a drag is on its way: the finger is down and the page follows it, the slide runs, or the page that came is being drawn. */
  get under(): boolean {
    return !!this.drag
  }

  /** Follows the fingers on the page from here on. Called once, by the shell. */
  follow(stage: SwipeStage) {
    if (this.stage)
      return
    this.stage = stage
    const view = this.document.defaultView
    const quiet = { capture: true, passive: true }
    const heard: [EventTarget, string, EventListener, AddEventListenerOptions][] = [
      [view, 'pointerdown', this.down, quiet],
      [view, 'pointermove', this.moved, quiet],
      [view, 'pointerup', this.up, quiet],
      [view, 'pointercancel', this.cancelled, quiet],
      // Not passive: the press that a browser makes of a touch that was a drag is cancelled.
      ...['mousedown', 'mouseup', 'click'].map((press): [EventTarget, string, EventListener, AddEventListenerOptions] =>
        [view, press, this.pressed, { capture: true }]),
    ]
    if (view.visualViewport)
      heard.push([view.visualViewport, 'resize', this.zoomed, {}])
    for (const [target, type, listener, how] of heard)
      target.addEventListener(type, listener, how)
    this.zoomed()
    const routed = this.router.events.subscribe(event => {
      const drag = this.drag
      if (!drag)
        return
      // Somebody else leaves the page while it follows a finger (the browser's Back): the drag is over.
      if (event instanceof NavigationStart && !drag.across)
        this.rest()
      // The router has arrived at the puzzle: the layer goes in the pass that draws the puzzle in the page.
      if (event instanceof NavigationEnd && drag.across && drag.to === 'puzzle')
        afterNextRender(() => this.rest(drag), { injector: this.injector })
    })
    this.unfollow = () => {
      routed.unsubscribe()
      for (const [target, type, listener, how] of heard)
        target.removeEventListener(type, listener, how)
    }
  }

  /** The app is taken down, as a spec's is after each of its tests: nothing is heard any more, and a drag that was under way is over. */
  ngOnDestroy() {
    this.unfollow?.()
    this.unfollow = null
    // The shell goes with the app: it is told nothing more of what it drew beside the page.
    if (this.stage)
      this.stage = { ...this.stage, gone: () => {} }
    this.rest()
    this.touch = this.letGo = null
  }

  /** Whether the page is zoomed in, which the app's own element says for its stylesheet from here on. */
  private zoomed = (): boolean => {
    const zoomed = zoomedIn(this.document.defaultView.visualViewport?.scale)
    const root = this.stage.root
    root.classList.toggle(ZOOMED_IN, zoomed)
    // The page is left with no empty list of classes of its own.
    if (!root.classList.length && root.hasAttribute('class'))
      root.removeAttribute('class')
    return zoomed
  }

  /** The time that the browser's press after a drag is told by: the page's own clock, not an event's. */
  private now(): number {
    return this.document.defaultView.performance.now()
  }

  /** A mouse event or a click: the browser's own press for a touch that was a drag ends here, before anything in the page hears it. */
  private pressed = (event: MouseEvent) => {
    const drag = this.letGo
    if (!drag)
      return
    const pointer = (event as Partial<PointerEvent>).pointerId
    if (!sameTouch({ type: event.type, detail: event.detail, pointer }, drag.id, this.now() - drag.at))
      return
    // The click is the last of them.
    if (event.type === 'click')
      this.letGo = null
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  private down = (event: PointerEvent) => {
    // A new touch, or a mouse's press: what follows is its own, and no press of a drag that is over.
    this.letGo = null
    if (event.pointerType === 'touch')
      this.seen = true
    // A second finger: what the first began is no drag of ours, unless it is one already.
    if (this.touch || this.drag || this.busy) {
      this.touch = null
      return
    }
    const stage = this.stage
    const page = stage.page()
    const width = this.document.documentElement.clientWidth
    if (!page || notAFinger({ kind: event.pointerType, primary: event.isPrimary, x: event.clientX, width })
      || this.zoomed()
      || matchMedia('(prefers-reduced-motion: reduce)').matches
      || somethingOver(this.document) || keepsOff(event.target as Element | null, stage.root))
      return
    this.touch = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, way: wayOn(page), from: page }
  }

  private moved = (event: PointerEvent) => {
    if (this.drag) {
      if (event.pointerId === this.drag.id && !this.busy)
        this.goes(this.drag, event)
      return
    }
    const touch = this.touch
    if (!touch || event.pointerId !== touch.id)
      return
    const what = taken(event.clientX - touch.x, event.clientY - touch.y, touch.way, event.timeStamp - touch.at)
    if (what === 'open')
      return
    this.touch = null
    if (what === 'ours')
      this.begin(touch, event)
  }

  private up = (event: PointerEvent) => {
    if (this.touch?.id === event.pointerId)
      this.touch = null
    const drag = this.drag
    if (!drag || this.busy || event.pointerId !== drag.id)
      return
    this.letGo = { id: drag.id, at: this.now() }
    this.goes(drag, event)
    const recent = drag.trail.filter(([at]) => event.timeStamp - at <= SPEED_OVER)
    const [since, from] = recent[0] ?? [event.timeStamp, event.clientX]
    const speed = event.timeStamp > since ? (event.clientX - from) / (event.timeStamp - since) : 0
    this.ends(drag, ending(drag.gone, speed * drag.way, drag.width))
  }

  /** The browser has taken the touch away: it scrolls the page, or zooms it with a second finger. */
  private cancelled = (event: PointerEvent) => {
    if (this.touch?.id === event.pointerId)
      this.touch = null
    const drag = this.drag
    if (drag && !this.busy && event.pointerId === drag.id)
      this.ends(drag, 'back')
  }

  /** The touch is a drag of ours: the other page is drawn beside this one, and both follow the finger from here on. */
  private begin(touch: Touch, event: PointerEvent) {
    const root = this.stage.root
    const width = this.document.documentElement.clientWidth
    const to: SwipePage = touch.from === 'list' ? 'puzzle' : 'list'
    const layer = this.document.createElement('div')
    layer.className = 'page-beside'
    layer.inert = true
    layer.setAttribute('aria-hidden', 'true')
    // A box of the window's size over the page, which does not scroll with it and cuts what reaches out of
    // it. As tall as the window is at the moment, with a phone's bars in or out (`dvh`, after `vh`
    // for a browser that does not know it).
    layer.style.cssText = `position:fixed;top:0;left:0;width:${width}px;height:100vh;height:100dvh;overflow:hidden;z-index:2;`
      + 'background:var(--ws-ground);will-change:transform'
    const drag: Drag = this.drag = {
      id: touch.id, x: touch.x, way: touch.way, to, width, layer, gone: 0, trail: [], slides: [], across: false,
    }
    this.place(drag, 0)
    this.document.body.append(layer)
    this.stage.beside(to, layer)
    root.style.willChange = 'transform'
    // The layer lies over the page until it is taken away, whatever of the page has a `z-index`: the
    // page is a stacking context of its own for that long, with its transform and without it.
    root.style.isolation = 'isolate'
    // A page that goes to the right would make the document wider than the window: the window could
    // be moved sideways, and a phone lays a page that is wider than its screen out anew. So the box
    // around the page cuts what reaches out of it sideways for the time of the drag. It does not
    // become a box that scrolls: what sticks to the window's top goes on sticking there.
    if (root.parentElement)
      root.parentElement.style.overflowX = 'clip'
    this.goes(drag, event)
  }

  /** The finger has moved: the page goes with it, in the drag's own way and no further than its own width. */
  private goes(drag: Drag, event: PointerEvent) {
    drag.trail.push([event.timeStamp, event.clientX])
    if (drag.trail.length > 8)
      drag.trail.shift()
    this.place(drag, Math.max(0, Math.min(drag.width, (event.clientX - drag.x) * drag.way)))
  }

  /** The page stands `gone` pixels along the drag's way, and the layer beside it, edge to edge. */
  private place(drag: Drag, gone: number) {
    drag.gone = gone
    this.stage.root.style.transform = this.at(drag, gone)
    drag.layer.style.transform = this.at(drag, gone - drag.width)
  }

  private at(drag: Drag, x: number): string {
    return `translateX(${drag.way * x}px)`
  }

  /** The finger is let go: both slide the rest of the way across, or back to where they stood. */
  private ends(drag: Drag, how: 'across' | 'back') {
    this.busy = true
    const to = how === 'across' ? drag.width : 0
    const settle = () => {
      if (this.drag !== drag)
        return
      drag.slides.forEach(slide => slide.cancel())
      drag.slides = []
      this.place(drag, to)
      if (how === 'across')
        this.arrives(drag)
      else
        this.rest()
    }
    const root = this.stage.root
    if (to === drag.gone || typeof root.animate !== 'function')
      return settle()
    const duration = slideTime(Math.abs(to - drag.gone), drag.width)
    const time = { duration, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'forwards' as const }
    drag.slides = [
      root.animate([{ transform: this.at(drag, drag.gone) }, { transform: this.at(drag, to) }], time),
      drag.layer.animate([{ transform: this.at(drag, drag.gone - drag.width) }, { transform: this.at(drag, to - drag.width) }], time),
    ]
    // A slide that is taken away ends nothing here: `rest` has.
    Promise.all(drag.slides.map(slide => slide.finished)).then(settle, () => {})
  }

  /**
   * The drag was carried across. The page that came covers the window, and the page that left
   * stands under it where it stood. Now the door is gone through: the router goes to the other
   * address, and the shell counts the page it comes to as it counts it by any way in. No control's
   * name is told. The layer is taken away when the page that came stands: the puzzle once the
   * shell has drawn it, the list once it stands at its place.
   */
  private arrives(drag: Drag) {
    const root = this.stage.root
    drag.across = true
    root.style.transform = ''
    root.style.willChange = ''
    const toBirdle = drag.to === 'puzzle'
    const done = () => this.rest(drag)
    if (!toBirdle)
      this.forget = this.places.whenStands(done)
    this.givenUp = setTimeout(done, STANDS_WITHIN)
    this.router.navigateByUrl(toBirdle ? '/' + DAILY_PATH : '/').then(arrived => { if (!arrived) done() }, done)
  }

  /** The drag is over: the layer is taken away, and the page stands as a page that no finger moved. */
  private rest(of: Drag | null = this.drag) {
    const drag = this.drag
    if (!drag || drag !== of)
      return
    this.drag = null
    this.busy = false
    clearTimeout(this.givenUp)
    this.forget?.()
    this.forget = null
    drag.slides.forEach(slide => slide.cancel())
    this.stage.gone()
    drag.layer.remove()
    const root = this.stage.root
    root.style.transform = ''
    root.style.willChange = ''
    root.style.isolation = ''
    if (root.parentElement)
      root.parentElement.style.overflowX = ''
    // Neither element is left with an empty style of its own.
    for (const element of [root, root.parentElement])
      if (element && !element.getAttribute('style'))
        element.removeAttribute('style')
  }
}
