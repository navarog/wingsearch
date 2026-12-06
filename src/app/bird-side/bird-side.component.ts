import {
  AfterViewChecked, Component, ElementRef, HostListener, Input, OnChanges, OnDestroy, ViewChild, inject, signal,
} from '@angular/core'
import { TranslatePipe } from '../translate.pipe'
import { BirdSide, Statement } from './bird-side.service'

/** How near the screen a picture's place has to come before the picture is asked for. */
const NEAR = '300px'

/** The keys that scroll a box, and how far each goes: a share of its height, or to an end. */
const SCROLL_KEYS: Record<string, number> = { ArrowDown: 0.15, ArrowUp: -0.15, PageDown: 0.9, PageUp: -0.9, End: Infinity, Home: -Infinity }

/**
 * The bird side of a card's page: what old books say about the bird itself, after what the card says.
 * It draws `side` (see `BirdSideService`) and nothing of its own: every sentence, number and picture
 * line is in that file with its record, and the words of the frame are labels that go through
 * `words()`. The small "i" after a statement opens the passage it rests on.
 */
@Component({
  standalone: false,
  selector: 'app-bird-side',
  templateUrl: './bird-side.component.html',
  styleUrls: [
    './bird-side.component.scss', './bird-side.parts.scss', './bird-side.ruler.scss', './bird-side.narrow.scss',
    './bird-side.print.scss',
  ],
})
export class BirdSideComponent implements OnChanges, AfterViewChecked, OnDestroy {
  private translate = inject(TranslatePipe)
  private host = inject<ElementRef<HTMLElement>>(ElementRef)

  @Input() side: BirdSide
  /** The bird's name as its card has it, in the language of the site: it names the bird's bar on the ruler. */
  @Input() name: string

  @ViewChild('box') box: ElementRef<HTMLDialogElement>
  @ViewChild('body') body: ElementRef<HTMLElement>

  /** The statement whose box is open. */
  readonly opened = signal<Statement | null>(null)
  private opener: HTMLElement | null = null
  // Whether the press and the release that a click is made of were beside the box.
  private pressedBeside = false
  private releasedBeside = false

  /**
   * The pictures whose place has come near the screen. A picture is asked for then and not before: the
   * bird side stands after everything the card says, and a visitor who does not scroll that far does
   * not download it. (The browser's own `loading="lazy"` asks for a picture some screens ahead.)
   */
  readonly seen = signal<ReadonlySet<string>>(new Set())
  private watcher: IntersectionObserver | null = null
  private watched: BirdSide | null = null

  // The page is used again for the next bird; a box that was open belongs to the bird before, and so
  // does its text, which the next bird's file has no passages for.
  ngOnChanges(): void {
    this.opened.set(null)
    this.opener = null
    if (this.box?.nativeElement.open)
      this.box.nativeElement.close()
  }

  // Once a bird's side is drawn, the places of its pictures are watched.
  ngAfterViewChecked(): void {
    if (this.watched === this.side)
      return
    this.watched = this.side
    this.watcher?.disconnect()
    this.seen.set(new Set())
    const places = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('[data-place]'))
    if (typeof IntersectionObserver === 'undefined') {
      this.seen.set(new Set(places.map(place => place.dataset.place)))
      return
    }
    // The page scrolls, not the window: near is measured from the page's own edge.
    this.watcher = new IntersectionObserver(entries => {
      const near = entries.filter(entry => entry.isIntersecting)
      if (!near.length)
        return
      near.forEach(entry => this.watcher.unobserve(entry.target))
      this.seen.update(seen => new Set([...seen, ...near.map(entry => (entry.target as HTMLElement).dataset.place)]))
    }, { root: this.host.nativeElement.closest('.card-page'), rootMargin: `${NEAR} 0px` })
    places.forEach(place => this.watcher.observe(place))
  }

  // On paper nothing is scrolled to: every picture is asked for when the page is about to be printed.
  @HostListener('window:beforeprint')
  onPrint(): void {
    this.watcher?.disconnect()
    const places = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('[data-place]'))
    this.seen.set(new Set(places.map(place => place.dataset.place)))
  }

  ngOnDestroy(): void {
    this.watcher?.disconnect()
  }

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure and would not run again
  // when the language file arrives, which on a card's own address is after the page is drawn.
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** The name of a statement's "i" and of its box: each has its own, the first words of the statement. */
  nameOf(statement: Statement): string {
    return `${this.words(this.side.box.from.label)}: ${statement.info.of}`
  }

  // The box is the browser's own dialog, opened over everything: the rest of the page cannot be
  // reached while it is open, it takes the focus (its first control is "Close"), and closing it
  // gives the focus back. It is named before it opens, so that a screen reader says the name.
  open(statement: Statement, event: Event) {
    const box = this.box.nativeElement
    this.opener = event.currentTarget as HTMLElement
    this.opened.set(statement)
    box.setAttribute('aria-label', this.nameOf(statement))
    if (!box.open)
      box.showModal()
  }

  close() {
    this.box.nativeElement.close()
  }

  // The browser tells of a closing a moment after it happened. A box that was opened again in between
  // is open, and keeps its text.
  onClosed() {
    if (this.box.nativeElement.open)
      return
    this.opened.set(null)
    this.opener?.focus()
    this.opener = null
  }

  // Escape closes the box, which the browser sees to. The key must not reach the page's own dialog
  // as well, which listens for it on the document and would close the whole page.
  onBoxKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      return
    }
    // "Close" stands above what scrolls, and a browser sends the keys that scroll to what has the
    // focus: from there they are handed on to the text.
    const text = this.body?.nativeElement
    const share = SCROLL_KEYS[event.key]
    if (!text || share === undefined || text.contains(event.target as Node) || event.ctrlKey || event.altKey || event.metaKey)
      return
    event.preventDefault()
    text.scrollTo({ top: Number.isFinite(share) ? text.scrollTop + share * text.clientHeight : share > 0 ? text.scrollHeight : 0 })
  }

  // A press beside the box closes it: the dialog itself is what a press on its backdrop lands on.
  // The button has to go down there and come up there as well. A browser reports a click on the
  // nearest element that holds both ends of a drag, so a selection dragged out of the box's text and
  // let go beside the box is a click on the dialog too, and so is one begun beside it and let go on
  // the text. The page of a card keeps its own background from the same thing in the same way.
  onBoxPress(event: MouseEvent) {
    this.pressedBeside = event.target === this.box.nativeElement
    this.releasedBeside = false
  }

  onBoxRelease(event: MouseEvent) {
    this.releasedBeside = event.target === this.box.nativeElement
  }

  // The click ends here, so that the page behind does not take it for a click on its own background.
  onBoxClick(event: MouseEvent) {
    event.stopPropagation()
    if (this.pressedBeside && this.releasedBeside && event.target === this.box.nativeElement)
      this.close()
    this.pressedBeside = this.releasedBeside = false
  }
}
