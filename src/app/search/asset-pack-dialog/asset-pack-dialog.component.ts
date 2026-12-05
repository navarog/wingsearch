import { LOCAL_PACKS, LocalPack } from '../../store/local-packs'
import { Component, inject } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog'
import { Store } from '@ngrx/store'
import { Observable } from 'rxjs'
import { map } from 'rxjs/operators'
import { AppState } from '../../store/app.interfaces'
import { hasPlate } from '../../store/asset-packs'
import { TranslatePipe } from '../../translate.pipe'
import { openPlateCredits } from '../../plates/plate-credits-dialog.component'

export interface DialogData {
  // The value of a pack in the "Bird display" select. A pack that only a local build has is one
  // too, so this cannot be a list of names.
  assetPack: string
}

/** How many birds have a historical plate, and of how many. */
export interface PlateCoverage {
  plates: number
  birds: number
}

/**
 * A key of the `Other` translation sheet. `{plates}` and `{birds}` stand for the two numbers, which
 * are counted when the dialog opens; a translation keeps both as they are, wherever its grammar
 * wants them.
 */
export const PLATE_COVERAGE = '{plates} of the {birds} birds have a plate. The others keep their silhouette.'

@Component({
  standalone: false,
  selector: 'app-asset-pack-dialog',
  templateUrl: './asset-pack-dialog.component.html',
  styleUrls: ['./asset-pack-dialog.component.scss']
})
export class AssetPackDialogComponent {
  /** A pack that only a local build has says what it is in its own words (store/local-packs.ts). */
  get localPack(): LocalPack | undefined {
    return LOCAL_PACKS.find(pack => pack.value === this.data.assetPack)
  }

  data = inject<DialogData>(MAT_DIALOG_DATA)
  private dialog = inject(MatDialog)
  private store = inject<Store<{ app: AppState }>>(Store)
  private translate = inject(TranslatePipe)

  // Counted from the cards and the pack's index rather than written into the sentence, so the
  // text cannot fall behind the pack. `birdCards` is birds and hummingbirds, in every language.
  readonly coverage$: Observable<PlateCoverage> = this.store.select(({ app }) => app.birdCards).pipe(
    map(cards => ({ plates: cards.filter(card => hasPlate(card.id)).length, birds: cards.length })),
  )

  coverage({ plates, birds }: PlateCoverage): string {
    return this.translate.transform(PLATE_COVERAGE).replace('{plates}', String(plates)).replace('{birds}', String(birds))
  }

  // On top of this dialog, as the credit under a card opens it on top of the card.
  openCredits(): void {
    openPlateCredits(this.dialog)
  }
}
