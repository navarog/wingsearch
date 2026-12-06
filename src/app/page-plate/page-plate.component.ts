import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild, inject, signal } from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { TranslatePipe } from '../translate.pipe'
import { openPlateCredits } from '../plates/plate-credits-dialog.component'
import {
  GROUND_TEXT, LICENCE_LINE, SAME_LICENCE, SCAN_VIA, UPSCALED, creditLine, groundDetail, groundFacts, licenceName, licenceWords, scanWords,
} from '../plates/plates.service'
import { Plate } from './page-plates.service'
import { DENSE_SCREEN, STEPS, placing, placingBox } from './plate-frame'

/**
 * A card's plate on the card's page: the picture with its credit under it. The credit is the
 * artist, the work and the year, who the scan comes from where its page says, the source's name
 * as the link to the scan's page, the licence of the scan where its page states one that asks for
 * credit, and the ground on which the plate is in the public domain, with the facts that ground
 * has beside it for this plate.
 *
 * The picture is put in when its place comes into view and not before: on a phone it is at the
 * end of the page. While a page has a plate only for a visitor who chose the plates, the card
 * above it is painted with the same file, so this saves no download; it would on a page that
 * showed a plate to a visitor whose cards show silhouettes. The place has its shape from the
 * start, so nothing moves when the picture arrives; it is held while the file of credits is still
 * on its way too, and no picture is put in until the credit is here.
 *
 * The shape is the shape of what the plate shows (`plate-frame.ts`): a plate's picture is the
 * card's picture box with the bird in a part of it, and drawn whole the bird stood small in a tall
 * white frame. The frame's height comes with the plate from the first moment; where the bird is
 * in the picture comes with the credit, and the picture is then laid so that the bird fills the frame.
 *
 * The file is the card's, which has at most 355 by 340 pixels for the bird, and the page draws the
 * bird larger than that: soft on a screen that has two or three device pixels to a CSS pixel. So a
 * plate can have a larger picture (`plate.larger`), which holds the bird's box alone with more of
 * the scan's pixels, and such a screen (`DENSE_SCREEN`) is given that one and not the card's. It is
 * a `<source>` of the `<picture>` with that media condition, and the stylesheet lays it by the same
 * condition: the two files lie in different places of the frame, the bird in the same place. A
 * screen with one device pixel to a CSS pixel asks for the card's file and nothing else, as before.
 *
 * A larger picture that does not arrive (a visit without a connection has the card's picture, which
 * the card above is painted with, and may never have asked for the larger one) is given up: the
 * plate is then drawn from the card's picture, as on every other screen.
 */
@Component({
  standalone: false,
  selector: 'app-page-plate',
  templateUrl: './page-plate.component.html',
  styleUrls: ['./page-plate.component.scss']
})
export class PagePlateComponent implements OnChanges, AfterViewInit, OnDestroy {
  private translate = inject(TranslatePipe)
  private dialog = inject(MatDialog)

  @Input()
  plate: Plate

  /** The card's name, for the picture's text alternative. */
  @Input()
  name: string

  /** A bird card prints a beak direction that the plate may not share; a hummingbird card prints none. */
  @Input()
  beakNote = false

  @ViewChild('frame')
  frame: ElementRef<HTMLElement>

  /** The picture's address once its place has been seen; until then the page has no `<img>` for it. */
  readonly picture = signal<string | null>(null)

  /** The screens that are given the larger picture, as the `<source>` says it. */
  readonly dense = DENSE_SCREEN

  /** Whether this plate's larger picture was asked for and did not arrive. */
  private readonly lost = signal(false)

  private watcher: IntersectionObserver | null = null

  get credit(): string {
    return creditLine(this.plate.credit)
  }

  /** The larger picture's address: nothing for a plate without one, and for one whose larger picture did not arrive. */
  get larger(): string | null {
    return this.plate.larger && !this.lost() ? this.plate.larger : null
  }

  /** The frame's shape, as wide to tall. Nothing where the pack has none for it: the stylesheet's is the whole picture's. */
  get shape(): string | null {
    return this.plate.frame ? `${STEPS} / ${this.plate.frame.height}` : null
  }

  /** Where the picture lies in the frame, in percent of the frame. Nothing for a picture that is drawn whole. */
  get placed(): Record<string, string> | null {
    const frame = this.plate.frame
    if (!frame?.box)
      return null
    const { left, top, width, height } = placing(frame.box, frame.height)
    return { position: 'absolute', left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, ...this.placedLarger }
  }

  /**
   * Where the larger picture lies in the frame: the place of the bird's box, which is all it
   * holds. Handed to the stylesheet as custom properties, which it uses on a screen that is given
   * that picture. Nothing for a plate without one.
   */
  private get placedLarger(): Record<string, string> {
    const frame = this.plate.frame
    if (!this.larger || !frame?.box)
      return {}
    const { left, top, width, height } = placingBox(frame.box, frame.height)
    return { '--box-left': `${left}%`, '--box-top': `${top}%`, '--box-width': `${width}%`, '--box-height': `${height}%` }
  }

  /** The larger picture's shape for its `<source>`: the box, in pixels of the card's picture. Nothing for a plate without one. */
  get boxSize(): { width: number, height: number } | null {
    const box = this.plate.frame?.box
    return this.larger && box ? { width: box[2], height: box[3] } : null
  }

  /**
   * What the credit says of a larger picture that an upscaler enlarged, in the reader's language;
   * nothing for every other plate. The stylesheet shows it where that picture is the one drawn.
   */
  get upscaled(): string {
    return this.larger && this.plate.credit?.large === 'upscaled' ? this.words(UPSCALED) : ''
  }

  /**
   * A picture that did not arrive. Where it was the larger one (the browser says which file it took),
   * the `<source>` is taken out and the browser draws the `<img>`'s own picture, the card's.
   */
  onLost(picture: HTMLImageElement): void {
    if (this.larger && picture.currentSrc === new URL(this.larger, picture.baseURI).href)
      this.lost.set(true)
  }

  /** The words before and after the source's name in the line that names who the scan comes from. */
  get scan(): [string, string] {
    return scanWords(this.plate.credit, this.words(SCAN_VIA))
  }

  /** "CC BY 2.0", the words of the link to the text of the licence the scan is under. */
  get licenceName(): string {
    return licenceName(this.plate.credit.licence)
  }

  /** The words before and after that link: whom the licence asks to be named, and that the plate was cut. */
  get licenceWords(): [string, string] {
    return licenceWords(this.plate.credit.licence, this.words(LICENCE_LINE), this.words(SAME_LICENCE))
  }

  /** Why the plate may be shown, in the reader's language; nothing for a plate that rests on its licence alone. */
  get ground(): string {
    const text = GROUND_TEXT[this.plate.credit.ground]
    return text ? this.words(text) + groundDetail(this.plate.credit) : ''
  }

  /** What the ground has beside it: what the record of the book says of rights, the year an artist died. None for most plates. */
  get facts(): string[] {
    return groundFacts(this.plate.credit, text => this.words(text))
  }

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, and on a card's own
  // address the page is drawn before the language file has arrived.
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** The list of every plate's credit. */
  openCredits(): void {
    openPlateCredits(this.dialog)
  }

  ngOnChanges(): void {
    // Another card's plate, or this one's credit: the picture waits to be seen like the first one did.
    this.picture.set(null)
    this.lost.set(false)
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
    // No picture without its credit.
    if (!this.frame || !this.plate?.credit)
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
