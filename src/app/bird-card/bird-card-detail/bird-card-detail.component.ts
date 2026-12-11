import {
  AfterViewChecked, ChangeDetectorRef, Component, ElementRef, Injector, NgZone, OnDestroy, OnInit, ViewChild,
  afterNextRender, inject, signal
} from '@angular/core'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { Store } from '@ngrx/store'
import { combineLatest, firstValueFrom, forkJoin, Observable, Subscription } from 'rxjs'
import { map, take } from 'rxjs/operators'
import { AppState, BirdCard, BonusCard, englishOnly, isHummingbirdCard, notPrinted } from '../../store/app.interfaces'
import { withEnglish } from '../../store/english-card'
import { compatibleBonusCards } from '../../store/carousel-bonuses'
import { artWanted } from '../../art-wanted/art-wanted'
import { CommunityArtService } from '../../fan-art/community-art.service'
import { communityRecords } from '../../fan-art/fan-art'
import { PagePlates, Plate } from '../../page-plate/page-plates.service'
import { BirdSide, BirdSideService } from '../../bird-side/bird-side.service'
import { BirdSightings, BirdSightingsService } from '../../bird-sightings/bird-sightings.service'
import { CardPageData } from '../card-page-dialog'
import { RulingTexts } from '../../ruling-texts.service'
import { SpeciesLinksService } from '../../species-links/species-links.service'
import { TranslatePipe, phrase } from '../../translate.pipe'
import { WayBackService } from '../../way-back.service'

/** Up to this width the page is one column, and the rulings a card shares with others are folded under one line. */
export const PHONE = '(max-width: 760px)'

/**
 * How long a page waits for its symbols and fonts before it shows what it has, in milliseconds: as long
 * as a browser keeps a text back for a font that is on its way.
 */
export const WHOLE_WITHIN = 3000

/** The keys that scroll a page, and how far each goes: a share of the window's height, or to an end. */
const SCROLL_KEYS: Record<string, number> = {
  ArrowDown: 0.1, ArrowUp: -0.1, PageDown: 0.9, PageUp: -0.9, ' ': 0.9, End: Infinity, Home: -Infinity,
}

/**
 * The page of a bird or a hummingbird card: the card, and what it says, laid out over the whole window.
 * `DisplayComponent` opens it as a dialog the size of the window, over the list, so the list behind it
 * keeps its place. The page does not close itself: its cross, Escape and a click beside the sheet leave
 * the card for where the visitor came from (WayBackService), as the browser's Back does, and the
 * address they end at closes the page. The daily puzzle opens the same page over itself, without an
 * address of the card's, and hands it its own way out (`CardPageData.leave`).
 */
@Component({
  standalone: false,
  selector: 'app-bird-card-detail',
  templateUrl: './bird-card-detail.component.html',
  styleUrls: ['./bird-card-detail.component.scss']
})
export class BirdCardDetailComponent implements OnInit, AfterViewChecked, OnDestroy {
  data = inject<CardPageData>(MAT_DIALOG_DATA)
  private store = inject<Store<{
    app: AppState;
}>>(Store)
  private changeDetector = inject(ChangeDetectorRef)
  private translate = inject(TranslatePipe)
  /** A ruling's text and heading in the site's language, where the language has them. */
  protected readonly rulingTexts = inject(RulingTexts)
  private plates = inject(PagePlates)
  private species = inject(SpeciesLinksService)
  private wayBack = inject(WayBackService)
  private birdSides = inject(BirdSideService)
  private birdSightings = inject(BirdSightingsService)
  private communityArt = inject(CommunityArtService)
  private injector = inject(Injector)
  private zone = inject(NgZone)

  // The whole page: it is what scrolls, at every width.
  @ViewChild('content', { read: ElementRef })
  content: ElementRef<HTMLElement>

  phone = false
  bonusCards$: Observable<BonusCard[]>
  plate$: Observable<Plate | null>
  /**
   * The bird itself, for the birds the site has it for: the part about the bird (what Wikipedia, Wikidata
   * and old books say of it) and the bird's map of recorded sightings. They are drawn together, so the
   * answer comes when both are known, and is `null` for a bird that has neither.
   */
  side$: Observable<{ side: BirdSide | null, seen: BirdSightings | null } | null>

  /**
   * The card, as a list of one. The template draws the card component once per item, keyed by the
   * card's id, so another card gets a card component of its own. `BirdCardComponent` works out the
   * habitats, the eggs and the wingspan once, when it is made: handed the next bird, it kept the
   * previous bird's.
   */
  cards: BirdCard[]

  /** Whether the bar names the card: only while the page's own heading is out of view. */
  readonly nameInBar = signal(false)

  /**
   * What is known of the species links: still on their way, known when the card was drawn, or known
   * only after it. Their place is held while they are on their way, and stays held for a card that was
   * drawn without them, whether or not it turns out to have any: giving the place up then would move
   * everything under the card.
   */
  readonly links = signal<'pending' | 'at once' | 'late'>('pending')

  /**
   * Whether the sheet's content is still held back. A page is put on screen once, whole. Its symbols are files of their own and so are its fonts, and they arrive after the page
   * is drawn, one by one: a symbol takes its room only then and pushes what stands beside it (the beak
   * on the card went down by the height of the eggs, a tile's number went sideways by its symbol), and
   * a text is set anew when its font comes and fitted anew after that. So all of it is laid out but not
   * shown until those files are here, and then shown as it will stay. See `holdUntilWhole()`.
   *
   * The bar is not held back. Its cross is set in a font the device has, so it is drawn with the bar
   * from the first frame, and a page that waits can be left. And while the sheet is held back the page
   * has its sign in it (`app-card-page-sign`), which says what is coming once the wait is half a
   * second long.
   */
  readonly arriving = signal(true)

  private readonly media = window.matchMedia(PHONE)
  private readonly onMedia = () => {
    this.phone = this.media.matches
    this.changeDetector.markForCheck()
  }
  private linksAnswer: Subscription | null = null
  // Which card the sheet is being held back for, so that the files of one card do not show the next.
  private held = 0
  private givingUp: ReturnType<typeof setTimeout> | null = null
  // What had the keyboard focus when the sheet was hidden for the next card. See `keepFocus()`.
  private focusKept: HTMLElement | null = null
  private heading: Element | null = null
  private headingWatcher: IntersectionObserver | null = null
  private keys: { from: HTMLElement, listener: (event: KeyboardEvent) => void } | null = null
  // Whether the press and the release that a click is made of were on the page's own background.
  private pressedOnBackground = false
  private releasedOnBackground = false

  ngOnInit(): void {
    this.phone = this.media.matches
    this.media.addEventListener('change', this.onMedia)
    this.show()
  }

  ngOnDestroy(): void {
    this.media.removeEventListener('change', this.onMedia)
    this.linksAnswer?.unsubscribe()
    this.headingWatcher?.disconnect()
    this.keys?.from.removeEventListener('keydown', this.keys.listener)
    this.held++
    clearTimeout(this.givingUp)
  }

  // How `DisplayComponent` moves an open page to another card. The component is OnPush, and assigning
  // `data` from outside is not an input binding, so nothing would mark the view for a check: the page
  // kept the previous card whenever the change came from the address (Back, Forward) rather than from
  // a click inside the page, which marks it as a side effect.
  //
  // The card can also be the one the page already shows: when the language file arrives, the store
  // makes every card anew in that language, and on a card's own address that is after the page was
  // opened with the English card.
  showCard(card: BirdCard) {
    const again = card.id === this.data.card.id
    // Another card, or this one with other texts: it is shown as the language has it.
    this.own = null
    this.names.set('')
    this.data = { ...this.data, card }
    this.show(again)
    this.changeDetector.markForCheck()
  }

  private show(again = false) {
    this.cards = [this.data.card]
    this.initBonuses()
    this.plate$ = this.plates.plateOf(this.data.card.id)
    const bird = this.data.card['Scientific name']
    this.side$ = forkJoin([this.birdSides.sideOf(bird), this.birdSightings.seenOf(bird)])
      .pipe(map(([side, seen]) => side || seen ? { side, seen } : null))
    this.linksAnswer?.unsubscribe()
    this.links.set('pending')
    // The answer comes while this line runs when the language's file is already here, which is every
    // card but the first of a visit.
    let asked = false
    this.linksAnswer = this.species.linksFor(this.data.card['Scientific name']).pipe(take(1))
      .subscribe(() => this.links.set(asked ? 'late' : 'at once'))
    asked = true
    this.content?.nativeElement.scroll(0, 0)
    this.holdUntilWhole(again)
  }

  // Holds the sheet's content back until the card's symbols and the page's fonts have arrived, and then
  // two frames more, in which the cards fit their texts to the faces and the symbols that have come
  // (`FitTextDirective` fits on the frame after either). A file that fails counts as arrived. A page
  // whose files are all here is held for those frames only. That is most pages opened from the list,
  // not all: the first of a visit also waits for Jost's italic face, which the list sets nothing in,
  // and any card for a symbol that no card before it has drawn.
  // After `WHOLE_WITHIN` the page shows what it has: a file that never answers must not keep a card
  // from being read. The bird's own picture and the other backgrounds are not waited for: they take no
  // room, so nothing moves when they come. Neither are the species links, whose place is held.
  //
  // The file that says which pictures players have sent of the bird is waited for as well: the "Fan
  // art" part draws them from it, and says from it that a bird has none, so a page shown before it
  // has answered would change under the reader. It is asked for once a visit, so every card after
  // the first has the answer at once; a file that cannot be fetched answers too. A request that
  // does not answer is waited for by the first page of the visit, for that page's own limit, and by
  // no page after it (`ANSWER_WITHIN` of `CommunityArtService`): the part shows what the file
  // brings when it comes. The pictures of that part are not waited for: each has its place, at its
  // own shape, before it arrives.
  //
  // `again` is the card the page already has, come in the visitor's language. A page that is shown is
  // not taken away for it: its words change where they stand, as they did before pages were held back.
  // A page that is still held goes on waiting, now for the symbols and the faces its new words ask
  // for, and within the limit it began with: a card has one limit, however often it comes.
  private holdUntilWhole(again: boolean) {
    if (again && !this.arriving())
      return
    const held = ++this.held
    const show = () => {
      if (held === this.held)
        this.showNow()
    }
    const frame = () => new Promise<void>(done => requestAnimationFrame(() => done()))
    this.zone.runOutsideAngular(() => {
      if (!again) {
        this.keepFocus()
        this.arriving.set(true)
        clearTimeout(this.givingUp)
        this.givingUp = setTimeout(() => this.showNow(), WHOLE_WITHIN)
      }
      // Once the card is in the document: a face is asked for when a text that needs it is laid out.
      afterNextRender(() => {
        const sheet = this.content?.nativeElement.querySelector('.sheet')
        if (!sheet || held !== this.held)
          return
        sheet.getBoundingClientRect()
        // Not the plate's picture, and not a picture of the "Fan art" part: the plate's place is held, a frame
        // of the shape of what the plate shows, and the place of each picture of the part at the picture's
        // shape; those of the part are only asked for when they come near the screen.
        const pictures = Array.from(sheet.querySelectorAll('img'))
          .filter(picture => !picture.complete && !picture.closest('app-page-plate, app-fan-art .piece'))
        const arrived = (picture: HTMLImageElement) => new Promise<void>(done => {
          picture.addEventListener('load', () => done(), { once: true })
          picture.addEventListener('error', () => done(), { once: true })
        })
        const playersPictures = firstValueFrom(this.communityArt.art())
        Promise.all([document.fonts?.ready, playersPictures, ...pictures.map(arrived)]).then(frame).then(frame).then(show, show)
      }, { injector: this.injector })
    })
  }

  // Shows the page, and sees to it that nothing still waited for shows it a second time.
  private showNow() {
    this.held++
    clearTimeout(this.givingUp)
    this.givingUp = null
    this.arriving.set(false)
    const kept = this.focusKept
    this.focusKept = null
    if (!kept)
      return
    // Once the page is drawn again: what is not shown cannot take the focus. And only if the focus is
    // where it was put, so that it is not taken from wherever the visitor has moved it since.
    afterNextRender(() => {
      const dialog = this.content?.nativeElement.closest<HTMLElement>('mat-dialog-container')
      if (kept.isConnected && document.activeElement === dialog)
        kept.focus({ preventScroll: true })
    }, { injector: this.injector })
  }

  // What is not shown cannot keep the keyboard focus: the browser hands it to the document, outside the
  // page, where the keys that scroll do nothing and a screen reader has lost its place. So while the
  // next card is held back a focus that was in the sheet is with the dialog itself, as it is when a
  // page opens, and what had it gets it back when the page is shown, if it is still in the page (a link
  // of the card before may not be). The bar is not held back, so a focus on its cross stays there.
  private keepFocus() {
    const page = this.content?.nativeElement
    const dialog = page?.closest<HTMLElement>('mat-dialog-container')
    const active = document.activeElement
    if (!dialog || !(active instanceof HTMLElement) || !page.contains(active) || !active.closest('.sheet'))
      return
    this.focusKept = active
    dialog.focus({ preventScroll: true })
  }

  /** Whether a text of the card is the English one, because the language's file has none for it. */
  readonly englishOnly = englishOnly

  /**
   * The card as the language has it, while the page shows its texts that are not a printed
   * edition's in English ("Show the English text" in the note on those texts). `data.card` is then
   * the card with those texts in English, which is what everything on the page draws.
   */
  private own: BirdCard | null = null

  /** The texts the open note names, which are tinted while it is open (`data-names` on the sheet). */
  readonly names = signal('')

  /** The card the note on its texts is about: the language's own, whatever the page shows. */
  get noted(): BirdCard {
    return this.own ?? this.data.card
  }

  /** Whether the card has a text that is not a printed edition's, and so a note. */
  get hasNote(): boolean {
    return notPrinted(this.noted).length > 0
  }

  get showsEnglish(): boolean {
    return this.own !== null
  }

  /**
   * Shows the texts the note names in English, in place, or in the language again. Only the card
   * changes: the page is not held back and nothing of it is asked for again, so the note stays
   * open and the keyboard stays on its button.
   */
  showEnglish(english: boolean) {
    const card = this.noted
    this.own = english ? card : null
    this.data = { ...this.data, card: english ? withEnglish(card) : card }
    this.cards = [this.data.card]
    this.changeDetector.markForCheck()
  }

  // Getters rather than fields set in ngOnInit: `DisplayComponent` reuses an open page for the next
  // bird by replacing `data`, so anything worked out once would describe the previous card.
  get hummingbird(): boolean {
    return isHummingbirdCard(this.data.card)
  }

  /**
   * Whether the page says that there is no page about the bird yet and how to propose one: for a
   * card the site has no part "The bird" for. The list of the birds that have the part is in the
   * bundle, so this is known at once and nothing is asked for.
   */
  get proposable(): boolean {
    return !this.birdSides.has(this.data.card['Scientific name'])
  }

  /**
   * Whether the page's card is one that hand-made art is asked for: a bird for which no free
   * painted plate was found and that has no plate. Such a card has the sign over it
   * (`app-art-wanted`), which shows itself while the cards are painted with the plates.
   */
  asksForArt(card: BirdCard): boolean {
    return artWanted(card.id)
  }

  /**
   * Whether the players' file, as far as it is known now, has a picture of this card's bird. The
   * page shows such a picture in its "Fan art" part, and the card's sign then asks for none. The
   * file is the one the page asks for anyway; read as a signal, so the page follows a late answer.
   */
  sentByPlayer(card: BirdCard): boolean {
    return communityRecords(this.communityArt.answer(), card.id).length > 0
  }

  // The heading the dialog always gave the general rulings a card shares with others.
  get relatedHeading(): string {
    return this.data.card.rulings?.length ? phrase('Additional related rulings') : phrase('Related rulings')
  }

  // The rulings stand in columns, never more columns than there are rulings: one ruling alone keeps a
  // line made for reading and is not squeezed into the first of three columns.
  columns(rulings: number): number {
    return Math.min(rulings, 3)
  }

  // Three separate `select` calls rather than one projector returning an object: each is memoised on
  // reference, and `app.expansion` only gets a new identity when the user actually changes
  // expansions, so a keystroke behind the page does not recompute 28 percentages over 747 birds.
  initBonuses() {
    this.bonusCards$ = combineLatest([
      this.store.select(({ app }) => app.bonusCards),
      this.store.select(({ app }) => app.birdCards),
      this.store.select(({ app }) => app.expansion),
    ]).pipe(
      map(([bonusCards, birdCards, expansion]) =>
        compatibleBonusCards(bonusCards, birdCards, expansion, this.data.card))
    )
  }

  // Around the sheet the page shows the site's background, and a click there leaves the card, as a
  // click beside the card always did. The button has to be pressed there and let go there as well: a
  // click on the page is also what a browser reports when a selection of text is dragged out of the
  // sheet and let go beside it, and when one is begun beside the sheet and let go on the text.
  //
  // A press beside an open box of the part about the bird closes the box, which the browser sees to. It
  // is not also a press on the page's background, wherever beside the box it lands.
  onPress(event: MouseEvent) {
    this.pressedOnBackground = event.target === event.currentTarget && !this.boxOpen()
    this.releasedOnBackground = false
  }

  private boxOpen(): boolean {
    try {
      return !!this.content?.nativeElement.querySelector(':popover-open')
    } catch {
      return false                // a browser that does not know such boxes opens none
    }
  }

  onRelease(event: MouseEvent) {
    this.releasedOnBackground = event.target === event.currentTarget
  }

  onClick(event: MouseEvent) {
    if (this.pressedOnBackground && this.releasedOnBackground && event.target === event.currentTarget)
      this.leave(event)
    this.pressedOnBackground = this.releasedOnBackground = false
  }

  /**
   * The visitor asks to leave the card: by the cross of the bar or by a click beside the sheet, with
   * the press. A card that is open because the address names it is left for where the visitor came
   * from, as the browser's Back leaves it (WayBackService), and the address it ends at closes the
   * page. A page that was opened another way, over the daily puzzle, is handed its own way out.
   */
  leave(by?: Event) {
    if (this.data.leave)
      this.data.leave(by)
    else
      this.wayBack.leave(by)
  }

  ngAfterViewChecked(): void {
    this.forwardScrollKeys()
    this.watchHeading()
  }

  // The page opens with the focus on the dialog itself, so that a screen reader says the card's name.
  // The dialog does not scroll, the page inside it does, and a browser sends the keys that scroll to
  // what has the focus: without this, Space, Page Down and the arrows did nothing until the focus was
  // moved into the page.
  private forwardScrollKeys() {
    const from = this.content?.nativeElement.closest<HTMLElement>('mat-dialog-container')
    if (!from || this.keys)
      return
    const listener = (event: KeyboardEvent) => {
      const page = this.content.nativeElement
      const share = SCROLL_KEYS[event.key]
      if (event.target !== from || share === undefined || event.ctrlKey || event.altKey || event.metaKey)
        return
      const by = share * (event.key === ' ' && event.shiftKey ? -1 : 1)
      event.preventDefault()
      page.scrollTo({ top: Number.isFinite(by) ? page.scrollTop + by * page.clientHeight : by > 0 ? page.scrollHeight : 0 })
    }
    from.addEventListener('keydown', listener)
    this.keys = { from, listener }
  }

  // The heading whose leaving the screen puts the card's name into the bar. On a wide screen it is the
  // page's own heading. On a phone that heading is not drawn, because the card carries the name, so it
  // is the name printed on the card. The card component is made anew for every card, so what is watched
  // is looked up again after every pass.
  private watchHeading() {
    const page = this.content?.nativeElement
    const heading = !page ? null
      : this.phone ? page.querySelector('.card-content .title-border') ?? page.querySelector('.card-content')
      : page.querySelector('h1')
    if (heading === this.heading)
      return
    this.heading = heading
    this.headingWatcher?.disconnect()
    this.headingWatcher = null
    if (!heading || typeof IntersectionObserver === 'undefined')
      return
    // Out of view means under the bar as well, which lies over the top of the page.
    const bar = page.querySelector<HTMLElement>('.page-bar')?.offsetHeight ?? 0
    this.headingWatcher = new IntersectionObserver(entries => {
      const entry = entries.filter(e => e.target === this.heading).pop()
      if (entry)
        this.nameInBar.set(!entry.isIntersecting)
    }, { root: page, rootMargin: `-${bar}px 0px 0px 0px` })
    this.headingWatcher.observe(heading)
  }
}
