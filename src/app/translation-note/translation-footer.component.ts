import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { Store } from '@ngrx/store'
import { Correction } from '../correction/correction-address'
import { LANGUAGE_WORDS } from '../language-words'
import { AppState } from '../store/app.interfaces'
import { hasMachineText } from '../store/machine-texts'
import { TranslatePipe } from '../translate.pipe'

/**
 * The footer's sentence about where a language's texts come from, and the way to the form for a
 * better wording with the language alone filled in. It is there only in a language whose file has
 * a text that a machine translated: in every other, and in English, the footer is as it was.
 *
 * The list's tiles carry no mark, so the sentence sends the reader to a card, whose note names the
 * texts. The mark in the sentence is drawn as the icon the note has, and named as the note is.
 */
@Component({
  standalone: false,
  selector: 'app-translation-footer',
  templateUrl: './translation-footer.component.html',
  styleUrls: ['./translation-footer.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TranslationFooterComponent {
  private translate = inject(TranslatePipe)
  private store = inject<Store<{ app: AppState }>>(Store)

  readonly WORDS = LANGUAGE_WORDS
  readonly machine = this.store.selectSignal(hasMachineText)
  /** What the form is told: the language, and nothing of a card. */
  readonly form = computed<Correction>(() => ({ language: this.translate.language() }))

  words(text: string): string {
    return this.translate.transform(text)
  }
}
