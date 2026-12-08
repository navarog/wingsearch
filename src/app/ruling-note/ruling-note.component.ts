import {
  ChangeDetectionStrategy, Component, ElementRef, HostListener, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild, inject
} from '@angular/core'
import { AnalyticsService } from '../analytics.service'
import { Correction, rulingCorrection } from '../correction/correction-address'
import { LANGUAGE_WORDS } from '../language-words'
import { NoteBox, Span } from '../note-box'
import { Ruling } from '../store/app.interfaces'
import { isAddress, rulingSite } from '../ruling-source.pipe'
import { RulingTexts } from '../ruling-texts.service'
import { Fill, TranslatePipe } from '../translate.pipe'
import { NOTE_WORDS } from './ruling-note-words'

/** How long the note stays once the mouse has left it: the box's own number, handed on for the specs. */
export { LEAVE_DELAY } from '../note-box'

let notes = 0

/**
 * The small mark beside a ruling, in every place the site shows one: the text of a ruling is the
 * site's summary and not the answer itself, and this says so, with the original one press away.
 *
 * A button, and a box that the button shows: on the mouse over it, on the keyboard's focus and on
 * a press. The box holds what the text is, that it was drafted with a language model or edited
 * with one where the repository's records show one of the two (`Ruling.modelDrafted`,
 * `Ruling.modelEdited`), and the source: a link where the source is an address, the document's
 * name where it is one. Of a ruling that is shown in translation it also says so, and who
 * translated it where the language's rulings file names one, and has the button to the form for a
 * better wording of that text; the box of such a ruling stands over what is above the ruling or
 * under it, and not over its text or its "English original", wherever the window has the room.
 * A place that has more to say about the text puts a line of its own after the note's sentences
 * as content.
 *
 * How the box opens and closes is `NoteBox` (note-box.ts), which the note on a card's texts shares:
 * a `popover` that the browser draws over everything else, because the rulings of a bird's page
 * stand in columns inside a page that scrolls and cuts off what reaches out of it sideways;
 * Escape, which closes the box and stops there; and a page that is used again for the next card,
 * after which the note at one place stands on another ruling, closed.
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
  private rulingTexts = inject(RulingTexts)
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
  private readonly note = new NoteBox({
    host: this.host.nativeElement,
    mark: () => this.mark.nativeElement,
    box: () => this.box.nativeElement,
    // The box of a translated ruling lies over none of that ruling: its translation and its
    // "English original" are what the note and its button to the form are about.
    around: () => this.translated ? this.ruled() : null,
  })
  readonly open = this.note.open

  get address(): boolean {
    return isAddress(this.ruling.source)
  }

  get site(): string {
    return rulingSite(this.ruling.source)
  }

  /** Whether the ruling is shown in a translation and not in its English text. */
  get translated(): boolean {
    return !this.rulingTexts.inEnglish(this.ruling.text)
  }

  /**
   * Where a ruling that is shown in translation stands in the window. What holds it is the nearest
   * element around the note that also holds an "English original", which every place draws under
   * the text of such a ruling and of no other. The ruling reaches from where that element begins
   * to the end of its "English original": its heading, its text, its marks, and the English text
   * when that is open. What a place lists after that (the cards a ruling applies to) is not the
   * ruling. The "English original" is the part the box keeps clear of also where the window has
   * no room on either side of the whole ruling: the button has to take its press, and the English
   * text is what counts. Its button is what takes its press also where the window has no room
   * clear of the open English text: the box then stands under the button, over that text.
   */
  private ruled(): { whole: Span, least: Span, press?: Span } | null {
    for (let around = this.host.nativeElement.parentElement; around && around !== document.body; around = around.parentElement) {
      const original = around.querySelector('app-ruling-original')
      if (!original) continue
      const { top, bottom } = original.getBoundingClientRect()
      const button = original.querySelector('button')?.getBoundingClientRect()
      return {
        whole: { top: around.getBoundingClientRect().top, bottom }, least: { top, bottom },
        press: button && { top: button.top, bottom: button.bottom },
      }
    }
    return null
  }

  /** What the note says of the translation: who made it, where the language's rulings file names one. */
  private get translation(): { text: string, fill?: Fill } {
    const writer = this.rulingTexts.writer(this.ruling.text)
    if (writer?.by === 'machine') return { text: LANGUAGE_WORDS.ruling.machine }
    if (writer?.by === 'people') return { text: LANGUAGE_WORDS.ruling.players, fill: { name: writer.credit } }
    return { text: LANGUAGE_WORDS.ruling.translated }
  }

  // The sentence about the translation is a row of the languages' words and not one of the note's
  // own (ruling-note-words.ts), so the template asks for it by these two and not through `words()`,
  // which test/ruling-notes.test.mjs holds to the note's own table.
  translationLine(): string {
    const { text, fill } = this.translation
    return this.translate.transform(text, fill)
  }

  /** Whether that sentence is shown in English inside another language. */
  translationInEnglish(): boolean {
    return this.translate.inEnglish(this.translation.text)
  }

  /** What the form for a better wording is told: the ruling, which of its texts, and the translation shown. */
  get form(): Correction {
    return rulingCorrection(this.translate.language(), this.ruling.id, this.ruling.text, this.rulingTexts.text(this.ruling.text))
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
    this.note.press()
  }

  @HostListener('pointerenter', ['$event'])
  onEnter(event: PointerEvent) {
    this.note.enter(event)
  }

  @HostListener('pointerleave', ['$event'])
  onLeave(event: PointerEvent) {
    this.note.leave(event)
  }

  @HostListener('focusin')
  onFocus() {
    this.note.focusIn()
  }

  @HostListener('focusout', ['$event'])
  onBlur(event: FocusEvent) {
    this.note.focusOut(event)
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
    this.note.another()
  }

  ngOnDestroy() {
    this.note.destroy()
  }
}
