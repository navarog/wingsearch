import { Component, ElementRef, Input, NgZone, OnDestroy, inject, signal } from '@angular/core'
import { TranslatePipe } from '../../translate.pipe'

/**
 * How long the sheet of a card's page may be empty on the screen before it says what is coming, in
 * milliseconds. A page whose files are here is shown within a few frames and says nothing.
 */
export const SAYS_SO_AFTER = 500

/** The one line of words the sign has. A row of the `Other` sheet, English until it is translated. */
export const LOADING = 'Loading…'

/** The class the sign gives itself when its half second begins to count (the stylesheet's `:host(.counting)`). */
export const COUNTING = 'counting'

/**
 * What the sheet of a card's page says while it waits for its symbols and its fonts: the card's
 * name and "Loading…", over the empty sheet. The page puts it in while its content is held back
 * (`arriving`) and takes it out when the page is shown.
 *
 * It is in the page from the first frame and is not seen then: it fades in `SAYS_SO_AFTER` after
 * the first frame in which the page can be seen, so a page that is shown sooner, which is every
 * page on an ordinary connection, never shows it. The wait is the delay of an animation of the
 * stylesheet and no timer of the page's: the browser goes on counting while the page's own code is
 * busy, which on a slow device it is for most of that half second. A timer started by the code
 * counted from when the code got to it, and came due only when the code had a moment for it: on
 * such a device the sign was up to half a second late.
 *
 * The animation begins in the sign's second frame (`COUNTING`), not in its first. A page is put
 * into the document in a frame in which it is not seen yet: its dialog fades in from the frame
 * after. A stylesheet's animation counts from the frame its element is first given its style in,
 * which is that unseen one, and how long the browser takes to draw that frame is the device's: with
 * the processor slowed four times it was 0.3 to 0.5 s, so the sign came 0.1 to 0.25 s after the
 * bar was first seen, and faintly on pages that were not late at all.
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
export class CardPageSignComponent implements OnDestroy {
  private translate = inject(TranslatePipe)
  private host: HTMLElement = inject(ElementRef).nativeElement
  private frame = 0

  readonly after = SAYS_SO_AFTER

  constructor() {
    // The class is the sign's own and changes nothing Angular draws, so the two frames are waited
    // for outside it, and the class is on in the frame it is set in.
    inject(NgZone).runOutsideAngular(() => {
      this.frame = requestAnimationFrame(() => {
        this.frame = requestAnimationFrame(() => this.host.classList.add(COUNTING))
      })
    })
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame)
  }

  /** The card's name, in the language the page has it in at the moment. */
  @Input()
  name: string

  /** Whether the name is English inside another language: the cards have no name for it there. */
  @Input()
  english = false

  /** What the status line says: nothing until the sign begins to show, and the line from then on. */
  readonly told = signal('')

  // Through the lookup's `transform()` and not `| translate`: the pipe is pure, so it would not run again
  // when the language file arrives, and on a card's own address the sign can be up before it has.
  get loading(): string {
    return this.translate.transform(LOADING)
  }

  /** Whether the line is English inside another language, which its element then says. */
  get loadingInEnglish(): boolean {
    return this.translate.inEnglish(LOADING)
  }

  /**
   * Whether what the status line was given is the English line. It is given its words once, so it
   * can hold the English ones on a site whose language arrived after them, and says so then.
   */
  toldInEnglish(): boolean {
    return this.told() === LOADING
  }

  // The sign has begun to show. Said once: the words are not set again when they change with the
  // visitor's language, which a screen reader would read as a second message.
  say() {
    if (!this.told())
      this.told.set(this.loading)
  }
}
