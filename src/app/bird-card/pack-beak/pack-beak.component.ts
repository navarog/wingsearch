import { Component, Input, inject } from '@angular/core'
import { BirdCard } from '../../store/app.interfaces'
import { beakDirectionIcons, fanArtBeakDiffers } from '../../store/fan-art'
import { TranslatePipe } from '../../translate.pipe'

/**
 * The beak of a bird's Fan Art Pack card, on the bird's page, where it counts another way than the
 * beak of the regular card: both directions, and which of them the beak filter reads.
 *
 * It stands under the line that opens what the card says, where the page tells the card's own
 * facts, and it is a fact of a card the player may be holding, not of a picture. It stood in the
 * "Fan art" part once, under a heading and a credit of the pack's picture, which the site does
 * not have.
 *
 * For every other bird it draws nothing.
 */
@Component({
  standalone: false,
  selector: 'app-pack-beak',
  templateUrl: './pack-beak.component.html',
  styleUrls: ['./pack-beak.component.scss']
})
export class PackBeakComponent {
  private translate = inject(TranslatePipe)

  @Input()
  card: BirdCard

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, and on a card's own
  // address the page is drawn before the language file has arrived.
  words(text: string): string {
    return this.translate.transform(text)
  }

  // Getters rather than fields: the page hands the next card through the input.
  get differs(): boolean {
    return fanArtBeakDiffers(this.card)
  }

  get fanArtBeakIcons(): string {
    return beakDirectionIcons(this.card['Fan art beak direction'])
  }

  get regularBeakIcons(): string {
    return beakDirectionIcons(this.card['Beak direction'])
  }
}
