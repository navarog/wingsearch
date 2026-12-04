import { Component, OnInit, inject } from '@angular/core'
import { MatIconRegistry } from '@angular/material/icon'
import { DomSanitizer } from '@angular/platform-browser'
import { AnalyticsService } from './analytics.service'
import { CookiesService } from './cookies.service'
import { DEFAULT_LANGUAGE, languageCode } from './store/languages'
import { TranslatePipe } from './translate.pipe'

@Component({
  standalone: false,
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit {
  private cookies = inject(CookiesService)
  private analytics = inject(AnalyticsService)
  private translate = inject(TranslatePipe)

  title = 'wingsearch'
  displayConsent = false
  /** Reopened from the footer, the banner floats in the corner; on a first visit it is part of the page. */
  consentFloating = false

  constructor() {
    const registry = inject(MatIconRegistry)
    const sanitizer = inject(DomSanitizer)

    registry.addSvgIcon('externalLink', sanitizer.bypassSecurityTrustResourceUrl('assets/icons/svg/external-link.svg'))
  }

  ngOnInit(): void {
    // The language cookie is only ever written once the banner has been answered, so reading it
    // here needs no separate check. An old cookie may still hold a code the site once used.
    this.analytics.start(languageCode(this.cookies.getCookie('language')) || DEFAULT_LANGUAGE)
    this.displayConsent = this.analytics.consent === null
  }

  onConsentChange() {
    this.displayConsent = false
  }

  /** The footer link: show the banner again so the choice can be changed. */
  openConsent() {
    this.displayConsent = true
    this.consentFloating = true
  }

  t(text: string): string {
    return this.translate.transform(text)
  }
}
