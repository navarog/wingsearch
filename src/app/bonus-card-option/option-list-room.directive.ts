import { Directive, ElementRef, Input, NgZone, OnDestroy, inject } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { MatAutocomplete } from '@angular/material/autocomplete'

/** The tallest the open list is, in px. */
export const LIST_TALLEST = 440
/** Material's own height of an open list: with this much room under the field, the list opens under it. */
export const LIST_UNDER_FROM = 256
/** The least the list keeps, where the window has less room than that on either side of the field. */
export const LIST_LEAST = 160
/** What the list leaves free between itself and what it must not lie on. */
export const LIST_GAP = 8

/**
 * How tall the open list of a field may be, in px, by the room the window has `under` the field and
 * `above` it, up to what the list must not lie on. Where the room under the field is as much as
 * Material's own list is tall, the list has that room; with less, it has the larger of the two.
 */
export function listRoom(under: number, above: number): number {
  const room = under >= LIST_UNDER_FROM ? under : Math.max(under, above)
  return Math.round(Math.max(LIST_LEAST, Math.min(LIST_TALLEST, room)))
}

/**
 * The open list of a field is as tall as the window has room beside the field.
 *
 * Material's list has one height, 256px, wherever its field stands. A row of the bonus cards' list
 * is as tall as its card, so more room shows more than one row. But a list that opens upward grows
 * upward: over whatever stands above the field. So the list is given its height when it opens, and
 * again when the window or what the field stands in is scrolled or resized: the room under the
 * field, or the room above it up to the lowest thing that `appListRoom` names (a selector: what
 * stays in sight above the field, and what the list does not lie on).
 *
 * Where the list goes, under the field or above it, stays Material's to decide: under where it
 * fits there, else above. The height is chosen so that it fits where it goes.
 */
@Directive({
  standalone: false,
  selector: 'mat-autocomplete[appListRoom]',
})
export class OptionListRoomDirective implements OnDestroy {
  /** What stands above the field and the open list does not lie on, as a selector. */
  @Input('appListRoom') clearOf = ''

  private readonly list = inject(MatAutocomplete)
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef)
  private readonly zone = inject(NgZone)
  private listening = false

  constructor() {
    this.list.opened.pipe(takeUntilDestroyed()).subscribe(() => {
      this.fit()
      this.listen(true)
    })
    this.list.closed.pipe(takeUntilDestroyed()).subscribe(() => this.listen(false))
  }

  ngOnDestroy() {
    this.listen(false)
  }

  /** While the list is open, a scroll or a resize of anything but the list itself gives it its room again. */
  private listen(on: boolean) {
    if (on === this.listening) return
    this.listening = on
    this.zone.runOutsideAngular(() => {
      if (on) {
        window.addEventListener('scroll', this.moved, { capture: true, passive: true })
        window.addEventListener('resize', this.moved, { passive: true })
      } else {
        window.removeEventListener('scroll', this.moved, { capture: true })
        window.removeEventListener('resize', this.moved)
      }
    })
  }

  private readonly moved = (event: Event) => {
    const panel = this.panel()
    if (panel && event.target instanceof Node && panel.contains(event.target)) return
    this.fit()
  }

  private panel(): HTMLElement | null {
    return document.getElementById(this.list.id)
  }

  /** Gives the open list the height the window has room for. */
  private fit() {
    const panel = this.panel()
    const field = this.host.nativeElement.closest('mat-form-field')?.querySelector('.mat-mdc-text-field-wrapper')
    if (!panel || !field) return
    const box = field.getBoundingClientRect()
    // What the list must not lie on: the lowest foot above the field of what is named, and the window's top.
    let ceiling = 0
    for (const above of Array.from(this.clearOf ? document.querySelectorAll(this.clearOf) : [])) {
      const { bottom, height } = above.getBoundingClientRect()
      if (height && bottom <= box.top) ceiling = Math.max(ceiling, bottom)
    }
    const height = `${listRoom(window.innerHeight - box.bottom - LIST_GAP, box.top - ceiling - LIST_GAP)}px`
    if (panel.style.maxHeight !== height) panel.style.maxHeight = height
  }
}
