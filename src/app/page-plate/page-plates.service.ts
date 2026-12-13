import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, combineLatest, of, race, timer } from 'rxjs'
import { catchError, first, map, shareReplay, startWith } from 'rxjs/operators'
import { PLATE_PACK, PlateCredit, PlatesService } from '../plates/plates.service'
import { PlateBox, heightAt } from './plate-frame'

/**
 * A card's plate: the picture and who made it. The page never shows the one without the other, so
 * while the file of credits is on its way (`credit` is `null`) it holds the plate's place and asks
 * for no picture.
 */
export interface Plate {
  picture: string
  /**
   * The larger picture, where the plate has one: the bird's box alone, with more pixels. It
   * comes with the credit, which is what says that there is one, and it needs the frame: without
   * the box nothing says where it lies.
   */
  larger?: string
  credit: PlateCredit | null
  /**
   * The frame the page draws the picture in, where the pack says where its birds are. A pack that
   * does not (the specs' stand-ins) has none, and its pictures are drawn whole.
   */
  frame?: PlateFrame
}

/**
 * The frame of a plate on the page (plate-frame.ts): its height, which is known from the start
 * and never changes, so that nothing on the page moves, and the box of the bird in the picture,
 * which arrives with the credit (`null` until then; no picture is drawn before it either).
 */
export interface PlateFrame {
  /** In eightieths of the frame's width. */
  height: number
  box: PlateBox | null
}

type PlateBoxes = Record<string, PlateBox>

/**
 * How long a page that is about to show itself is kept waiting for a plate's credit, counted from
 * when a page first waited for the files the credit comes in. It is the page's own limit
 * (`WHOLE_WITHIN` of `BirdCardDetailComponent`, which a spec holds this to), so the first page of
 * a visit is not shown sooner for it, and no later page waits for files that have had that long.
 */
export const CREDIT_WITHIN = 3000

/**
 * Whether a card's page shows a plate, and what its credit is: the one question the page asks,
 * and `plateOf()` is the one place that decides who is shown a plate there. It is every visitor,
 * on the page of every card the pack has a plate for: the answer does not ask what is chosen as
 * "Bird display", which is about how the cards themselves are painted (`showsPlate` and
 * `cardArtUrl` in asset-packs.ts). The plate stands on the page beside the card, never in its place.
 *
 * The answer is `null` for a card the pack has no plate for, at once and with no request.
 * Otherwise it is the plate, first without its credit and then, once the credits are here, with
 * it, or `null` if the file has no credit for the card or cannot be fetched. Where the pack
 * frames its birds the same holds for the file of boxes: it is asked for with the credits, and a
 * plate without its box is no plate.
 */
@Injectable({ providedIn: 'root' })
export class PagePlates {
  private http = inject(HttpClient)
  private credits = inject(PlatesService)
  private pack = inject(PLATE_PACK)

  private file: Observable<PlateBoxes> | null = null

  /**
   * The requests a page last waited for a credit of, and when a page first waited for them. A
   * request that failed is forgotten where it is made, so the next page waits for a new one.
   */
  private waited: { files: unknown[], since: number } | null = null

  /**
   * For a page that is about to show itself: whether what `plateOf()` answers for the card is
   * settled, answered once. `true` at once for a card the pack has no plate for and for a plate
   * whose credit is here; `true` when the credit comes, or when the files answer that there is
   * none; `false` when the files have not answered `CREDIT_WITHIN` after a page first waited for
   * them. Such files go on, later pages do not wait for them, and `plateOf()` has the credit when
   * it comes.
   */
  settled(id: number): Observable<boolean> {
    if (!this.pack.cards[id])
      return of(true)
    const files = [this.credits.credits(), this.frameHeight(id) === null ? null : this.boxes()]
    if (!this.waited || files.some((file, n) => file !== this.waited.files[n]))
      this.waited = { files, since: Date.now() }
    // A clock that was set back must not make the wait longer than the limit.
    const left = Math.min(Math.max(this.waited.since + CREDIT_WITHIN - Date.now(), 0), CREDIT_WITHIN)
    const answered = this.plateOf(id).pipe(first(plate => !plate || !!plate.credit, null), map(() => true))
    // An answer that is already there is handed over at once, before the timer is looked at.
    return race(answered, timer(left).pipe(map(() => false)))
  }

  plateOf(id: number): Observable<Plate | null> {
    if (!this.pack.cards[id])
      return of(null)
    const picture = this.pack.picture(id)
    const height = this.frameHeight(id)
    const framed = (box: PlateBox | null) => height === null ? {} : { frame: { height, box } }
    return combineLatest([this.credits.credits(), height === null ? of(null) : this.boxes()]).pipe(
      map(([credits, boxes]): Plate | null =>
        credits[id] && (!boxes || boxes[id])
          ? { picture, ...this.larger(id, credits[id], boxes?.[id]), credit: credits[id], ...framed(boxes?.[id]) }
          : null),
      startWith<Plate | null>({ picture, credit: null, ...framed(null) }),
    )
  }

  /** The address of a plate's larger picture, where its credit says it has one and the pack says where its bird is. */
  private larger(id: number, credit: PlateCredit, box: PlateBox | undefined): { larger?: string } {
    return credit.large && box && this.pack.larger ? { larger: this.pack.larger(id) } : {}
  }

  /**
   * The height of a card's frame, from the pack's text of heights, which is in the bundle: the
   * page asks before any file is here. `null` for a pack that has no such text, or whose text is
   * not one character for each of its cards: a text that is out of step with the cards would
   * give every card after the gap another card's frame.
   */
  private frameHeight(id: number): number | null {
    const { frames, boxes, cards } = this.pack
    // The keys of an object that are whole numbers come in the order of the numbers.
    const ids = Object.keys(cards)
    return frames && boxes && frames.length === ids.length ? heightAt(frames, ids.indexOf(String(id))) : null
  }

  /** Every box, by card id. Like the credits: fetched when the first plate is shown and kept for the session. */
  private boxes(): Observable<PlateBoxes> {
    return this.file ??= this.http.get<{ boxes: PlateBoxes }>(this.pack.boxes).pipe(
      map(file => file?.boxes ?? {}),
      // Forgetting the failure lets the next card ask again.
      catchError(() => {
        this.file = null
        return of({} as PlateBoxes)
      }),
      shareReplay(1),
    )
  }
}
