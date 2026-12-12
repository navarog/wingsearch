import { ChangeDetectionStrategy, Component, EventEmitter, Output, computed, effect, inject } from '@angular/core'
import { CountService } from '../count.service'
import { LANGUAGE_WORDS } from '../language-words'
import { firstVisit } from '../store/language-choice'
import { DEFAULT_LANGUAGE, Language } from '../store/languages'
import { TranslatePipe } from '../translate.pipe'
import { SITE_LANGUAGES, ViewAddressService } from '../view-address.service'

/**
 * The one line of a first visit, under the search panel: what the site did with the browser's
 * language, and the way out of it. It is for a visitor who has not said which language they want:
 * no choice kept, no pick in this page view, no language named by the address the page opened at
 * (`firstVisit()` in store/language-choice.ts is the rule).
 *
 * Where the site shows the browser's language by itself (a language that a printed edition or a
 * reader stands behind), the line says so in that language, once its words are here, with two
 * buttons: "English", which is always that word, and "Keep" with the language's name. Where it does
 * not, the page is English and the line offers the browser's language with one button, in that
 * language where the list of languages has the sentence, marked with the language and its direction.
 * A language that is only listed gets neither, and a browser set to English sees no line.
 *
 * A press on a button is a choice, which the form is handed (`pick`), and the line goes with it. It
 * is a line and not a banner: it stands in the page, in the row under the search panel, and covers
 * nothing.
 */
@Component({
  standalone: false,
  selector: 'app-first-visit',
  templateUrl: './first-visit.component.html',
  styleUrls: ['./first-visit.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FirstVisitComponent {
  private translate = inject(TranslatePipe)
  private address = inject(ViewAddressService)
  private readonly list = inject(SITE_LANGUAGES)
  private count = inject(CountService)

  /** The code of the language a visitor chose with one of the line's buttons. */
  @Output()
  pick = new EventEmitter<string>()

  readonly WORDS = LANGUAGE_WORDS.firstVisit
  /** English, as the list has it: the word on the way out is that language's own name. */
  readonly ENGLISH = this.list.find(language => language.code === DEFAULT_LANGUAGE)

  /**
   * The line, or null. It goes by the language whose words are on screen, so the line that says
   * "shown in German" is there once the page is, and not while the German file is on its way or
   * when it could not be fetched.
   */
  readonly line = computed(() => firstVisit({
    list: this.list,
    visitor: this.address.visitor,
    language: this.translate.language(),
    said: this.address.saidLanguage(),
  }))

  constructor() {
    // The count without cookies is told that the line is drawn, by which of its two kinds it is:
    // never the language it is about, and nothing of what the browser asks for.
    effect(() => {
      const line = this.line()
      if (line)
        this.count.met('first-visit-line', line.kind)
    })
  }

  /**
   * A sentence that names a language: by the language's English name where the sentence is said in
   * English, and by its own name where the page's language has the sentence. Through the pipe's own
   * function: the line is on screen before a language file arrives.
   */
  words(text: string, language: Language): string {
    const inEnglish = this.translate.language() === DEFAULT_LANGUAGE || this.translate.inEnglish(text)
    return this.translate.transform(text, { language: inEnglish ? language.english : language.name })
  }

  /** Whether such a text is shown in English inside another language: the element that shows it says so. */
  english(text: string): boolean {
    return this.translate.inEnglish(text)
  }

  choose(code: string) {
    this.pick.emit(code)
  }
}
