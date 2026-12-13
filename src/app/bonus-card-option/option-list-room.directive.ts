import { AfterContentInit, DestroyRef, Directive, ElementRef, Input, NgZone, OnDestroy, inject } from '@angular/core'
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
 * `above` it, each up to what the list must not lie on. Where the room under the field is as much
 * as Material's own list is tall, the list has that room; with less, it has the larger of the two.
 *
 * Material puts a list above its field only where the list does not fit under it, and to Material
 * the room under a field goes down to the window's foot (`toFoot`), whatever stands there. So
 * the list has the room above the field only where what it would show at that height does not fit
 * under the field by that rule: the room above, or all the list `holds` where that is less, as
 * it is once a typed text has left a row or two. Where it would fit there, Material puts the list
 * under the field, and the list has the room under the field: no more than that room, so that it
 * ends above what stays under the field, and the least a list keeps only where the room above
 * the field is less than the least as well.
 */
export function listRoom(under: number, above: number, toFoot = under, holds = Infinity): number {
  const tall = (room: number) => Math.round(Math.max(LIST_LEAST, Math.min(LIST_TALLEST, room)))
  if (under >= LIST_UNDER_FROM || above <= under) return tall(under)
  if (Math.min(tall(above), holds) > toFoot) return tall(above)
  return above < LIST_LEAST ? tall(under) : Math.max(0, Math.round(Math.min(LIST_TALLEST, under)))
}

/**
 * How far a list that shows what lies between `top` and `bottom` has to be scrolled, in whole px,
 * for a row that lies from `rowTop` to `rowBottom` to be whole in it: up (a negative number) where
 * the row begins above the list, down where it ends under it, and nothing where the row is whole.
 * A row that is taller than the list is brought to the list's top, and so is one that the list has
 * less than a pixel to spare for: a list scrolls by whole pixels, and such a row has no place in
 * which it is whole.
 */
export function rowLacks(top: number, bottom: number, rowTop: number, rowBottom: number): number {
  // A hundredth of a pixel is no part of a row that anybody is shown.
  const near = 0.01
  if (rowBottom - rowTop > bottom - top - 1) return Math.abs(rowTop - top) > near ? Math.round(rowTop - top) : 0
  if (rowTop < top - near) return -Math.ceil(top - rowTop - near)
  if (rowBottom > bottom + near) return Math.ceil(rowBottom - bottom - near)
  return 0
}

/**
 * The open list of a field is as tall as the window has room beside the field.
 *
 * Material's list has one height, 256px, wherever its field stands. A row of the bonus cards' list
 * is as tall as its card, so more room shows more than one row. But a taller list lies on more of
 * the page: one that opens upward grows upward, over whatever stands above the field, and one that
 * opens under the field reaches down to whatever stays at the window's foot. So the list is given
 * its height when it opens, and again when the window or what the field stands in is scrolled or
 * resized, and when its rows change: the room under the field, or the room above it, each up to
 * the nearest thing that `appListRoom` names (a selector: what stays in sight above the field and
 * under it, and what the list does not lie on).
 *
 * Its rows change at a typed letter, and so does the room. The first letter brings the field's
 * cross, on a line of its own, so the field ends lower, and Material places the list again under
 * the field's new foot: with the height it had, the list reached that much further down, across
 * what stays under the field. And a text that leaves one row leaves a list that fits where the
 * whole list did not. Material places the list again a task after its rows have changed, so the
 * list has its room once the page is drawn with the new rows and before that task.
 *
 * Where the list goes, under the field or above it, stays Material's to decide: under where it
 * fits there, else above. The height is chosen so that it fits where it goes.
 *
 * And the row the keyboard is on is whole in that room. Material scrolls the list to the row an
 * arrow key comes to by the row's place and height in whole pixels, and a row that is as tall as
 * its text is seldom a whole number of pixels tall: the row then ended up to a pixel outside the
 * list, with the edge of its ring. After Material's scroll the list is moved by what the row
 * lacks. A row that is taller than the list is shown from its top, where its name is.
 */
@Directive({
  standalone: false,
  selector: 'mat-autocomplete[appListRoom]',
})
export class OptionListRoomDirective implements AfterContentInit, OnDestroy {
  /** What stays in sight above the field and under it and the open list does not lie on, as a selector. */
  @Input('appListRoom') clearOf = ''

  private readonly list = inject(MatAutocomplete)
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef)
  private readonly zone = inject(NgZone)
  private readonly destroyed = inject(DestroyRef)
  private listening = false

  constructor() {
    this.list.opened.pipe(takeUntilDestroyed()).subscribe(() => {
      this.fit()
      this.listen(true)
    })
    this.list.closed.pipe(takeUntilDestroyed()).subscribe(() => this.listen(false))
    // Material tells of the row before it scrolls to it, in one handler of the key: so once that handler is done.
    this.list.optionActivated.pipe(takeUntilDestroyed()).subscribe(({ option }) => {
      if (option) this.zone.runOutsideAngular(() => queueMicrotask(() => this.whole(option.id)))
    })
  }

  ngAfterContentInit() {
    // The rows are told of while the page is being drawn: so once it is drawn. The list is in the
    // page then or it is not: one that a text has emptied is not open and is still there, hidden,
    // and is placed again when a text brings rows back.
    this.list.options?.changes.pipe(takeUntilDestroyed(this.destroyed)).subscribe(() => {
      this.zone.runOutsideAngular(() => queueMicrotask(() => this.fit()))
    })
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

  /** Moves the open list by what the row with that id lacks to be whole in it. */
  private whole(id: string) {
    const panel = this.panel()
    const row = document.getElementById(id)
    if (!panel || !row || !panel.contains(row)) return
    const [list, box] = [panel.getBoundingClientRect(), row.getBoundingClientRect()]
    const by = rowLacks(list.top, list.bottom, box.top, box.bottom)
    if (by) panel.scrollTop += by
  }

  /** Gives the open list the height the window has room for. */
  private fit() {
    const panel = this.panel()
    const field = this.host.nativeElement.closest('mat-form-field')?.querySelector('.mat-mdc-text-field-wrapper')
    if (!panel || !field) return
    const box = field.getBoundingClientRect()
    // What the list must not lie on: above the field the lowest foot of what is named, and the window's
    // top; under the field the highest top of what is named, and the window's foot.
    let ceiling = 0
    let floor = window.innerHeight
    for (const thing of Array.from(this.clearOf ? document.querySelectorAll(this.clearOf) : [])) {
      const { top, bottom, height } = thing.getBoundingClientRect()
      if (!height) continue
      if (bottom <= box.top) ceiling = Math.max(ceiling, bottom)
      else if (top >= box.bottom) floor = Math.min(floor, top)
    }
    // All the list holds, less what a whole number of pixels can hide of it.
    const holds = panel.scrollHeight - 1
    const height = `${listRoom(floor - box.bottom - LIST_GAP, box.top - ceiling - LIST_GAP, window.innerHeight - box.bottom, holds)}px`
    if (panel.style.maxHeight !== height) panel.style.maxHeight = height
  }
}
