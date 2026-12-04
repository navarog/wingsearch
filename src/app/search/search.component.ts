import { Component, OnInit, ViewChild, inject } from '@angular/core'
import { Store } from '@ngrx/store'
import { search, bonusCardSearch, changeLanguage, resetLanguage, changeAssetPack } from '../store/app.actions'
import { AppState, BonusCard } from '../store/app.interfaces'
import { Observable } from 'rxjs'
import { Options } from '@angular-slider/ngx-slider'
import { FormControl } from '@angular/forms'
import { MatAutocompleteSelectedEvent, MatAutocompleteTrigger } from '@angular/material/autocomplete'
import { hasModifierKey } from '@angular/cdk/keycodes'
import { CookiesService } from '../cookies.service'
import { MatDialog } from '@angular/material/dialog'
import { LanguageDialogComponent } from './language-dialog/language-dialog.component'
import { AssetPackDialogComponent } from './asset-pack-dialog/asset-pack-dialog.component'
import { AnalyticsService } from '../analytics.service'

@Component({
  standalone: false,
  selector: 'app-search',
  templateUrl: './search.component.html',
  styleUrls: ['./search.component.scss']
})
export class SearchComponent implements OnInit {
  private store = inject<Store<{
    app: AppState;
}>>(Store)
  private cookies = inject(CookiesService)
  dialog = inject(MatDialog)
  private analytics = inject(AnalyticsService)

  constructor() {
    const store = this.store
    const cookies = this.cookies

    this.filteredBonusCards = this.store.select(({ app }) => app.activeBonusCards)
    this.bonusCards = this.store.select(({ app }) => app.bonusCards)
    this.rulingCards = this.store.select(({ app }) => app.displayedStats.rulingCards)
    this.fanArtCards = this.store.select(({ app }) => app.displayedStats.fanArtCards)
    this.query = {
      ...this.query,
      expansion: {
        core: cookies.getCookie('expansion.core') !== '0',
        european: cookies.getCookie('expansion.european') !== '0',
        oceania: cookies.getCookie('expansion.oceania') !== '0',
        asia: cookies.getCookie('expansion.asia') !== '0',
        americas: cookies.getCookie('expansion.americas') !== '0',
      },
      promoPack: {
        promoAsia: cookies.getCookie('expansion.promoAsia') !== '0',
        promoCA: cookies.getCookie('expansion.promoCA') !== '0',
        promoEurope: cookies.getCookie('expansion.promoEurope') !== '0',
        promoNZ: cookies.getCookie('expansion.promoNZ') !== '0',
        promoUK: cookies.getCookie('expansion.promoUK') !== '0',
        promoUS: cookies.getCookie('expansion.promoUS') !== '0',
      }
    }

    this.selectedExpansions = Object.entries(this.query.expansion).reduce((acc, entry) => entry[1] ? [...acc, entry[0]] : acc, [])
    store.dispatch(search(this.query))
  }

  readonly supportedLanguages = [
    { value: 'de', display: 'Deutsch' },
    { value: 'dk', display: 'dansk' },
    { value: 'en', display: 'English' },
    { value: 'es', display: 'Español' },
    { value: 'fr', display: 'Français' },
    { value: 'jp', display: '日本語' },
    { value: 'lt', display: 'lietuvių' },
    { value: 'nl', display: 'Nederlands' },
    { value: 'pl', display: 'Polski' },
    { value: 'pt', display: 'Português' },
    { value: 'tr', display: 'Türkçe' },
    { value: 'uk', display: 'українська' },
  ]

  readonly supportedExpansions = [
    { value: 'core', display: 'Base game' },
    { value: 'european', display: 'European expansion' },
    { value: 'oceania', display: 'Oceania expansion' },
    { value: 'asia', display: 'Asia' },
    { value: 'americas', display: 'Americas expansion' },
  ]

  readonly assetPacks = [
    { value: 'silhouette', display: 'Silhouettes' },
    { value: 'robbie', display: 'Robbie\'s birds' },
    { value: 'diffusion', display: 'Stable Diffusion'}
  ]

  query = {
    main: '',
    bonus: [],
    stats: {
      habitat: {
        forest: 0,
        grassland: 0,
        wetland: 0
      },
      birds: true,
      hummingbirds: true,
      bonuses: true,
      // Off by default: the rulings view adds a second corpus to the results rather than filtering the
      // cards, so a player who has not asked for it sees exactly what they saw before (issue #46).
      rulings: false,
    },
    expansion: {
      core: true,
      european: true,
      oceania: true,
      asia: true,
      americas: true,
    },
    promoPack: {
      promoAsia: true,
      promoCA: true,
      promoEurope: true,
      promoNZ: true,
      promoUK: true,
      promoUS: true
    },
    eggs: {
      min: 0,
      max: 6
    },
    points: {
      min: 0,
      max: 9
    },
    wingspan: {
      min: 0,
      max: 500
    },
    foodCost: {
      min: 0,
      max: 3
    },
    colors: {
      brown: true,
      pink: true,
      white: true,
      teal: true,
      yellow: true
    },
    food: {
      invertebrate: 0,
      seed: 0,
      fruit: 0,
      fish: 0,
      rodent: 0,
      nectar: 0,
      'no-food': 0,
      'wild (food)': 0
    },
    nest: {
      bowl: true,
      cavity: true,
      ground: true,
      none: true,
      platform: true,
      wild: true
    },
    beak: {
      left: true,
      right: true
    },
    // Narrows rather than adds, and says nothing about which sets a player owns, so unlike the
    // expansions and promo packs it is not kept in a cookie and Reset clears it.
    fanArt: false
  }

  bonusControl = new FormControl()

  filteredBonusCards: Observable<BonusCard[]>
  bonusCards: Observable<BonusCard[]>
  rulingCards: Observable<number>
  fanArtCards: Observable<number>

  canFitStats: boolean

  // ariaLabel/ariaLabelHigh name the two handles of each range; without them ngx-slider names
  // them "ngx-slider" and "ngx-slider-max".
  eggOptions: Options = {
    showTicksValues: true,
    ariaLabel: 'Fewest eggs',
    ariaLabelHigh: 'Most eggs',
    stepsArray: Array.from(Array(7).keys()).map(key => ({ value: key }))
  }

  pointOptions: Options = {
    showTicksValues: true,
    ariaLabel: 'Fewest points',
    ariaLabelHigh: 'Most points',
    stepsArray: Array.from(Array(10).keys()).map(key => ({ value: key }))
  }

  wingspanOptions: Options = {
    showTicksValues: true,
    ariaLabel: 'Smallest wingspan',
    ariaLabelHigh: 'Largest wingspan',
    stepsArray: [0, 30, 40, 50, 65, 75, 100, 500].map(key => ({ value: key })),
    translate: value => {
      if (value === 0) { return 'min' }
      else if (value === 500) { return 'max' }
      else { return value.toString() }
    }
  }

  foodCostOptions: Options = {
    showTicksValues: true,
    ariaLabel: 'Lowest food cost',
    ariaLabelHigh: 'Highest food cost',
    stepsArray: Array.from(Array(4).keys()).map(key => ({ value: key })),
  }

  eggs = {
    min: 0,
    max: 6
  }

  points = {
    min: 0,
    max: 9
  }

  wingspan = {
    min: 0,
    max: 500
  }

  foodCost = {
    min: 0,
    max: 3
  }

  language = 'en'
  selectedExpansions = ['core', 'european', 'oceania', 'asia', 'americas']
  assetPack = 'silhouette'

  @ViewChild(MatAutocompleteTrigger)
  autocomplete: MatAutocompleteTrigger

  swiftStartEnabled(): boolean {
    return this.query.expansion.core
      || this.query.expansion.asia
  }

  tealColorEnabled(): boolean {
    return this.query.expansion.european
      || this.query.expansion.asia
      || this.query.expansion.americas
      || this.query.promoPack.promoAsia
      || this.query.promoPack.promoCA
      || this.query.promoPack.promoEurope
      || this.query.promoPack.promoNZ
      || this.query.promoPack.promoUK
      || this.query.promoPack.promoUS
  }

  yellowColorEnabled(): boolean {
    return this.query.expansion.oceania
      || this.query.expansion.asia
      || this.query.expansion.americas
      || this.query.promoPack.promoAsia
      || this.query.promoPack.promoCA
      || this.query.promoPack.promoEurope
      || this.query.promoPack.promoNZ
      || this.query.promoPack.promoUK
      || this.query.promoPack.promoUS
  }

  nectarEnabled(): boolean {
    return this.query.expansion.oceania
      || this.query.expansion.americas
      || this.query.promoPack.promoAsia
      || this.query.promoPack.promoNZ
  }

  ngOnInit(): void {
    this.canFitStats = window.innerWidth >= 600
    this.bonusControl.valueChanges.subscribe(() => this.onBonusChange())
    if (this.cookies.hasConsent())
      this.language = this.cookies.getCookie('language') || this.language
    this.assetPack = this.cookies.getCookie('assetPack') || this.assetPack
  }

  onQueryChange() {
    this.store.dispatch(search(this.query))
  }

  onBonusChange() {
    this.store.dispatch(bonusCardSearch({ bonus: this.query.bonus, bonusfield: this.bonusControl.value, expansion: this.query.expansion }))
  }

  // The search field and its clear button sit inside the panel's header, and the header opens or
  // closes the panel on every Enter and Space keydown that reaches it (and cancels the key, so
  // the clear button never cleared). A key comes from the control that has the focus, never from
  // the header's empty space, so both keys stop at the header's title, whatever in it they came
  // from: Space types a space, Enter has nothing to start because the list already follows the
  // typing, and on the clear button they press the button.
  onKeyDown(event: KeyboardEvent) {
    if (event.key !== ' ' && event.key !== 'Enter') {
      return
    }
    event.stopPropagation()
    // Where the main pointer is a finger, an on-screen keyboard lies over the list, and its
    // Enter key means "show me": the field gives up the focus, which puts the keyboard away.
    // Only the plain Enter, the one the header used to act on. Not Enter with Shift, Ctrl, Alt
    // or Meta held, which did nothing before. Not an Enter that belongs to an input method,
    // where it picks a candidate: that one is marked as composing, or carries keyCode 229.
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !hasModifierKey(event)
      && !event.isComposing && event.keyCode !== 229 && window.matchMedia('(pointer: coarse)').matches) {
      event.target.blur()
    }
  }

  onResize() {
    this.canFitStats = window.innerWidth >= 600
  }

  onStatsChange(stats) {
    this.query.stats = stats
    this.onQueryChange()
  }

  // The other stats toggles are the stats bar's own; this one lives in the filter form, so it
  // goes through the same handler by hand.
  toggleRulings() {
    this.onStatsChange({ ...this.query.stats, rulings: !this.query.stats.rulings })
  }

  clearFilter() {
    this.eggs = { min: 0, max: 6 }
    this.points = { min: 0, max: 9 }
    this.wingspan = { min: 0, max: 500 }
    this.foodCost = { min: 0, max: 3 }
    this.query = {
      ...this.query,
      main: '',
      bonus: [],
      stats: {
        habitat: { forest: 0, grassland: 0, wetland: 0 },
        birds: true,
        hummingbirds: true,
        bonuses: true,
        rulings: false
      },
      eggs: { ...this.eggs },
      points: { ...this.points },
      wingspan: { ...this.wingspan },
      foodCost: { ...this.foodCost },
      colors: { brown: true, pink: true, white: true, teal: true, yellow: true },
      food: { invertebrate: 0, seed: 0, fruit: 0, fish: 0, rodent: 0, nectar: 0, 'wild (food)': 0, 'no-food': 0 },
      nest: { bowl: true, cavity: true, ground: true, none: true, platform: true, wild: true },
      beak: { left: true, right: true },
      fanArt: false
    }
    this.bonusControl.setValue('')
    this.onBonusChange()
    this.onQueryChange()
  }

  onEggsChange() {
    this.query = { ...this.query, eggs: { ...this.eggs } }
    this.onQueryChange()
  }

  onPointsChange() {
    this.query = { ...this.query, points: { ...this.points } }
    this.onQueryChange()
  }

  onWingspanChange() {
    this.query = { ...this.query, wingspan: { ...this.wingspan } }
    this.onQueryChange()
  }

  onFoodCostChange() {
    this.query = { ...this.query, foodCost: { ...this.foodCost } }
    this.onQueryChange()
  }

  addBonus(event: MatAutocompleteSelectedEvent) {
    this.query = { ...this.query, bonus: [...this.query.bonus, event.option.value] }
    this.bonusControl.setValue('')
    this.onBonusChange()
    this.onQueryChange()
  }

  removeBonus(bonus: number) {
    this.query = { ...this.query, bonus: this.query.bonus.filter(id => id !== bonus) }
    this.onBonusChange()
    this.onQueryChange()
  }

  openPanel() {
    this.autocomplete.openPanel()
  }

  togglePack(promoPack: string) {
    this.query = {
      ...this.query,
      promoPack: {
        ...this.query.promoPack, [promoPack]: !this.query.promoPack[promoPack]
      }
    }

    Object.entries(this.query.promoPack).forEach(entry =>
      this.cookies.setCookie(`expansion.${entry[0]}`, entry[1] ? '1' : '0', 365)
    )

    this.onQueryChange()
  }

  togglePower(color: string) {
    this.query = { ...this.query, colors: { ...this.query.colors, [color]: !this.query.colors[color] } }
    this.onQueryChange()
  }

  toggleFood(food: string) {
    this.query = { ...this.query, food: { ...this.query.food, [food]: (this.query.food[food] + 1) % 3 } }
    this.onQueryChange()
  }

  toggleNest(nest: string) {
    this.query = { ...this.query, nest: { ...this.query.nest, [nest]: !this.query.nest[nest] } }
    this.onQueryChange()
  }

  toggleBeak(beak: string) {
    this.query = { ...this.query, beak: { ...this.query.beak, [beak]: !this.query.beak[beak] } }
    this.onQueryChange()
  }

  toggleFanArt() {
    this.query = { ...this.query, fanArt: !this.query.fanArt }
    this.onQueryChange()
  }

  languageChange(language: string) {
    if (language === 'en') {
      this.cookies.deleteCookie('language')
      this.store.dispatch(resetLanguage({ expansion: this.query.expansion }))
    } else {
      this.cookies.setCookie('language', language, 180)
      this.store.dispatch(changeLanguage({ language, expansion: this.query.expansion, promoPack: this.query.promoPack }))
    }

    this.analytics.setLanguage(language)
  }

  openLanguageDialog() {
    this.dialog.open(LanguageDialogComponent, { closeOnNavigation: true, maxWidth: 'min(700px, 80vw)' })
  }

  assetPackChange(assetPack: string) {
    if (assetPack === 'silhouette') {
      this.cookies.deleteCookie('assetPack')
      this.store.dispatch(changeAssetPack({ assetPack }))
    } else {
      this.cookies.setCookie('assetPack', assetPack, 180)
      this.store.dispatch(changeAssetPack({ assetPack }))
      this.dialog.open(AssetPackDialogComponent, { closeOnNavigation: true, maxWidth: 'min(700px, 80vw)', data: {assetPack} })
    }
  }

  // The text alternatives of the icons in the language and expansion choices: the same names the
  // open list prints beside each icon.
  currentLanguageDisplay() {
    return this.supportedLanguages.find(l => l.value === this.language)?.display ?? this.language
  }

  expansionDisplay(value: string) {
    return this.supportedExpansions.find(e => e.value === value)?.display ?? value
  }

  currentAssetPackDisplay() {
    return this.assetPacks.find(a => a.value === this.assetPack).display
  }

  expansionChange(selectedExpansions: string[]) {
    this.query = {
      ...this.query,
      // @ts-ignore
      expansion: {
        ...Object.keys(this.query.expansion).reduce((acc, val) => ({ ...acc, [val]: false }), {}),
        ...selectedExpansions.reduce((acc, val) => ({ ...acc, [val]: true }), {})
      }
    }

    Object.entries(this.query.expansion).forEach(entry =>
      this.cookies.setCookie(`expansion.${entry[0]}`, entry[1] ? '1' : '0', 365)
    )

    this.onBonusChange()
    this.onQueryChange()
  }
}
