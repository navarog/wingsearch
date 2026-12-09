import { Component, Input, inject } from '@angular/core'
import { englishName } from '../fan-art/fan-art'
import { BirdCard } from '../store/app.interfaces'
import { DEFAULT_LANGUAGE } from '../store/languages'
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
 * The part around it says that it is English, so a text of the line that the language lacks says
 * nothing more. A text that the language has is not English: its element says the site's language,
 * as a word of the site's inside the part does (`BirdSideComponent.relabel()`).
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

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, and on a card's own
  // address the page is drawn before the language file has arrived.
  words(text: string): string {
    return this.translate.transform(text)
  }

  /**
   * The language a text is shown in where that is not English: the site's, for a text the language
   * has. Its element says so (`lang`), inside a part that says English.
   */
  spoken(text: string): string | null {
    const language = this.translate.language()
    return language !== DEFAULT_LANGUAGE && !this.translate.inEnglish(text) ? language : null
  }

  /**
   * Where a correction is sent: the form, with this card's English name and id filled in. The name
   * is the English one in every language, so the address holds nothing of the visitor.
   */
  get correctUrl(): string {
    return correctPageUrl(englishName(this.card.id) ?? this.card['Common name'], this.card.id)
  }
}
