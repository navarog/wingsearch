import { Component, input } from '@angular/core'
import { DAILY_NAME, DAILY_PATH, SHELL_WORDS } from './daily-route'

/**
 * The link to Birdle: its name, what it is and "Play". It is a door of the band at the page's head
 * (src/app/band), which draws it, above the list and above Birdle alike. It is all of the puzzle
 * that the list's first load carries: the page itself is fetched when it is opened (AppComponent).
 *
 * On Birdle it is the door of the page a visitor is on, and says so; a press there brings the page
 * to its top, as a press on "Cards" does on the list.
 *
 * In the head's thin form above the list (src/app/band/thin-head.component.ts) it is drawn a
 * second time, in a small form: the puzzle's name alone, with the line still said to a screen
 * reader.
 *
 * The count without cookies is told that it was pressed, like any control (`birdle-link`),
 * wherever it was pressed.
 */
@Component({
  standalone: false,
  selector: 'app-daily-link',
  templateUrl: './daily-link.component.html',
  styleUrls: ['./daily-link.component.scss']
})
export class DailyLinkComponent {
  readonly path = '/' + DAILY_PATH
  readonly name = DAILY_NAME
  readonly words = SHELL_WORDS

  /** Whether the page under the band is Birdle's, as the shell says it. */
  readonly current = input(false)
  /** Whether the door is the small one of the head's thin form: the name alone is drawn. */
  readonly small = input(false)

  /** The door was pressed. On Birdle the router is at the door's address already: the page goes to its top. */
  pressed() {
    if (this.current())
      window.scrollTo(0, 0)
  }
}
