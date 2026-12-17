import {
  AfterViewInit, ChangeDetectorRef, Component, DestroyRef, ElementRef, Injector, OnInit, QueryList, ViewChild, ViewChildren,
  afterNextRender, computed, inject, signal
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { Store } from '@ngrx/store'
import { search, bonusCardSearch, changeLanguage, resetLanguage, changeAssetPack } from '../store/app.actions'
import { AppState, BonusCard, SearchQuery, Understood, englishOnly, isBirdCard, isHummingbirdCard } from '../store/app.interfaces'
import { stillTyped } from '../store/sentence-search'
import { AddressView, RANGE_STEPS, defaultQuery, stepsOf, stepsSet } from '../store/view-address'
import { BeakSide, beakSide, choose, chooseBeak, chooseStep, showsEverything } from '../store/filter-choice'
import { Held } from '../store/typed-range'
import { ViewAddressService } from '../view-address.service'
import { Observable } from 'rxjs'
import { FormControl } from '@angular/forms'
import { MatAutocompleteSelectedEvent, MatAutocompleteTrigger } from '@angular/material/autocomplete'
import { InputModalityDetector } from '@angular/cdk/a11y'
import { hasModifierKey } from '@angular/cdk/keycodes'
import { CookiesService } from '../cookies.service'
import { LOCAL_PACKS } from '../store/local-packs'
import { MatDialog } from '@angular/material/dialog'
import { MAT_TOOLTIP_DEFAULT_OPTIONS } from '@angular/material/tooltip'
import { AssetPackDialogComponent } from './asset-pack-dialog/asset-pack-dialog.component'
import { CountService } from '../count.service'
import { DEFAULT_ASSET_PACK, PLATES, SILHOUETTES } from '../store/asset-packs'
import { fanArtFilter } from '../store/fan-art-filter'
import { TranslatePipe, phrase } from '../translate.pipe'
import { showsRow } from './understood/understood.component'
import { FILTERS_BESIDE } from './filters-beside'
import { FilterRangeComponent } from './filter-range/filter-range.component'
import { enterOnce, stateLine } from './three-states'
import { enterPressesOnce } from '../held-enter'
import {
  BEAK_TILES, EXPANSION_TILES, FOOD_TILES, HABITAT_TILES, KIND_TILES, NEST_TILES, PACK_TILES, POWER_TILES, Tile
} from './filter-tiles'
import { FilterGroup, SetFilter, whatIsSet } from './what-is-set'

// How many cards the list holds, as the page's heading says it and as the button says it that
// closes the filters and shows the list: a sentence for one card and one for any other number.
const FOUND = { one: phrase('1 card'), many: phrase('{n} cards') }
const SHOW = { one: phrase('Show 1 card'), many: phrase('Show {n} cards') }

// How many filters are set, as a button that shows the filters says it to a screen reader.
const SET = { one: phrase('1 set'), many: phrase('{n} set') }

// What a step of the eggs and of the food cost is called, and the two texts that the name of the
// beak that points neither way is made of.
const EGGS = { one: phrase('1 egg'), many: phrase('{n} eggs') }
const COST = phrase('food cost {n}')
const BEAK = { heading: phrase('Beak direction'), neither: phrase('Neither') }

const NOTHING_SET: SetFilter[] = []

@Component({
  standalone: false,
  selector: 'app-search',
  templateUrl: './search.component.html',
  styleUrls: ['./search.component.scss', './filters-frame.scss', './filter-controls.scss', './keyboard.scss'],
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
  // nowhere: not between visits and not in the address. One way remembers it: the list that a door
  // of the band leads back to from the daily puzzle is drawn with the filters as they were left
  // (DisplayComponent, which sets `filtersOpen` then).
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
  @ViewChild('bandEnd') private bandEnd: ElementRef<HTMLElement>
  @ViewChild('filtersLine') private filtersLine: ElementRef<HTMLElement>
  @ViewChild('fieldRow') private fieldRow: ElementRef<HTMLElement>
  @ViewChild('foundRow') private foundRow: ElementRef<HTMLElement>
  @ViewChild('rowToggle') private rowToggle: ElementRef<HTMLElement>
  @ViewChild('filtersBox') private filtersBox: ElementRef<HTMLElement>
  @ViewChild('bonusInput') private bonusField: ElementRef<HTMLInputElement>
  /** The two typed ranges, which keep what was typed into their fields. */
  @ViewChildren(FilterRangeComponent) private ranges: QueryList<FilterRangeComponent>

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
    }
    this.besideFrom.addEventListener('change', crossed)
    this.destroyed.onDestroy(() => this.besideFrom.removeEventListener('change', crossed))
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
  private fromItsFirstCard(from: 'field' | 'filters') {
    if (!this.foundRow || !this.fieldRow || !this.filtersLine || (this.filtersOpen() && !this.wide())) {
      return
    }
    // A browser keeps the page at whole pixels of the screen, so a page that was brought to a place
    // can stand a part of a pixel past it: that is the place.
    const top = from === 'field' ? this.rowPlace() : this.listPlace()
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

  // The "Bird display" select at the foot of the open panel. The template says each name with
  // `appWords`, which follows a language file that arrives after the select is drawn.
  readonly assetPacks = [
    { value: SILHOUETTES, display: phrase('Silhouettes') },
    { value: 'robbie', display: phrase('Robbie\'s birds') },
    { value: PLATES, display: phrase('Historical plates') },
    ...LOCAL_PACKS, // packs that only a local build has; the public site has none (store/local-packs.ts)
  ]

  // The tiles of the groups, in the order they stand (filter-tiles.ts), and the numbers that have a step.
  readonly kindTiles = KIND_TILES
  readonly habitatTiles = HABITAT_TILES
  readonly nestTiles = NEST_TILES
  readonly beakTiles = BEAK_TILES
  readonly expansionTiles = EXPANSION_TILES
  readonly packTiles = PACK_TILES
  readonly eggSteps = RANGE_STEPS.eggs
  readonly costSteps = RANGE_STEPS.foodCost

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

  /** The numbers of the list's cards, which the tiles of the kinds and of the habitats show. */
  private readonly stats = this.store.selectSignal(({ app }) => app.displayedStats)

  /**
   * What the site's birds hold, for the line under a typed range that says no card holds such a
   * number: the lowest and the highest points and wingspan of a bird, and what the hummingbird
   * cards hold. A wingspan printed as `*` is no number.
   */
  private readonly cards = this.store.selectSignal(({ app }) => app.birdCards)
  readonly held = computed<{ points: Held, wingspan: Held }>(() => {
    const of = (field: 'Victory points' | 'Wingspan'): Held => {
      const cards = this.cards() ?? []
      const birds = cards.filter(isBirdCard).map(card => card[field]).filter(value => typeof value === 'number') as number[]
      const hummingbird = cards.find(isHummingbirdCard)
      return { lo: Math.min(...birds), hi: Math.max(...birds), hummingbirds: Number(hummingbird?.[field] ?? 0) }
    }
    return { points: of('Victory points'), wingspan: of('Wingspan') }
  })

  language = 'en'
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

  // The tiles a group shows: a power colour or a food that no switched-on set has is left out.
  offeredPowers(): Tile[] {
    return POWER_TILES.filter(tile =>
      (tile.value !== 'teal' || this.tealColorEnabled()) && (tile.value !== 'yellow' || this.yellowColorEnabled()))
  }

  offeredFoods(): Tile[] {
    return FOOD_TILES.filter(tile => tile.value !== 'nectar' || this.nectarEnabled())
  }

  // Whether a group takes anything out of the list: then its tiles say which values it keeps.
  powerFilters(): boolean {
    return !showsEverything(this.query.colors, this.offeredPowers().map(tile => tile.value))
  }

  nestFilters(): boolean {
    return !showsEverything(this.query.nest, NEST_TILES.map(tile => tile.value))
  }

  /** How many cards of a kind the list holds. */
  kindCount(kind: string): number {
    const stats = this.stats()
    return (kind === 'birds' ? stats.birdCards : kind === 'hummingbirds' ? stats.hummingbirdCards : stats.bonusCards) ?? 0
  }

  /**
   * How many bird cards of the list live in a habitat, which is what a press on that habitat's tile
   * lists while the tile is not set. No hummingbird card is among them (app.reducer.ts).
   */
  habitatCount(habitat: string): number {
    return this.stats().habitat?.[habitat] ?? 0
  }

  // ---- What is set ----
  //
  // One list says what the filters have set (what-is-set.ts). The chips in the row with the count,
  // the line at the head of each group and the number on the buttons that show the filters are
  // made of it.
  // It is made anew when the form's query changes, and when a bonus card gets another name.
  private readonly asked = signal<SearchQuery>(this.query)
  private readonly bonusNow = this.store.selectSignal(({ app }) => app.bonusCards)

  readonly set = computed<SetFilter[]>(() => {
    const query = this.asked()
    return whatIsSet(query, {
      powers: this.offeredPowers().map(tile => tile.value),
      foods: this.offeredFoods().map(tile => tile.value),
      artPack: this.hasFanArtFilter && !!query.fanArt,
    }, this.bonusNow() ?? [])
  })

  private readonly byGroup = computed(() => {
    const groups: { [group in FilterGroup]?: SetFilter[] } = {}
    this.set().forEach(filter => (groups[filter.group] ??= []).push(filter))
    return groups
  })

  /** What one group has set. */
  of(group: FilterGroup): SetFilter[] {
    return this.byGroup()[group] ?? NOTHING_SET
  }

  /** How many filters are set, as a button that shows the filters says it to a screen reader. */
  setLine(): string {
    const n = this.set().length
    return n === 1 ? this.words(SET.one) : this.translate.transform(SET.many, { n })
  }

  setEnglish(): boolean {
    return this.english(this.set().length === 1 ? SET.one : SET.many)
  }

  /**
   * A chip of the row was pressed: its filter is taken off. The chip is gone with it, so the
   * keyboard goes to the chip that stands in its place now, or to the last one, or, with none
   * left, to the button of the row that shows the filters.
   */
  unset(filter: SetFilter, index: number) {
    const before = this.query
    this.query = filter.without(this.query)
    this.keepSets(before)
    if (filter.group === 'bonus' || filter.group === 'expansions') {
      this.onBonusChange()
    }
    this.onQueryChange('chips')
    afterNextRender(() => {
      const chips = this.host.nativeElement.querySelectorAll<HTMLElement>('.found app-filter-chips .tag')
      const next = chips[Math.min(index, chips.length - 1)] ?? this.rowToggle?.nativeElement
      next?.focus({ preventScroll: true })
    }, { injector: this.injector })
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
  // is deleted on both.
  private forgetAssetPack() {
    const base = new URL('.', document.baseURI).pathname.replace(/(.)\/$/, '$1')
    this.cookies.deleteCookie('assetPack')
    this.cookies.setCookie('assetPack', '', -1, base)
    this.store.dispatch(changeAssetPack({ assetPack: this.assetPack }))
  }

  /**
   * The visitor changed the search text or a filter. `from` says where: in the search field of the
   * search row (or by the button that clears it), in the filters (and wherever else the form has a
   * control), or by a chip of a search read as a sentence.
   */
  onQueryChange(from: 'field' | 'filters' | 'chips' = 'filters') {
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
    this.asked.set({ ...this.query })
    this.store.dispatch(search(this.query))
    this.address.show({ query: this.query, language: this.language })
  }

  /** Puts a view the address asks for into the form. */
  private take({ query, language }: AddressView) {
    this.query = query
    this.asked.set({ ...query })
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

  // The kinds of card are switches that are on from the start: a press takes a kind out of the list
  // or puts it back.
  toggleKind(kind: string) {
    this.query = { ...this.query, stats: { ...this.query.stats, [kind]: !this.query.stats[kind] } }
    this.onQueryChange()
  }

  // A habitat has three states, like a food: a press goes one further, and is told.
  toggleHabitat(habitat: string) {
    const state = (this.query.stats.habitat[habitat] + 1) % 3
    this.query = { ...this.query, stats: { ...this.query.stats, habitat: { ...this.query.stats.habitat, [habitat]: state } } }
    this.onQueryChange()
    this.tell(HABITAT_TILES.find(tile => tile.value === habitat).name, state)
  }

  toggleRulings() {
    this.query = { ...this.query, stats: { ...this.query.stats, rulings: !this.query.stats.rulings } }
    this.onQueryChange()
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
    // So does what the fields of a typed range hold, a text that is no number too: after Reset
    // the form is the form of a page that was just opened.
    this.ranges?.forEach(range => range.empty())
    this.onBonusChange()
    this.onQueryChange()
  }

  // Eggs and food cost: one button a number, each pressed by itself (store/filter-choice.ts). With
  // every number in the list no step is pressed, and a press keeps the one that was pressed.
  stepOn(field: 'eggs' | 'foodCost', step: number): boolean {
    const held = stepsOf(this.query[field], RANGE_STEPS[field])
    return held.length < RANGE_STEPS[field].length && held.includes(step)
  }

  pressStep(field: 'eggs' | 'foodCost', step: number) {
    const all = RANGE_STEPS[field]
    this.query = { ...this.query, [field]: stepsSet(chooseStep(stepsOf(this.query[field], all), step, all), all) }
    this.onQueryChange()
  }

  /** A step's name for a screen reader: what it stands for, and that it is on. */
  eggsName(step: number): string {
    return this.named(step === 1 ? this.words(EGGS.one) : this.translate.transform(EGGS.many, { n: step }), this.stepOn('eggs', step))
  }

  costName(step: number): string {
    return this.named(this.translate.transform(COST, { n: step }), this.stepOn('foodCost', step))
  }

  private named(name: string, on: boolean): string {
    return on ? `${name}, ${this.words('on')}` : name
  }

  /**
   * A typed range of points or of wingspan, as its two fields and its pills say it (filter-range).
   * The letters of one range are one step back, as the letters of the search are. A press on a
   * pill, on the button for the flightless birds or on the range's cross is a step of its own.
   */
  setRange(field: 'points' | 'wingspan', range: SearchQuery['wingspan'], pressed = false) {
    this.query = { ...this.query, [field]: range }
    if (pressed) {
      this.address.endRun()
    }
    this.onQueryChange()
    if (pressed) {
      this.address.endRun()
    }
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

  // The sets a player has: switches, each pressed by itself. With none of the expansions on the
  // list has no card, as it had with none chosen in the list of expansions.
  toggleExpansion(expansion: string) {
    const before = this.query
    this.query = { ...this.query, expansion: { ...this.query.expansion, [expansion]: !this.query.expansion[expansion] } }
    this.keepSets(before)
    this.onBonusChange()
    this.onQueryChange()
  }

  togglePack(promoPack: string) {
    const before = this.query
    this.query = { ...this.query, promoPack: { ...this.query.promoPack, [promoPack]: !this.query.promoPack[promoPack] } }
    this.keepSets(before)
    this.onQueryChange()
  }

  /**
   * The cookies keep the visitor's own sets with what they have just switched, not the view's: when
   * the view came from a link, its other sets are the link's and are not the visitor's to keep.
   */
  private keepSets(before: SearchQuery) {
    for (const group of ['expansion', 'promoPack'] as const) {
      const switched = Object.keys(before[group]).filter(name => before[group][name] !== this.query[group][name])
      if (!switched.length) {
        continue
      }
      const own = { ...this.address.home[group] }
      switched.forEach(name => own[name] = this.query[group][name])
      // @ts-ignore
      this.address.home[group] = own
      Object.entries(own).forEach(entry => this.cookies.setCookie(`expansion.${entry[0]}`, entry[1] ? '1' : '0', 365))
    }
  }

  /** A pack's name for a screen reader: one text with the pack's name in it. */
  packName(name: string): string {
    return this.translate.transform('{pack} promo pack', { pack: this.words(name) })
  }

  // Power colour and nest type: a bird has exactly one of each, and the group says which of them are
  // in the list. With all of them in it, a press keeps the one that was pressed (filter-choice.ts).
  togglePower(color: string) {
    this.query = { ...this.query, colors: choose(this.query.colors, color, this.offeredPowers().map(tile => tile.value)) }
    this.onQueryChange()
  }

  toggleFood(food: string) {
    this.query = { ...this.query, food: { ...this.query.food, [food]: (this.query.food[food] + 1) % 3 } }
    this.onQueryChange()
    this.tell(FOOD_TILES.find(tile => tile.value === food).name, this.query.food[food])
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

  // A real button is pressed by Enter and Space by itself; a held Enter is one press.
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
    this.query = { ...this.query, nest: choose(this.query.nest, nest, NEST_TILES.map(tile => tile.value)) }
    this.onQueryChange()
  }

  // The way a beak points: left, right or neither way, and never two of them. A press on the one
  // that is on takes the filter away (store/filter-choice.ts).
  beakOn(): BeakSide | null {
    return beakSide(this.query.beak)
  }

  pressBeak(side: string) {
    this.query = { ...this.query, beak: chooseBeak(this.query.beak, side as BeakSide) }
    this.onQueryChange()
  }

  /** The name of the tile for a beak that points neither way: the group's heading and the tile's word. */
  neitherName(): string {
    return `${this.words(BEAK.heading)}: ${this.words(BEAK.neither)}`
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
   * English is a choice like any other. It is kept from this moment (ViewAddressService.choose).
   */
  languageChange(language: string) {
    // The visitor's own choice from here on, and not a step that Back should undo.
    this.address.choose(language)
    // "Keep German", and a pick of the language in use, are choices that show nothing new.
    if (this.language !== language) {
      this.language = language
      this.showLanguage(language)
    }

    // The count without cookies is told the pick, by the site's code for the language: a row of the
    // picker, or a button of a first visit's line, which also says which button it was.
    this.count.used('language-picked', language)

    this.address.show({ query: this.query, language }, false)
  }

  // Only a choice that differs from the default is stored, so the default can change later for
  // everyone who never chose.
  // A choice is stored when it is not what a visitor who chose nothing sees, the silhouettes among
  // them; choosing that default again takes the stored choice away. The pack's note opens for a pack that is neither the default nor the silhouettes:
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

  currentAssetPackDisplay() {
    return this.assetPacks.find(a => a.value === this.assetPack).display
  }
}
