import { Component, EventEmitter, Output, inject } from '@angular/core'
import { AnalyticsService } from '../analytics.service'
import { TranslatePipe } from '../translate.pipe'

@Component({
  standalone: false,
  selector: 'app-consent',
  templateUrl: './consent.component.html',
  styleUrls: ['./consent.component.scss']
})
export class ConsentComponent {
  private analytics = inject(AnalyticsService)
  private translate = inject(TranslatePipe)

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

  // A method rather than the pure `translate` pipe, which would not re-run when the language
  // file arrives while the banner is already on screen.
  t(text: string): string {
    return this.translate.transform(text)
  }
}
