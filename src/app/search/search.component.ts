import {
  AfterViewInit, ChangeDetectorRef, Component, DestroyRef, ElementRef, Injector, OnInit, ViewChild, afterNextRender, computed, inject,
  signal
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { Store } from '@ngrx/store'
import { search, bonusCardSearch, changeLanguage, resetLanguage, changeAssetPack } from '../store/app.actions'
import { AppState, BonusCard, SearchQuery, Understood, englishOnly } from '../store/app.interfaces'
import { stillTyped } from '../store/sentence-search'
import { AddressView, RANGE_STEPS, defaultQuery } from '../store/view-address'
import { choose, everything, showsEverything } from '../store/filter-choice'
import { ViewAddressService } from '../view-address.service'
import { Observable } from 'rxjs'
import { LabelType, Options } from '@angular-slider/ngx-slider'
import { FormControl } from '@angular/forms'
import { MatAutocompleteSelectedEvent, MatAutocompleteTrigger } from '@angular/material/autocomplete'
import { InputModalityDetector } from '@angular/cdk/a11y'
import { hasModifierKey } from '@angular/cdk/keycodes'
import { CookiesService } from '../cookies.service'
import { LOCAL_PACKS } from '../store/local-packs'
import { MatDialog } from '@angular/material/dialog'
import { MAT_TOOLTIP_DEFAULT_OPTIONS } from '@angular/material/tooltip'
import { AssetPackDialogComponent } from './asset-pack-dialog/asset-pack-dialog.component'
import { AnalyticsService } from '../analytics.service'
import { CountService } from '../count.service'
import { DEFAULT_ASSET_PACK, PLATES, SILHOUETTES } from '../store/asset-packs'
import { fanArtFilter } from '../store/fan-art-filter'
import { TranslatePipe, phrase } from '../translate.pipe'
import { showsRow } from './understood/understood.component'
import { FILTERS_BESIDE } from './filters-beside'
import { enterOnce, stateLine } from './three-states'
import { enterPressesOnce } from '../held-enter'

// How many cards the list holds, as the page's heading says it and as the button says it that
// closes the filters and shows the list: a sentence for one card and one for any other number.
const FOUND = { one: phrase('1 card'), many: phrase('{n} cards') }
const SHOW = { one: phrase('Show 1 card'), many: phrase('Show {n} cards') }

// The names of the habitats' counts (stats.component.html): what a press on one is told by.
const HABITAT_NAMES = {
  forest: phrase('forest birds'),
  grassland: phrase('grassland birds'),
  wetland: phrase('wetland birds'),
}

@Component({
  standalone: false,
  selector: 'app-search',
  templateUrl: './search.component.html',
  styleUrls: ['./search.component.scss', './filters-frame.scss', './filter-rows.scss', './keyboard.scss'],
  // While the row of chips shows anything, the line of a first visit above it is no lower edge
  // (first-visit.component.scss). Escape closes the filters where they stand in the list's place.
  host: { '[class.with-chips]': 'showsRow()', '(keydown.escape)': 'onEscape($event)' },
  // A tooltip of the form takes no press. The form is one column wherever it stands, so a
  // control's tooltip, which stands under the control, lies on the control below it, and a mouse
  // that went on to that control pressed the tooltip. The other values are Material's own. For the
  // form's own view and not for what is handed to it: the list and the cookie question.
  viewProviders: [{
    provide: MAT_TOOLTIP_DEFAULT_OPTIONS,
    useValue: { showDelay: 0, hideDelay: 0, touchendHideDelay: 1500, disableTooltipInteractivity: true },
  }],
})
export class SearchComponent implements OnInit, AfterViewInit {
  private store = inject<Store<{
    app: AppState;
}>>(Store)
  private cookies = inject(CookiesService)
  dialog = inject(MatDialog)
  private analytics = inject(AnalyticsService)
  private count = inject(CountService)
  private host: ElementRef<HTMLElement> = inject(ElementRef)
  private injector = inject(Injector)
  private address = inject(ViewAddressService)
  private changeDetector = inject(ChangeDetectorRef)
  private translate = inject(TranslatePipe)
  private destroyed = inject(DestroyRef)

  // ---- The filters' frame ----
  //
  // The filters are a region of the page. In a window from FILTERS_BESIDE px wide they stand beside
  // the list, as a sidebar at its left, and in a narrower one in the list's place, where the list is
  // not shown meanwhile. They are open when the page opens in a wide window and closed in a narrow
  // one, and a window that crosses that width opens or closes them. Whether they are open is kept
  // nowhere: not between visits and not in the address.
  private readonly besideFrom = window.matchMedia(`(min-width: ${FILTERS_BESIDE}px)`)
  /** Whether the window is wide enough for the filters to stand beside the list. */
  readonly wide = signal(this.besideFrom.matches)
  readonly filtersOpen = signal(this.wide())
  /** Whether the filters stand beside the list: the page's shell says so on the list's element. */
  readonly beside = computed(() => this.filtersOpen() && this.wide())
  /** Whether the band above the form has scrolled away: the search row then holds the button "Filters". */
  readonly docked = signal(false)
  /**
   * Whether the page is scrolled as far as the search row holds the filters under itself. From there
   * the whole box of the filters beside the list is in the window, and the wheel over them is theirs
   * alone (filters-frame.scss).
   */
  readonly filtersHeld = signal(false)
  /** The button that opened the filters, which the keyboard is handed back to when Escape closes them. */
  private opener: HTMLElement | null = null
  /**
   * Whether the filters were shown a moment ago. While they are hidden they are not laid out, so a
   * slider learns its width when they are shown and puts its handles in their places then. For that
   * moment they go there at once (filters-frame.scss): left to itself the slider slides them there
   * from the start of its track, as it slides a handle to a press on the track.
   */
  readonly settling = signal(false)
  private settled?: ReturnType<typeof setTimeout>

  @ViewChild('bandEnd') private bandEnd: ElementRef<HTMLElement>
  @ViewChild('filtersLine') private filtersLine: ElementRef<HTMLElement>
  @ViewChild('fieldRow') private fieldRow: ElementRef<HTMLElement>
  @ViewChild('foundRow') private foundRow: ElementRef<HTMLElement>
  @ViewChild('rowToggle') private rowToggle: ElementRef<HTMLElement>
  @ViewChild('filtersBox') private filtersBox: ElementRef<HTMLElement>
  @ViewChild('bonusInput') private bonusField: ElementRef<HTMLInputElement>

  /** How many cards the list holds: its birds, hummingbirds and bonus cards. A ruling among them is no card. */
  readonly found = this.store.selectSignal(({ app }) =>
    app.displayedStats.birdCards + app.displayedStats.hummingbirdCards + app.displayedStats.bonusCards)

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
    // A window that becomes wide enough for the filters beside the list opens them, and one that
    // becomes narrower closes them. Nothing is counted for it: no visitor pressed anything.
    const crossed = (now: MediaQueryListEvent) => {
      this.wide.set(now.matches)
      this.filtersOpen.set(now.matches)
      if (now.matches) {
        this.settle()
      }
    }
    this.besideFrom.addEventListener('change', crossed)
    this.destroyed.onDestroy(() => {
      this.besideFrom.removeEventListener('change', crossed)
      clearTimeout(this.settled)
    })
  }

  ngAfterViewInit(): void {
    // The band has scrolled away when the line that ends it has left the window at its top.
    if (typeof IntersectionObserver === 'undefined') {
      return
    }
    const left = (line: IntersectionObserverEntry) => !line.isIntersecting && line.boundingClientRect.top < 0
    const band = new IntersectionObserver(([end]) => this.docked.set(left(end)))
    band.observe(this.bandEnd.nativeElement)
    // The filters are held under the search row when the line that stands that far above them has left it too.
    const filters = new IntersectionObserver(([line]) => this.filtersHeld.set(left(line)))
    filters.observe(this.filtersLine.nativeElement)
    this.destroyed.onDestroy(() => {
      band.disconnect()
      filters.disconnect()
    })
  }

  /**
   * A press on one of the two buttons that show and hide the filters: the one in the row under the
   * search row, and the one in the search row. The press is counted by what it does. Nothing else
   * that opens or closes the filters is counted here: not the page as it opens, not a window that
   * changes its width, not Escape.
   */
  toggleFilters(button: HTMLElement) {
    const open = !this.filtersOpen()
    this.count.used(open ? 'filters-opened' : 'filters-hidden')
    this.setFilters(open, button)
  }

  /** The button at the foot of the filters in a narrow window: the filters close and the list is shown. */
  showCards() {
    this.setFilters(false)
  }

  /**
   * Escape closes the filters where they stand in the list's place, and the keyboard goes back to
   * the button that opened them. Not where they stand beside the list, which they do not cover.
   * A box that a control of the form has open (a list of choices) takes the key for itself: the
   * control says that it has one open (`aria-expanded`).
   */
  onEscape(key: Event) {
    if (!this.filtersOpen() || this.wide()) {
      return
    }
    if ((key.target as HTMLElement).closest?.('[aria-expanded="true"]:not(.filters-toggle)')) {
      return
    }
    this.setFilters(false)
  }

  /** The filters are being shown: for a fifth of a second their sliders put their handles in place at once. */
  private settle() {
    this.settling.set(true)
    clearTimeout(this.settled)
    this.settled = setTimeout(() => this.settling.set(false), 200)
  }

  /**
   * Shows or hides the filters. In a narrow window the page is brought to the row under the search
   * row, which the filters or the list then follow. The keyboard goes with what a press took away:
   * into the filters when they open in the list's place, or by the button of the search row, which
   * is gone while they are open; and back to the button that opened them when something other
   * than a press on that button closes them.
   */
  private setFilters(open: boolean, by?: HTMLElement) {
    const narrow = !this.wide()
    this.filtersOpen.set(open)
    if (open) {
      this.opener = by ?? null
      this.settle()
    }
    afterNextRender(() => {
      if (narrow) {
        const top = this.rowPlace()
        if (open || window.scrollY > top) {
          window.scrollTo(0, Math.max(0, top))
        }
      }
      if (open && (narrow || by !== this.rowToggle.nativeElement)) {
        this.filtersBox.nativeElement.focus({ preventScroll: true })
      } else if (!open && !by) {
        const back = this.opener?.offsetParent ? this.opener : this.rowToggle.nativeElement
        back.focus({ preventScroll: true })
      }
    }, { injector: this.injector })
  }

  /** Where the page stands when the row with the count of cards stands at the search row's foot. */
  private rowPlace(): number {
    return window.scrollY + this.foundRow.nativeElement.getBoundingClientRect().top
      - this.fieldRow.nativeElement.offsetHeight - 6
  }

  /**
   * Where the page stands when the list's part of the page begins at the search row's foot. Beside
   * the list the filters begin there too: from this place on the search row holds them.
   */
  private listPlace(): number {
    return window.scrollY + this.filtersLine.nativeElement.getBoundingClientRect().top
  }

  /**
   * A result that begins anew is seen from its first card. The search row stays at the window's top
   * and the filters stay beside the list, so a visitor searches and filters from anywhere down the
   * list, and a new result begins with one page of cards: where the page stood further down than
   * that, the browser showed the page's end, the footer and no card, and then ran down the new list
   * by itself, a page of cards at each step, to where the page had stood. So the page is brought up
   * to the list's beginning, in one step, for every visitor, and the keyboard stays where it is.
   *
   * How far up goes by where the change was made, so that what was pressed stays under the pointer.
   * A change in the search row, which stays where it is, brings the page to the row with the count
   * of cards, as showing the filters in a narrow window does. A change in the filters brings it to
   * where the list begins at the search row's foot and no further: beside the list the search row
   * holds the filters from that place on, so they stand where they stood, and the row with the count
   * is just above the window. Brought to that row, the filters stood 50px lower than a moment
   * before, and a second press at the same place was a press on the control of the row above.
   *
   * Nothing moves where the page stands at that place or above it, and nothing while the filters
   * stand in the list's place, where no list is drawn and a control would leave the finger.
   */
  private fromItsFirstCard(from: 'search row' | 'filters') {
    if (!this.foundRow || !this.fieldRow || !this.filtersLine || (this.filtersOpen() && !this.wide())) {
      return
    }
    // A browser keeps the page at whole pixels of the screen, so a page that was brought to a place
    // can stand a part of a pixel past it: that is the place.
    const top = from === 'search row' ? this.rowPlace() : this.listPlace()
    if (window.scrollY - top > 1) {
      window.scrollTo(0, Math.max(0, top))
    }
  }

  /** The page's heading: how many cards the list holds. */
  foundLine(): string {
    return this.manyCards(FOUND, this.found())
  }

  foundEnglish(): boolean {
    return this.english(this.found() === 1 ? FOUND.one : FOUND.many)
  }

  /** What the button says that closes the filters and shows the list. */
  showLine(): string {
    return this.manyCards(SHOW, this.found())
  }

  showEnglish(): boolean {
    return this.english(this.found() === 1 ? SHOW.one : SHOW.many)
  }

  private manyCards(words: { one: string, many: string }, count: number): string {
    return count === 1 ? this.words(words.one) : this.translate.transform(words.many, { n: count })
  }

  // `display` is a text of the translators' sheet: the template hands it to the lookup.
  readonly supportedExpansions = [
    { value: 'core', display: phrase('Base game') },
    { value: 'european', display: phrase('European expansion') },
    { value: 'oceania', display: phrase('Oceania expansion') },
    { value: 'asia', display: phrase('Asia') },
    { value: 'americas', display: phrase('Americas expansion') },
  ]

  // The "Bird display" select at the foot of the open panel. The template says each name with
  // `appWords`, which follows a language file that arrives after the select is drawn.
  readonly assetPacks = [
    { value: SILHOUETTES, display: phrase('Silhouettes') },
    { value: 'robbie', display: phrase('Robbie\'s birds') },
    { value: PLATES, display: phrase('Historical plates') },
    ...LOCAL_PACKS, // packs that only a local build has; the public site has none (store/local-packs.ts)
  ]

  // The buttons of the filter rows, in the order they stand. `icon` is the file in assets/icons/png
  // that draws the button, `name` what a screen reader calls it, and `eventLabel` what Analytics is
  // told with a click: all of them as they were when each button was written out in the template
  // (five of the promo packs have always sent an empty label). A `name` is a text of the
  // translators' sheet: the template hands it to the lookup, and the button says whether the
  // name it got is English.
  readonly powerButtons = ['brown', 'pink', 'white', 'teal', 'yellow']

  readonly powerNames: { [color: string]: string } = {
    brown: phrase('brown power'),
    pink: phrase('pink power'),
    white: phrase('white power'),
    teal: phrase('teal power'),
    yellow: phrase('yellow power'),
  }

  readonly foodButtons = [
    { food: 'invertebrate', icon: 'invertebrate', name: phrase('invertebrate'), eventLabel: 'invertebrate' },
    { food: 'seed', icon: 'seed', name: phrase('seed'), eventLabel: 'seed' },
    { food: 'fruit', icon: 'fruit', name: phrase('fruit'), eventLabel: 'fruit' },
    { food: 'fish', icon: 'fish', name: phrase('fish'), eventLabel: 'fish' },
    { food: 'rodent', icon: 'rodent', name: phrase('rodent'), eventLabel: 'rodent' },
    { food: 'nectar', icon: 'nectar', name: phrase('nectar'), eventLabel: 'nectar' },
    { food: 'wild (food)', icon: 'wild', name: phrase('wild (food)'), eventLabel: 'wild' },
    { food: 'no-food', icon: 'no-food', name: phrase('no-food'), eventLabel: 'no-food' },
  ]

  readonly nestButtons = [
    { nest: 'bowl', icon: 'bowl', name: phrase('bowl nest') },
    { nest: 'cavity', icon: 'cavity', name: phrase('cavity nest') },
    { nest: 'ground', icon: 'ground', name: phrase('ground nest') },
    { nest: 'platform', icon: 'platform', name: phrase('platform nest') },
    { nest: 'wild', icon: 'star', name: phrase('wild nest') },
    { nest: 'none', icon: 'none', name: phrase('no nest') },
  ]

  readonly beakButtons = [
    { beak: 'left', icon: 'beak_pointing_left', name: phrase('beak pointing left') },
    { beak: 'right', icon: 'beak_pointing_right', name: phrase('beak pointing right') },
  ]

  readonly packButtons = [
    { pack: 'promoAsia', icon: 'promo_asia', name: phrase('Additional Asian Avians'), eventLabel: 'promoAsia' },
    { pack: 'promoUK', icon: 'promo_uk', name: phrase('British Birds'), eventLabel: '' },
    { pack: 'promoCA', icon: 'promo_ca', name: phrase('Birds of Canada'), eventLabel: '' },
    { pack: 'promoEurope', icon: 'promo_europe', name: phrase('Birds of Continental Europe'), eventLabel: '' },
    { pack: 'promoNZ', icon: 'promo_nz', name: phrase('Birds of New Zealand'), eventLabel: '' },
    { pack: 'promoUS', icon: 'promo_us', name: phrase('Birds of U.S.A.'), eventLabel: '' },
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

  // ariaLabel/ariaLabelHigh name the two handles of each range; without them ngx-slider names
  // them "ngx-slider" and "ngx-slider-max". The slider takes its words as plain strings in its
  // options, so each set of options is made again when the language changes, and only then: a new
  // object makes the slider build itself again.
  readonly eggOptions = computed<Options>(() => ({
    showTicksValues: true,
    ariaLabel: this.words('Fewest eggs'),
    ariaLabelHigh: this.words('Most eggs'),
    stepsArray: RANGE_STEPS.eggs.map(value => ({ value }))
  }))

  readonly pointOptions = computed<Options>(() => ({
    showTicksValues: true,
    ariaLabel: this.words('Fewest points'),
    ariaLabelHigh: this.words('Most points'),
    stepsArray: RANGE_STEPS.points.map(value => ({ value }))
  }))

  // The two ends of the wingspan slider are words, and under the slider they stand in capitals.
  // The capitals are made here and not by the stylesheet: a browser makes capitals by the rules of
  // the language the page says it is in, and a word the language has no text for is English. On
  // the Turkish site `text-transform: uppercase` set `min` as `MİN`. The slider draws a tick's
  // text as plain text, so the tick cannot be marked as English the way an element of a template
  // is; the word is set in the capitals of the language it is in instead. The handles read the
  // word out as it is written.
  readonly wingspanOptions = computed<Options>(() => {
    const ends = new Map([[0, phrase('min')], [500, phrase('max')]].map(([value, text]: [number, string]) => {
      const word = this.words(text)
      return [value, { word, capitals: word.toLocaleUpperCase(this.translate.inEnglish(text) ? 'en' : this.translate.language()) }]
    }))
    return {
      showTicksValues: true,
      ariaLabel: this.words('Smallest wingspan'),
      ariaLabelHigh: this.words('Largest wingspan'),
      stepsArray: RANGE_STEPS.wingspan.map(value => ({ value })),
      translate: (value, label) => {
        const end = ends.get(value)
        if (!end) { return value.toString() }
        return label === LabelType.TickValue ? end.capitals : end.word
      }
    }
  })

  readonly foodCostOptions = computed<Options>(() => ({
    showTicksValues: true,
    ariaLabel: this.words('Lowest food cost'),
    ariaLabelHigh: this.words('Highest food cost'),
    stepsArray: RANGE_STEPS.foodCost.map(value => ({ value })),
  }))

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

  /**
   * The visitor changed the search text or a filter. `from` says where: in the search field of the
   * search row (or by the button that clears it), in the filters (and wherever else the form has a
   * control), or by a chip of a search read as a sentence.
   */
  onQueryChange(from: 'search row' | 'filters' | 'chips' = 'filters') {
    // The list begins anew, and the page is brought up to it. Before the address is written, so that
    // the entry a step back leads to keeps that place as well. Not for a chip that is removed: the
    // chips stand above the list, so the list begins under the chip that was pressed.
    if (from !== 'chips') {
      this.fromItsFirstCard(from)
    }
    // What the last press on a button of three states was told is true until the form changes.
    this.told.set([])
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
    // What the last press on a button of three states was told is of the view that Back or Forward
    // has just left: the button says another state now.
    this.told.set([])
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
    this.onQueryChange('chips')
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

  // Every key in the search row. Enter in the field has nothing to start, because the list already
  // follows the typing, and on the buttons of the row the browser presses the button.
  onKeyDown(event: KeyboardEvent) {
    // Where the main pointer is a finger, an on-screen keyboard lies over the list, and its
    // Enter key means "show me": the field gives up the focus, which puts the keyboard away.
    // Only the plain Enter. Not Enter with Shift, Ctrl, Alt or Meta held. Not an Enter that
    // belongs to an input method, where it picks a candidate: that one is marked as composing,
    // or carries keyCode 229.
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !hasModifierKey(event)
      && !event.isComposing && event.keyCode !== 229 && window.matchMedia('(pointer: coarse)').matches) {
      event.target.blur()
    }
  }

  onStatsChange(stats) {
    const was = this.query.stats.habitat
    this.query.stats = stats
    this.onQueryChange()
    // A habitat's count has three states, like a food: a press on one is told.
    const habitat = Object.keys(HABITAT_NAMES).find(name => stats.habitat[name] !== was[name])
    if (habitat) {
      this.tell(HABITAT_NAMES[habitat], stats.habitat[habitat])
    }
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
    // What is typed into the bonus cards field and not yet chosen goes too.
    if (this.bonusField) {
      this.bonusField.nativeElement.value = ''
    }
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
    this.tell(this.foodButtons.find(button => button.food === food).name, this.query.food[food])
  }

  /**
   * What a press on a button of three states changed, for a screen reader (three-states.ts): the
   * button's name as it is now, and its new state. A list of one, made anew at every press, so that
   * the status line draws it anew and a press that leads to the same words is told again.
   */
  readonly told = signal<{ name: string, english: boolean, state: number }[]>([])

  private tell(name: string, state: number) {
    const excluded = state === 2
    this.told.set([{
      name: excluded ? this.translate.transform('{food} excluded', { food: this.words(name) }) : this.words(name),
      english: this.english(name) && (!excluded || this.english('{food} excluded')),
      state,
    }])
  }

  /** The line that describes a button of three states in a state. */
  lineOf(state: number): string {
    return stateLine(state)
  }

  // The rulings switch is a real button, which Enter and Space press by themselves; a held Enter
  // is one press, as on the buttons of the rows.
  once(event: Event) {
    enterOnce(event)
  }

  /**
   * Whether the keyboard works the bonus cards field: the keyboard came to it, or a key was pressed
   * in it. Its suggestions then show which one the keyboard is on (keyboard.scss), and show
   * nothing new to a visitor who pressed the field with a pointer and picks with one. A text field
   * is `:focus-visible` however it was reached, so the stylesheet cannot tell the two apart, and
   * a press on the field's label or beside its text gives the field the focus with no press on
   * the field itself: what brought the focus is what the visitor last used, a key or a pointer,
   * which the CDK keeps track of for the whole page.
   */
  readonly bonusByKeys = signal(false)
  private lastUsed = inject(InputModalityDetector)

  bonusFocused() {
    this.bonusByKeys.set(this.lastUsed.mostRecentModality === 'keyboard')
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

  /**
   * The cross of the bonus cards field goes with what it cleared. Material's field then gives the
   * focus to the first chosen card, which the cross has just taken away, and the focus is left on
   * nothing: a keyboard starts again at the top of the page, and a screen reader has lost its place.
   * Pressed from the keyboard, the cross hands the keyboard to the field once the form is drawn
   * again, as a way back hands it to its row. A browser's click from a key counts no press of a
   * pointer (`detail` is 0). A press with a pointer is left as it was: the field opens its
   * suggestions when it has the focus, and a text field with the focus opens a phone's keyboard.
   */
  backToField(field: HTMLElement, press: MouseEvent) {
    if (press.detail === 0) {
      afterNextRender(() => field.focus(), { injector: this.injector })
    }
  }

  /**
   * Every key on the cross of the bonus cards field. A browser clicks the cross when Enter goes
   * down, and the key is still down when the keyboard is in the field: handed over by the form, or
   * by Material's field where only a text was typed. The field's suggestions are open then, with
   * the first card marked, and Enter in the field chooses the marked card. So an Enter that pressed
   * the cross presses nothing else while it is held, and its repeats are heard by nothing: Material
   * chooses at an Enter that was cancelled too (`enterPressesOnce()`). Space clicks when it is let
   * go, and an Enter that was let go is over: the next one is a press of its own.
   */
  crossKey(key: KeyboardEvent) {
    enterPressesOnce(key, this.host.nativeElement.ownerDocument.defaultView, 'unheard')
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

  /**
   * The visitor picked a language: in the picker, or with a button of the first visit's line.
   * English is a choice like any other. It is kept where the cookie question has an answer, and
   * carried by the address until then (ViewAddressService.choose).
   */
  languageChange(language: string) {
    // The visitor's own choice from here on, and not a step that Back should undo.
    this.address.choose(language)
    // "Keep German", and a pick of the language in use, are choices that show nothing new.
    if (this.language !== language) {
      this.language = language
      this.showLanguage(language)
    }

    this.analytics.setLanguage(language)
    // The count without cookies is told the pick, by the site's code for the language: a row of the
    // picker, or a button of a first visit's line, which also says which button it was.
    this.count.used('language-picked', language)

    this.address.show({ query: this.query, language }, false)
  }

  // Only a choice that differs from the default is stored, so the default can change later for
  // everyone who never chose.
  // A choice is stored when it is not what a visitor who chose nothing sees, the silhouettes among
  // them, and once the cookie question is answered; choosing that default again takes the stored
  // choice away. The pack's note opens for a pack that is neither the default nor the silhouettes:
  // the display every visitor starts with is no pack somebody "just selected".
  assetPackChange(assetPack: string) {
    this.assetPack = assetPack
    if (assetPack === DEFAULT_ASSET_PACK)
      this.cookies.deleteCookie('assetPack')
    else
      this.cookies.setCookie('assetPack', assetPack, 180)
    this.store.dispatch(changeAssetPack({ assetPack }))
    if (assetPack !== SILHOUETTES && assetPack !== DEFAULT_ASSET_PACK)
      this.dialog.open(AssetPackDialogComponent, {
        closeOnNavigation: true, maxWidth: 'min(700px, 80vw)', data: { assetPack, name: this.currentAssetPackDisplay() },
      })
  }

  /** A text of the interface as a plain string, for a binding that takes one. */
  words(text: string): string {
    return this.translate.transform(text)
  }

  /** Whether a text of the interface is shown in English inside another language. */
  english(text: string): boolean {
    return this.translate.inEnglish(text)
  }

  /**
   * What the lookup answers from at the moment: another object once the language or its words have
   * changed. For the one text of the form that is written through the pipe, which is pure and so is
   * drawn anew for a new answer.
   */
  wordsNow(): unknown {
    return this.translate.texts()
  }

  readonly englishOnly = englishOnly

  // The text alternative of an icon in the expansion choice: the same name the open list prints
  // beside the icon.
  expansionDisplay(value: string) {
    return this.supportedExpansions.find(e => e.value === value)?.display ?? value
  }

  currentAssetPackDisplay() {
    return this.assetPacks.find(a => a.value === this.assetPack).display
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
