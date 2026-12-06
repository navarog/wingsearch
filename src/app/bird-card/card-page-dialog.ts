import { hasModifierKey } from '@angular/cdk/keycodes'
import { MatDialogConfig, MatDialogRef } from '@angular/material/dialog'
import { Observable, merge } from 'rxjs'
import { filter, tap } from 'rxjs/operators'
import { BirdCard } from '../store/app.interfaces'

/** What the page of a bird's or a hummingbird's card is opened with. */
export interface CardPageData {
  card: BirdCard
  /**
   * How the page is left when the visitor asks to, by the cross of its bar or by a click beside the
   * sheet, for a page that is not open by the address of its card: the daily puzzle's, which is
   * open by a mark on the history entry. It is handed the press. Without it the page is a card of
   * the list's, and is left as `WayBackService` leaves one. Either way the page does not close
   * itself: leaving is a step back in the history, and the entry that step ends at closes it.
   */
  leave?: (by?: Event) => void
}

/**
 * How a card's page is opened: the dialog, the size of the window, with the site's background behind
 * it. The size is the overlay's own (`100%`), not the window's (`100vw`). In one place, so that the
 * list and the daily puzzle open the same page.
 */
export const cardPageDialog = (id: string, data: CardPageData): MatDialogConfig<CardPageData> => ({
  data,
  panelClass: ['card-detail-panel', 'card-page-panel'],
  backdropClass: 'card-page-backdrop',
  closeOnNavigation: false,
  height: '100%',
  width: '100%',
  maxWidth: '100%',
  id,
  autoFocus: 'dialog',
  ariaLabelledBy: 'bird-dialog-title',
})

/**
 * What a visitor asks to leave a card with that its dialog would act on by itself: Escape, and a
 * click on the backdrop. A card's dialog is opened with `disableClose`, so that it closes in one
 * way only, when the history entry it is open by is left; these are handed on to whatever makes
 * that step (`WayBackService` for a card of the list's, the daily puzzle for a card over it).
 */
export function wishesToLeave(card: MatDialogRef<unknown>): Observable<Event> {
  const escape = card.keydownEvents().pipe(filter(event => event.key === 'Escape' && !hasModifierKey(event)))
  return merge<Event[]>(card.backdropClick(), escape).pipe(tap(event => event.preventDefault()))
}

/**
 * Holds what is behind a card's page at the width it has. While a page is open the window's
 * scrollbar is the page's (`styles.scss`), so the window is wider by that scrollbar, and what is
 * behind the page would be laid out again that much wider when the page opens and once more when it
 * closes.
 */
export function holdWidthBehind(document: Document) {
  const body = document.body
  if (!body.style.width)
    body.style.width = `${body.getBoundingClientRect().width}px`
}

/**
 * Lets go of what `holdWidthBehind` held, once the page has closed. The scrollbar has to be back
 * first: a browser finds out that a window needs one by laying the page out without it, and asking
 * for a measure is what makes it do that now, while the width is still held.
 */
export function releaseWidthBehind(document: Document) {
  document.documentElement.getBoundingClientRect()
  document.body.style.removeProperty('width')
}
