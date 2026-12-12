import { Component, ElementRef, Input, OnChanges, afterEveryRender, inject, signal } from '@angular/core'
import { CountService } from '../count.service'
import { BirdCard } from '../store/app.interfaces'
import { DEFAULT_LANGUAGE } from '../store/languages'
import { TranslatePipe } from '../translate.pipe'
import { markEnglish } from '../words.directive'
import { CommunityArtService } from './community-art.service'
import {
  FanArtPicture, PERMISSION_CREDIT, PICTURE_TEXT, PLAYER_CREDIT, ROBBIE_CREDIT, ROBBIE_HELPER, around, englishName, fanArtPictures, filled,
  submitArtUrl, withPlaces,
} from './fan-art'

/**
 * The "Fan art" part of a bird's or a hummingbird's page. Every such page has it, with the same
 * content whatever "Bird display" is set to: that choice is about the cards.
 *
 * It holds the pictures the site has of the bird, in this order: Robbie's drawing with the site's
 * credit for it, and the pictures players sent, each with its sender's name and its licence (or,
 * where the artist gave the site a permission and no licence, the sentence that says so). A bird
 * the part has no picture of gets a sentence that says so. Last comes the way to send a picture,
 * always.
 *
 * Every credit stands under the place of its picture, and the part holds nothing else about a
 * picture. So it says nothing of the publisher's Fan Art Pack: the site has no picture of the
 * pack's cards, and a credit, a heading or a note of a picture that is not there read as a part
 * with nothing in it (reported by the site's owner, 6 Dec 2026). Where the pack's card faces
 * another way than the regular one, the page says so beside what the card says (`PackBeakComponent`).
 *
 * The players' pictures are known from a file that is fetched when the first page of a visit opens.
 * The page shows itself once that file has answered (`BirdCardDetailComponent.holdUntilWhole()`), so
 * the part is drawn once, as it stays. A picture's place has the picture's shape from the start, and
 * the pictures are asked for when they come near the screen.
 *
 * The sentence that a bird has no fan art is said of what the part has to show now. While the
 * players' file is on its way, and when it could not be fetched, that is Robbie's drawings alone: a
 * bird he has not drawn then has the sentence, and a player's picture of it takes the sentence's
 * place when the file brings one.
 *
 * The part is made once for a page and handed every card the page moves to. So it reads what is
 * known of the file now, not what was known when it was made: a file that could not be fetched for
 * the first card and came for a later one is the file from then on.
 */
@Component({
  standalone: false,
  selector: 'app-fan-art',
  templateUrl: './fan-art.component.html',
  styleUrls: ['./fan-art.component.scss']
})
export class FanArtComponent implements OnChanges {
  private translate = inject(TranslatePipe)
  private communityArt = inject(CommunityArtService)
  private count = inject(CountService)

  @Input()
  card: BirdCard

  /** The players' file as it is known now: nothing while it is on its way, `null` when it could not be fetched. */
  private readonly community = this.communityArt.answer

  /** The pictures that did not arrive: such a place stays, empty, with its credit. */
  private readonly lost = signal<ReadonlySet<string>>(new Set())

  readonly helper = ROBBIE_HELPER

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement

  constructor() {
    afterEveryRender(() => {
      this.markAsWritten()
      // The count without cookies is told that this card's page has a picture of fan art to show,
      // once the part is drawn with one: by one fixed name, and nothing of the picture.
      if (this.card && this.pictures.length)
        this.count.holds(this.card.id, 'view-fan-art')
    })
  }

  /**
   * Two elements of the template are held to their exact form by test/fan-art-section.test.mjs: the
   * sentence that the bird has no fan art, and the sentence of a picture that is shown by its
   * artist's permission. The template has no place there to say that the words are English inside
   * another language, so it is said here, on each of them, once the part is drawn.
   */
  private markAsWritten() {
    for (const element of this.host.querySelectorAll('.none'))
      markEnglish(element, 'content', this.english('No fan art for this bird yet.'))
    for (const element of this.host.querySelectorAll('.permission'))
      markEnglish(element, 'content', this.english(PERMISSION_CREDIT))
  }

  // Every card the part is handed asks for the file. The service has one request for a visit, so
  // this is a request only for the first card and for a card after a request that failed.
  ngOnChanges() {
    this.communityArt.art().subscribe()
  }

  get pictures(): FanArtPicture[] {
    return fanArtPictures(this.card.id, this.community())
  }

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, and on a card's own
  // address the page is drawn before the language file has arrived.
  words(text: string): string {
    return this.translate.transform(text)
  }

  /**
   * Whether a text of the part is shown in English inside another language: the language has no row
   * for it, or its translation has lost a place and is not used. The element that shows the text
   * says so (`appEnglish`); a line is English by its own words, whatever name fills its place.
   */
  english(text: string): boolean {
    const elsewhere = this.translate.language() !== DEFAULT_LANGUAGE
    return elsewhere && (this.translate.inEnglish(text) || withPlaces(text, this.words(text)) === text)
  }

  /** The last line of a player's credit: English where each of its parts that is a row is. */
  termsEnglish(picture: FanArtPicture): boolean {
    return this.english('adapted to fit the card') && (!!picture.licence || this.english(PERMISSION_CREDIT))
  }

  // The sentences with a place, for the template to ask about.
  readonly pictureWords = PICTURE_TEXT
  readonly playerWords = PLAYER_CREDIT
  readonly robbieWords = ROBBIE_CREDIT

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

  /** What a credit says in the place of a licence's name, for a picture that is shown by its artist's permission. */
  get permission(): string {
    return this.words(PERMISSION_CREDIT)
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
}
