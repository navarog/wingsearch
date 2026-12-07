import { ChangeDetectorRef, Component, ElementRef, Injector, OnInit, ViewChild, afterNextRender, inject } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { Store } from '@ngrx/store'
import { search, bonusCardSearch, changeLanguage, resetLanguage, changeAssetPack } from '../store/app.actions'
import { AppState, BonusCard, SearchQuery, Understood } from '../store/app.interfaces'
import { stillTyped } from '../store/sentence-search'
import { AddressView, RANGE_STEPS, defaultQuery } from '../store/view-address'
import { choose, everything, showsEverything } from '../store/filter-choice'
import { ViewAddressService } from '../view-address.service'
import { Observable } from 'rxjs'
import { Options } from '@angular-slider/ngx-slider'
import { FormControl } from '@angular/forms'
import { MatAutocompleteSelectedEvent, MatAutocompleteTrigger } from '@angular/material/autocomplete'
import { hasModifierKey } from '@angular/cdk/keycodes'
import { CookiesService } from '../cookies.service'
import { LOCAL_PACKS } from '../store/local-packs'
import { MatDialog } from '@angular/material/dialog'
import { LanguageDialogComponent } from './language-dialog/language-dialog.component'
import { AssetPackDialogComponent } from './asset-pack-dialog/asset-pack-dialog.component'
import { AnalyticsService } from '../analytics.service'
import { DEFAULT_ASSET_PACK, PLATES, SILHOUETTES } from '../store/asset-packs'
import { fanArtFilter } from '../store/fan-art-filter'
import { TranslatePipe } from '../translate.pipe'
import { showsRow } from './understood/understood.component'

@Component({
  standalone: false,
  selector: 'app-search',
  templateUrl: './search.component.html',
  styleUrls: ['./search.component.scss', './filter-rows.scss'],
  // While the row of chips shows anything, what follows the form follows the row: the page's shell
  // does not pull the links up into the room under the panel then (app.component.scss).
  host: { '[class.with-chips]': 'showsRow()' }
})
export class SearchComponent implements OnInit {
  private store = inject<Store<{
    app: AppState;
}>>(Store)
  private cookies = inject(CookiesService)
  dialog = inject(MatDialog)
  private analytics = inject(AnalyticsService)
  private host: ElementRef<HTMLElement> = inject(ElementRef)
  private injector = inject(Injector)
  private address = inject(ViewAddressService)
  private changeDetector = inject(ChangeDetectorRef)
  private translate = inject(TranslatePipe)

  constructor() {
    const store = this.store

    this.filteredBonusCards = this.store.select(({ app }) => app.activeBonusCards)
    this.bonusCards = this.store.select(({ app }) => app.bonusCards)
    this.rulingCards = this.store.select(({ app }) => app.displayedStats.rulingCards)
    this.fanArtCards = this.store.select(({ app }) => app.displayedStats.fanArtCards)
    this.understood = this.store.select(({ app }) => app.understood)
    // The view the address asks for: on the plain address, nothing filtered and the sets and
    // language the visitor keeps in cookies.
    this.take(this.address.current)
    store.dispatch(search(this.query))
    // Bonus cards a link has chosen are no longer among the ones on offer.
    if (this.query.bonus.length)
      this.onBonusChange()
    this.address.moved.pipe(takeUntilDestroyed()).subscribe(view => this.onMoved(view))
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

  // The "Bird display" select, which the form shows only while the search text is `images`. The
  // names are translated by `assetPackName`; only the plates' is in the translation sheets.
  readonly assetPacks = [
    { value: SILHOUETTES, display: 'Silhouettes' },
    { value: 'robbie', display: 'Robbie\'s birds' },
    { value: PLATES, display: 'Historical plates' },
    ...LOCAL_PACKS, // packs that only a local build has; the public site has none (store/local-packs.ts)
  ]

  // The buttons of the filter rows, in the order they stand. `icon` is the file in assets/icons/png
  // that draws the button, `name` what a screen reader calls it, and `eventLabel` what Analytics is
  // told with a click: all of them as they were when each button was written out in the template
  // (five of the promo packs have always sent an empty label).
  readonly powerButtons = ['brown', 'pink', 'white', 'teal', 'yellow']

  readonly foodButtons = [
    { food: 'invertebrate', icon: 'invertebrate', eventLabel: 'invertebrate' },
    { food: 'seed', icon: 'seed', eventLabel: 'seed' },
    { food: 'fruit', icon: 'fruit', eventLabel: 'fruit' },
    { food: 'fish', icon: 'fish', eventLabel: 'fish' },
    { food: 'rodent', icon: 'rodent', eventLabel: 'rodent' },
    { food: 'nectar', icon: 'nectar', eventLabel: 'nectar' },
    { food: 'wild (food)', icon: 'wild', eventLabel: 'wild' },
    { food: 'no-food', icon: 'no-food', eventLabel: 'no-food' },
  ]

  readonly nestButtons = [
    { nest: 'bowl', icon: 'bowl', name: 'bowl nest' },
    { nest: 'cavity', icon: 'cavity', name: 'cavity nest' },
    { nest: 'ground', icon: 'ground', name: 'ground nest' },
    { nest: 'platform', icon: 'platform', name: 'platform nest' },
    { nest: 'wild', icon: 'star', name: 'wild nest' },
    { nest: 'none', icon: 'none', name: 'no nest' },
  ]

  readonly beakButtons = [
    { beak: 'left', icon: 'beak_pointing_left', name: 'beak pointing left' },
    { beak: 'right', icon: 'beak_pointing_right', name: 'beak pointing right' },
  ]

  readonly packButtons = [
    { pack: 'promoAsia', icon: 'promo_asia', name: 'Additional Asian Avians', eventLabel: 'promoAsia' },
    { pack: 'promoUK', icon: 'promo_uk', name: 'British Birds', eventLabel: '' },
    { pack: 'promoCA', icon: 'promo_ca', name: 'Birds of Canada', eventLabel: '' },
    { pack: 'promoEurope', icon: 'promo_europe', name: 'Birds of Continental Europe', eventLabel: '' },
    { pack: 'promoNZ', icon: 'promo_nz', name: 'Birds of New Zealand', eventLabel: '' },
    { pack: 'promoUS', icon: 'promo_us', name: 'Birds of U.S.A.', eventLabel: '' },
  ]

  // The form as a first visit shows it; the constructor puts the address's view in its place.
  query: SearchQuery = defaultQuery()

  bonusControl = new FormControl()

  filteredBonusCards: Observable<BonusCard[]>
  bonusCards: Observable<BonusCard[]>
  rulingCards: Observable<number>
  fanArtCards: Observable<number>
  // How the reducer read the search box as a sentence, or null when it did not (see sentence-search.ts).
  understood: Observable<Understood>
  readonly showsRow = this.store.selectSignal(({ app }) => showsRow(app.understood))

  canFitStats: boolean

  // ariaLabel/ariaLabelHigh name the two handles of each range; without them ngx-slider names
  // them "ngx-slider" and "ngx-slider-max".
  eggOptions: Options = {
    showTicksValues: true,
    ariaLabel: 'Fewest eggs',
    ariaLabelHigh: 'Most eggs',
    stepsArray: RANGE_STEPS.eggs.map(value => ({ value }))
  }

  pointOptions: Options = {
    showTicksValues: true,
    ariaLabel: 'Fewest points',
    ariaLabelHigh: 'Most points',
    stepsArray: RANGE_STEPS.points.map(value => ({ value }))
  }

  wingspanOptions: Options = {
    showTicksValues: true,
    ariaLabel: 'Smallest wingspan',
    ariaLabelHigh: 'Largest wingspan',
    stepsArray: RANGE_STEPS.wingspan.map(value => ({ value })),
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
    stepsArray: RANGE_STEPS.foodCost.map(value => ({ value })),
  }

  // What the sliders are bound to; copied into the query when a handle is let go.
  eggs = { ...this.query.eggs }
  points = { ...this.query.points }
  wingspan = { ...this.query.wingspan }
  foodCost = { ...this.query.foodCost }

  language = 'en'
  selectedExpansions = ['core', 'european', 'oceania', 'asia', 'americas']
  assetPack = DEFAULT_ASSET_PACK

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

  // The buttons a row shows: a power colour or a food that no switched-on set has is left out.
  offeredPowers(): string[] {
    return this.powerButtons.filter(color =>
      (color !== 'teal' || this.tealColorEnabled()) && (color !== 'yellow' || this.yellowColorEnabled()))
  }

  offeredFoods() {
    return this.foodButtons.filter(button => button.food !== 'nectar' || this.nectarEnabled())
  }

  // Whether a row takes anything out of the list. Such a row marks what it keeps and shows the
  // button that takes its filter away.
  powerFilters(): boolean {
    return !showsEverything(this.query.colors, this.offeredPowers())
  }

  nestFilters(): boolean {
    return !showsEverything(this.query.nest, this.nestButtons.map(button => button.nest))
  }

  beakFilters(): boolean {
    return !showsEverything(this.query.beak, this.beakButtons.map(button => button.beak))
  }

  foodFilters(): boolean {
    return Object.values(this.query.food).some(state => state !== 0)
  }

  ngOnInit(): void {
    this.canFitStats = window.innerWidth >= 600
    this.bonusControl.valueChanges.subscribe(() => this.onBonusChange())
    const stored = this.cookies.getCookie('assetPack')
    if (this.assetPacks.some(pack => pack.value === stored))
      this.assetPack = stored
    else if (stored)
      this.forgetAssetPack()
  }

  // A stored choice of a pack this build does not have: the public site once offered a pack that
  // only a local build has now. The visitor is back on the default display, in the store as well,
  // and the choice is taken away. The select wrote it on the folder of the list's address, which
  // is the base path; a visit that starts at a card's address is in another folder, so the cookie
  // is deleted on both. Taking a stored value away needs no answer to the cookie question.
  private forgetAssetPack() {
    const base = new URL('.', document.baseURI).pathname.replace(/(.)\/$/, '$1')
    this.cookies.deleteCookie('assetPack', true)
    this.cookies.setCookie('assetPack', '', -1, true, base)
    this.store.dispatch(changeAssetPack({ assetPack: this.assetPack }))
  }

  onQueryChange() {
    // A removed chip stays plain text for as long as its words are in the box, and no longer:
    // typed again later, or after the box was cleared, they are read as the filter again.
    if (this.query.asText?.length) {
      const asText = stillTyped(this.query.main, this.query.asText)
      if (asText.length !== this.query.asText.length)
        this.query = { ...this.query, asText }
    }
    this.store.dispatch(search(this.query))
    this.address.show({ query: this.query, language: this.language })
  }

  /** Puts a view the address asks for into the form. */
  private take({ query, language }: AddressView) {
    this.query = query
    this.eggs = { ...query.eggs }
    this.points = { ...query.points }
    this.wingspan = { ...query.wingspan }
    this.foodCost = { ...query.foodCost }
    this.selectedExpansions = Object.entries(query.expansion).reduce((acc, entry) => entry[1] ? [...acc, entry[0]] : acc, [])
    this.language = language
  }

  /** Back or Forward reached an entry with another view: show it, without adding an entry. */
  private onMoved(view: AddressView) {
    const language = this.language
    this.take(view)
    this.store.dispatch(search(this.query))
    this.onBonusChange()
    if (this.language !== language)
      this.showLanguage(this.language)
    // Not an event of this component's template, so nothing else tells Angular to draw it again.
    this.changeDetector.markForCheck()
  }

  private showLanguage(language: string) {
    if (language === 'en')
      this.store.dispatch(resetLanguage({ expansion: this.query.expansion }))
    else
      this.store.dispatch(changeLanguage({ language, expansion: this.query.expansion, promoPack: this.query.promoPack }))
  }

  /**
   * Removes a chip: the words it was read from are searched as plain text from here on. The panel's
   * own controls are not involved -- a sentence never sets them (see `searchSentence` in the reducer).
   * `index` is the chip's place in the row, which is where the keyboard focus goes next. `touch` says a
   * finger removed the chip.
   */
  readAsText(words: string, index: number, touch = false) {
    this.query = { ...this.query, asText: [...(this.query.asText ?? []), words] }
    this.onQueryChange()
    // The button that had the focus is gone. Leaving the focus on nothing would send a keyboard or
    // screen reader user back to the top of the page, so it goes to the chip now in that place, or
    // to the search box after the last one. Not after a tap, though: a phone opens its keyboard for a
    // focused text box, over the result the tap was made to see.
    afterNextRender(() => {
      const chips = this.host.nativeElement.querySelectorAll<HTMLElement>('.understood-chip')
      const next = chips[Math.min(index, chips.length - 1)]
        || (touch ? null : this.host.nativeElement.querySelector<HTMLElement>('input'))
      next?.focus()
    }, { injector: this.injector })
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
    // Everything but the sets, which say what the player owns rather than what they are looking for.
    // The removed chips go with the text they were read from.
    this.take({
      query: { ...defaultQuery(), expansion: this.query.expansion, promoPack: this.query.promoPack },
      language: this.language,
    })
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
    const on = !this.query.promoPack[promoPack]
    this.query = {
      ...this.query,
      promoPack: {
        ...this.query.promoPack, [promoPack]: on
      }
    }

    // The cookies keep the visitor's own packs with this one switched, not the view's: when the
    // view came from a link, its other packs are the link's and are not the visitor's to keep.
    this.address.home.promoPack = { ...this.address.home.promoPack, [promoPack]: on }
    Object.entries(this.address.home.promoPack).forEach(entry =>
      this.cookies.setCookie(`expansion.${entry[0]}`, entry[1] ? '1' : '0', 365)
    )

    this.onQueryChange()
  }

  // Power colour, nest type and beak: a bird has exactly one of each, and the row says which of them
  // are in the list. With all of them in it, a click keeps the one that was clicked (filter-choice.ts).
  togglePower(color: string) {
    this.query = { ...this.query, colors: choose(this.query.colors, color, this.offeredPowers()) }
    this.onQueryChange()
  }

  toggleFood(food: string) {
    this.query = { ...this.query, food: { ...this.query.food, [food]: (this.query.food[food] + 1) % 3 } }
    this.onQueryChange()
  }

  toggleNest(nest: string) {
    this.query = { ...this.query, nest: choose(this.query.nest, nest, this.nestButtons.map(button => button.nest)) }
    this.onQueryChange()
  }

  // The one row where switching off the last value does not bring everything back: neither left nor
  // right is a list of its own, the birds whose beak points neither way.
  toggleBeak(beak: string) {
    this.query = { ...this.query, beak: choose(this.query.beak, beak, this.beakButtons.map(button => button.beak), 'nothing') }
    this.onQueryChange()
  }

  /**
   * Takes one row's filter away. The button that was pressed goes with it, so the focus moves to the
   * row's first button: left on nothing, a keyboard would start again at the top of the page.
   */
  clearRow(row: 'colors' | 'food' | 'nest' | 'beak', event: Event) {
    this.query = { ...this.query, [row]: row === 'food' ? defaultQuery().food : everything(this.query[row]) }
    this.onQueryChange()
    const first = (event.currentTarget as HTMLElement).closest('.filter-row')?.querySelector<HTMLElement>('[role="button"]')
    first?.focus({ preventScroll: true })
  }

  // The buttons of the filter rows are spans, which a key does not press by itself. Enter and Space
  // click the button, so that the keyboard does everything a click does (Analytics is told by a
  // listener for clicks), once for each press: a key held down repeats.
  press(event: Event) {
    // Space would scroll the page, and goes on scrolling it while the key is held down.
    event.preventDefault()
    if (!(event as KeyboardEvent).repeat) {
      (event.currentTarget as HTMLElement).click()
    }
  }

  // Whether the form has the Fan Art Pack switch at all (store/fan-art-filter.ts).
  get hasFanArtFilter(): boolean {
    return fanArtFilter()
  }

  toggleFanArt() {
    // The switch is the only thing that calls this, and it is not drawn while the filter is hidden.
    if (!this.hasFanArtFilter)
      return
    this.query = { ...this.query, fanArt: !this.query.fanArt }
    this.onQueryChange()
  }

  languageChange(language: string) {
    if (language === 'en')
      this.cookies.deleteCookie('language')
    else
      this.cookies.setCookie('language', language, 180)
    this.showLanguage(language)

    this.analytics.setLanguage(language)

    // The visitor's own choice from here on, and not a step that Back should undo.
    this.address.home.language = language
    this.address.show({ query: this.query, language }, false)
  }

  openLanguageDialog() {
    this.dialog.open(LanguageDialogComponent, { closeOnNavigation: true, maxWidth: 'min(700px, 80vw)' })
  }

  // Remembered like the language: only a choice that differs from the default is stored, so the
  // default can change later for everyone who never chose. Every pack but the silhouettes says
  // what it is in a dialog.
  assetPackChange(assetPack: string) {
    this.assetPack = assetPack
    if (assetPack === DEFAULT_ASSET_PACK)
      this.cookies.deleteCookie('assetPack')
    else
      this.cookies.setCookie('assetPack', assetPack, 180)
    this.store.dispatch(changeAssetPack({ assetPack }))
    if (assetPack !== SILHOUETTES)
      this.dialog.open(AssetPackDialogComponent, { closeOnNavigation: true, maxWidth: 'min(700px, 80vw)', data: {assetPack} })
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

  // A pack's name in the site's language, for the closed field and for the list. A method and not
  // `| translate` in the template: that pipe is pure, so it does not run again when the language
  // file arrives or the language is changed, and the select can be on screen through both (a page
  // opened at `?find=images` draws it before the file is there).
  assetPackName(display: string): string {
    return this.translate.transform(display)
  }

  expansionChange(selectedExpansions: string[]) {
    const before = this.query.expansion
    this.query = {
      ...this.query,
      // @ts-ignore
      expansion: {
        ...Object.keys(this.query.expansion).reduce((acc, val) => ({ ...acc, [val]: false }), {}),
        ...selectedExpansions.reduce((acc, val) => ({ ...acc, [val]: true }), {})
      }
    }

    // As in togglePack: only what the visitor has just switched goes into what they keep.
    const own = { ...this.address.home.expansion }
    Object.keys(before).filter(name => before[name] !== this.query.expansion[name])
      .forEach(name => own[name] = this.query.expansion[name])
    this.address.home.expansion = own
    Object.entries(own).forEach(entry =>
      this.cookies.setCookie(`expansion.${entry[0]}`, entry[1] ? '1' : '0', 365)
    )

    this.onBonusChange()
    this.onQueryChange()
  }
}
