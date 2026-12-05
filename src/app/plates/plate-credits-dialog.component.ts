import { Component, inject } from '@angular/core'
import { MatDialog, MatDialogRef } from '@angular/material/dialog'
import { Store } from '@ngrx/store'
import { Observable, combineLatest } from 'rxjs'
import { map } from 'rxjs/operators'
import { AppState, englishOnly } from '../store/app.interfaces'
import { GROUND_TEXT, PlatesService, SCAN_VIA, creditLine, groundDetail, scanWords } from './plates.service'
import { TranslatePipe } from '../translate.pipe'

export interface PlateCreditRow {
  id: number
  /** The bird's name in the site's language */
  name: string
  /** Whether that name is the English one, because the language has none for the bird */
  english: boolean
  /** "John Gould · The Birds of Europe · 1837" */
  line: string
  /** A key of the `Other` translation sheet */
  ground: string
  /** " (Edward Lear, 1888)" or nothing */
  detail: string
  /** What the source is called, and the scan's page there */
  source: string
  page: string
  /** Who made the scan, where the scan's page says */
  scan?: string
  also?: string[]
}

/**
 * The credits list, "Plate credits": every historical plate with its artist, work, year, who made
 * the scan where its page says, its source with a link to the scan's page, and the ground on which
 * it is public domain. Built from `assets/data/plates.json`, the manifest `test/plates.test.mjs`
 * holds to the pictures, so a plate cannot ship without appearing here.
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
          detail: groundDetail(credit),
          source: credit.source,
          page: credit.page,
          scan: credit.scan,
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
