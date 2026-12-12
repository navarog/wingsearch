import { Component, ElementRef, afterEveryRender, inject } from '@angular/core'
import { MatDialog, MatDialogRef } from '@angular/material/dialog'
import { Store } from '@ngrx/store'
import { Observable, combineLatest } from 'rxjs'
import { map } from 'rxjs/operators'
import { AppState, englishOnly } from '../store/app.interfaces'
import { DEFAULT_LANGUAGE } from '../store/languages'
import {
  GROUND_TEXT, GroundFact, LicenceWords, PlateCredit, PlateLicence, PlatesService, SCAN_VIA, UPSCALED, creditLine,
  editedInEnglish, editedLine, groundInEnglish, groundLine, licenceInEnglish, licenceName, licenceWords, scanWords, sceneInEnglish,
  sceneWords, shownGroundFacts,
} from './plates.service'
import { TranslatePipe } from '../translate.pipe'

/**
 * The list's first paragraph, a key of the `Other` translation sheet: what the pictures are, and
 * what this site did to some of them after they were cut to the card. Every part of it is a
 * sentence about the pack, which `test/plate-style.test.mjs` holds the records to. Its first two
 * sentences are worded for both kinds of picture the pack can hold, a plate from an old book and a
 * picture of our own time that its maker offers under a free licence or gave up their rights in:
 * the first picture of the second kind changes no word. Here and not in the template because it
 * holds an apostrophe.
 */
export const ABOUT_THE_PICTURES = 'The bird pictures are plates from old bird books and, where a credit says so, ' +
  'newer pictures by their makers, each in the public domain or under a free licence that its credit names. ' +
  'Each was cut to the card from the scan or the picture its credit links to. ' +
  'On some, this site cut the plate again, took away a frame or a painted background, or softened a cut edge; ' +
  'the credit of such a plate says so. Where a background was taken away, a program marked the bird\'s outline and plain code ' +
  'removed the rest. Nothing was drawn, filled, repainted, recoloured or mirrored.'

/**
 * What follows it in the same paragraph, a key of its own: what "painted scene removed" in a credit
 * means. Such a scene was left out by the cutter when the plate was cut to the card, which is
 * another thing than the backgrounds the paragraph's sentence about a program speaks of. It says
 * nothing of an outline: a plate of that kind can be edited after the cut as well, and what the
 * sentences before this one say of a program is then true of its edit.
 */
export const ABOUT_A_SCENE = 'Where a credit says "painted scene removed", the bird stood in a painted scene and the scene ' +
  'around it was left out as the plate was cut to the card.'

export interface PlateCreditRow {
  id: number
  /** The bird's name in the site's language */
  name: string
  /** Whether that name is the English one, because the language has none for the bird */
  english: boolean
  /** "John Gould · The Birds of Europe · 1837" */
  line: string
  /** A key of the `Other` translation sheet; nothing for a plate that rests on its licence alone */
  ground?: string
  /** The credit itself, for its ground's line, the sentences that ground has beside it and what was done to an edited plate */
  credit: PlateCredit
  /** What the source is called, and the scan's page there */
  source: string
  page: string
  /** Who made the scan, where the scan's page says */
  scan?: string
  /** The licence the page of the scan or of the picture states, where it states one that asks for credit */
  licence?: PlateLicence
  also?: string[]
}

/**
 * The credits list, "Plate credits": every historical plate with its artist, work, year, that its
 * painted scene was left out where it was, who made
 * the scan where its page says, its source with a link to the scan's page, the licence of the scan
 * or of the picture where its page states one that asks for credit, what this site did to the picture after the cut
 * where it did anything, and the ground on which it is public domain, with the facts that ground
 * has beside it. Built from `assets/data/plates.json`, the manifest
 * `test/plates.test.mjs` holds to the pictures, so a plate cannot ship without appearing here.
 */
@Component({
  standalone: false,
  selector: 'app-plate-credits-dialog',
  templateUrl: './plate-credits-dialog.component.html',
  styleUrls: ['./plate-credits-dialog.component.scss']
})
export class PlateCreditsDialogComponent {
  private plates = inject(PlatesService)
  private store = inject<Store<{ app: AppState }>>(Store)
  private translate = inject(TranslatePipe)
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement

  readonly about = ABOUT_THE_PICTURES
  readonly aboutAScene = ABOUT_A_SCENE

  constructor() {
    // The list's first paragraph is two `| translate` in a bare <p>, which is how test/plates.test.mjs
    // holds it, so the template has no place to say that it is English inside another language. It is
    // said here, of what the paragraph shows: marked where both of its parts are the English ones.
    afterEveryRender(() => {
      const first = this.host.querySelector('.plate-credits > p')
      if (!first)
        return
      const said = first.textContent.replace(/\s+/g, ' ').trim()
      const english = this.elsewhere && said === `${ABOUT_THE_PICTURES} ${ABOUT_A_SCENE}`
      if (english === (first.getAttribute('lang') === DEFAULT_LANGUAGE))
        return
      if (english) {
        first.setAttribute('lang', DEFAULT_LANGUAGE)
        first.setAttribute('dir', 'ltr')
      } else {
        first.removeAttribute('lang')
        first.removeAttribute('dir')
      }
    })
  }

  /**
   * The words of the line that names the source, in the site's language. A method, as in the
   * credit under a card, so that the line reads the same in both places whenever it is drawn.
   */
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** The words before and after the source's name in the line that names who made the scan. */
  scan(row: PlateCreditRow): [string, string] {
    return scanWords(row, this.translate.transform(SCAN_VIA))
  }

  /** That line up to the source's name, as one run of text, as the credit under a card's plate has it. */
  scanLead(row: PlateCreditRow): string {
    return this.translate.transform('Scan') + ': ' + this.scan(row)[0]
  }

  /** Whether that line's words are English although the site is shown in another language. */
  get scanInEnglish(): boolean {
    return this.translate.inEnglish('Scan') && this.translate.inEnglish(SCAN_VIA)
  }

  /** The line of a plate whose page names nobody the scan comes from, up to the source's name. */
  get sourceLead(): string {
    return this.words('Source') + ': '
  }

  /** The words before the other species on a plate. */
  get alsoLead(): string {
    return this.words('Also on the plate') + ': '
  }

  /** Whether a text of the interface is said in English although the site is shown in another language. */
  english(text: string): boolean {
    return this.translate.inEnglish(text)
  }

  /**
   * "Upscaled for Wingsearch", the last line of the row of a plate whose larger picture an upscaler
   * enlarged, in the words the credit under such a picture has, and whether it is said in English.
   */
  get upscaled(): string {
    return this.words(UPSCALED)
  }

  get upscaledInEnglish(): boolean {
    return this.translate.inEnglish(UPSCALED)
  }

  /** Whether the site is shown in another language than English. */
  private get elsewhere(): boolean {
    return this.translate.language() !== DEFAULT_LANGUAGE
  }

  // Whether the three lines below are said in English inside another language (plates.service.ts).
  sceneInEnglish(row: PlateCreditRow): boolean {
    return sceneInEnglish(row.credit, text => this.words(text), this.elsewhere)
  }

  licenceInEnglish(row: PlateCreditRow): boolean {
    return licenceInEnglish(row.credit, text => this.words(text), this.elsewhere)
  }

  editedInEnglish(row: PlateCreditRow): boolean {
    return editedInEnglish(row.credit, text => this.words(text), this.elsewhere)
  }

  /** That the painted scene of a row's plate was left out, in the words its credit under the plate has; nothing for any other. */
  sceneRemoved(row: PlateCreditRow): string {
    return sceneWords(row.credit, text => this.words(text))
  }

  /**
   * "CC BY 2.0", the words of the link to a licence's text: the licence of the scan or the picture,
   * or the one this site's picture is offered under.
   */
  licenceName(licence: Pick<PlateLicence, 'name' | 'version'>): string {
    return licenceName(licence)
  }

  /**
   * The words around those links, as under a card's plate: whom the licence asks to be named, the
   * title where the page gives one, and what this site changed.
   */
  licenceLine(row: PlateCreditRow): LicenceWords {
    return licenceWords(row.credit, text => this.words(text))
  }

  /** What this site did to a row's picture after the cut, as under a card's plate; nothing for a plate that was not edited. */
  edited(row: PlateCreditRow): string {
    return editedLine(row.credit, text => this.words(text))
  }

  /**
   * Why a row's plate may be shown, as under a card's plate: the ground in the reader's language, with
   * " (Edward Lear, 1888)" after the ground that rests on an artist's death, and with the name and both
   * years in the line of the ground that rests on two years. A translation of that line that has lost
   * one of its places is not used.
   */
  groundOf(row: PlateCreditRow): string {
    return groundLine(row.credit, text => this.translate.transform(text))
  }

  /** Whether that line is English inside another language. */
  groundInEnglish(row: PlateCreditRow): boolean {
    return groundInEnglish(row.credit, text => this.translate.transform(text), text => this.translate.inEnglish(text))
  }

  /**
   * What a row's ground has beside it, as under a card's plate: what the record of the book says of
   * rights, the year an artist died. Each with whether it is said in English inside another language.
   */
  facts(row: PlateCreditRow): GroundFact[] {
    return shownGroundFacts(row.credit, text => this.translate.transform(text), this.elsewhere)
  }

  // In the cards' own order, which is alphabetical in the site's language.
  readonly rows$: Observable<PlateCreditRow[]> = combineLatest([
    this.plates.credits(),
    this.store.select(({ app }) => app.birdCards),
  ]).pipe(
    map(([credits, cards]) => cards
      .filter(card => credits[card.id])
      .map(card => {
        const credit = credits[card.id]
        return {
          id: card.id,
          name: card['Common name'],
          english: englishOnly(card, 'Common name'),
          line: creditLine(credit),
          ground: GROUND_TEXT[credit.ground],
          credit,
          source: credit.source,
          page: credit.page,
          scan: credit.scan,
          licence: credit.licence,
          also: credit.also,
        }
      })),
  )
}

/** Opens the credits list. One place, so the pack's dialog and the credit of a card's plate open the same thing. */
export function openPlateCredits(dialog: MatDialog): MatDialogRef<PlateCreditsDialogComponent> {
  return dialog.open(PlateCreditsDialogComponent, {
    closeOnNavigation: true,
    autoFocus: 'dialog',
    width: 'min(760px, 92vw)',
    maxWidth: 'min(760px, 92vw)',
  })
}
