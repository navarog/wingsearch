import { AfterViewInit, Component, ElementRef, HostListener, Input, OnChanges, OnDestroy, ViewChild, inject, signal } from '@angular/core'
import { MatDialog } from '@angular/material/dialog'
import { TranslatePipe } from '../translate.pipe'
import { openPlateCredits } from '../plates/plate-credits-dialog.component'
import {
  GROUND_TEXT, GroundFact, LicenceWords, SCAN_VIA, UPSCALED, creditLine, editedInEnglish, editedLine, groundDetail, groundFill,
  licenceInEnglish, licenceName, licenceWords, scanWords, sceneInEnglish, sceneWords, shownGroundFacts,
} from '../plates/plates.service'
import { DEFAULT_LANGUAGE } from '../store/languages'
import { Plate } from './page-plates.service'
import { STEPS, placing, placingBox } from './plate-frame'
import { PLATE_SCREEN } from './plate-screen'

/**
 * A card's plate on the card's page: the picture with its credit under it. The credit is the
 * artist, the work and the year, that the plate's painted scene was left out where it was, who the
 * scan comes from where its page says, the source's name as the link to the scan's page, the
 * licence of the scan or of the picture where its page states one that asks for credit (with whom
 * it asks to be named, the title, what this site changed, and for a ShareAlike licence the licence
 * this site's picture is offered under), what this site did to a picture without a licence after
 * the cut where it did anything, and the ground on which the plate is in the public domain, with
 * the facts that ground has beside it for this plate.
 *
 * The picture is put in when its place comes into view and not before: on a phone it is at the
 * end of the page. Every visitor is shown the plate, whatever they chose for the cards, and for
 * most of them the card above it is painted with another file (a silhouette, a fan drawing), so
 * the plate's picture is a download of its own: one that a visitor who never scrolls to the
 * plate's place is spared. The place has its shape from the start, so nothing moves when the
 * picture arrives; it is held while the file of credits is still on its way too, and no picture
 * is put in until the credit is here.
 *
 * The shape is the shape of what the plate shows (`plate-frame.ts`): a plate's picture is the
 * card's picture box with the bird in a part of it, and drawn whole the bird stood small in a tall
 * white frame. The frame's height comes with the plate from the first moment; where the bird is
 * in the picture comes with the credit, and the picture is then laid so that the bird fills the frame.
 *
 * The file is the card's, which has at most 355 by 340 pixels for the bird, and the page draws the
 * bird larger than that: soft on a screen that has two or three device pixels to a CSS pixel. So a
 * plate can have a larger picture (`plate.larger`), which holds the bird's box alone with more of
 * the scan's pixels, and such a screen (`DENSE_SCREEN`) is given that one and not the card's. A
 * screen with one device pixel to a CSS pixel asks for the card's file and nothing else, as before.
 *
 * The two files lie in different places of the frame, the bird in the same place. So the component
 * asks the screen itself (`PLATE_SCREEN`) and draws one `<img>`: the file it chose, laid where that
 * file belongs, both from the same answer. Each of the two has an element of its own, so that no
 * picture is ever drawn in the other's place while its own is on the way. It is not a `<source>` with a media
 * condition beside a rule of the stylesheet under the same condition: a browser follows a condition
 * with its stylesheet at once and with a picture's file when it has it, and on paper, which counts
 * as a dense screen, the card's picture was drawn in the place of the larger one.
 *
 * The page on its way to paper keeps the picture it has on the screen: the screen is not asked
 * between `beforeprint` and `afterprint`, when the answer is the paper's. On paper the plate with
 * its credit stays on one sheet, which the stylesheet says.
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
  private screen = inject(PLATE_SCREEN)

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

  /** Whether the screen is one that is given the larger picture, as it last said. */
  private readonly dense = signal(this.screen.matches)

  /** Whether this plate's larger picture was asked for and did not arrive. */
  private readonly lost = signal(false)

  /** Between `beforeprint` and `afterprint` the screen's answer is the paper's, and is not taken. */
  private printing = false

  private watcher: IntersectionObserver | null = null

  // The screen as it is when this runs, and not as the event says it was: a browser can tell of a
  // change to paper once the page is back on the screen.
  private readonly askScreen = () => {
    if (!this.printing)
      this.dense.set(this.screen.matches)
  }

  constructor() {
    this.screen.addEventListener('change', this.askScreen)
  }

  @HostListener('window:beforeprint')
  toPaper(): void {
    this.printing = true
  }

  @HostListener('window:afterprint')
  fromPaper(): void {
    this.printing = false
  }

  get credit(): string {
    return creditLine(this.plate.credit)
  }

  /**
   * The larger picture's address where it is the one to draw: on a screen that is given it, for a
   * plate that has one and says where its bird is. Nothing for one whose larger picture did not arrive.
   */
  get larger(): string | null {
    return this.plate.larger && this.plate.frame?.box && this.dense() && !this.lost() ? this.plate.larger : null
  }

  /**
   * "Edited for Wingsearch: painted scene removed." for a plate whose painted scene was left out,
   * in the reader's language; nothing for any other. (What was done to a plate after the cut is
   * `edited`, a line of its own.)
   */
  get sceneRemoved(): string {
    return sceneWords(this.plate.credit, text => this.words(text))
  }

  /** The frame's shape, as wide to tall. Nothing where the pack has none for it: the stylesheet's is the whole picture's. */
  get shape(): string | null {
    return this.plate.frame ? `${STEPS} / ${this.plate.frame.height}` : null
  }

  /**
   * Where the drawn file lies in the frame, in percent of the frame: the card's picture so that its
   * bird fills the frame, the larger picture in the place of the bird's box, which is all it holds.
   * Nothing for a picture that is drawn whole.
   */
  get placed(): Record<string, string> | null {
    const frame = this.plate.frame
    if (!frame?.box)
      return null
    const { left, top, width, height } = this.larger ? placingBox(frame.box, frame.height) : placing(frame.box, frame.height)
    return { position: 'absolute', left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }
  }

  /**
   * What the credit says of a larger picture that an upscaler enlarged, in the reader's language:
   * said where that picture is the one drawn, and nothing for every other plate and every other screen.
   */
  get upscaled(): string {
    return this.larger && this.plate.credit?.large === 'upscaled' ? this.words(UPSCALED) : ''
  }

  /** Whether that line is said in English although the site is shown in another language. */
  get upscaledInEnglish(): boolean {
    return this.translate.inEnglish(UPSCALED)
  }

  /**
   * The larger picture did not arrive: it is given up, and the plate is drawn from the card's
   * picture. Only the larger picture's element tells of it, and that element is gone, with its
   * listener, once the card's picture is the one drawn.
   */
  onLost(): void {
    this.lost.set(true)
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

  /** "CC BY 2.0", the words of the link to the text of the licence the scan or the picture is under. */
  get licenceName(): string {
    return licenceName(this.plate.credit.licence)
  }

  /** "CC BY-SA 4.0", the words of the link to the text of the licence this site's picture is offered under, where it says one. */
  get offeredName(): string {
    return licenceName(this.plate.credit.licence.offered)
  }

  /** The words around those links: whom the licence asks to be named, the title, and what this site changed. */
  get licenceWords(): LicenceWords {
    return licenceWords(this.plate.credit, text => this.words(text))
  }

  /**
   * "Edited for Wingsearch: frame removed, edges softened" for a plate that was edited after the cut; nothing for the others,
   * and nothing for a picture under a licence, whose own line says what was done.
   */
  get edited(): string {
    return editedLine(this.plate.credit, text => this.words(text))
  }

  // Whether each of those three lines is said in English although the site is shown in another language.
  get sceneInEnglish(): boolean {
    return sceneInEnglish(this.plate.credit, text => this.words(text), this.elsewhere)
  }

  get licenceInEnglish(): boolean {
    return licenceInEnglish(this.plate.credit, text => this.words(text), this.elsewhere)
  }

  get editedInEnglish(): boolean {
    return editedInEnglish(this.plate.credit, text => this.words(text), this.elsewhere)
  }

  /** Whether the site is shown in another language than English. */
  private get elsewhere(): boolean {
    return this.translate.language() !== DEFAULT_LANGUAGE
  }

  /** Why the plate may be shown, in the reader's language; nothing for a plate that rests on its licence alone. */
  get ground(): string {
    const text = GROUND_TEXT[this.plate.credit.ground]
    return text ? this.translate.transform(text, groundFill(this.plate.credit)) + groundDetail(this.plate.credit) : ''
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
    return shownGroundFacts(this.plate.credit, text => this.words(text), this.elsewhere)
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
    this.lost.set(false)
    this.watch()
  }

  ngAfterViewInit(): void {
    this.watch()
  }

  ngOnDestroy(): void {
    this.watcher?.disconnect()
    this.screen.removeEventListener('change', this.askScreen)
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
