import {
  ChangeDetectionStrategy, Component, ElementRef, HostListener, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild, inject, signal
} from '@angular/core'
import { AnalyticsService } from '../analytics.service'
import { Ruling } from '../store/app.interfaces'
import { isAddress, rulingSite } from '../ruling-source.pipe'
import { TranslatePipe } from '../translate.pipe'
import { NOTE_WORDS } from './ruling-note-words'

/** How long the note stays once the mouse has left it, so that the mouse can cross to the box. */
export const LEAVE_DELAY = 300
/** The room kept between the box and the edge of the window, and between the box and its mark. */
const EDGE = 8
const GAP = 4

let notes = 0

/**
 * The small mark beside a ruling, in every place the site shows one: the text of a ruling is the
 * site's summary and not the answer itself, and this says so, with the original one press away.
 *
 * A button, and a box that the button shows: on the mouse over it, on the keyboard's focus and on
 * a press. The box holds what the text is, that it was drafted with a language model or edited
 * with one where the repository's records show one of the two (`Ruling.modelDrafted`,
 * `Ruling.modelEdited`), and the source: a link where the source is an address, the document's
 * name where it is one. A place that has more to say about the text
 * (that it is a translation, say) puts a line of its own between the two as content.
 *
 * The box is a `popover`, so the browser draws it over everything else, in the window's own
 * coordinates: the rulings of a bird's page stand in columns inside a page that scrolls and cuts
 * off what reaches out of it sideways, and a box laid out among them would be cut, or broken over
 * two columns. In the document it stays where it is written, after the button, which is what
 * keeps Tab going from the button to the link in the box inside a dialog that holds the focus.
 *
 * Escape closes the box and stops there: the dialog or the page behind would close on the same
 * key. It is heard on the document for as long as the box is open, and not on the note alone,
 * because the box can be open while the focus is somewhere else: under the mouse, or after a
 * press in a browser that does not give a pressed button the focus. With the box closed the key
 * is not touched.
 *
 * A page is used again for the next card, and the note at one place then stands on another
 * ruling. Its box closes, and the focus that the page hands back to its mark opens nothing: only
 * what the visitor does opens a note.
 */
@Component({
  standalone: false,
  selector: 'app-ruling-note',
  templateUrl: './ruling-note.component.html',
  styleUrls: ['./ruling-note.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RulingNoteComponent implements OnChanges, OnDestroy {
  private translate = inject(TranslatePipe)
  private analytics = inject(AnalyticsService)
  private host = inject<ElementRef<HTMLElement>>(ElementRef)

  @Input()
  ruling: Ruling

  /**
   * Whether the link in the box reports "Ruling source", with the ruling's id. Set where the
   * source control beside the note reports it (the list's panel, the rules question page), so
   * that a visit to a source is counted the same from either link, and nowhere else.
   */
  @Input()
  counted = false

  @ViewChild('mark', { static: true })
  private mark: ElementRef<HTMLButtonElement>

  @ViewChild('box', { static: true })
  private box: ElementRef<HTMLElement>

  readonly WORDS = NOTE_WORDS

  readonly id = `ruling-note-${notes++}`
  readonly open = signal(false)

  /** A press keeps the box until the next press; the mouse and the focus only show it. */
  private pinned = false
  private leaving: ReturnType<typeof setTimeout> | null = null
  /** While Escape hands the focus back to the mark. */
  private returning = false
  private frame = 0
  private readonly follow = () => this.placeSoon()
  private readonly pressElsewhere = (event: Event) => {
    if (!this.host.nativeElement.contains(event.target as Node)) this.hide()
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
    const inBox = this.box.nativeElement.contains(document.activeElement)
    this.hide()
    if (!inBox) return
    // The focus was on the link, which is gone with the box: it goes back to the mark, and that
    // is not the keyboard arriving at the mark, which would open the box again.
    this.returning = true
    this.mark.nativeElement.focus({ preventScroll: true })
    this.returning = false
  }
  /**
   * After another ruling took the place of the note's own, until the visitor presses a key or a
   * pointer: a focus that arrives meanwhile is the page giving it back, not the keyboard.
   */
  private replaced = false
  private readonly acted = () => this.settle()

  get address(): boolean {
    return isAddress(this.ruling.source)
  }

  get site(): string {
    return rulingSite(this.ruling.source)
  }

  // Through the pipe's own function and not `| translate`: the pipe is pure, and a card's page can
  // be drawn before its language file is here.
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** Whether such a text is shown in English inside another language: the element that shows it says so. */
  english(text: string): boolean {
    return this.translate.inEnglish(text)
  }

  press() {
    if (this.open() && this.pinned) {
      this.hide()
    } else {
      this.show()
      this.pinned = true
    }
  }

  @HostListener('pointerenter', ['$event'])
  onEnter(event: PointerEvent) {
    // A finger's press reports a pointer too, and is followed by its click: only the mouse hovers.
    if (event.pointerType !== 'mouse') return
    this.stay()
    this.show()
  }

  @HostListener('pointerleave', ['$event'])
  onLeave(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || this.pinned || this.holdsFocus()) return
    this.stay()
    this.leaving = setTimeout(() => this.hide(), LEAVE_DELAY)
  }

  @HostListener('focusin')
  onFocus() {
    if (this.returning || this.replaced) return
    this.stay()
    this.show()
  }

  @HostListener('focusout', ['$event'])
  onBlur(event: FocusEvent) {
    if (!this.host.nativeElement.contains(event.relatedTarget as Node | null)) this.hide()
  }

  sourceFollowed() {
    if (this.counted) {
      this.analytics.sendEvent('Ruling source', { event_category: 'engagement', event_label: this.ruling.id })
    }
  }

  ngOnChanges(changes: SimpleChanges) {
    const change = changes.ruling
    if (!change || change.firstChange) return
    // The same ruling as a new object is the same ruling: a card comes again when its language
    // file arrives.
    const before: Ruling | undefined = change.previousValue
    if (before && this.ruling && before.id === this.ruling.id && before.text === this.ruling.text) return
    this.hide()
    if (this.replaced) return
    this.replaced = true
    document.addEventListener('keydown', this.acted, true)
    document.addEventListener('pointerdown', this.acted, true)
  }

  ngOnDestroy() {
    this.hide()
    this.settle()
  }

  private settle() {
    if (!this.replaced) return
    this.replaced = false
    document.removeEventListener('keydown', this.acted, true)
    document.removeEventListener('pointerdown', this.acted, true)
  }

  private holdsFocus(): boolean {
    return this.host.nativeElement.contains(document.activeElement)
  }

  private stay() {
    if (this.leaving !== null) clearTimeout(this.leaving)
    this.leaving = null
  }

  private show() {
    if (this.open()) return
    this.open.set(true)
    const box = this.box.nativeElement
    // A browser from before 2024 has no popover: there the box is shown by its class alone, laid
    // out in the window's coordinates like the popover (not tried in such a browser).
    if (typeof box.showPopover === 'function') box.showPopover()
    box.classList.add('shown')
    this.place()
    window.addEventListener('scroll', this.follow, { capture: true, passive: true })
    window.addEventListener('resize', this.follow, { passive: true })
    document.addEventListener('pointerdown', this.pressElsewhere, true)
    document.addEventListener('keydown', this.escape, true)
  }

  private hide() {
    this.stay()
    this.pinned = false
    if (!this.open()) return
    this.open.set(false)
    const box = this.box.nativeElement
    box.classList.remove('shown')
    if (typeof box.hidePopover === 'function' && box.matches(':popover-open')) box.hidePopover()
    cancelAnimationFrame(this.frame)
    window.removeEventListener('scroll', this.follow, { capture: true })
    window.removeEventListener('resize', this.follow)
    document.removeEventListener('pointerdown', this.pressElsewhere, true)
    document.removeEventListener('keydown', this.escape, true)
  }

  private placeSoon() {
    cancelAnimationFrame(this.frame)
    this.frame = requestAnimationFrame(() => this.place())
  }

  /** Under the mark, or over it where the window has no room below, and never out of the window. */
  private place() {
    const box = this.box.nativeElement
    const mark = this.mark.nativeElement.querySelector('mat-icon').getBoundingClientRect()
    const wide = document.documentElement.clientWidth
    const tall = window.innerHeight
    const width = box.offsetWidth
    const height = box.offsetHeight
    const left = Math.max(EDGE, Math.min(mark.left + mark.width / 2 - width / 2, wide - width - EDGE))
    const below = mark.bottom + GAP
    const above = mark.top - GAP - height
    const top = below + height > tall - EDGE && above >= EDGE ? above : below
    box.style.left = `${Math.round(left)}px`
    box.style.top = `${Math.round(top)}px`
  }
}
