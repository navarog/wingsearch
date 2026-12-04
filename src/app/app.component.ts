import { Component, ElementRef, Injector, OnInit, ViewChild, afterNextRender, inject } from '@angular/core'
import { MatIconRegistry } from '@angular/material/icon'
import { DomSanitizer } from '@angular/platform-browser'
import { AnalyticsService } from './analytics.service'
import { CookiesService } from './cookies.service'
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
  private injector = inject(Injector)

  @ViewChild('footerConsent', { read: ElementRef })
  private footerConsent?: ElementRef<HTMLElement>

  title = 'wingsearch'
  displayConsent = false
  /** Where the banner is: under the search panel on a first visit, under the footer when reopened. */
  consentInFooter = false

  constructor() {
    const registry = inject(MatIconRegistry)
    const sanitizer = inject(DomSanitizer)

    registry.addSvgIcon('externalLink', sanitizer.bypassSecurityTrustResourceUrl('assets/icons/svg/external-link.svg'))
  }

  ngOnInit(): void {
    // The language cookie is only ever written once the banner has been answered, so reading it
    // here needs no separate check.
    this.analytics.start(this.cookies.getCookie('language') || 'en')
    this.displayConsent = this.analytics.consent === null
  }

  onConsentChange() {
    this.displayConsent = false
  }

  /** The footer link: show the banner again so the choice can be changed. */
  openConsent() {
    this.displayConsent = true
    this.consentInFooter = true
    // It is added below the footer, which is the bottom of the page, so bring it on screen.
    afterNextRender(() => this.footerConsent?.nativeElement.scrollIntoView({ block: 'nearest' }), { injector: this.injector })
  }

  t(text: string): string {
    return this.translate.transform(text)
  }
}
