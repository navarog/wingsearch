import { Injectable, inject } from '@angular/core'
import { Store } from '@ngrx/store'
import { Observable, of } from 'rxjs'
import { distinctUntilChanged, map, startWith, switchMap } from 'rxjs/operators'
import { PLATE_PACK, PlateCredit, PlatesService } from '../plates/plates.service'
import { AppState } from '../store/app.interfaces'
import { pageShowsPlate } from '../store/asset-packs'

/**
 * A card's plate: the picture and who made it. The page never shows the one without the other, so
 * while the file of credits is on its way (`credit` is `null`) it holds the plate's place and asks
 * for no picture.
 */
export interface Plate {
  picture: string
  credit: PlateCredit | null
}

/**
 * Whether a card's page shows a plate, and what its credit is: the one question the page asks.
 * The answer is `null` for a card the pack has no plate for and for a visitor who has not chosen
 * the plates (`pageShowsPlate`), at once and with no request. Otherwise it is the plate, first
 * without its credit and then, once the credits are here, with it, or `null` if the file has no
 * credit for the card or cannot be fetched.
 */
@Injectable({ providedIn: 'root' })
export class PagePlates {
  private store = inject<Store<{ app: AppState }>>(Store)
  private credits = inject(PlatesService)
  private pack = inject(PLATE_PACK)

  plateOf(id: number): Observable<Plate | null> {
    if (!this.pack.cards[id])
      return of(null)
    const picture = this.pack.picture(id)
    return this.store.select(({ app }) => pageShowsPlate(app.assetPack)).pipe(
      distinctUntilChanged(),
      switchMap(shown => shown
        ? this.credits.credits().pipe(
          map((credits): Plate | null => credits[id] ? { picture, credit: credits[id] } : null),
          startWith<Plate | null>({ picture, credit: null }),
        )
        : of(null)),
    )
  }
}
