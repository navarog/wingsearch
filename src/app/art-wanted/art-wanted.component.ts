import { Component, Input, inject } from '@angular/core'
import { Store } from '@ngrx/store'
import { AppState, BirdCard } from '../store/app.interfaces'
import { TranslatePipe } from '../translate.pipe'
import { showsArtSign } from './art-wanted'
import { PLACE_FRAGMENT, SIGN_WORDS } from './draw-ask-words'

/**
 * The sign under the card of a bird for which no free painted plate was found: a few words that ask
 * for a hand-made picture of the bird. It is on a card's page and nowhere else: a card of the list
 * is the silhouette alone, like every other card.
 *
 * It is a link of its own and never a part of the card: a line under the card, above the links to
 * the species, where it lies on nothing of the card. It stays on the site. A press opens the place
 * that says what a picture is asked to be (`DrawAskComponent`), which is the card's own address with
 * `PLACE_FRAGMENT` after it; the one link to the form is there.
 *
 * Which cards carry it, and with which display, is `showsArtSign()` in art-wanted.ts.
 *
 * A press on it is counted by its name, `art-wanted-sign`, as a press on any control of the site
 * is: once for a page load, with nothing of the visitor and nothing of the card.
 */
@Component({
  standalone: false,
  selector: 'app-art-wanted',
  templateUrl: './art-wanted.component.html',
  styleUrls: ['./art-wanted.component.scss'],
  // The line is there, with its room, only while the sign is shown.
  host: { '[class.shown]': 'shown' },
})
export class ArtWantedComponent {
  private translate = inject(TranslatePipe)
  private readonly assetPack = inject<Store<{ app: AppState }>>(Store).selectSignal(({ app }) => app.assetPack)

  @Input()
  card: BirdCard

  /**
   * Whether the page knows of a picture that a player sent of this bird. The page then shows that
   * picture in its "Fan art" part, and the card asks for none.
   */
  @Input()
  sent = false

  readonly signWords = SIGN_WORDS
  /** What follows the card's address in the address of the place the sign opens. */
  readonly place = PLACE_FRAGMENT

  get shown(): boolean {
    return !this.sent && showsArtSign(this.assetPack(), this.card.id)
  }

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, and a card's page can
  // be drawn before a language file has arrived.
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** Whether the sign's words are shown in English inside another language; their element says so (`appEnglish`). */
  get english(): boolean {
    return this.translate.inEnglish(SIGN_WORDS)
  }

  /**
   * The link's name for a screen reader: the words on the sign, as they are shown, then the bird's
   * name. It says nothing of another site: the link stays on this one.
   */
  get label(): string {
    return `${this.words(SIGN_WORDS)} ${this.card['Common name']}`
  }
}
