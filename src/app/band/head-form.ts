import { Injectable, computed, signal } from '@angular/core'
import { DOORS_FROM, THIN_FROM } from './head-widths'

/** The head's form: tall or thin, and on the way from one to the other while something still moves. */
export type HeadPhase = 'tall' | 'thinning' | 'thin' | 'growing'

/** A part of the head, as it tells the form of itself: its element, and how it is drawn anew at once. */
export interface HeadPart {
  root: HTMLElement
  draw(): void
}

type ThinPart = 'name' | 'doors'

/**
 * The form of the head of the list's page, in a window from THIN_FROM px wide (December 2026).
 *
 * At the page's top the head is tall: the band, with the site's name, the logo's bird and the
 * doors, and under it the search row. Scrolled, it is thin: the search row alone, which stays at
 * the window's top and then holds the name, and from DOORS_FROM px the bird and the doors in a
 * small form (ThinHeadComponent). The search row is the same row in both forms and nothing of the
 * page's layout goes by the form, so the page does not move when the form changes.
 *
 * Two lines of the band say which form it is (BandComponent draws them): the head goes thin when
 * the lower one has left the window at its top, and tall again only when the upper one is back in
 * the window. Between the two nothing changes, so the form cannot flicker. An IntersectionObserver
 * tells of both; nothing listens to the page's scroll, and nothing is measured while it scrolls.
 *
 * One set is shown at a time: the band's name, bird and doors, or the thin head's. The other is
 * not shown, not said to a screen reader and takes no key. A link that has the keyboard when the
 * form changes hands it to its twin in the other form, and the page does not scroll for it.
 *
 * What moves at a change is told by the stylesheets of the two components, by `transform` and
 * `opacity` alone: the name slides and the bird hops from where the band has them, which is
 * measured once, at the change, in the observer's own call. While something still moves the phase
 * is `thinning` or `growing`; when the page's own list of animations for the head is empty it is
 * `thin` or `tall`. With `prefers-reduced-motion` the stylesheets move nothing, so that list is
 * empty at once and the form changes plainly. So it does at a form the page opens in, and when the
 * window's width brings the thin form or takes it away.
 *
 * Nothing is kept of the form and nothing is counted for it: it is a matter of where the page stands.
 */
@Injectable({ providedIn: 'root' })
export class HeadForm {
  readonly phase = signal<HeadPhase>('tall')
  /** Whether the head is thin, or on its way there. */
  readonly thin = computed(() => this.phase() === 'thinning' || this.phase() === 'thin')

  private readonly nameFrom = window.matchMedia(`(min-width: ${THIN_FROM}px)`)
  private readonly doorsFrom = window.matchMedia(`(min-width: ${DOORS_FROM}px)`)
  /** Whether the window is wide enough for the head's thin form. */
  readonly named = signal(this.nameFrom.matches)
  private readonly roomy = signal(this.doorsFrom.matches)
  private readonly withDoors = signal(false)
  /** Whether the bird and the doors go to the thin head: the window has the room, and the page's shell handed the thin head its doors. */
  readonly flies = computed(() => this.roomy() && this.withDoors())

  private band: HeadPart | null = null
  private readonly parts: { [part in ThinPart]?: HeadPart } = {}
  private watcher: IntersectionObserver | null = null
  /** Counts the changes of form, so that a change that was overtaken by the next does not end it. */
  private turns = 0

  constructor() {
    // A window that crosses one of the two widths. The stylesheets and the templates follow the two signals.
    this.nameFrom.addEventListener('change', now => this.named.set(now.matches))
    this.doorsFrom.addEventListener('change', now => this.roomy.set(now.matches))
  }

  /** The band is on the page, or (`null`) has left it. */
  stage(band: HeadPart | null) {
    this.band = band
  }

  /** A part of the thin head is in the search row, or (`null`) has left it. */
  join(part: ThinPart, as: HeadPart | null) {
    if (as) this.parts[part] = as
    else delete this.parts[part]
    if (part === 'doors') this.withDoors.set(!!as)
  }

  /**
   * Watches the band's two lines, or (`null`) stops watching: the band then has no thin form to go
   * with (a narrow window, the puzzle's page), and the head is tall. What the lines say first is
   * where the page stands as the watching begins, and the head takes that form plainly.
   */
  watch(lines: { thin: HTMLElement, tall: HTMLElement } | null) {
    this.watcher?.disconnect()
    this.watcher = null
    if (!lines || typeof IntersectionObserver === 'undefined') {
      this.turn(false, false)
      return
    }
    // Whether the lower line has left the window at its top, and whether the upper one has.
    const left = new Map<Element, boolean>()
    this.watcher = new IntersectionObserver(seen => {
      const known = left.size === 2
      for (const line of seen) left.set(line.target, !line.isIntersecting && line.boundingClientRect.top < 0)
      // Thin once the lower line has left, tall once the upper one is back; between the two, as it is.
      const thin = left.get(lines.thin) ? true : left.get(lines.tall) === false ? false : this.thin()
      this.turn(thin, known)
    })
    this.watcher.observe(lines.thin)
    this.watcher.observe(lines.tall)
  }

  /** The head takes a form: with what the stylesheets move for it, or plainly. */
  private turn(thin: boolean, moving: boolean) {
    if (thin === this.thin()) return
    const turn = ++this.turns
    // The keyboard goes with a link, to its twin in the form that takes over. The link lets go of
    // it before it is kept from a screen reader; a link that has no twin there keeps it.
    const held = this.links(!thin).indexOf(document.activeElement as HTMLElement)
    const twin = held >= 0 ? this.links(thin)[held] : undefined
    if (twin) (document.activeElement as HTMLElement).blur()
    if (moving) this.measure()
    this.phase.set(moving ? (thin ? 'thinning' : 'growing') : (thin ? 'thin' : 'tall'))
    this.draw()
    twin?.focus({ preventScroll: true })
    if (moving) void this.settle(turn, thin)
  }

  /** Waits for what the stylesheets move to come to rest, and then says so: the phase is the form itself. */
  private async settle(turn: number, thin: boolean) {
    for (;;) {
      const moving = this.roots().flatMap(root => root.getAnimations({ subtree: true }))
        .filter(animation => animation.playState === 'running' || animation.playState === 'paused')
      if (!moving.length) break
      await Promise.allSettled(moving.map(animation => animation.finished))
      if (turn !== this.turns) return
    }
    this.phase.set(thin ? 'thin' : 'tall')
    this.draw()
  }

  /**
   * Where the name and the bird stand in the band, seen from where each comes to rest in the thin
   * head (`.rest`): what the thin head's stylesheet moves them by. Read once, at a change.
   *
   * A thing that the band has above the window starts from just above the window's top edge. A
   * page can be brought far down at once (a script, a find in the page, the scroll bar), and the
   * band is then that far above the window at the change: from there the name would slide the
   * whole distance and swing past its place by a share of it, out of the search row.
   */
  private measure() {
    for (const [part, from] of [['name', '.wordmark'], ['doors', '.bird']] as const) {
      const rest = this.parts[part]?.root.querySelector<HTMLElement>('.rest')
      const start = this.band?.root.querySelector<HTMLElement>(from)
      if (!rest || !start) continue
      const there = start.getBoundingClientRect()
      const here = rest.getBoundingClientRect()
      rest.style.setProperty('--from-x', `${there.left - here.left}px`)
      rest.style.setProperty('--from-y', `${Math.max(there.top, -there.height) - here.top}px`)
      // The page takes the two in before the phase changes: what moves then starts from there.
      void rest.offsetWidth
    }
  }

  /** The links of one form, in the order of the screen: the name, "Cards", and the doors the shell handed in. */
  private links(thin: boolean): HTMLElement[] {
    const roots = thin ? [this.parts.name?.root, this.parts.doors?.root] : [this.band?.root]
    return roots.flatMap(root => root ? Array.from(root.querySelectorAll<HTMLElement>('a')) : [])
  }

  private roots(): HTMLElement[] {
    return [this.band, this.parts.name, this.parts.doors].flatMap(part => part ? [part.root] : [])
  }

  /** Every part draws the phase at once, so that what is read and moved next is read and moved in that phase. */
  private draw() {
    for (const part of [this.band, this.parts.name, this.parts.doors]) part?.draw()
  }
}
