import { Component, EventEmitter, Output, inject } from '@angular/core'
import { AnalyticsService } from '../analytics.service'
import { COUNT_WORDS, CountService } from '../count.service'
import { DEFAULT_LANGUAGE } from '../store/languages'
import { TranslatePipe, phrase } from '../translate.pipe'

@Component({
  standalone: false,
  selector: 'app-consent',
  templateUrl: './consent.component.html',
  styleUrls: ['./consent.component.scss']
})
export class ConsentComponent {
  private analytics = inject(AnalyticsService)
  private translate = inject(TranslatePipe)
  private count = inject(CountService)

  @Output()
  consentChange = new EventEmitter<'granted' | 'denied'>()

  accept() {
    this.analytics.accept()
    this.consentChange.emit('granted')
  }

  decline() {
    this.analytics.decline()
    this.consentChange.emit('denied')
  }

  /** What is asked: the question's one line. */
  heading(): string {
    return this.t(this.headingWords)
  }

  /**
   * The line's row. While visits are counted without cookies it names Google Analytics, which is
   * all that is left to ask about; where nothing is counted it is the question the site always had.
   */
  get headingWords(): string {
    return this.count.countsVisits ? COUNT_WORDS.heading : phrase('May we count your visit?')
  }

  /** Whether a text of the question is shown in English inside another language. */
  english(text: string): boolean {
    return this.elsewhere() && this.translate.inEnglish(text)
  }

  // A lookup that stands in for the site's in a spec may have `transform()` alone.
  private elsewhere(): boolean {
    return (this.translate.language?.() ?? DEFAULT_LANGUAGE) !== DEFAULT_LANGUAGE
  }

  // A method rather than the pure `translate` pipe, which would not re-run when the language
  // file arrives while the banner is already on screen.
  t(text: string): string {
    return this.translate.transform(text)
  }
}
