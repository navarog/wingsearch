import { MatDialogConfig } from '@angular/material/dialog'
import { BirdCard } from '../store/app.interfaces'

/** What the page of a bird's or a hummingbird's card is opened with. */
export interface CardPageData {
  card: BirdCard
  /** Whether the card was opened from a rules question, which is where the bar's way back then leads. */
  fromQuestion?: boolean
  /**
   * For a card that was opened from a place with a name of its own (the daily puzzle): what the
   * bar's way back reads, in the language in use. The way back then closes the page as Close does.
   */
  wayBack?: () => string
  /** Whether those words are English inside another language: the language has no row for them. */
  wayBackEnglish?: () => boolean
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
