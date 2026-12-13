import { Component, Input, inject } from '@angular/core'
import { TranslatePipe } from '../../translate.pipe'
import { Tile } from '../filter-tiles'
import { enterOnce } from '../three-states'

/**
 * A tile of the filters: a button with a picture and a word under it. It says what it is set to
 * in three ways at once, and never by colour alone: by `aria-pressed`, by its name, and by a word
 * on the picture's corner.
 *
 *   0  not a filter: no word on the corner
 *   1  on: "on" on the corner, and the name ends ", on"
 *   2  turned round, the birds that have it are left out: "not" on the corner, the word under the
 *      picture struck through, and the name is "{name} excluded"
 *
 * The third state is only where the filter has three (a habitat, a food). The picture itself is
 * the same in every state. A tile whose filter has no picture shows words in the picture's place.
 */
@Component({
  standalone: false,
  // The host is the button itself, so that a template sets its click, its count and its place as on any button.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'button[appFilterTile]',
  templateUrl: './filter-tile.component.html',
  styleUrls: ['./filter-tile.component.scss'],
  host: {
    type: 'button',
    class: 'tile',
    '[class.wide]': 'wide',
    '[attr.aria-pressed]': 'state !== 0',
    '[attr.data-state]': 'state',
    '[attr.aria-label]': 'label()',
    '(keydown.enter)': 'once($event)',
  },
})
export class FilterTileComponent {
  private translate = inject(TranslatePipe)

  @Input({ required: true, alias: 'appFilterTile' }) tile: Tile
  @Input() state = 0
  /** How many cards of the list it stands for: a small second line under the word. */
  @Input() count: number | null = null
  /** A picture that is wider than it is high (a power colour). */
  @Input() wide = false
  /** The name, where it is more than the tile's own: a pack's, the beak that points neither way. */
  @Input() named: string | null = null

  /**
   * The name a screen reader says. It begins with what the tile is called, with the number of cards
   * before it where the tile has one, and ends with its state. Left out, a habitat's name has no
   * number: the list has none of those birds then.
   */
  label(): string {
    const name = this.named ?? this.translate.transform(this.tile.name)
    if (this.state === 2)
      return this.translate.transform('{food} excluded', { food: name })
    const counted = this.count === null ? name : `${this.count} ${name}`
    return this.state === 1 ? `${counted}, ${this.translate.transform('on')}` : counted
  }

  /** A browser clicks a button at every repeat of an Enter that is held: one press is one click. */
  once(event: Event) {
    enterOnce(event)
  }
}
