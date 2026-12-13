import { Component } from '@angular/core'
import { DAILY_NAME, DAILY_PATH, SHELL_WORDS } from './daily-route'

/**
 * The link from the list to Birdle: its name, what it is and "Play". It is a door of the band at
 * the page's head (src/app/band), which draws it. It is all of the puzzle that the list's first
 * load carries: the page itself is fetched when it is opened (AppComponent).
 *
 * The count without cookies is told that it was pressed, like any control (`birdle-link`).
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
}
