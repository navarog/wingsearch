import { Component, Input, inject, signal } from '@angular/core'
import { TranslatePipe } from '../../translate.pipe'

/**
 * How long the sheet of a card's page may be empty on the screen before it says what is coming, in
 * milliseconds. A page whose files are here is shown within a few frames and says nothing.
 */
export const SAYS_SO_AFTER = 500

/** The one line of words the sign has. A row of the `Other` sheet, English until it is translated. */
export const LOADING = 'Loading…'

/**
 * What the sheet of a card's page says while it waits for its symbols and its fonts: the card's
 * name and "Loading…", over the empty sheet. The page puts it in while its content is held back
 * (`arriving`) and takes it out when the page is shown.
 *
 * It is in the page from the first frame and is not seen then: it fades in `SAYS_SO_AFTER` after
 * that frame, so a page that is shown sooner, which is every page on an ordinary connection, never
 * shows it. The wait is the delay of an animation of the stylesheet and no timer of the page's:
 * the browser counts it from the frame it first drew the page in, and goes on counting while the
 * page's own code is busy, which on a slow device it is for most of that half second. A timer
 * started by the code counted from when the code got to it, and came due only when the code had a
 * moment for it: on such a device the sign was up to half a second late.
 *
 * A screen reader is told the line once, when the sign begins to show (`animationstart`), by a
 * status line that is in the page before it has words. The sign itself is for the eye.
 *
 * It lies over the page and is no part of its layout: nothing has room made for it and nothing is
 * moved by it. Its words are set in a font the device has, because the page's own faces are among
 * what is still on its way.
 */
@Component({
  standalone: false,
  selector: 'app-card-page-sign',
  templateUrl: './card-page-sign.component.html',
  styleUrls: ['./card-page-sign.component.scss']
})
export class CardPageSignComponent {
  private translate = inject(TranslatePipe)

  readonly after = SAYS_SO_AFTER

  /** The card's name, in the language the page has it in at the moment. */
  @Input()
  name: string

  /** What the status line says: nothing until the sign begins to show, and the line from then on. */
  readonly told = signal('')

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, so it would not run again
  // when the language file arrives, and on a card's own address the sign can be up before it has.
  get loading(): string {
    return this.translate.transform(LOADING)
  }

  // The sign has begun to show. Said once: the words are not set again when they change with the
  // visitor's language, which a screen reader would read as a second message.
  say() {
    if (!this.told())
      this.told.set(this.loading)
  }
}
