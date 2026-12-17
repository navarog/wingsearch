import { ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, inject, input } from '@angular/core'
import { CountService } from '../count.service'
import { TranslatePipe } from '../translate.pipe'
import { BAND_LOGO, HOME_WORDS, SITE_NAME } from './band.component'
import { HeadForm } from './head-form'

/**
 * A part of the head's thin form, in the search row of the list's page (December 2026): the twins
 * of the band's three things. The page's shell hands the search form two of these, which the form
 * draws in its row's two side columns (search.component.html): `name` before the search field,
 * and `doors` after it.
 *
 * - `name`, from 1024px of window: the site's name, a link to the list, as in the band. The line
 *   "Unofficial fan site" is the band's alone; the link's name for a screen reader still says it.
 * - `doors`, from 1240px: the logo's bird and beside it the doors in a small form, "Cards" and what
 *   the shell hands in, which is Birdle's door. The shell hands this part only while the doors are
 *   two: with a third door the thin head holds the name alone, and the bird and the doors stay the
 *   band's, as they do in a window narrower than 1240px.
 *
 * Both are laid out in both forms of the head and shown only while it is thin (HeadForm, which
 * says the phase): nothing of the row or of the page moves when they appear. The bird is the
 * band's own picture, the same file by its one address and the same rectangle of it, moved by
 * `transform` alone: it hops from its perch in the band to its place here, and home again. It is
 * decoration and takes no press.
 *
 * A press says to the count what a press of the band's twin says: `home-link`, `cards-link`, and
 * Birdle's door its own name.
 */
@Component({
  standalone: false,
  selector: 'app-thin-head',
  templateUrl: './thin-head.component.html',
  styleUrls: ['./thin-head.component.scss'],
  host: { '[class.of-name]': 'part() === "name"', '[class.of-doors]': 'part() === "doors"' },
})
export class ThinHeadComponent implements OnInit, OnDestroy {
  private translate = inject(TranslatePipe)
  private count = inject(CountService)
  private changes = inject(ChangeDetectorRef)
  private host = inject<ElementRef<HTMLElement>>(ElementRef)
  readonly head = inject(HeadForm)

  /** Which of the row's two side columns this is: the name's, before the field, or the bird's and the doors', after it. */
  readonly part = input.required<'name' | 'doors'>()

  readonly name = SITE_NAME
  readonly logo = `url(${BAND_LOGO})`

  ngOnInit() {
    this.head.join(this.part(), { root: this.host.nativeElement, draw: () => this.changes.detectChanges() })
  }

  ngOnDestroy() {
    this.head.join(this.part(), null)
  }

  /** What a screen reader calls the link to the list: the band's words for it. */
  homeName(): string {
    return this.translate.transform(HOME_WORDS)
  }

  /** A text of the interface as a plain string, for a binding that takes one. */
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** The list is where the visitor is: the page goes to its top. */
  toTop() {
    window.scrollTo(0, 0)
  }

  /** The door "Cards" was pressed. The thin head is the list's alone, so it is the door of the page a visitor is on. */
  toCards() {
    this.count.used('cards-link')
    this.toTop()
  }
}
