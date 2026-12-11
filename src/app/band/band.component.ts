import { Component, inject } from '@angular/core'
import { Store } from '@ngrx/store'
import { State, isRulingsUrl, selectUrl } from '../store/router'
import { TranslatePipe, phrase } from '../translate.pipe'

/** The site's name. A name is not translated, so no row of the translators' sheets holds it. */
export const SITE_NAME = 'Wingsearch'

/**
 * The picture the band's bird is cut from: the logo as the installed app has it, 512 by 512, in
 * which the drawing has the size it was drawn in. The band shows the rectangle that holds the bird
 * (band.component.scss). It is bound from here and not named in the stylesheet, so that the file
 * has the one address the app's manifest has for it (see "Two asset pipelines" in CLAUDE.md).
 */
export const BAND_LOGO = 'assets/icons/pwa/512-maskable-perch.png'

/**
 * The band at the head of the list's page: the site's name with "Unofficial fan site", which
 * together are one link to the list, the logo's bird, and the doors to the parts of the site.
 * The first door, "Cards", is the band's own. The others are handed in by the page's shell
 * (app.component.html): the link to Birdle, and before it the link to the rules question page
 * while the site has that page. They are made by the shell, in the shell's order, because the
 * rules link opens and closes its page and has to hear of an address before the list does.
 *
 * The link to the list and the door "Cards" lead to the list's own address. On the list the router
 * is at that address already, whatever is searched for and filtered (the view is no part of what
 * the router routes on), so a press moves nothing in the address and takes nothing away: it brings
 * the page to its top.
 */
@Component({
  standalone: false,
  selector: 'app-site-band',
  templateUrl: './band.component.html',
  styleUrls: ['./band.component.scss']
})
export class BandComponent {
  private translate = inject(TranslatePipe)
  private url = inject<Store<State>>(Store).selectSignal(selectUrl)

  readonly name = SITE_NAME
  readonly logo = `url(${BAND_LOGO})`
  readonly homeWords = phrase('{name}, unofficial fan site: all cards')

  /** Whether the page is the cards': every page the band is drawn on but the rules question page. */
  onCards(): boolean {
    return !isRulingsUrl(this.url() || '')
  }

  /** What a screen reader calls the link to the list: the site's name, what the site is and where the link leads. */
  homeName(): string {
    return this.translate.transform(this.homeWords, { name: SITE_NAME })
  }

  /** A text of the interface as a plain string, for a binding that takes one. */
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** The list is where the visitor is: the page goes to its top. */
  toTop() {
    window.scrollTo(0, 0)
  }
}
