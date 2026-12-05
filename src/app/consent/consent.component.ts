import { Component, EventEmitter, Output, inject } from '@angular/core'
import { AnalyticsService } from '../analytics.service'

@Component({
  standalone: false,
  selector: 'app-consent',
  templateUrl: './consent.component.html',
  styleUrls: ['./consent.component.scss']
})
export class ConsentComponent {
  private analytics = inject(AnalyticsService)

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
}
