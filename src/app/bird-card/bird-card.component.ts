import { Component, ElementRef, OnDestroy, OnInit, Input, inject, signal } from '@angular/core'
import { Observable } from 'rxjs'
import { Store } from '@ngrx/store'
import { BirdCard, AppState, ExpansionType, PackType, englishOnly } from '../store/app.interfaces'
import { POWER_TITLES } from '../store/card-words'
import { TranslatePipe, phrase } from '../translate.pipe'
import { cardArtUrl } from '../store/asset-packs'
import { NearScreen } from '../near-screen'
import { beakDirectionIcons } from '../store/fan-art'

@Component({
  standalone: false,
  selector: 'app-bird-card',
  templateUrl: './bird-card.component.html',
  styleUrls: ['./bird-card.component.scss']
})
export class BirdCardComponent implements OnInit, OnDestroy {
  private translate = inject(TranslatePipe)
  private nearScreen = inject(NearScreen)
  private host = inject<ElementRef<HTMLElement>>(ElementRef)
  private store = inject<Store<{
    app: AppState;
}>>(Store)

  @Input()
  card: BirdCard

  /**
   * Whether the card draws its beak mark. The card of a bird's page always does. A card of the
   * list does while a beak filter is on (`beakFilterOn` of the store, which the list reads once and
   * hands to its cards), and no other card does: the mark is no part of the printed card's layout.
   */
  @Input()
  showBeakDirection = false

  /**
   * For a card of the list: the bird's picture is asked for when the card comes near the screen
   * and not before (near-screen.ts). Every other card paints its bird at once: the card of a
   * bird's page, of the puzzle's reveal and of a link's preview picture is in sight when it is drawn.
   */
  @Input()
  artWhenNear = false

  /** Whether the card paints its bird yet. */
  readonly paintsBird = signal(true)
  private endWait = () => {}

  assetPack$: Observable<string>

  parameters$: { [key: string]: { Value: unknown }}

  habitats: string[]
  eggs: any[]
  wingspan: string

  /** What a habitat's symbol stands for at the top of the card, by the habitat's name in the card data. */
  readonly habitatBirds = {
    Forest: phrase('forest birds'),
    Grassland: phrase('grassland birds'),
    Wetland: phrase('wetland birds'),
  }

  readonly englishOnly = englishOnly

  /** A text of the interface as a plain string, for a binding that takes one. */
  words(text: string): string {
    return this.translate.transform(text)
  }

  ngOnInit(): void {
    this.habitats = ['Wetland', 'Grassland', 'Forest'].filter(h => this.card[h])
    this.eggs = Array(this.card['Egg limit'])
    this.wingspan = this.card.Wingspan + (this.card.Wingspan !== '*' ? 'cm' : '')
    this.assetPack$ = this.store.select(({ app }) => app.assetPack)
    if (this.artWhenNear) {
      this.paintsBird.set(false)
      this.endWait = this.nearScreen.watch(this.host.nativeElement, () => this.paintsBird.set(true))
    }
    this.store.select(({ app }) => app.parameters)
      .subscribe(parameters =>
      {
        this.parameters$ = parameters
      })
  }

  buildFoodCostString() {
    const food = {
      invertebrate: this.card.Invertebrate,
      seed: this.card.Seed,
      fruit: this.card.Fruit,
      fish: this.card.Fish,
      rodent: this.card.Rodent,
      nectar: this.card.Nectar,
      wild: this.card['Wild (food)']
    }

    return (this.card['* (food cost)'] ? '*' : '') + Object.entries(food)
      .reduce((acc, val) => ([...acc, ...Array.from({ length: val[1] }, () => `[${val[0]}]`)]), [])
      .join(this.card['/ (food cost)'] ? '/' : '+') || '[no-food]'
  }

  resolveNestType() {
    const nestMap = { wild: 'star', none: null }

    return Object.keys(nestMap).includes(this.card['Nest type']) ? nestMap[this.card['Nest type']] : this.card['Nest type'].toLowerCase()
  }

  getPowerIcon() {
    const powerMap = {
      Predator: '[predator]',
      Flocking: '[flocking]',
      'Bonus card': '[bonus_cards]'
    }
    return Object.entries(powerMap).map(([key, value]) => this.card[key] ? `<span>${value}</span>` : '').join('')
  }

  getPowerTitle() {
    const title = POWER_TITLES[this.card.Color]
    // Said in English where the language has no words for it, and marked so.
    const mark = this.translate.inEnglish(title) ? ' lang="en" dir="ltr"' : ''
    return `<span class="intro"${mark}>${this.translate.transform(title)}: </span>`
  }

  // The ceiling appFitText starts its search from, as a share of the card's height. Longer text
  // starts smaller so there is less distance to shrink. These are the same fractions the template
  // used to multiply `cardHeight` by; `cqh` is 1% of the card, so 0.039 became 3.9cqh.
  get powerFontSize(): string {
    const charCount = this.card['Power text']?.replace(/\[.*?\]/g, '1').length || 0
    if (charCount <= 100) {
      return '3.9cqh'
    }
    if (charCount > 100 && charCount <= 150) {
      return '3.6cqh'
    }
    if (charCount > 150 && charCount <= 200) {
      return '3.3cqh'
    }
    return '3.1cqh'
  }

  ngOnDestroy(): void {
    this.endWait()
  }

  /**
   * The card's picture, as the style of its wrapper: the chosen pack's where it has this bird, else
   * the silhouette. None yet for a card of the list that has not come near the screen.
   */
  getBirdSilhouette(assetPack: string): string | null {
    return this.paintsBird() ? `background-image: url(${cardArtUrl(assetPack, this.card.id)})` : null
  }

  /**
   * What the beak mark shows: the printed card's direction, which is what the beak filter reads,
   * whatever picture the card is painted with. A historical plate is never mirrored and may face
   * the other way, and a silhouette may not show which way its bird faces. A bird that faces
   * neither way gets both icons struck through rather than no icon: a card without a mark would
   * say nothing, and the picture beside it does face some way.
   */
  get printedBeak(): { icons: string, neither: boolean } {
    const icons = beakDirectionIcons(this.card['Beak direction'])
    return { icons: icons || '[beak_pointing_left][beak_pointing_right]', neither: !icons }
  }

  /**
   * Five or six eggs are three rows, which fill the left column of a card of the list: there the
   * mark stands beside the last row of eggs and not under it (the stylesheet says where).
   */
  get eggsFillColumn(): boolean {
    return this.card['Egg limit'] > 4
  }

  displayName(card: BirdCard): string {
    const showBonusCardsMatchSymbols: boolean = this.parameters$['Show bonus cards match symbols'].Value as unknown as boolean
    let bonusIcons = ''
    if (showBonusCardsMatchSymbols) {
      if (card.Anatomist) {
        bonusIcons += ' [anatomist]'
      }
      if (card.Cartographer) {
        bonusIcons += ' [cartographer]'
      }
      if (card.Historian) {
        bonusIcons += ' [historian]'
      }
      if (card.Photographer) {
        bonusIcons += ' [photographer]'
      }
    }
    return card['Common name'] + ' ' + bonusIcons
  }

  isExpansion(): boolean {
    const packNames: string[] = Object.values(ExpansionType)
    return packNames.includes(this.card.Set)
  }

  // Flavor text gets no fitting pass, so two buckets carry it: 85 characters is where the larger
  // size starts to spill out of the footer.
  get flavorFontSize(): string {
    const charCount = this.card['Flavor text'].length
    if (charCount < 85) {
      return '2.5cqh'
    }
    return '2.3cqh'
  }

  getSwiftStartIcon(): string {
    const iconMap = {
      [ExpansionType.Core]: 'swift_start_core',
      [ExpansionType.Asia]: 'swift_start_asia',
    }
    return this.card['Swift Start'] ? iconMap[this.card.Set] || '' : ''
  }

  isPromo(): boolean {
    const packNames: string[] = Object.values(PackType)
    return packNames.includes(this.card.Set)
  }

  /** The name of the card's promo pack, as the lookup knows it. */
  packTitle() {
    const packTitleMap = {
      promoAsia: phrase('Additional Asian Avians'),
      promoUK: phrase('British Birds'),
      promoCA: phrase('Birds of Canada / Oiseaux du Canada'),
      promoEurope: phrase('Birds of Continental Europe'),
      promoNZ: phrase('Birds of New Zealand / Ngā Manu o Aotearoa'),
      promoUS: phrase('Birds of U.S.A.')
    }

    return packTitleMap[this.card.Set]
  }

  getPackIcon() {
    const iconMap = {
      [PackType.promoAsia]: 'promo_asia',
      [PackType.promoCA]: 'promo_ca',
      [PackType.promoEurope]: 'promo_europe',
      [PackType.promoNZ]: 'promo_nz',
      [PackType.promoUS]: 'promo_us',
      [PackType.promoUK]: 'promo_uk'
    }

    return iconMap[this.card.Set] || ''
  }
}
