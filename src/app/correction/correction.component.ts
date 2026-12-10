import { ChangeDetectionStrategy, Component, InjectionToken, Input, inject } from '@angular/core'
import { LANGUAGE_WORDS } from '../language-words'
import { TranslatePipe } from '../translate.pipe'
import { Correction, correctionAddress } from './correction-address'

/**
 * Opens an address in a tab of its own, which is told nothing of the page it was opened from. A
 * token, so that a spec can put a spy in its place: a spec must not open the form on GitHub.
 */
export const NEW_TAB = new InjectionToken<(address: string) => void>('new tab', {
  providedIn: 'root',
  factory: () => (address: string) => { window.open(address, '_blank', 'noopener,noreferrer') },
})

/**
 * "Suggest a better translation": the way from a text that is not a printed edition's to the form
 * for a better wording, with what the reader was looking at filled in.
 *
 * A button, and never a link. Its address holds the language, the card and the text shown, and a
 * tag that reports the address of a clicked link to another host would be told all three. So no
 * element of the page holds the address: it is put together when the button is pressed and opened
 * in a new tab.
 */
@Component({
  standalone: false,
  selector: 'app-correction',
  templateUrl: './correction.component.html',
  styleUrls: ['./correction.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CorrectionComponent {
  private translate = inject(TranslatePipe)
  private newTab = inject(NEW_TAB)

  /** What the form is told when the button is pressed. */
  @Input()
  form: Correction

  /** The id of the element that says which text the button is about, where one does. */
  @Input()
  about: string

  readonly WORDS = LANGUAGE_WORDS.suggest

  // Through the pipe's own function: the button can be on screen before a language file arrives.
  words(): string {
    return this.translate.transform(this.WORDS)
  }

  /** Whether the button's words are shown in English inside another language. */
  english(): boolean {
    return this.translate.inEnglish(this.WORDS)
  }

  open() {
    this.newTab(correctionAddress(this.form))
  }
}
