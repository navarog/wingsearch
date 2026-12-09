import type { Phrases } from '../phrase'

/**
 * The frame's own words. Each is a line of `scripts/bird-side/sightings/labels-approved.txt` and a row of
 * the translators' sheet; `BirdSideComponent` hands them to the translation with the other fixed words
 * of the part.
 */
export const FRAME_WORDS = {
  /** The chip of the map of recorded sightings, and the heading of that map where it stands alone. */
  sightings: 'Sightings',
  /** The chip of the map that is filled from what books and Wikipedia say. */
  range: 'Range (books)',
  previous: 'Previous map',
  next: 'Next map',
  /** The name of the two chips together. */
  chips: 'Map',
  /** What a screen reader is told after a switch. */
  shown: 'Map shown: {view}',
} satisfies Phrases

/** The two views of a frame, in the order of their chips. */
export type View = 'seen' | 'range'
const ORDER: View[] = ['seen', 'range']
const WORD: Record<View, string> = { seen: FRAME_WORDS.sightings, range: FRAME_WORDS.range }

// How far a finger has to go sideways, in CSS pixels, to turn the frame, and how much further sideways
// than up or down.
const SWIPE = 48
const SIDEWAYS = 1.5

function element<K extends keyof HTMLElementTagNameMap>(name: K, classes: string): HTMLElementTagNameMap[K] {
  const made = document.createElement(name)
  made.className = classes
  return made
}

/**
 * One frame for the maps of a bird's page: the map of recorded sightings and, where the page has the
 * part about the bird, its range map, one shown at a time.
 *
 *     .map-frame
 *       .mf-chips         two buttons, "Sightings" and "Range (books)"; the one that is on says so
 *       .mf-stage
 *         .mf-arrow       "Previous map" (drawn on a wide screen)
 *         .mf-views
 *           .mf-view      the piece of recorded sightings
 *           .mf-view      the range view: the page's own element, moved here whole
 *         .mf-arrow       "Next map"
 *       .mf-said          what a screen reader is told after a switch
 *
 * With one view (a bird without the part) there are no chips, no arrows and nothing to be told.
 *
 * The frame makes its own elements and no other: a view is an element it is handed, and it writes no
 * word but the six above, in English; whoever makes the frame translates them (`labels`, `names`) and
 * says the sentence after a switch (`said`). It keeps nothing: every page opens with its first view.
 */
export class MapFrame {
  readonly element = element('div', 'map-frame')
  /** The frame's elements that show one of its words, each with the word. */
  readonly labels: [Element, string][] = []
  /** The frame's elements that are named by one of its words, each with the word. */
  readonly names: [Element, string][] = []
  private readonly views = new Map<View, HTMLElement>()
  private readonly chips = new Map<View, HTMLButtonElement>()
  private readonly status: HTMLElement | null = null
  private current: View

  /**
   * `seen`: the piece of recorded sightings. `range`: the range view where the page has one; it is
   * replaced by the frame where it stands, and stands in the frame from then on.
   * `changed`: called when another view has been put on, before it is seen.
   * `said`: the sentence a screen reader is told once a view is on.
   */
  constructor(seen: Element, range: Element | null,
              private readonly changed: (to: View, from: View) => void,
              private readonly said: (view: View) => string) {
    const stage = element('div', 'mf-stage')
    const views = element('div', 'mf-views')
    const both = !!range
    if (both) {
      const chips = element('div', 'mf-chips')
      chips.setAttribute('role', 'group')
      chips.setAttribute('aria-label', FRAME_WORDS.chips)
      this.names.push([chips, FRAME_WORDS.chips])
      for (const view of ORDER) {
        const chip = element('button', 'mf-chip')
        chip.type = 'button'
        chip.textContent = WORD[view]
        chip.addEventListener('click', () => this.show(view, ORDER.indexOf(view) > ORDER.indexOf(this.current) ? 'right' : 'left'))
        this.labels.push([chip, WORD[view]])
        this.chips.set(view, chip)
        chips.appendChild(chip)
      }
      this.element.appendChild(chips)
      stage.appendChild(this.arrow('mf-previous', FRAME_WORDS.previous, '‹', -1))
    } else {
      this.element.classList.add('mf-alone')
    }
    range?.replaceWith(this.element)
    for (const [view, content] of [['seen', seen], ['range', range]] as [View, Element | null][]) {
      if (!content)
        continue
      const holder = element('div', 'mf-view')
      holder.classList.add(`mf-${view}`)
      holder.appendChild(content)
      this.views.set(view, holder)
      views.appendChild(holder)
    }
    stage.appendChild(views)
    if (both) {
      stage.appendChild(this.arrow('mf-next', FRAME_WORDS.next, '›', 1))
      this.swipes(views)
    }
    this.element.appendChild(stage)
    if (both) {
      // Empty until a switch: nothing is told of a page that has just been drawn.
      this.status = element('p', 'mf-said vh')
      this.status.setAttribute('role', 'status')
      this.element.appendChild(this.status)
    }
    this.current = 'seen'
    this.mark()
    if (both)
      this.shape()
  }

  /**
   * Tells the stylesheet the shape of the lower of the two maps, as so many times as wide as high, from
   * the maps' own `viewBox`: the arrows stand at the middle of that map, at one height whichever view
   * is on. A view without such a map says nothing, and with no map at all the stylesheet has its own
   * number.
   */
  private shape() {
    let widest = 0
    for (const holder of this.views.values()) {
      const box = holder.querySelector('svg[viewBox]')?.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number) ?? []
      const [wide, high] = [box[2], box[3]]
      if (box.length === 4 && wide > 0 && high > 0 && Number.isFinite(wide / high))
        widest = Math.max(widest, wide / high)
    }
    if (widest)
      this.element.style.setProperty('--mf-ratio', String(Math.round(widest * 10000) / 10000))
  }

  /** The view that is on. */
  get on(): View {
    return this.current
  }

  /** Whether the frame has this view. */
  has(view: View): boolean {
    return this.views.has(view)
  }

  /** The line a screen reader is told, for whoever marks the language of what it says. */
  get told(): HTMLElement | null {
    return this.status
  }

  private arrow(classes: string, name: string, sign: string, step: number): HTMLButtonElement {
    const arrow = element('button', `mf-arrow ${classes}`)
    arrow.type = 'button'
    arrow.setAttribute('aria-label', name)
    this.names.push([arrow, name])
    // A sign of the text's own face: the site draws no arrows of its own.
    const drawn = element('span', 'mf-sign')
    drawn.setAttribute('aria-hidden', 'true')
    drawn.textContent = sign
    arrow.appendChild(drawn)
    arrow.addEventListener('click', () => this.step(step))
    return arrow
  }

  /** The next view (1) or the one before (-1), round the two. */
  step(by: number): void {
    const there = ORDER.filter(view => this.views.has(view))
    const next = there[(there.indexOf(this.current) + by + there.length) % there.length]
    this.show(next, by > 0 ? 'right' : 'left')
  }

  /**
   * Puts a view on. `from`: the side it comes in from, where it is to slide; nothing slides without it,
   * and nothing for a visitor who asked for less motion.
   */
  show(view: View, from: 'left' | 'right' | null = null): void {
    const incoming = this.views.get(view)
    if (!incoming || view === this.current)
      return
    const before = this.current
    const outgoing = this.views.get(before)
    // A box of the view that goes is closed first: the browser gives the keyboard back to the box's
    // small "i" when it was in the box.
    if (outgoing)
      this.closeBoxes(outgoing)
    // What is not shown cannot keep the keyboard: it goes to the chip of the view that is.
    const held = outgoing?.contains(document.activeElement)
    this.current = view
    this.changed(view, before)
    this.mark()
    for (const holder of this.views.values())
      holder.classList.remove('from-left', 'from-right')
    if (from && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      incoming.classList.add(`from-${from}`)
      incoming.addEventListener('animationend', () => incoming.classList.remove('from-left', 'from-right'), { once: true })
    }
    if (held)
      this.chips.get(view)?.focus({ preventScroll: true })
    if (this.status)
      this.status.textContent = this.said(view)
  }

  /**
   * Closes every open box that a control of this view opens (`popovertarget`). A box of the range view
   * stands after the part, outside the view, and the keyboard can turn the frame while one is open: a
   * key on a chip closes no box by itself, as a press beside the box does. Left open, the box of a view
   * that is no longer shown lay over the other view.
   */
  private closeBoxes(view: HTMLElement) {
    for (const opener of Array.from(view.querySelectorAll('[popovertarget]'))) {
      const box = view.ownerDocument.getElementById(opener.getAttribute('popovertarget') ?? '')
      try {
        if (box?.matches(':popover-open'))
          box.hidePopover()
      } catch {
        // A browser that does not know the popover has no box open.
      }
    }
  }

  private mark() {
    for (const [view, holder] of this.views)
      holder.classList.toggle('on', view === this.current)
    for (const [view, chip] of this.chips)
      chip.setAttribute('aria-pressed', String(view === this.current))
  }

  /**
   * A finger that goes sideways over the views turns the frame. The views say `touch-action: pan-y`, so
   * the page's own scroll is the browser's as ever: it takes a drag that goes up or down, tells the
   * frame that the touch is no longer its own (`pointercancel`), and nothing is turned. A mouse does not
   * turn the frame by dragging: it selects the words under it.
   */
  private swipes(views: HTMLElement) {
    let began: { id: number, x: number, y: number } | null = null
    views.addEventListener('pointerdown', event => {
      began = event.pointerType !== 'mouse' && event.isPrimary ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null
    })
    views.addEventListener('pointercancel', () => began = null)
    views.addEventListener('pointerup', event => {
      if (!began || event.pointerId !== began.id)
        return
      const [across, along] = [event.clientX - began.x, event.clientY - began.y]
      began = null
      if (Math.abs(across) >= SWIPE && Math.abs(across) > SIDEWAYS * Math.abs(along))
        this.step(across < 0 ? 1 : -1)
    })
  }
}
