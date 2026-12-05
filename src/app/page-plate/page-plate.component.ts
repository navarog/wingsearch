import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild, inject, signal } from '@angular/core'
import { TranslatePipe } from '../translate.pipe'
import { GROUND_TEXT, Plate, creditLine, groundDetail } from './page-plates.service'

/**
 * A card's plate on the card's page: the picture with its credit under it. The picture is asked for
 * when its place comes into view and not before: on a phone it is at the end of the page, and a
 * visitor who does not scroll that far does not download it. The place has the picture's shape from
 * the start, so nothing moves when it arrives.
 */
@Component({
  standalone: false,
  selector: 'app-page-plate',
  templateUrl: './page-plate.component.html',
  styleUrls: ['./page-plate.component.scss']
})
export class PagePlateComponent implements OnChanges, AfterViewInit, OnDestroy {
  private translate = inject(TranslatePipe)

  @Input()
  plate: Plate

  /** The card's name, for the picture's text alternative. */
  @Input()
  name: string

  @ViewChild('frame')
  frame: ElementRef<HTMLElement>

  /** The picture's address once its place has been seen; until then no picture is asked for. */
  readonly picture = signal<string | null>(null)

  private watcher: IntersectionObserver | null = null

  get credit(): string {
    return creditLine(this.plate.credit)
  }

  /** Why the plate may be shown, in the reader's language; nothing for a ground the page has no words for. */
  get ground(): string {
    const text = GROUND_TEXT[this.plate.credit.ground]
    return text ? this.words(text) + groundDetail(this.plate.credit) : ''
  }

  /** Whether the ground is said in English although the site is shown in another language. */
  get groundInEnglish(): boolean {
    const text = GROUND_TEXT[this.plate.credit.ground]
    return !!text && this.translate.inEnglish(text)
  }

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, and on a card's own
  // address the page is drawn before the language file has arrived.
  words(text: string): string {
    return this.translate.transform(text)
  }

  ngOnChanges(): void {
    // Another card's plate: its picture waits to be seen like the first one did.
    this.picture.set(null)
    this.watch()
  }

  ngAfterViewInit(): void {
    this.watch()
  }

  ngOnDestroy(): void {
    this.watcher?.disconnect()
  }

  private watch() {
    this.watcher?.disconnect()
    if (!this.frame)
      return
    this.watcher = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting))
        return
      this.watcher.disconnect()
      this.picture.set(this.plate.picture)
    })
    this.watcher.observe(this.frame.nativeElement)
  }
}
