import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core'
import { WordsModule } from '../words.directive'
import { DailyTileComponent } from './daily-tile.component'
import { Tile } from './daily-tiles'

/**
 * One guess: the bird's picture and name and its seven tiles. The row can take the keyboard focus
 * and then says the whole row; each tile says its own sentence too.
 *
 * The picture and the name open the bird's card, and are one button for it: the picture is in the
 * button and the name is the button's label, which a browser presses the button for. They are not
 * one box, because on a phone the picture stands beside the name and the tiles both, and a box
 * around the picture and the name would lie over the tiles. The tiles are no part of it.
 */
@Component({
  selector: 'app-daily-row',
  imports: [DailyTileComponent, WordsModule],
  templateUrl: './daily-row.component.html',
  styleUrls: ['./daily-row.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyRowComponent {
  /** "Guess 3", or "Today's bird" for the row of the day's bird itself. */
  readonly label = input.required<string>()
  readonly name = input.required<string>()
  /** The bird's id: what ties the name to the button it is the label of. */
  readonly bird = input.required<number>()
  /** What the button is called: "Open the card of Barn Owl". */
  readonly opens = input.required<string>()
  readonly picture = input.required<string>()
  readonly tiles = input.required<Tile[]>()
  /** The row in one sentence. */
  readonly spoken = input.required<string>()
  /** A line under the name, for a guess that matches on every clue and is not the day's bird. */
  readonly note = input('')
  /**
   * Which of the label, the name, the note and the button's name are English shown in another
   * language: each then says so. The button holds a picture and no word, so its name is all it says.
   */
  readonly english = input<{ label: boolean, name: boolean, note: boolean, opens?: boolean }>({ label: false, name: false, note: false })
  /** The row has just been guessed: its tiles turn over one after another. */
  readonly fresh = input(false)
  /**
   * The picture did not arrive: without a connection the service worker has only the birds this
   * browser has been shown. Nothing is drawn in its place, as on a card of the list.
   */
  readonly pictureLost = signal(false)
  /** The button was pressed, or the name that is its label. */
  readonly open = output<void>()

  readonly openId = computed(() => `daily-open-${this.bird()}`)
  private readonly opener = viewChild.required<ElementRef<HTMLButtonElement>>('opener')

  /** Puts the keyboard on the row's button, where it was when the card was opened; the page stays where it is. */
  focusOpener() {
    this.opener().nativeElement.focus({ preventScroll: true })
  }
}
