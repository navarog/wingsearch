import { signal } from '@angular/core'

/**
 * How long a box stays once the mouse has left its note, so that the mouse can cross to the box.
 * It is counted again for as long as the mouse comes nearer to the box.
 */
export const LEAVE_DELAY = 300
/** The room kept between a box and the edge of the window, and between a box and its mark. */
export const EDGE = 8
export const GAP = 4
/** The least room under its mark for which a box that only opens downward is shown under the mouse. */
export const LEAST = 120
/** The room kept above a mark when the page is moved up for its box: a page's bar stays over the page. */
const HEAD = 72

/** From where to where down the window something reaches. */
export interface Span {
  top: number
  bottom: number
}

/** The parts of a note: a mark, which is a button, and the box the mark shows. */
export interface NoteParts {
  /** The note's own element: a press or a focus inside it is the note's. */
  host: HTMLElement
  /** The button. */
  mark: () => HTMLElement
  /** The box: an element with `popover="manual"`, written after the button. */
  box: () => HTMLElement
  /**
   * Where the box may stand. `either`: under the mark, or over it where the window has no room below
   * and has it above. `below`: never over the mark, for a note that stands under the texts it is
   * about, which a box over the mark would cover; under the mark, or beside it where the window has
   * no room below and nothing else of the page stands beside what holds the texts.
   */
  side?: 'either' | 'below'
  /**
   * What holds the texts a box that opens downward is about. A box that stands beside the mark
   * stands clear of it: it begins where this ends, and it stands there only where no other part
   * of what this stands in reaches into that room. A box under the mark that is narrower than the
   * window begins no further back than this begins, and is cut to the room the window has from
   * there. The mark itself where nothing is said; a note whose mark stands inside the edge of
   * what holds its texts names that.
   */
  clear?: () => Element
  /**
   * What a box that may stand on either side of its mark (`either`) does not lie over, for a note
   * whose mark stands inside what it is about. `whole`: all of that; the box stands over what is
   * above it or under it. `least`: the part of it that stays free also where the window has no
   * room on either side of the whole; the box then stands over what is before that part. `press`:
   * a control at the beginning of that part, which takes its press also where the window has no
   * room clear of the part; the box then stands under the control, over what the control has
   * opened. Nothing where the box may lie over what is around its mark.
   */
  around?: () => { whole: Span, least?: Span, press?: Span } | null
  /** Told when the box has opened and when it has closed. */
  changed?: (open: boolean) => void
  /**
   * What stands in the note's element and is no part of the note: a control of its own on the note's
   * line. The keyboard on it and a press on it are the keyboard and a press elsewhere on the page.
   */
  apart?: () => Element | null | undefined
}

/**
 * How a note's box opens and closes: the one way of the site, for the note beside a ruling and for
 * the note on a card's texts.
 *
 * The box shows on the mouse over the note, on the keyboard's focus and on a press. Only a mouse
 * hovers: a finger's press reports a pointer too, and the click that follows opens the box. A press
 * pins the box until the next press or a press anywhere else; the mouse and the focus only show it,
 * and the mouse has `LEAVE_DELAY` to cross to the box. A box can stand away from its mark (under a
 * ruling whose English text is open), and the mouse is then on its way for longer than that: the
 * time is counted again whenever the mouse has come nearer to the box, and runs out when the mouse
 * rests or turns away.
 *
 * The box is a `popover`, so the browser draws it over everything else, in the window's own
 * coordinates: a note stands in columns and in pages that scroll and cut off what reaches out of
 * them, and a box laid out among them would be cut. In the document it stays where it is written,
 * after the button, which is what keeps Tab going from the button into the box inside a dialog that
 * holds the focus.
 *
 * Escape closes the box and stops there: the dialog or the page behind would close on the same
 * key. It is heard on the document for as long as the box is open, and not on the note alone,
 * because the box can be open while the focus is somewhere else: under the mouse, or after a
 * press in a browser that does not give a pressed button the focus. With the box closed the key
 * is not touched.
 *
 * A page is used again for the next card, and the note at one place then stands on another text.
 * Its box closes (`another()`), and the focus that the page hands back to its mark opens nothing:
 * only what the visitor does opens a note.
 *
 * A plain class and no directive: the component that owns the note hands it its elements and its
 * events, so each note's template stays its own.
 */
export class NoteBox {
  readonly open = signal(false)

  /** A press keeps the box until the next press; the mouse and the focus only show it. */
  private pinned = false
  private leaving: ReturnType<typeof setTimeout> | null = null
  /** How near the mouse has come to the box since it left the note. */
  private nearest = 0
  /** The mouse on its way, heard on the document while the box waits for it. */
  private readonly nearing = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    const far = this.farFromBox(event)
    // Nearer by a pixel at least: a hand that rests is not on its way.
    if (far > this.nearest - 1) return
    this.nearest = far
    if (this.leaving !== null) clearTimeout(this.leaving)
    this.leaving = setTimeout(() => this.hide(), LEAVE_DELAY)
  }
  /** While Escape hands the focus back to the mark. */
  private returning = false
  private frame = 0
  private readonly follow = () => this.placeSoon()
  private readonly pressElsewhere = (event: Event) => {
    if (!this.mine(event.target as Node)) this.hide()
  }
  /**
   * Escape, heard on the document while the box is open and before the page hears it: the dialog
   * behind listens for the same key on the document's body. The key is stopped and not cancelled.
   * zone.js keeps one listener of the browser's for all the capturing key listeners of the
   * document, the first of them is the CDK's own (it watches which device the visitor uses) and
   * is passive, and a passive listener cannot cancel: the browser writes an error to the console
   * instead. Escape has nothing to cancel here.
   */
  private readonly escape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    const inBox = this.parts.box().contains(document.activeElement)
    this.hide()
    if (!inBox) return
    // The focus was on a control of the box, which is gone with the box: it goes back to the mark,
    // and that is not the keyboard arriving at the mark, which would open the box again.
    this.returning = true
    this.parts.mark().focus({ preventScroll: true })
    this.returning = false
  }
  /**
   * After another text took the place of the note's own, until the visitor presses a key or a
   * pointer: a focus that arrives meanwhile is the page giving it back, not the keyboard.
   */
  private replaced = false
  private readonly acted = () => this.settle()
  /** What scrolls with the mark, while it has more room at its end than it had, for a box that opens downward. */
  private lent: HTMLElement | null = null

  constructor(private parts: NoteParts) {}

  /** A click on the mark. */
  press() {
    if (this.open() && this.pinned) {
      this.hide()
    } else {
      this.show(true)
      this.pinned = true
    }
  }

  /** `pointerenter` on the note. */
  enter(event: PointerEvent) {
    // A finger's press reports a pointer too, and is followed by its click: only the mouse hovers.
    if (event.pointerType !== 'mouse') return
    this.stay()
    this.show(false)
  }

  /** `pointerleave` on the note. */
  leave(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || this.pinned || this.holdsFocus()) return
    this.stay()
    this.leaving = setTimeout(() => this.hide(), LEAVE_DELAY)
    this.nearest = this.farFromBox(event)
    document.addEventListener('pointermove', this.nearing, { passive: true })
  }

  /** `focusin` on the note. */
  focusIn() {
    if (this.returning || this.replaced) return
    this.stay()
    // A pointer's press gives the mark the focus too, before its click: the page is moved for the
    // keyboard's focus only, or the mark would be gone from under the pointer before it is let go.
    this.show(this.parts.mark().matches(':focus-visible'))
  }

  /** `focusout` on the note. */
  focusOut(event: FocusEvent) {
    if (!this.mine(event.relatedTarget as Node | null)) this.hide()
  }

  /** Another text stands where the note's own stood: the box closes, and the page's own focus opens nothing. */
  another() {
    this.hide()
    if (this.replaced) return
    this.replaced = true
    document.addEventListener('keydown', this.acted, true)
    document.addEventListener('pointerdown', this.acted, true)
  }

  /** The note is taken away. */
  destroy() {
    this.hide()
    this.settle()
  }

  /** What the box holds has changed, and it may be taller or lower than it was: it is put in its place again. */
  again() {
    if (this.open() && !this.place(false)) this.hide()
  }

  hide() {
    this.stay()
    this.pinned = false
    if (!this.open()) return
    this.open.set(false)
    const box = this.parts.box()
    box.classList.remove('shown')
    if (typeof box.hidePopover === 'function' && box.matches(':popover-open')) box.hidePopover()
    cancelAnimationFrame(this.frame)
    window.removeEventListener('scroll', this.follow, { capture: true })
    window.removeEventListener('resize', this.follow)
    document.removeEventListener('pointerdown', this.pressElsewhere, true)
    document.removeEventListener('keydown', this.escape, true)
    // The room the page was lent for the box goes back, and the page with it to where it ends.
    this.lent?.remove()
    this.lent = null
    this.parts.changed?.(false)
  }

  private settle() {
    if (!this.replaced) return
    this.replaced = false
    document.removeEventListener('keydown', this.acted, true)
    document.removeEventListener('pointerdown', this.acted, true)
  }

  private holdsFocus(): boolean {
    return this.mine(document.activeElement)
  }

  /** Whether something is the note's: in its element, and not in what stands apart there. */
  private mine(node: Node | null): boolean {
    return this.parts.host.contains(node) && !this.parts.apart?.()?.contains(node)
  }

  private stay() {
    if (this.leaving !== null) clearTimeout(this.leaving)
    this.leaving = null
    document.removeEventListener('pointermove', this.nearing)
  }

  /** How far the mouse is from the box, in pixels of the window: 0 inside it. */
  private farFromBox(event: PointerEvent): number {
    const box = this.parts.box().getBoundingClientRect()
    return Math.hypot(
      Math.max(box.left - event.clientX, 0, event.clientX - box.right),
      Math.max(box.top - event.clientY, 0, event.clientY - box.bottom),
    )
  }

  /** `asked`: by a press or by the keyboard, for which the page may be moved; the mouse over the note moves nothing. */
  private show(asked: boolean) {
    if (this.open()) {
      // Shown under the mouse, and now asked for: a box that opens downward gets the room it lacked.
      if (asked && this.parts.side === 'below' && !this.place(true)) this.hide()
      return
    }
    const box = this.parts.box()
    // A browser from before 2024 has no popover: there the box is shown by its class alone, laid
    // out in the window's coordinates like the popover (not tried in such a browser).
    if (typeof box.showPopover === 'function') box.showPopover()
    box.classList.add('shown')
    if (!this.place(asked)) {
      // Under the mouse, with no room under the mark: nothing is shown, and a press shows it. Nor
      // is anything shown for a mark that a page's bar hides.
      box.classList.remove('shown')
      if (typeof box.hidePopover === 'function' && box.matches(':popover-open')) box.hidePopover()
      return
    }
    this.open.set(true)
    window.addEventListener('scroll', this.follow, { capture: true, passive: true })
    window.addEventListener('resize', this.follow, { passive: true })
    document.addEventListener('pointerdown', this.pressElsewhere, true)
    document.addEventListener('keydown', this.escape, true)
    this.parts.changed?.(true)
  }

  private placeSoon() {
    cancelAnimationFrame(this.frame)
    // The page was scrolled or the window changed: the box goes with its mark, and closes where
    // it has no place left.
    this.frame = requestAnimationFrame(() => { if (!this.place(false)) this.hide() })
  }

  /**
   * Under the mark, or over it where the window has no room below (`either`), and never out of the
   * window. Where such a note names what it must not lie over (`around`), the box stands clear of
   * that: over what is above it or under it, on the side the mark is nearer to, where the window
   * has the box's room there, and on the other side where it has it only there. Where it has it on
   * neither, the box stands over the beginning of that, clear of the part that is named as never
   * covered. Where the window has no room for that either, it stands under the control that is
   * named as taking its press, over the rest of that part, and only where it has no room there, at
   * its mark as it does without.
   *
   * A box that opens downward only never stands over its mark, where the texts it is about are.
   * Under its mark a box that is narrower than the window begins no further back than what holds
   * those texts (`clear`), and is no wider than the window has room from there. Where the window
   * has no room for it under the mark and has room at the mark's far side, it stands beside the
   * mark, and nothing is moved: but only where that room is free, with no other part of the page
   * standing beside what holds the texts (`freeBeside`), as the plate's column does on a card's
   * page. Where it has neither, a box that was asked for by a press or by the keyboard gets the
   * room: what the mark scrolls with is moved up by what the box lacks, as far as the mark stays
   * in sight, and the box is cut to what is left and scrolls inside. Under the mouse nothing is
   * moved, and a box that would have no room to speak of is not shown (the answer says so).
   *
   * A box is drawn over everything, so it has to keep off a bar that stays over the page its mark
   * scrolls in, which the page of a card has: over the bar it would take the presses that are
   * meant for the bar's cross. Under such a bar the room for a box begins at the bar's foot and
   * not at the window's top. And a mark that the bar hides has no box (the answer says so): none
   * is shown for it, and one that was open closes when the page is scrolled that far.
   */
  private place(asked: boolean): boolean {
    const box = this.parts.box()
    const mark = this.parts.mark()
    const icon = (mark.querySelector('mat-icon') ?? mark).getBoundingClientRect()
    const wide = document.documentElement.clientWidth
    const tall = window.innerHeight
    // Where the room for a box begins: under a bar that stays over the page, or inside the window's edge.
    const bar = this.barOver(mark)
    const first = bar > 0 ? bar + GAP : EDGE
    // The mark has gone under the bar: a box that went on with it would be drawn over the bar.
    if (bar > 0 && icon.bottom < bar) return false
    // As wide as its stylesheet makes it, whatever an earlier placing left on it.
    box.style.maxWidth = ''
    const width = box.offsetWidth
    let left = Math.max(EDGE, Math.min(icon.left + icon.width / 2 - width / 2, wide - width - EDGE))
    let top = icon.bottom + GAP
    if (this.parts.side === 'below') {
      box.style.maxHeight = ''
      const height = box.offsetHeight
      const lacks = top + height - (tall - EDGE)
      const holder = this.parts.clear?.()
      const edge = Math.max(icon.right + GAP, holder?.getBoundingClientRect().right ?? 0)
      if (lacks > 0 && edge + width <= wide - EDGE && height <= tall - EDGE - first && this.freeBeside(holder, edge, width)) {
        // Beside the mark, as far down as the window goes, so that the mark is at its side and the
        // mouse crosses from one to the other.
        left = edge
        top = tall - EDGE - height
      } else {
        // Its far edge at the mark's, as the line it hangs from ends there.
        left = Math.max(EDGE, Math.min(icon.right - width, wide - width - EDGE))
        // A box that is narrower than the window keeps to the column of its texts: it begins no
        // further back than what holds them begins, and is no wider than the window has room from
        // there. On a page with two columns the drawn card stands beside that column, and a box
        // hung back from the mark by its whole width would lie over the card. A box that is as
        // wide as the window lets it be has no column to keep to.
        const held = this.parts.clear?.().getBoundingClientRect().left
        let lacking = lacks
        if (held !== undefined && width < wide - 2 * EDGE && left < held) {
          left = held
          if (left + width > wide - EDGE) {
            // Narrower, and so taller: what it lacks under the mark is counted again.
            box.style.maxWidth = `${Math.floor(wide - EDGE - left)}px`
            lacking = top + box.offsetHeight - (tall - EDGE)
          }
        }
        if (asked && lacking > 0) top -= this.makeRoom(mark, Math.min(lacking, icon.top - HEAD))
        const room = Math.round(tall - EDGE - top)
        if (!asked && !this.open() && room < Math.min(box.offsetHeight, LEAST)) return false
        box.style.maxHeight = `${Math.max(room, 0)}px`
      }
    } else {
      const height = box.offsetHeight
      const kept = this.parts.around?.()
      const fits = (from: number) => from >= first && from + height <= tall - EDGE
      let clear: number | undefined
      if (kept) {
        // Clear of all the note is about: on the side its mark is nearer to, or on the one with the room.
        const over = kept.whole.top - GAP - height
        const under = kept.whole.bottom + GAP
        const nearerOver = icon.top - kept.whole.top <= kept.whole.bottom - icon.bottom
        clear = (nearerOver ? [over, under] : [under, over]).find(fits)
        // No room on either side of it: over what is before the part that stays free, and above
        // the mark as well where the window has that much room.
        if (clear === undefined && kept.least) {
          clear = [Math.min(kept.least.top, icon.top), kept.least.top].map(end => end - GAP - height).find(fits)
        }
        // No room clear of that part either: under the control at its beginning, which so takes
        // its press, over what the control has opened.
        if (clear === undefined && kept.press && fits(kept.press.bottom + GAP)) clear = kept.press.bottom + GAP
      }
      if (clear !== undefined) {
        top = clear
      } else {
        const above = icon.top - GAP - height
        if (top + height > tall - EDGE && above >= first) top = above
      }
    }
    box.style.left = `${Math.round(left)}px`
    box.style.top = `${Math.round(top)}px`
    return true
  }

  /**
   * Whether the room at the far side of what holds the note's texts is the box's to stand in:
   * nothing else that stands where the holder stands (a part beside it in what holds them both)
   * reaches into the box's width there, at whatever height. The sheet of a card's page has a
   * column in that place for the bird's plate, from a window as wide as lets the box fit after
   * the texts, and a box beside its mark lay over the plate and the plate's credit. The holder of
   * a bonus card's texts stands alone, and so does a note that names no holder.
   */
  private freeBeside(holder: Element | undefined, from: number, width: number): boolean {
    return Array.from(holder?.parentElement?.children ?? []).every(part => {
      if (part === holder) return true
      const at = part.getBoundingClientRect()
      // A part that is not drawn has no place; one that ends where the holder ends is not beside it.
      return at.width === 0 || at.height === 0 || at.right <= from + 1 || at.left >= from + width
    })
  }

  /**
   * The foot of a bar that stays over what the mark scrolls with: of what scrolls the mark, a
   * child that stays at its top, as the bar of a card's page does. 0 where nothing stays there.
   */
  private barOver(mark: HTMLElement): number {
    let foot = 0
    for (let scroller = mark.parentElement; scroller; scroller = scroller.parentElement) {
      if (!/auto|scroll/.test(getComputedStyle(scroller).overflowY)) continue
      const top = scroller.getBoundingClientRect().top
      for (const child of Array.from(scroller.children)) {
        if (child.contains(mark) || getComputedStyle(child).position !== 'sticky') continue
        const stays = child.getBoundingClientRect()
        if (stays.top - top < 1) foot = Math.max(foot, stays.bottom)
      }
    }
    return foot
  }

  /**
   * Moves what the mark scrolls with up by `by` pixels, and says by how many it moved. Where the
   * page ends before that, it is lent the room it lacks at its end for as long as the box is open:
   * an empty element after what it holds. Not padding, which makes a box taller and no longer where
   * the box takes its height from its own content.
   */
  private makeRoom(mark: HTMLElement, by: number): number {
    if (by <= 0) return 0
    for (let scroller = mark.parentElement; scroller; scroller = scroller.parentElement) {
      if (!/auto|scroll/.test(getComputedStyle(scroller).overflowY)) continue
      const before = scroller.scrollTop
      scroller.scrollTop = before + by
      const short = by - (scroller.scrollTop - before)
      if (short >= 1) {
        if (!this.lent) {
          this.lent = document.createElement('div')
          this.lent.setAttribute('aria-hidden', 'true')
          this.lent.style.cssText = 'flex: none; height: 0; pointer-events: none'
          scroller.appendChild(this.lent)
        }
        this.lent.style.height = `${Math.ceil(this.lent.offsetHeight + short)}px`
        scroller.scrollTop = before + by
      }
      return scroller.scrollTop - before
    }
    return 0
  }
}
