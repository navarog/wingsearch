import { ChangeDetectorRef, Component, DestroyRef, ElementRef, computed, effect, inject, input, untracked, viewChild } from '@angular/core'
import { Store } from '@ngrx/store'
import { CountService } from '../count.service'
import { State, isRulingsUrl, selectUrl } from '../store/router'
import { TranslatePipe, phrase } from '../translate.pipe'
import { HeadForm } from './head-form'

/** The site's name. A name is not translated, so no row of the translators' sheets holds it. */
export const SITE_NAME = 'Wingsearch'

/**
 * The picture the band's bird is cut from: the logo as the installed app has it, 512 by 512, in
 * which the drawing has the size it was drawn in. The band shows the rectangle that holds the bird
 * (band.component.scss). It is bound from here and not named in the stylesheet, so that the file
 * has the one address the app's manifest has for it (see "Two asset pipelines" in CLAUDE.md).
 */
export const BAND_LOGO = 'assets/icons/pwa/512-maskable-perch.png'

/** What a screen reader calls the link with the site's name, in the band and in the head's thin form. */
export const HOME_WORDS = phrase('Wingsearch, unofficial fan site: all cards')

/**
 * The band at the head of the page, the list's and Birdle's alike: the site's name with "Unofficial
 * fan site", which together are one link to the list, the logo's bird, and the doors to the parts
 * of the site. The first door, "Cards", is the band's own. The others are handed in by the page's
 * shell (app.component.html): the link to Birdle, and before it the link to the rules question
 * page while the site has that page. They are made by the shell, in the shell's order, because the
 * rules link opens and closes its page and has to hear of an address before the list does.
 *
 * Above the list, in a window from 1024px wide, the band is the head's tall form, and its name,
 * bird and doors have twins in the search row for the thin form (ThinHeadComponent). The band
 * draws the two lines that say which form the head has, and shows what the form leaves it: while
 * the head is thin its name is not shown, said or given the keyboard, and neither are its bird and
 * its doors where the thin head has them (HeadForm says all of it).
 *
 * The link to the list and the door "Cards" lead to the list's own address. On the list the router
 * is at that address already, whatever is searched for and filtered (the view is no part of what
 * the router routes on), so a press moves nothing in the address and takes nothing away: it brings
 * the page to its top. On Birdle they are the way to the list, and the band's doors are the way
 * between the two pages. (On a touch screen a finger that drags the page sideways is a second way,
 * which leads where the door leads and tells the count no name, a door's neither: page-swipe.)
 */
@Component({
  standalone: false,
  selector: 'app-site-band',
  templateUrl: './band.component.html',
  styleUrls: ['./band.component.scss']
})
export class BandComponent {
  private translate = inject(TranslatePipe)
  private count = inject(CountService)
  private url = inject<Store<State>>(Store).selectSignal(selectUrl)
  private head = inject(HeadForm)
  private changes = inject(ChangeDetectorRef)

  /**
   * Whether the page under the band is Birdle's. The shell says it, which draws that page: read from
   * the address at once, before the router has looked at it, so the band never says of the list that
   * a visitor is on it while the puzzle is drawn.
   */
  readonly puzzle = input(false)

  readonly name = SITE_NAME
  readonly logo = `url(${BAND_LOGO})`
  readonly homeWords = HOME_WORDS

  /** Whether the head has a thin form to go with this band: above the list, in a window wide enough for it. */
  readonly watched = computed(() => this.head.named() && !this.puzzle())
  /** The head's form, as the band shows it: tall wherever the head has no thin form. */
  readonly form = computed(() => this.watched() ? this.head.phase() : 'tall')
  /** Whether the head is thin or on its way there: the band's name is then the thin head's. */
  readonly thin = computed(() => this.watched() && this.head.thin())
  /** Whether the bird and the doors are the thin head's while the head is thin. */
  readonly flies = computed(() => this.watched() && this.head.flies())
  private readonly thinLine = viewChild<ElementRef<HTMLElement>>('thinLine')
  private readonly tallLine = viewChild<ElementRef<HTMLElement>>('tallLine')

  constructor() {
    this.head.stage({ root: inject<ElementRef<HTMLElement>>(ElementRef).nativeElement, draw: () => this.changes.detectChanges() })
    // The two lines are in the page only while the head has a thin form: the form is watched by them, or not at all.
    effect(() => {
      const thin = this.thinLine()?.nativeElement
      const tall = this.tallLine()?.nativeElement
      untracked(() => this.head.watch(thin && tall ? { thin, tall } : null))
    })
    inject(DestroyRef).onDestroy(() => {
      this.head.watch(null)
      this.head.stage(null)
    })
  }

  /** Whether the page is the cards': every page the band is drawn on but Birdle's and the rules question page. */
  onCards(): boolean {
    return !this.puzzle() && !isRulingsUrl(this.url() || '')
  }

  /** What a screen reader calls the link to the list: the site's name, what the site is and where the link leads. */
  homeName(): string {
    return this.translate.transform(this.homeWords)
  }

  /** A text of the interface as a plain string, for a binding that takes one. */
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** The list is where the visitor is: the page goes to its top. */
  toTop() {
    window.scrollTo(0, 0)
  }

  /**
   * The door "Cards" was pressed. One door says two names to the count without cookies, so the band
   * tells it and no `appCount` on the door does: on Birdle the door is the way back to the list,
   * which had that name while it was a link of the puzzle's own page, and on the list it is the
   * door of the page a visitor is on. Which page it is, is read at the press, before the router
   * has gone anywhere.
   */
  toCards() {
    const onPuzzle = this.puzzle()
    this.count.used(onPuzzle ? 'birdle-to-list' : 'cards-link')
    this.toTop()
  }
}
