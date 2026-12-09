import { Component, EventEmitter, Output, inject } from '@angular/core'
import { AnalyticsService } from '../analytics.service'
import { COUNT_WORDS, CountSentence, CountService, countLines } from '../count.service'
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

  /** What is asked. With visits counted without cookies, only Google Analytics is left to ask about. */
  heading(): string {
    return this.t(this.headingWords)
  }

  /** The heading's row: the question about Google Analytics alone while visits are counted without cookies. */
  get headingWords(): string {
    return this.count.countsVisits ? COUNT_WORDS.heading : phrase('May we count your visit?')
  }

  /** Visits are counted without cookies: the question has its line about that, and is wider for it. */
  get counting(): boolean {
    return this.count.countsVisits
  }

  /**
   * What is counted whatever the answer, sentence by sentence, or nothing where nothing is. Each
   * sentence says for itself whether it is English inside another language.
   */
  counted(): CountSentence[] {
    const elsewhere = this.elsewhere()
    return countLines(this.count, text => this.t(text)).map(({ text, english }) => ({ text, english: elsewhere && english }))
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
