import { Component, Input } from '@angular/core'
import { BirdCard, BonusCard, englishOnly, isBonusCard, isHummingbirdCard } from '../../store/app.interfaces'
import { Phrases } from '../../phrase'

/** The kind of a card, as the head of its page says it. */
const KINDS = {
  bird: 'Bird card',
  hummingbird: 'Hummingbird card',
  bonus: 'Bonus card',
} satisfies Phrases

/** A card's set by the name the filters give it: an expansion, or a promo pack. */
const SETS = {
  core: 'Base game',
  european: 'European expansion',
  oceania: 'Oceania expansion',
  asia: 'Asia',
  americas: 'Americas expansion',
  promoAsia: 'Additional Asian Avians',
  promoUK: 'British Birds',
  promoCA: 'Birds of Canada',
  promoEurope: 'Birds of Continental Europe',
  promoNZ: 'Birds of New Zealand',
  promoUS: 'Birds of U.S.A.',
} satisfies Phrases

/** The file of a promo pack's own mark, which stands after the mark all the packs share. */
const PACK_MARKS: { [set: string]: string } = {
  promoAsia: 'promo_asia',
  promoUK: 'promo_uk',
  promoCA: 'promo_ca',
  promoEurope: 'promo_europe',
  promoNZ: 'promo_nz',
  promoUS: 'promo_us',
}

/**
 * The head of a card's page: one line with the kind of card, the mark of its expansion or of its
 * promo pack and that set's name, then the card's name, which is the page's one heading of the
 * first rank and the name of the dialog the page is, and for a bird its scientific name and, where
 * the card data has one, its native name.
 */
@Component({
  standalone: false,
  selector: 'app-card-page-head',
  templateUrl: './card-page-head.component.html',
  styleUrls: ['./card-page-head.component.scss']
})
export class CardPageHeadComponent {
  @Input()
  card: BirdCard | BonusCard

  /** The id of the heading: the dialog is named by it (`ariaLabelledBy`). */
  @Input()
  titleId: string

  get kind(): string {
    return isBonusCard(this.card) ? KINDS.bonus : isHummingbirdCard(this.card) ? KINDS.hummingbird : KINDS.bird
  }

  /** The set's name, a text of the translators' sheet; nothing for a set the filters do not name. */
  get set(): string {
    return SETS[this.card.Set] ?? ''
  }

  /** The file of the pack's own mark, for a card of a promo pack. */
  get pack(): string {
    return PACK_MARKS[this.card.Set] ?? ''
  }

  get name(): string {
    return isBonusCard(this.card) ? this.card['Bonus card'] : this.card['Common name']
  }

  /** Whether the name is the English one inside another language: the language's file has none for this card. */
  get englishName(): boolean {
    return englishOnly(this.card, isBonusCard(this.card) ? 'Bonus card' : 'Common name')
  }

  get scientific(): string {
    return isBonusCard(this.card) ? '' : this.card['Scientific name']
  }

  get native(): string {
    return isBonusCard(this.card) ? '' : this.card['Native name'] ?? ''
  }
}
