import { DOCUMENT, DestroyRef, Injectable, InjectionToken, OnDestroy, inject } from '@angular/core'

/** The two kinds of bar an element of the site has: its `scrollbar-width`. */
export type BarKind = 'auto' | 'thin'

/** The class the root element has while this browser's bars take room beside what scrolls. */
export const SITE_BARS = 'site-bars'

/** The property of the root element that holds the room of a bar of that kind, in CSS pixels. */
export const roomProperty = (kind: BarKind) => `--bar-room-${kind}`

/** What the browser says of its own bars. A spec stands in for it. */
export interface BarMeasure {
  /** The room a bar of that kind takes beside what scrolls, in CSS pixels; 0 where bars lie over the content. */
  room(kind: BarKind): number
}

/** The class of the element that holds the two boxes a bar's room is read from: the one thing the measure adds to the page. */
export const BAR_BOXES = 'bar-boxes'

/** The host of the two boxes: it takes no room, shows nothing, takes no press, and what it holds is laid out by itself. */
const HOST = 'position:fixed;top:0;left:0;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;contain:strict'

/**
 * The browser's own measure: two boxes nobody sees, one of each kind, each of which always
 * scrolls and holds one child, which is as wide as its box less the bar. The room is read from
 * the two rectangles and not from `offsetWidth` and `clientWidth`, which are whole numbers: with
 * the page zoomed a bar is a whole number of device pixels and no whole number of CSS pixels.
 *
 * The boxes are made at the first reading and stay in the page until the app is taken down. A
 * box that is put into the page and taken out again at each reading sends the browser through
 * the styles of the whole page: with the list drawn, a reading at a resize then took 0.5 to
 * 1.3 ms in a desktop window and 2.6 to 5.9 ms on an emulated phone slowed four times, where a
 * reading of boxes that are there takes some thousandths of a millisecond (measured in
 * December 2026). They stand in the shadow root of a host that takes no room and is kept from
 * a screen reader, so no stylesheet of the page reaches them and a walk over the page's
 * elements meets the host alone.
 */
export class BarBoxes implements BarMeasure {
  private host: HTMLElement | undefined
  private readonly boxes = new Map<BarKind, { box: HTMLElement, inside: HTMLElement }>()

  constructor(private readonly document: Document) {}

  room(kind: BarKind): number {
    const { box, inside } = this.boxes.get(kind) ?? this.make(kind)
    return box.getBoundingClientRect().width - inside.getBoundingClientRect().width
  }

  /** Takes the boxes out of the page. */
  remove() {
    this.host?.remove()
    this.host = undefined
    this.boxes.clear()
  }

  private make(kind: BarKind) {
    if (!this.host) {
      this.host = this.document.createElement('div')
      this.host.className = BAR_BOXES
      this.host.setAttribute('aria-hidden', 'true')
      this.host.style.cssText = HOST
      this.host.attachShadow({ mode: 'open' })
      this.document.body.appendChild(this.host)
    }
    const box = this.document.createElement('div')
    const inside = this.document.createElement('div')
    box.style.cssText = 'position:absolute;top:0;left:0;width:100px;height:100px;overflow:scroll'
    box.style.setProperty('scrollbar-width', kind)
    inside.style.height = '200px'
    box.appendChild(inside)
    this.host.shadowRoot?.appendChild(box)
    const made = { box, inside }
    this.boxes.set(kind, made)
    return made
  }
}

export const BAR_MEASURE = new InjectionToken<BarMeasure>('BAR_MEASURE', {
  providedIn: 'root',
  factory: () => {
    const boxes = new BarBoxes(inject(DOCUMENT))
    // The app is never taken down on the site; a spec's is, and the boxes leave the page with it.
    inject(DestroyRef).onDestroy(() => boxes.remove())
    return boxes
  },
})

/**
 * Says on the root element how much room this browser's own bars take, for the bar the site
 * draws in its own look where an element scrolls by itself (src/_scrollbar.scss, December 2026).
 *
 * The site's bar takes exactly the room the browser's bar takes, so that no box of a page is
 * another size with it. That room is the browser's to say: 15 and 10 pixels for the two kinds
 * in one browser, other numbers in another, and none where bars lie over the content (a phone, a
 * Mac as it comes). So it is measured here, when the app starts. Where a bar takes room the root
 * element gets the class `site-bars` and the two numbers, and the stylesheet's rules begin at
 * that class; where it takes none, nothing is set and the browser's own bar stays.
 *
 * When the page is zoomed a bar drawn by a stylesheet grows with the page, and a browser's own
 * bar is taken to keep its size on the screen (measured in December 2026 with a stand-in alone,
 * the CSS property `zoom`, and not with a browser's own zoom). A zoom is a resize of the window
 * to the page, so the room is measured again at every resize, and written again only where it
 * is another: the site's bar is then again as wide as the browser's.
 *
 * Whether the pointer is a mouse is not asked here: the stylesheet's own media rule says that.
 */
@Injectable({ providedIn: 'root' })
export class BarRoom implements OnDestroy {
  private readonly document = inject(DOCUMENT)
  private readonly measure = inject(BAR_MEASURE)
  private readonly heard = new AbortController()
  /** What the root says now: the two numbers as they are written, or nothing. */
  private said = ''

  /** Measures, and measures again when the window is resized. Called once, when the app starts (app.module.ts). */
  follow() {
    this.say()
    this.document.defaultView?.addEventListener('resize', () => this.say(), { signal: this.heard.signal })
  }

  /** The app is never taken down on the site; a spec's is, and its listener goes with it. */
  ngOnDestroy() {
    this.heard.abort()
  }

  private say() {
    const kinds: BarKind[] = ['auto', 'thin']
    const rooms = kinds.map(kind => this.measure.room(kind))
    // Rounded up in the fourth place: a number a hair under the bar's own would make a bar a
    // device pixel narrower.
    const now = rooms.every(room => room > 0) ? rooms.map(room => `${Math.ceil(room * 1e4) / 1e4}px`).join(' ') : ''
    if (now === this.said) return
    this.said = now
    const root = this.document.documentElement
    for (const [index, kind] of kinds.entries()) {
      if (now) root.style.setProperty(roomProperty(kind), now.split(' ')[index])
      else root.style.removeProperty(roomProperty(kind))
    }
    root.classList.toggle(SITE_BARS, now !== '')
  }
}
