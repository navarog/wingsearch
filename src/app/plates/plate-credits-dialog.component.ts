import { Component, inject } from '@angular/core'
import { MatDialog, MatDialogRef } from '@angular/material/dialog'
import { Store } from '@ngrx/store'
import { Observable, combineLatest } from 'rxjs'
import { map } from 'rxjs/operators'
import { AppState } from '../store/app.interfaces'
import {
  GROUND_TEXT, LICENCE_LINE, PlateCredit, PlateLicence, PlatesService, SAME_LICENCE, SCAN_VIA, creditLine, editWords, groundDetail,
  groundFacts, licenceName, licenceWords, scanWords,
} from './plates.service'
import { TranslatePipe } from '../translate.pipe'

export interface PlateCreditRow {
  id: number
  /** The bird's name in the site's language */
  name: string
  /** "John Gould · The Birds of Europe · 1837" */
  line: string
  /** A key of the `Other` translation sheet; nothing for a plate that rests on its licence alone */
  ground?: string
  /** " (Edward Lear, 1888)" or nothing */
  detail: string
  /** The credit itself, for the sentences its ground has beside it */
  credit: PlateCredit
  /** What the source is called, and the scan's page there */
  source: string
  page: string
  /** Who made the scan, where the scan's page says */
  scan?: string
  /** The licence the scan's page states, where it states one that asks for credit */
  licence?: PlateLicence
  also?: string[]
}

/**
 * The credits list, "Plate credits": every historical plate with its artist, work, year, that it
 * was edited for this site where it was, who made the scan where its page says, its source with a
 * link to the scan's page, the licence of the scan where its page states one that asks for credit,
 * and the ground on which it is public domain, with the facts that ground has beside it. Built
 * from `assets/data/plates.json`, the manifest `test/plates.test.mjs` holds to the pictures, so a
 * plate cannot ship without appearing here.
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

  /**
   * The words of the line that names the source, in the site's language. A method, as in the
   * credit under a card, so that the line reads the same in both places whenever it is drawn.
   */
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** The words before and after the source's name in the line that names who made the scan. */
  scan(row: PlateCreditRow): [string, string] {
    return scanWords(row, this.words(SCAN_VIA))
  }

  /** That a row's plate was edited for this site, in the words its credit under the plate has; nothing for any other. */
  edited(row: PlateCreditRow): string {
    return editWords(row.credit, text => this.words(text))
  }

  /** "CC BY 2.0", the words of the link to a licence's text. */
  licenceName(licence: PlateLicence): string {
    return licenceName(licence)
  }

  /**
   * The words before and after that link, as under a card's plate: whom the licence asks to be
   * named, and that the picture was cut to the card.
   */
  licenceLine(row: PlateCreditRow): [string, string] {
    return licenceWords(row.licence, this.words(LICENCE_LINE), this.words(SAME_LICENCE))
  }

  /** What a row's ground has beside it, as under a card's plate: what the record of the book says of rights, the year an artist died. */
  facts(row: PlateCreditRow): string[] {
    return groundFacts(row.credit, text => this.words(text))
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
          line: creditLine(credit),
          ground: GROUND_TEXT[credit.ground],
          detail: groundDetail(credit),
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
