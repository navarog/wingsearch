import { Component, Signal, inject } from '@angular/core'
import { MAT_DIALOG_DATA, MatDialog, MatDialogConfig, MatDialogRef } from '@angular/material/dialog'
import { englishName, submitArtUrl } from '../fan-art/fan-art'
import { enterPressesOnce } from '../held-enter'
import { BirdCard, englishOnly } from '../store/app.interfaces'
import { TranslatePipe } from '../translate.pipe'
import { noPaintedPicture } from './art-wanted'
import { ACCOUNT, CONTINUE, LICENCES, NEXT, NO_PICTURE, PICTURE, SIGN_WORDS, STATEMENTS, STAYS_YOURS, WHAT_FOR } from './draw-ask-words'

/** What the place is opened with. */
export interface DrawAskData {
  /** The card of the page the place lies over: the bird that is asked for. It follows the page. */
  card: Signal<BirdCard>
  /** Whether the page knows of a picture that a player sent of this bird. */
  sent: Signal<boolean>
  /** Leaves the place for the card's page, with the press or the key the wish was made with. */
  leave: (by?: Event) => void
}

/** The id of the place's one heading, which its dialog is named by. */
export const DRAW_ASK_TITLE = 'draw-ask-title'

/**
 * How the place is opened: a panel over the card's page, in the window's middle, that does not
 * close itself. It is open exactly while the address names it, as a card's page is, and what a
 * visitor closes it with asks to leave it (`DrawAskData.leave`).
 */
export const drawAskDialog = (data: DrawAskData): MatDialogConfig<DrawAskData> => ({
  data,
  panelClass: 'draw-ask-panel',
  backdropClass: 'draw-ask-backdrop',
  closeOnNavigation: false,
  disableClose: true,
  width: '560px',
  maxWidth: 'calc(100vw - 24px)',
  // A length of the window's own and no share of the pane's holder: Material hands the limit down to
  // what scrolls by `max-height: inherit`, and a share handed down is a share of a box without a height.
  maxHeight: 'calc(100dvh - 24px)',
  autoFocus: 'dialog',
  ariaLabelledBy: DRAW_ASK_TITLE,
})

/** Opens the place over the page that is open. */
export const openDrawAsk = (dialog: MatDialog, data: DrawAskData): MatDialogRef<DrawAskComponent> =>
  dialog.open(DrawAskComponent, drawAskDialog(data))

/**
 * The place the sign under a card opens: what a hand-made picture of this bird is for, what it has
 * to be, what its maker keeps and gives, and what happens next, in a few lines, and then the one
 * link that leaves the site, to the form a picture is sent with, with this bird filled in.
 *
 * It lies over the card's page and has the card's own address with `PLACE_FRAGMENT` after it, so
 * the address can be copied and opens the place for this bird; the bird's page opens it
 * (`BirdCardDetailComponent`). It says nothing that the form does not say (draw-ask-words.ts), and
 * that the site has no painted picture of the bird only where that is true of the card.
 *
 * A press on the link is counted by its name, `art-wanted-form`, once for a page load. "Close" is
 * not counted, like every "Close" of the site.
 */
@Component({
  standalone: false,
  selector: 'app-draw-ask',
  templateUrl: './draw-ask.component.html',
  styleUrls: ['./draw-ask.component.scss'],
})
export class DrawAskComponent {
  private data = inject<DrawAskData>(MAT_DIALOG_DATA)
  private translate = inject(TranslatePipe)

  readonly titleId = DRAW_ASK_TITLE
  readonly sign = SIGN_WORDS
  readonly noPictureWords = NO_PICTURE
  readonly whatFor = WHAT_FOR
  readonly picture = PICTURE
  readonly staysYours = STAYS_YOURS
  readonly licences = LICENCES
  readonly statements = STATEMENTS
  readonly next = NEXT
  readonly goOn = CONTINUE
  readonly account = ACCOUNT

  get card(): BirdCard {
    return this.data.card()
  }

  /** Whether the bird's name is the English one inside another language; its element says so. */
  get nameInEnglish(): boolean {
    return englishOnly(this.card, 'Common name')
  }

  /**
   * Whether the place says that the site has no painted picture of this bird: only of a card that
   * hand-made art is asked for, and not once the page knows of a picture that a player sent.
   */
  get noPicture(): boolean {
    return noPaintedPicture(this.card.id) && !this.data.sent()
  }

  /**
   * Where a picture is sent: the form, with this card's English name and id filled in. The name is
   * the English one in every language, so the address holds nothing of the visitor.
   */
  get formUrl(): string {
    return submitArtUrl(englishName(this.card.id) ?? this.card['Common name'], this.card.id)
  }

  /** The link's name for a screen reader: its words, and that it opens GitHub in a new tab. */
  get formLabel(): string {
    return `${this.translate.transform(CONTINUE)} (${this.translate.transform('opens GitHub in a new tab')})`
  }

  leave(by: Event) {
    this.data.leave(by)
  }

  /**
   * Enter on "Close": the keyboard is on the sign again when the key repeats, and a repeat there
   * would open the place once more. So an Enter that pressed "Close" presses nothing else while it
   * is held.
   */
  closeKey(key: KeyboardEvent) {
    enterPressesOnce(key, window)
  }
}
