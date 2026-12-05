import { Component, Input, inject, signal } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { BirdCard } from '../store/app.interfaces'
import { beakDirectionIcons, fanArtBeakDiffers, hasFanArtCard } from '../store/fan-art'
import { TranslatePipe } from '../translate.pipe'
import { CommunityArtService } from './community-art.service'
import {
  FanArtPicture, PICTURE_TEXT, PLAYER_CREDIT, ROBBIE_CREDIT, ROBBIE_HELPER, around, englishName, fanArtPictures, filled, submitArtUrl,
} from './fan-art'

/**
 * The "Fan art" part of a bird's or a hummingbird's page. Every such page has it, with the same
 * content whatever "Bird display" is set to: that choice is about the cards.
 *
 * It holds, in this order, what the bird has: Robbie's drawing with the site's credit for it, the
 * pictures players sent, each with its sender's name and its licence, and what the publisher's Fan
 * Art Pack adds to the card (its flavour text, and its beak where that faces another way). A bird
 * with none of these gets a sentence that says so. Last comes the way to send a picture, always.
 *
 * The players' pictures are known from a file that is fetched when the first page of a visit opens.
 * The page shows itself once that file has answered (`BirdCardDetailComponent.holdUntilWhole()`), so
 * the part is drawn once, as it stays. A picture's place has the picture's shape from the start, and
 * the pictures are asked for when they come near the screen.
 */
@Component({
  standalone: false,
  selector: 'app-fan-art',
  templateUrl: './fan-art.component.html',
  styleUrls: ['./fan-art.component.scss']
})
export class FanArtComponent {
  private translate = inject(TranslatePipe)

  @Input()
  card: BirdCard

  /** The players' file: nothing while it is on its way, `null` when it could not be fetched. */
  private readonly community = toSignal(inject(CommunityArtService).art())

  /** The pictures that did not arrive: such a place stays, empty, with its credit. */
  private readonly lost = signal<ReadonlySet<string>>(new Set())

  readonly helper = ROBBIE_HELPER

  get pictures(): FanArtPicture[] {
    return fanArtPictures(this.card.id, this.community())
  }

  /**
   * Whether to say that the bird has no fan art: only once the players' file has answered. Before
   * that, and when it cannot be fetched, the page does not know.
   */
  get none(): boolean {
    return !!this.community() && !this.pictures.length && !this.hasFanArtCard
  }

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, and on a card's own
  // address the page is drawn before the language file has arrived.
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** What a picture is and by whom, for a reader who does not see it. */
  pictureText(picture: FanArtPicture): string {
    return filled(PICTURE_TEXT, this.words(PICTURE_TEXT), { bird: this.card['Common name'], artist: picture.artist })
  }

  /** The words before and after the name of who helped Robbie, which is a link. */
  get robbie(): [string, string] {
    return around(ROBBIE_CREDIT, this.words(ROBBIE_CREDIT))
  }

  /** The words before and after a player's name, which is a link where the record has one. */
  get player(): [string, string] {
    return around(PLAYER_CREDIT, this.words(PLAYER_CREDIT))
  }

  shown(picture: FanArtPicture): boolean {
    return !this.lost().has(picture.src)
  }

  // A picture that does not arrive is taken out of its place: a browser draws a broken picture
  // otherwise, on a visit without a connection for one.
  pictureLost(picture: FanArtPicture) {
    this.lost.update(lost => new Set(lost).add(picture.src))
  }

  /**
   * Where a picture is sent: the form, with this card's English name and id filled in. The name is
   * the English one in every language, so the address holds nothing of the visitor.
   */
  get submitUrl(): string {
    return submitArtUrl(englishName(this.card.id) ?? this.card['Common name'], this.card.id)
  }

  // Getters rather than fields: the page hands the part the next card through its input.
  get hasFanArtCard(): boolean {
    return hasFanArtCard(this.card)
  }

  get fanArtBeakDiffers(): boolean {
    return fanArtBeakDiffers(this.card)
  }

  get fanArtBeakIcons(): string {
    return beakDirectionIcons(this.card['Fan art beak direction'])
  }

  get regularBeakIcons(): string {
    return beakDirectionIcons(this.card['Beak direction'])
  }
}
