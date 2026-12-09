import { Component, HostBinding, Input, inject } from '@angular/core'
import { englishName } from '../fan-art/fan-art'
import { BirdCard } from '../store/app.interfaces'
import { TranslatePipe } from '../translate.pipe'
import { correctPageUrl } from './bird-page-forms'

/**
 * One quiet line after the part "The bird" of a bird's page: the link to the form anyone can
 * correct or add to that part with (`.github/ISSUE_TEMPLATE/bird-page-correction.yml`).
 *
 * The line is the site's and no part of the part's markup, which is a page that was made and
 * passed elsewhere. The page hands it to the frame of the part (`BirdSideComponent.after`), which
 * puts it after the part when the part is drawn and takes it away with it.
 *
 * The part around it says that it is English. The line's words are the site's, so its element
 * says the site's language, and a text of it that the language lacks says English again.
 */
@Component({
  standalone: false,
  selector: 'app-correct-page',
  templateUrl: './correct-page.component.html',
  styleUrls: ['./correct-page.component.scss']
})
export class CorrectPageComponent {
  private translate = inject(TranslatePipe)

  @Input()
  card: BirdCard

  @HostBinding('attr.lang')
  get lang(): string {
    return this.translate.language()
  }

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
   * Where a correction is sent: the form, with this card's English name and id filled in. The name
   * is the English one in every language, so the address holds nothing of the visitor.
   */
  get correctUrl(): string {
    return correctPageUrl(englishName(this.card.id) ?? this.card['Common name'], this.card.id)
  }
}
