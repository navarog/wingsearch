import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild, inject, signal } from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { TranslatePipe } from '../translate.pipe'
import { openPlateCredits } from '../plates/plate-credits-dialog.component'
import { GROUND_TEXT, GroundFact, SCAN_VIA, creditLine, groundDetail, scanWords, shownGroundFacts } from '../plates/plates.service'
import { DEFAULT_LANGUAGE } from '../store/languages'
import { Plate } from './page-plates.service'

/**
 * A card's plate on the card's page: the picture with its credit under it. The credit is the
 * artist, the work and the year, who the scan comes from where its page says, the source's name
 * as the link to the scan's page, and the ground on which the plate is in the public domain, with
 * the facts that ground has beside it for this plate.
 *
 * The picture is put in when its place comes into view and not before: on a phone it is at the
 * end of the page. While a page has a plate only for a visitor who chose the plates, the card
 * above it is painted with the same file, so this saves no download; it would on a page that
 * showed a plate to a visitor whose cards show silhouettes. The place has the picture's shape from
 * the start, so nothing moves when it arrives; it is held while the file of credits is still on
 * its way too, and no picture is put in until the credit is here.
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

  private watcher: IntersectionObserver | null = null

  get credit(): string {
    return creditLine(this.plate.credit)
  }

  /** The words before and after the source's name in the line that names who the scan comes from. */
  get scan(): [string, string] {
    return scanWords(this.plate.credit, this.words(SCAN_VIA))
  }

  /**
   * "Scan: Biodiversity Heritage Library, via ": the line up to the source's name, as one run of
   * text. Two texts side by side are measured each by itself and can come out wider than one.
   */
  get scanLead(): string {
    return this.words('Scan') + ': ' + this.scan[0]
  }

  /** Whether that line's words are English although the site is shown in another language. */
  get scanInEnglish(): boolean {
    return this.translate.inEnglish('Scan') && this.translate.inEnglish(SCAN_VIA)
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

  /**
   * What the ground has beside it: what the record of the book says of rights, the year an artist
   * died. None for most plates. Each with whether it is said in English inside another language.
   */
  get facts(): GroundFact[] {
    return shownGroundFacts(this.plate.credit, text => this.words(text), this.translate.language() !== DEFAULT_LANGUAGE)
  }

  // The lookup's answer as a plain string, for the two lines that are put together here. It is read
  // again when the language file arrives, which on a card's own address is after the page is drawn.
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
