import { Component, Input, inject } from '@angular/core'
import { englishName } from '../fan-art/fan-art'
import { BirdCard } from '../store/app.interfaces'
import { TranslatePipe } from '../translate.pipe'
import { proposePageUrl } from './bird-page-forms'

/**
 * What the page of a bird or a hummingbird has in the place of the part "The bird", while the site
 * has no such part for it: the part's heading, the sentence that there is no page about the bird
 * yet, and the link to the form anyone can propose one with
 * (`.github/ISSUE_TEMPLATE/bird-page.yml`).
 *
 * The page decides who has it (`BirdCardDetailComponent.proposable`), from the list of the birds
 * that have the part, which is in the bundle: nothing is asked for, and nothing arrives later.
 *
 * It draws no box of its own (`display: contents`): its one section is laid out as a part of the
 * page's sheet, after what the card says and before the fan art. Nothing above it arrives after
 * the page is shown, so it never moves; what stands from the fan art on can.
 */
@Component({
  standalone: false,
  selector: 'app-propose-page',
  templateUrl: './propose-page.component.html',
  styleUrls: ['./propose-page.component.scss']
})
export class ProposePageComponent {
  private translate = inject(TranslatePipe)

  @Input()
  card: BirdCard

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, and on a card's own
  // address the page is drawn before the language file has arrived.
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** Whether a text is shown in English inside another language; its element says so (`appEnglish`). */
  english(text: string): boolean {
    return this.translate.inEnglish(text)
  }

  /**
   * Where a page is proposed: the form, with this card's English name and id filled in. The name is
   * the English one in every language, so the address holds nothing of the visitor.
   */
  get proposeUrl(): string {
    return proposePageUrl(englishName(this.card.id) ?? this.card['Common name'], this.card.id)
  }
}
