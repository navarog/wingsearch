import { DOCUMENT, Injectable, InjectionToken, OnDestroy, inject } from '@angular/core'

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
  /** How many device pixels a CSS pixel is now: it changes with the page's zoom and with the screen. */
  scale(): number
}

/**
 * The room this browser gives a bar of that kind, read from an element nobody sees: a box that
 * always scrolls, with one child, which is as wide as the box less its bar. Read from the two
 * rectangles and not from `offsetWidth` and `clientWidth`, which are whole numbers: with the
 * page zoomed a bar is a whole number of device pixels and no whole number of CSS pixels.
 */
export function roomOf(document: Document, kind: BarKind): number {
  const box = document.createElement('div')
  const inside = document.createElement('div')
  box.style.cssText = 'position:absolute;top:-200px;left:0;width:100px;height:100px;overflow:scroll;visibility:hidden'
  box.style.setProperty('scrollbar-width', kind)
  inside.style.height = '200px'
  box.appendChild(inside)
  document.body.appendChild(box)
  const room = box.getBoundingClientRect().width - inside.getBoundingClientRect().width
  box.remove()
  return room
}

export const BAR_MEASURE = new InjectionToken<BarMeasure>('BAR_MEASURE', {
  providedIn: 'root',
  factory: () => {
    const document = inject(DOCUMENT)
    return { room: kind => roomOf(document, kind), scale: () => document.defaultView?.devicePixelRatio ?? 1 }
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
 * A browser's own bar keeps its size on the screen when the page is zoomed, and a bar drawn by
 * a stylesheet grows with the page. So the room is measured again whenever the number of device
 * pixels to a CSS pixel has changed, which a zoom and another screen change: the site's bar is
 * then again as wide as the browser's.
 *
 * Whether the pointer is a mouse is not asked here: the stylesheet's own media rule says that.
 */
@Injectable({ providedIn: 'root' })
export class BarRoom implements OnDestroy {
  private readonly document = inject(DOCUMENT)
  private readonly measure = inject(BAR_MEASURE)
  private readonly heard = new AbortController()
  private scale = 0
  private said = false

  /** Measures, and goes on measuring when the scale changes. Called once, when the app starts (app.module.ts). */
  follow() {
    this.say()
    // A zoom changes the window's size in CSS pixels, so the window says when to look again.
    this.document.defaultView?.addEventListener('resize', () => {
      if (this.measure.scale() !== this.scale) this.say()
    }, { signal: this.heard.signal })
  }

  /** The app is never taken down on the site; a spec's is, and its listener goes with it. */
  ngOnDestroy() {
    this.heard.abort()
  }

  private say() {
    this.scale = this.measure.scale()
    const rooms: [BarKind, number][] = [['auto', this.measure.room('auto')], ['thin', this.measure.room('thin')]]
    const root = this.document.documentElement
    if (rooms.every(([, room]) => room > 0)) {
      // Rounded up in the fourth place: a number a hair under the bar's own would make a bar a
      // device pixel narrower.
      for (const [kind, room] of rooms)
        root.style.setProperty(roomProperty(kind), `${Math.ceil(room * 1e4) / 1e4}px`)
      root.classList.add(SITE_BARS)
      this.said = true
    } else if (this.said) {
      for (const [kind] of rooms) root.style.removeProperty(roomProperty(kind))
      root.classList.remove(SITE_BARS)
      this.said = false
    }
  }
}
