import { AfterViewChecked, Component, DestroyRef, ElementRef, EventEmitter, Input, NgZone, OnInit, Output, inject } from '@angular/core'
import { Said } from '../../store/typed-range'
import { TranslatePipe } from '../../translate.pipe'
import { enterOnce } from '../three-states'
import { SetFilter, saidInEnglish, sayIt } from '../what-is-set'

/**
 * How far from an end of the rail a chip that takes the keyboard is brought: past the fade, with
 * its ring (the stylesheet has the same).
 */
const CLEAR_OF_THE_FADE = 30

/**
 * What the filters have set, in the row with the count of cards: a chip for each filter, which a
 * press takes off. Or, with `line`, the same as words at the head of a group of the filters: what
 * is set there, or "any".
 *
 * The chips are a group named "What is set". They are not the chips of a search that was read as
 * a sentence (understood.component), which stand elsewhere under another name.
 *
 * The chips stand in one line, whatever their number: a rail, which is this element while it
 * holds a chip. Where they are wider than the rail it moves sideways: under a finger, by the wheel
 * while more stands that way, and for a chip that takes the keyboard, which is brought into view
 * whole. An end of the rail fades exactly while more stands beyond it (`more-before`,
 * `more-after`). No scroll bar is drawn, and nothing of it is a control or has a name.
 */
@Component({
  standalone: false,
  selector: 'app-filter-chips',
  templateUrl: './filter-chips.component.html',
  styleUrls: ['./filter-chips.component.scss'],
  host: { '[class.rail]': '!line && set.length > 0' },
})
export class FilterChipsComponent implements OnInit, AfterViewChecked {
  private translate = inject(TranslatePipe)
  private host: ElementRef<HTMLElement> = inject(ElementRef)
  private zone = inject(NgZone)
  private destroyed = inject(DestroyRef)

  @Input({ required: true }) set: SetFilter[] = []
  /** As a line of words at the head of a group, and no chips. */
  @Input() line = false
  /** A chip was pressed: the filter, its place among the chips, and whether a finger pressed it. */
  @Output() removed = new EventEmitter<{ filter: SetFilter, index: number, touch: boolean }>()

  private touched = false
  /** Tells when the rail or the line of chips in it is another width: an end may have more beyond it then, or no more. */
  private widths?: ResizeObserver
  private watched: Element | null = null

  ngOnInit() {
    if (this.line) {
      return
    }
    // Outside Angular's zone: the rail draws nothing of the form's, and a wheel is no change of it.
    const rail = this.host.nativeElement
    const edges = () => this.edges()
    const wheel = (event: WheelEvent) => this.onWheel(event)
    const shown = (event: FocusEvent) => this.reveal(event.target as HTMLElement)
    this.zone.runOutsideAngular(() => {
      rail.addEventListener('scroll', edges, { passive: true })
      rail.addEventListener('wheel', wheel, { passive: false })
      rail.addEventListener('focusin', shown)
      if (typeof ResizeObserver !== 'undefined') {
        this.widths = new ResizeObserver(edges)
        this.widths.observe(rail)
      }
    })
    this.destroyed.onDestroy(() => {
      rail.removeEventListener('scroll', edges)
      rail.removeEventListener('wheel', wheel)
      rail.removeEventListener('focusin', shown)
      this.widths?.disconnect()
    })
  }

  ngAfterViewChecked() {
    if (this.line) {
      return
    }
    // The line of chips is made anew when the first filter is set: its width is watched as the rail's is.
    const chips = this.host.nativeElement.querySelector('.set')
    if (chips !== this.watched) {
      if (this.watched) this.widths?.unobserve(this.watched)
      if (chips) this.widths?.observe(chips)
      this.watched = chips
    }
    this.edges()
  }

  /** Says on the rail at which of its ends more chips stand than it shows. */
  private edges() {
    const rail = this.host.nativeElement
    const beyond = rail.scrollWidth - rail.clientWidth
    rail.classList.toggle('more-before', rail.scrollLeft > 1)
    rail.classList.toggle('more-after', beyond - rail.scrollLeft > 1)
  }

  /**
   * The wheel over the rail moves the rail while more chips stand that way, and is the page's once
   * the rail is at its end. A wheel that goes sideways moves the rail by the browser's own doing.
   */
  private onWheel(event: WheelEvent) {
    if (event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      return
    }
    const rail = this.host.nativeElement
    const by = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * rail.clientWidth : event.deltaY
    const to = Math.max(0, Math.min(rail.scrollWidth - rail.clientWidth, rail.scrollLeft + by))
    if (Math.abs(to - rail.scrollLeft) < 1) {
      return
    }
    rail.scrollLeft = to
    event.preventDefault()
  }

  /** A chip that takes the keyboard is whole in view, clear of a faded end, also when the page is told not to scroll for it. */
  private reveal(chip: HTMLElement) {
    const rail = this.host.nativeElement
    if (!chip?.classList?.contains('tag')) {
      return
    }
    const [room, at] = [rail.getBoundingClientRect(), chip.getBoundingClientRect()]
    if (at.left < room.left + CLEAR_OF_THE_FADE) {
      rail.scrollLeft -= room.left + CLEAR_OF_THE_FADE - at.left
    } else if (at.right > room.right - CLEAR_OF_THE_FADE) {
      rail.scrollLeft += at.right - (room.right - CLEAR_OF_THE_FADE)
    }
  }

  /** A finger's press says so before its click does. */
  onPointerDown(event: PointerEvent) {
    this.touched = event.pointerType === 'touch'
  }

  remove(filter: SetFilter, index: number) {
    this.removed.emit({ filter, index, touch: this.touched })
    this.touched = false
  }

  say(said: Said): string {
    return sayIt(said, this.translate)
  }

  english(said: Said): boolean {
    return saidInEnglish(said, this.translate)
  }

  /** A chip's name for a screen reader: what it says, and what a press does. */
  name(filter: SetFilter): string {
    const not = filter.out ? `${this.translate.transform('not')} ` : ''
    return `${not}${this.say(filter.said)}. ${this.translate.transform('Remove')}.`
  }

  text(text: string): string {
    return this.translate.transform(text)
  }

  once(event: Event) {
    enterOnce(event)
  }
}
