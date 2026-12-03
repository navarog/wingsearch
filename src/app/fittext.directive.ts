import { Directive, ElementRef, Input, AfterViewInit, NgZone, OnChanges, OnDestroy, SimpleChanges, inject } from '@angular/core'

@Directive({
  standalone: false,
    selector: '[appFitText]'
  })
  export class FitTextDirective implements AfterViewInit, OnChanges, OnDestroy {
    private elementRef = inject(ElementRef)
    private ngZone = inject(NgZone)

    @Input() minFontSize = 8
    @Input() appFitText = '' // text input trigger

    private el: HTMLElement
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
    }

    // At most one fit per frame, however many of the triggers above fire in it.
    private scheduleFit() {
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

    private fit() {
        // Drop our own size first, so getComputedStyle reports what the stylesheet asks for. That
        // is the ceiling, already resolved against the card's current height.
        this.el.style.removeProperty('font-size')
        this.el.style.removeProperty('line-height')

        // If the stylesheet's size fits, leave it in place: it is a `cqh` value and will keep
        // tracking the card without us.
        if (this.fits()) {
          return
        }

        let low = this.minFontSize
        let high = Math.floor(parseFloat(getComputedStyle(this.el).fontSize)) - 1
        let best = low

        while (low <= high) {
          const mid = Math.floor((low + high) / 2)
          this.el.style.fontSize = mid + 'px'
          this.el.style.lineHeight = (mid + 1) + 'px'

          if (this.fits()) {
            best = mid
            low = mid + 1
          } else {
            high = mid - 1
          }
        }

        this.el.style.fontSize = best + 'px'
        this.el.style.lineHeight = (best + 1) + 'px'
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
      if (parent && box.bottom > parent.getBoundingClientRect().bottom + 0.5) {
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
      return natural <= constrained + 0.5
    }
  }
