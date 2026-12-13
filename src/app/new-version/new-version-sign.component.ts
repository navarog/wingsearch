import { Component, OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core'
import { CountDirective } from '../count.directive'
import { WordsModule } from '../words.directive'
import { NewVersion } from './new-version.service'

/** The sign's words, and what a screen reader is told when it appears. Rows of the translators' `Other` sheet. */
export const SIGN_WORDS = {
  ready: 'A new version is ready.',
  refresh: 'Refresh',
  told: 'A new version of the site is ready. The Refresh button loads it.',
} as const

let signs = 0

/**
 * The sign that a new version of the site is ready: one sentence and one button, "Refresh", which
 * loads the page again at its own address (new-version.service.ts decides when it is shown, and
 * loads the page by itself where nothing would be lost by that).
 *
 * It lies over the window's lower edge and is no part of the page's layout: nothing has room made
 * for it and nothing is moved by it. It does not take the keyboard, and it stays until it is pressed.
 * A screen reader is told once, politely, by a status line that is in the page before it has words.
 *
 * The shell has one and the bar of a card's page has one, because a card's page is a dialog that
 * keeps the Tab key inside itself: the one that was made last is on top and is the one that is
 * drawn. While the filters stand in the list's place in a narrow window the shell's is not drawn,
 * like everything else of the list's place: it is back when the cards are.
 */
@Component({
  selector: 'app-new-version-sign',
  imports: [WordsModule, CountDirective],
  templateUrl: './new-version-sign.component.html',
  styleUrls: ['./new-version-sign.component.scss'],
})
export class NewVersionSignComponent implements OnDestroy {
  private version = inject(NewVersion)

  readonly words = SIGN_WORDS
  /** The id of the sentence, which names the sign: two signs can be in the page, and an id stands once. */
  readonly saysId = `new-version-says-${++signs}`
  /** Drawn where a new version waits, by the sign that is on top. */
  readonly shown = computed(() => this.version.waits() && this.version.signs().at(-1) === this)
  /** Whether this sign's status line has its words: the first sign that shows tells, once for a page. */
  readonly tells = signal(false)

  constructor() {
    this.version.signs.update(signs => [...signs, this])
    this.version.follow()
    effect(() => {
      if (this.shown() && !this.version.told) {
        this.version.told = true
        untracked(() => this.tells.set(true))
      }
    })
  }

  ngOnDestroy(): void {
    this.version.signs.update(signs => signs.filter(sign => sign !== this))
  }

  refresh(): void {
    this.version.refresh()
  }
}
