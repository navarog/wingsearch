import { Directive, ElementRef, Input, AfterViewInit, NgZone, OnChanges, OnDestroy, SimpleChanges, inject } from '@angular/core'

/**
 * How far below the top of the next text a text's last line may end and be left as it is: 4 px,
 * and on a small text no more than three tenths of one of its lines.
 *
 * Not nothing, because the English bonus cards are drawn with it: where a card is full, its column
 * squeezes the box of the condition, the lines run on into the gap under the box and, on three
 * cards, 2.4 to 3.5 px past it at every size a card is drawn in (on the smallest tile that is a
 * fifth of a line). They read clean. The first card that does not, in any language, is about 10 px
 * past it (two thirds of a line, on a phone's tile). A text that ends further down than this is
 * not fitted to this: it is fitted to end above the next text. And it is the reach of a squeezed
 * box alone, which is what those cards have: a text whose box is held at a greatest height (a
 * card's explanation) has to end above the next text. It was read beside a next text of its own
 * size: beside one that the column has made smaller, a text has to end above it as well.
 */
export const REACH = { px: 4, ofALine: 0.3 }

// Half a pixel of slack: two heights from the same layout agree exactly when the text fills its
// box, and an overflow below a pixel cannot be seen.
const SLACK = 0.5

/** What a pass knows of its texts' reaches: how far each may reach, and the size the text under it had when that was read. */
interface Reaches {
  of: Map<FitTextDirective, number>
  beside: Map<FitTextDirective, number>
}

/**
 * The texts that stand in one column and are fitted together (the texts of a bonus card).
 *
 * A text alone is fitted to its own box. In a column that is not enough: the column squeezes a box
 * that has a least height of its own under its lines, which then run on over the next text, and
 * what the column cannot hold leaves it at its lower edge. So the column is fitted in one pass:
 *
 *  1. every text by its own box, from the top down, as a text alone is;
 *  2. if then no text reaches into the next one further than `REACH` and the last one ends inside
 *     the column, that is all: a column that has room is left exactly as the texts' own fits leave it;
 *  3. otherwise the texts that say `givesWay` are fitted again, the last to give way first, each
 *     with every text that gives way before it held at its least size. A text is made smaller only
 *     as far as that helps the column, and never under its least size. A text that reached too far
 *     in step 2 then has to end above the next text; one that did not may go on reaching as it did,
 *     for as long as the text under it has the size it had then.
 *
 * The pass starts from the stylesheet's sizes every time, so what it ends at depends on the texts and
 * the column's size and not on what an earlier pass left behind.
 */
class FitColumn {
  private static readonly columns = new WeakMap<HTMLElement, FitColumn>()
  private readonly members = new Set<FitTextDirective>()
  private frame = 0

  static of(el: HTMLElement): FitColumn {
    let column = FitColumn.columns.get(el)
    if (!column) {
      column = new FitColumn(el)
      FitColumn.columns.set(el, column)
    }
    return column
  }

  private constructor(private readonly el: HTMLElement) {}

  add(member: FitTextDirective) {
    this.members.add(member)
  }

  remove(member: FitTextDirective) {
    this.members.delete(member)
    if (!this.members.size) {
      cancelAnimationFrame(this.frame)
      this.frame = 0
    }
  }

  // At most one pass per frame, whichever texts ask for it and however often.
  schedule(ngZone: NgZone) {
    if (this.frame) {
      return
    }
    ngZone.runOutsideAngular(() => {
      this.frame = requestAnimationFrame(() => {
        this.frame = 0
        this.fit()
      })
    })
  }

  private fit() {
    const members = [...this.members].filter(member => member.el.isConnected)
      .sort((a, b) => a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
    for (const member of members) {
      member.fit()
    }
    const yielding = members.filter(member => member.givesWay > 0)
    // How far each text may reach into the next, and the size each has from its own fit: a reach
    // was read beside a next text of that size, and is none beside one the column has made smaller.
    const reaches: Reaches = {
      of: new Map(yielding.map(member => [member, member.reach()])),
      beside: new Map(yielding.map(member => [member, member.kept().size])),
    }
    if (!yielding.length || this.short(members, yielding, reaches) <= SLACK) {
      return
    }
    yielding.forEach((member, i) => {
      if (this.past(member, yielding[i + 1]) > reaches.of.get(member) + SLACK) {
        reaches.of.set(member, 0)
      }
    })
    const turns = [...new Set(yielding.map(member => member.givesWay))].sort((a, b) => b - a)
      .map(order => yielding.filter(member => member.givesWay === order))
    turns.forEach((turn, at) => {
      for (const later of turns.slice(at + 1)) {
        for (const member of later) {
          member.toLeast()
        }
      }
      for (const member of turn) {
        member.fit()
      }
      const asFitted = this.short(members, yielding, reaches)
      if (asFitted <= SLACK) {
        return
      }
      // What the turn's own fits ended at, to come back to: nothing in the turn is made larger.
      const own = turn.map(member => member.kept())
      const leasts = turn.map(member => member.toLeast())
      const cap = (size: number) => turn.forEach((member, i) => member.cap(Math.max(size, leasts[i]), own[i]))
      // Where even the least size leaves the column short, the turn takes the largest size at
      // which the column is no worse off than that: a text that cannot help keeps its size.
      const least = this.short(members, yielding, reaches)
      if (asFitted <= least + SLACK) {
        cap(Infinity)
        return
      }
      let low = Math.min(...leasts) + 1
      let high = Math.ceil(Math.max(...own.map(kept => kept.size))) - 1
      let best = low - 1
      while (low <= high) {
        const mid = Math.floor((low + high) / 2)
        cap(mid)
        if (this.short(members, yielding, reaches) <= least + SLACK) {
          best = mid
          low = mid + 1
        } else {
          high = mid - 1
        }
      }
      cap(best)
    })
  }

  /**
   * By how many px the column fails to hold its texts; 0 when it holds them. Two things count: a
   * text whose lines end further below the top of the next text than it may (`reaches`), and the
   * column's last text ending below the column.
   */
  private short(members: FitTextDirective[], yielding: FitTextDirective[], reaches: Reaches): number {
    const last = members[members.length - 1].el.getBoundingClientRect()
    let short = Math.max(0, last.bottom - this.el.getBoundingClientRect().bottom)
    yielding.forEach((member, i) => {
      const next = yielding[i + 1]
      const past = this.past(member, next)
      if (past > 0) {
        const smaller = next.kept().size < reaches.beside.get(next) - 0.01
        short += Math.max(0, past - (smaller ? 0 : reaches.of.get(member)))
      }
    })
    return short
  }

  /** How far a text's lines end below the top of the next text, which they can where its box is lower than its lines. */
  private past(member: FitTextDirective, next: FitTextDirective | undefined): number {
    const hangs = next ? member.hangsOut() : 0
    return hangs > 0 ? member.el.getBoundingClientRect().bottom + hangs - next.el.getBoundingClientRect().top : 0
  }
}

@Directive({
  standalone: false,
    selector: '[appFitText]'
  })
  export class FitTextDirective implements AfterViewInit, OnChanges, OnDestroy {
    private elementRef = inject(ElementRef)
    private ngZone = inject(NgZone)

    @Input() minFontSize = 8
    @Input() appFitText = '' // text input trigger
    /**
     * The element whose texts this one is fitted with (see `FitColumn`): a bonus card's, where a
     * text's room is what the other texts leave. Without it the text is fitted alone.
     */
    @Input() fitColumn: HTMLElement | undefined
    /**
     * When the column cannot hold its texts: the order in which this one gives way, 1 first.
     * 0 never does: such a text is fitted to its own box and to nothing else.
     */
    @Input() givesWay = 0
    /**
     * A second least size beside `minFontSize`, as a share of the size the stylesheet asks for;
     * the larger of the two holds.
     */
    @Input() minFontShare = 0

    readonly el: HTMLElement
    private lowerThanLines: 'squeezed' | 'held' | 'never' | undefined
    private observer: ResizeObserver
    private lastWidth = -1
    private frame = 0
    // A web font that finishes loading after the fit changes every line's width, so the fit that
    // ran against the fallback face no longer describes the text on screen. Bound once so the
    // same function can be removed again.
    private readonly onFontsLoaded = () => this.scheduleFit()
    // The same for a picture: an icon has no size until it has loaded, and one in the lines above
    // this text pushes it down by that much when it arrives -- off the card, for a bonus card's
    // percentage. `load` does not bubble, so it is caught on the way down.
    private readonly onPictureLoaded = (event: Event) => {
      if (event.target instanceof HTMLImageElement) {
        this.scheduleFit()
      }
    }
    private watched: HTMLElement
    private column: FitColumn | undefined
    /** What the page's language adds to a line (`--script-line`), as the fit that runs now read it. */
    private scriptLine: string | undefined

    constructor() {
      this.el = this.elementRef.nativeElement
    }

    ngAfterViewInit() {
      // The ceiling used to arrive as a `maxFontSize` px number computed from a measured card
      // height; it now comes from the stylesheet as a `cqh` value, so it moves on its own whenever
      // the card is resized -- a window resize, a dialog opening, the grid choosing a new column
      // count. Watching the *parent* is what makes that safe to react to: shrinking the text can
      // change this element's own box, but never the parent's width, so the observer cannot feed
      // itself. And the parent's width is exactly what tracks the card.
      const target = this.el.parentElement || this.el
      this.ngZone.runOutsideAngular(() => {
        this.observer = new ResizeObserver(entries => {
          const width = entries[0].contentRect.width
          if (width === this.lastWidth) {
            return
          }
          this.lastWidth = width
          this.scheduleFit()
        })
        // Fires once on observe, which is the initial fit.
        this.observer.observe(target)
        document.fonts?.addEventListener('loadingdone', this.onFontsLoaded)
        this.watched = target
        target.addEventListener('load', this.onPictureLoaded, true)
      })
    }

    ngOnChanges(changes: SimpleChanges) {
      if (changes.appFitText) {
        this.scheduleFit()
      }
    }

    ngOnDestroy() {
      this.observer?.disconnect()
      document.fonts?.removeEventListener('loadingdone', this.onFontsLoaded)
      this.watched?.removeEventListener('load', this.onPictureLoaded, true)
      cancelAnimationFrame(this.frame)
      this.column?.remove(this)
    }

    // At most one fit per frame, however many of the triggers above fire in it.
    private scheduleFit() {
      if (this.fitColumn) {
        // A text of a column is never fitted alone: whichever of them asks, the column is fitted.
        const column = FitColumn.of(this.fitColumn)
        if (column !== this.column) {
          this.column?.remove(this)
          this.column = column
          column.add(this)
        }
        column.schedule(this.ngZone)
        return
      }
      if (this.frame) {
        return
      }
      this.ngZone.runOutsideAngular(() => {
        this.frame = requestAnimationFrame(() => {
          this.frame = 0
          this.fit()
        })
      })
    }

    /** Fits the text to its own box. A column calls it for its texts; a text alone, for itself. */
    fit() {
        // What a script adds to a line is read anew for every fit, and once: see `lineOf()`.
        this.scriptLine = undefined

        // Drop our own size first, so getComputedStyle reports what the stylesheet asks for. That
        // is the ceiling, already resolved against the card's current height.
        this.el.style.removeProperty('font-size')
        this.el.style.removeProperty('line-height')

        // If the stylesheet's size fits, leave it in place: it is a `cqh` value and will keep
        // tracking the card without us.
        if (this.fits()) {
          return
        }

        const ceiling = parseFloat(getComputedStyle(this.el).fontSize)
        let low = Math.max(this.minFontSize, Math.ceil(ceiling * this.minFontShare))
        let high = Math.floor(ceiling) - 1
        let best = low

        while (low <= high) {
          const mid = Math.floor((low + high) / 2)
          this.el.style.fontSize = mid + 'px'
          this.el.style.lineHeight = this.lineOf(mid)

          if (this.fits()) {
            best = mid
            low = mid + 1
          } else {
            high = mid - 1
          }
        }

        this.el.style.fontSize = best + 'px'
        this.el.style.lineHeight = this.lineOf(best)
    }

    /**
     * The line of a text that the fit sets in `px`: its letters and a pixel, as the stylesheets set
     * a fitted text, and what a script adds to a line where the page's language sets it
     * (`--script-line`, in em of the text's own size: see `src/_fonts.scss`). Where no language
     * does, the line is written as it always was.
     *
     * The property is read once for a fit and not at every step of it: it is the page's language's,
     * and no size that a fit tries changes it. A fit begins by forgetting what the fit before read.
     */
    private lineOf(px: number): string {
      this.scriptLine ??= getComputedStyle(this.el).getPropertyValue('--script-line').trim()
      return this.scriptLine ? `calc(${px + 1}px + ${this.scriptLine})` : (px + 1) + 'px'
    }

    // Whether the lines need more room than the box gives them: the box's height with its height
    // limits lifted, against its height with them. That compares line boxes, which is what the
    // layout stacks, and nothing else. And whether the box itself ends inside its parent: a bonus
    // card's percentage has no height of its own to overflow, only whatever room the lines above it
    // leave on the card, and on a card with three scoring lines on a phone that is less than its
    // stylesheet size needs.
    //
    // It used to be `scrollHeight <= clientHeight`, which also counts the part of each glyph's
    // ascent and descent that reaches past its line. The lines here are only 1px taller than the
    // font size, and Jost's ascent and descent add up to more than that, so with Jost loaded the
    // test failed at every size and the search ended at minFontSize. Which size a card got then
    // depended on whether the font had arrived before the fit ran.
    private fits(): boolean {
      if (this.el.scrollWidth > this.el.clientWidth) {
        return false
      }
      const box = this.el.getBoundingClientRect()
      const parent = this.el.parentElement
      if (parent && box.bottom > parent.getBoundingClientRect().bottom + SLACK) {
        return false
      }
      const style = this.el.style
      const { height, maxHeight } = style
      const constrained = box.height
      style.height = 'auto'
      style.maxHeight = 'none'
      const natural = this.el.getBoundingClientRect().height
      style.height = height
      style.maxHeight = maxHeight
      // Half a pixel of slack: the two heights come from the same layout and agree exactly when
      // the text fills the box, and an overflow below a pixel cannot be seen.
      return natural <= constrained + SLACK
    }

    // What follows is asked by the column alone.

    /** The size the text has, and what its own fit wrote to give it that. */
    kept(): { size: number, fontSize: string, lineHeight: string } {
      const { fontSize, lineHeight } = this.el.style
      return { size: parseFloat(getComputedStyle(this.el).fontSize), fontSize, lineHeight }
    }

    /** Sets the text in its least size and says which that is. Never larger than the stylesheet's. */
    toLeast(): number {
      this.el.style.removeProperty('font-size')
      this.el.style.removeProperty('line-height')
      const ceiling = parseFloat(getComputedStyle(this.el).fontSize)
      const least = Math.max(this.minFontSize, Math.ceil(ceiling * this.minFontShare))
      if (least < ceiling) {
        this.size(least)
      }
      return Math.min(least, ceiling)
    }

    /** Sets the text in `size`, or in what its own fit ended at where that is no larger. */
    cap(size: number, own: { size: number, fontSize: string, lineHeight: string }) {
      if (size < own.size) {
        this.size(size)
      } else {
        this.el.style.fontSize = own.fontSize
        this.el.style.lineHeight = own.lineHeight
      }
    }

    private size(px: number) {
      this.el.style.fontSize = px + 'px'
      this.el.style.lineHeight = this.lineOf(px)
    }

    /**
     * How far the text's last line may end below the top of the next text and be left (`REACH`), at
     * the size it has now. Only a squeezed box has a reach, which is what the English cards have.
     */
    reach(): number {
      return this.lower() === 'squeezed' ? Math.min(REACH.px, REACH.ofALine * parseFloat(getComputedStyle(this.el).lineHeight)) : 0
    }

    /**
     * How the text's box can come to be lower than its lines. A column squeezes a box that has a
     * least height of its own down to that height, whatever its lines need. A box that has a
     * greatest height is held at it when its lines need more, as they do where the text is at its
     * least size and still too long. Any other box is as high as its lines.
     */
    private lower(): 'squeezed' | 'held' | 'never' {
      if (this.lowerThanLines === undefined) {
        const { minHeight, maxHeight } = getComputedStyle(this.el)
        this.lowerThanLines = minHeight !== 'auto' && minHeight !== '0px' ? 'squeezed' : maxHeight !== 'none' ? 'held' : 'never'
      }
      return this.lowerThanLines
    }

    /** How far the text's lines end below its box (see `lower`); 0 or less where they do not. */
    hangsOut(): number {
      const lower = this.lower()
      if (lower === 'never') {
        return 0
      }
      const box = this.el.getBoundingClientRect().height
      if (lower === 'held') {
        // Lower than it may be, the box is as high as its lines: nothing to measure.
        const most = getComputedStyle(this.el).maxHeight
        const parent = this.el.parentElement.getBoundingClientRect().height
        if (box < (most.endsWith('%') ? parseFloat(most) / 100 * parent : parseFloat(most)) - SLACK) {
          return 0
        }
      }
      return this.linesHeight() - box
    }

    /** The height of the text's lines: of its box when nothing holds the box or squeezes it. */
    private linesHeight(): number {
      const style = this.el.style
      const { height, maxHeight, minHeight, flexShrink } = style
      style.height = 'auto'
      style.maxHeight = 'none'
      style.minHeight = '0'
      style.flexShrink = '0'
      const lines = this.el.getBoundingClientRect().height
      style.height = height
      style.maxHeight = maxHeight
      style.minHeight = minHeight
      style.flexShrink = flexShrink
      return lines
    }
  }
