import { Component, Input, inject } from '@angular/core'
import { Store } from '@ngrx/store'
import { englishName, submitArtUrl } from '../fan-art/fan-art'
import { AppState, BirdCard, isHummingbirdCard } from '../store/app.interfaces'
import { TranslatePipe } from '../translate.pipe'
import { SIGN_WORDS, showsArtSign } from './art-wanted'

/**
 * The sign on the silhouette of a bird for which no free painted plate was found: a few words that
 * ask for a hand-made picture of the bird, as a link to the form a picture is sent with, with this
 * bird filled in (`submitArtUrl`, the address the "Fan art" part of a bird's page leads to).
 *
 * It is a link of its own and never a part of the card. In the list a card is one control that
 * opens the bird's page, so the sign stands beside that control in the card's tile and lies over
 * the silhouette: a press on it opens the form, a press anywhere else on the card opens the page.
 * It lies above the card's middle, so that a press at the middle of the card is the card's, as it
 * is on every other card. On a bird's page it lies over the page's card in the same place.
 *
 * Which cards carry it, and with which display, is `showsArtSign()` in art-wanted.ts. Whoever
 * draws the sign gives it a box that is the card's: the sign takes its place and its size from
 * that box (art-wanted.component.scss).
 *
 * It sends nothing: no event of any kind. The form's address holds the card's English name and
 * its id, and nothing of the visitor.
 */
@Component({
  standalone: false,
  selector: 'app-art-wanted',
  templateUrl: './art-wanted.component.html',
  styleUrls: ['./art-wanted.component.scss'],
  // A hummingbird card's name box reaches further down than a bird card's: the sign begins lower on it.
  host: { '[class.hummingbird]': 'hummingbird' }
})
export class ArtWantedComponent {
  private translate = inject(TranslatePipe)
  private readonly assetPack = inject<Store<{ app: AppState }>>(Store).selectSignal(({ app }) => app.assetPack)

  @Input()
  card: BirdCard

  /**
   * On a bird's page: whether the page knows of a picture that a player sent of this bird. The
   * page then shows that picture in its "Fan art" part, and the card asks for none. The list
   * knows of no such picture and asks for no file to learn of one.
   */
  @Input()
  sent = false

  readonly signWords = SIGN_WORDS

  get hummingbird(): boolean {
    return isHummingbirdCard(this.card)
  }

  get shown(): boolean {
    return !this.sent && showsArtSign(this.assetPack(), this.card.id)
  }

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, and the sign is on
  // the list's first screen, which is drawn before a language file has arrived.
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** Whether the sign's words are shown in English inside another language; their element says so (`appEnglish`). */
  get english(): boolean {
    return this.translate.inEnglish(SIGN_WORDS)
  }

  /**
   * The link's name for a screen reader: the words on the sign, as they are shown, then the bird's
   * name, then that the link opens GitHub in a new tab.
   */
  get label(): string {
    return `${this.words(SIGN_WORDS)} ${this.card['Common name']} (${this.words('opens GitHub in a new tab')})`
  }

  /**
   * Where a picture is sent: the form, with this card's English name and id filled in. The name is
   * the English one in every language, so the address holds nothing of the visitor.
   */
  get formUrl(): string {
    return submitArtUrl(englishName(this.card.id) ?? this.card['Common name'], this.card.id)
  }
}
