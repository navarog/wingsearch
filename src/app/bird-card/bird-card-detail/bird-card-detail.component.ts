import {
  AfterViewChecked, ChangeDetectorRef, Component, ElementRef, Injector, NgZone, OnDestroy, OnInit, ViewChild,
  afterNextRender, computed, inject, signal
} from '@angular/core'
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog'
import { NavigationEnd, Router } from '@angular/router'
import { Store } from '@ngrx/store'
import { combineLatest, firstValueFrom, forkJoin, Observable, Subscription } from 'rxjs'
import { filter, map, take, tap } from 'rxjs/operators'
import { mapsOf } from '../../count-part'
import { CountService } from '../../count.service'
import { AppState, BirdCard, BonusCard, englishOnly, isHummingbirdCard, notPrinted } from '../../store/app.interfaces'
import { withEnglish } from '../../store/english-card'
import { compatibleBonusCards } from '../../store/carousel-bonuses'
import { artWanted } from '../../art-wanted/art-wanted'
import { DrawAskComponent, openDrawAsk } from '../../art-wanted/draw-ask.component'
import { PLACE_FRAGMENT } from '../../art-wanted/draw-ask-words'
import { CommunityArtService } from '../../fan-art/community-art.service'
import { communityRecords } from '../../fan-art/fan-art'
import { PagePlates, Plate } from '../../page-plate/page-plates.service'
import { BirdSide, BirdSideService } from '../../bird-side/bird-side.service'
import { BirdSightings, BirdSightingsService } from '../../bird-sightings/bird-sightings.service'
import { PagePart } from '../card-page-parts'
import { CardPageData, headingWatcher, scrollKeysTo, wishesToLeave } from '../card-page-dialog'
import { RulingTexts } from '../../ruling-texts.service'
import { SpeciesLinksService } from '../../species-links/species-links.service'
import { TranslatePipe, phrase } from '../../translate.pipe'
import { WayBackService } from '../../way-back.service'

/** Up to this width the rulings a card shares with others are folded under one line, and the bonus cards are one row that scrolls. */
export const PHONE = '(max-width: 760px)'

/**
 * How long a page waits for its symbols and fonts before it shows what it has, in milliseconds: as long
 * as a browser keeps a text back for a font that is on its way.
 */
export const WHOLE_WITHIN = 3000

/**
 * The page of a bird or a hummingbird card, laid out over the whole window: a bar, a head with the
 * card's name, and two containers, "Card" with the card and what it says and "Bird" with what the
 * site has of the bird itself. `DisplayComponent` opens it as a dialog the size of the window, over
 * the list, so the list behind it keeps its place. The page does not close itself: "Back" in its
 * bar, Escape and a click beside the page leave the card for where the visitor came from
 * (WayBackService), as the browser's Back does, and the address they end at closes the page. The
 * daily puzzle opens the same page over itself, without an address of the card's, and hands it its
 * own way out (`CardPageData.leave`).
 */
@Component({
  standalone: false,
  selector: 'app-bird-card-detail',
  templateUrl: './bird-card-detail.component.html',
  styleUrls: ['../card-page-frame.scss', './bird-card-detail.component.scss']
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
  private count = inject(CountService)
  private communityArt = inject(CommunityArtService)
  private injector = inject(Injector)
  private zone = inject(NgZone)
  private router = inject(Router)
  private dialog = inject(MatDialog)
  private host = inject<ElementRef<HTMLElement>>(ElementRef)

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
   * The container that has reached the bar, whose button of the bar's pair is marked: "Bird" once
   * that container's top is at the bar's lower edge, "Card" once its own is and the other's is
   * not. Neither when the page opens, with the head in view.
   */
  readonly at = signal<PagePart | null>(null)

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
   * The bar is not held back. "Back" is a word, drawn with the bar from the first frame whatever
   * file is late, and a page that waits can be left. And while the sheet is held back the page has
   * its sign in it (`app-card-page-sign`), which says what is coming once the wait is half a
   * second long.
   */
  readonly arriving = signal(true)

  /**
   * Whether the page was shown before the credit of its plate had come. A page waits for the
   * credit as it waits for its symbols and its fonts (`holdUntilWhole()`), so most pages are shown
   * with it, and hold no room for it: what follows the plate stands right under the credit's last
   * line. A page that had to be shown without it holds the room of the longest credit under the
   * plate from the frame it is shown in (the class `credit-late`, which the stylesheet reads), and
   * goes on holding it once the credit is there: nothing under the plate moves when the credit comes.
   */
  readonly creditLate = signal(false)

  // The plate as the page last had it: with its credit, without it yet, or none.
  private plate: Plate | null = null

  private readonly media = window.matchMedia(PHONE)
  private readonly onMedia = () => {
    this.phone = this.media.matches
    this.changeDetector.markForCheck()
  }
  private linksAnswer: Subscription | null = null
  // The wait for the credit of the card's plate (`holdUntilWhole()`).
  private creditAnswer: Subscription | null = null
  // Which card the sheet is being held back for, so that the files of one card do not show the next.
  private held = 0
  private givingUp: ReturnType<typeof setTimeout> | null = null
  // What had the keyboard focus when the sheet was hidden for the next card. See `keepFocus()`.
  private focusKept: HTMLElement | null = null
  /** The container a button of the pair asked for while the page was held back: it is gone to once the page is shown. */
  private wished: PagePart | null = null
  private heading: Element | null = null
  private headingWatcher: IntersectionObserver | null = null
  private keys: { from: HTMLElement, listener: (event: KeyboardEvent) => void } | null = null
  // What the marks of the bar's pair follow: the page as it scrolls, and the window as it changes size.
  private scrolled: HTMLElement | null = null
  private readonly onScroll = () => this.mark()
  // Whether the press and the release that a click is made of were on the page's own background.
  private pressedOnBackground = false
  private releasedOnBackground = false
  /** The page's card, for what lies over the page and goes on with it to the next card. */
  private readonly shownCard = signal<BirdCard>(this.data.card)
  /** The place that says what a hand-made picture is asked to be, while it lies over the page. */
  private place: MatDialogRef<DrawAskComponent> | null = null
  private placeAsked: Subscription | null = null
  /** Whether the page itself has gone: what closes after it hands the keyboard to nothing of it. */
  private gone = false

  ngOnInit(): void {
    this.phone = this.media.matches
    this.media.addEventListener('change', this.onMedia)
    this.show()
    // A page of the list's is open by its card's address, and so is the place over it: the page
    // follows the address. A page over the daily puzzle has no address of its card: its sign leads
    // to the card's own address, where the list's page opens the place.
    if (!this.data.leave) {
      this.placeAsked = this.router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(() => this.followPlace())
      this.followPlace()
    }
  }

  ngOnDestroy(): void {
    this.gone = true
    this.placeAsked?.unsubscribe()
    this.place?.close()
    this.media.removeEventListener('change', this.onMedia)
    this.linksAnswer?.unsubscribe()
    this.creditAnswer?.unsubscribe()
    this.headingWatcher?.disconnect()
    this.keys?.from.removeEventListener('keydown', this.keys.listener)
    this.scrolled?.removeEventListener('scroll', this.onScroll)
    window.removeEventListener('resize', this.onScroll)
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
    this.shownCard.set(this.data.card)
    this.initBonuses()
    this.plate$ = this.plates.plateOf(this.data.card.id).pipe(tap(plate => this.plate = plate))
    const bird = this.data.card['Scientific name']
    const id = this.data.card.id
    this.side$ = forkJoin([this.birdSides.sideOf(bird), this.birdSightings.seenOf(bird)])
      .pipe(tap(([side, seen]) => this.count.holds(id, 'view-bird-maps', mapsOf(side, seen))),
        map(([side, seen]) => side || seen ? { side, seen } : null))
    this.linksAnswer?.unsubscribe()
    this.links.set('pending')
    // The answer comes while this line runs when the language's file is already here, which is every
    // card but the first of a visit.
    let asked = false
    this.linksAnswer = this.species.linksFor(this.data.card['Scientific name']).pipe(take(1))
      .subscribe(() => this.links.set(asked ? 'late' : 'at once'))
    asked = true
    this.content?.nativeElement.scroll(0, 0)
    this.at.set(null)
    this.wished = null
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
  // The credit of the card's plate is waited for as well, where the card has a plate. It is in a
  // file that is asked for with the first plate of a visit, so on a card's own address it comes
  // after the page is drawn, and every card after that has it at once. A page that is shown with
  // its credit holds no room for it. A file that cannot be fetched answers too: the plate's place
  // is then given up before the page is shown. Files that do not answer are waited for by the
  // first page that waits, for that page's own limit, and by no page after it (`CREDIT_WITHIN` of
  // `PagePlates`): such a page is shown with the room of the longest credit held under its plate
  // (`creditLate`), as every page was before pages waited for the credit.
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
        // Another card: whether its credit is late is known when its page is shown.
        this.creditLate.set(false)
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
        // Given up with the card: the wait has a clock of its own, which must not run on behind a page that is gone.
        this.creditAnswer?.unsubscribe()
        const credit = new Promise<void>(done => this.creditAnswer = this.plates.settled(this.data.card.id).subscribe(() => done()))
        Promise.all([document.fonts?.ready, playersPictures, credit, ...pictures.map(arrived)]).then(frame).then(frame).then(show, show)
      }, { injector: this.injector })
    })
  }

  // Shows the page, and sees to it that nothing still waited for shows it a second time.
  private showNow() {
    this.held++
    clearTimeout(this.givingUp)
    this.givingUp = null
    this.arriving.set(false)
    // A plate whose credit is still to come: the page holds the credit's room from this frame on.
    this.creditLate.set(!!this.plate && !this.plate.credit)
    const wished = this.wished
    this.wished = null
    const kept = this.focusKept
    this.focusKept = null
    // A container that was asked for while nothing of it was shown: what is not shown cannot take the focus.
    if (wished)
      afterNextRender(() => this.jump(wished), { injector: this.injector })
    if (!kept || wished)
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
  // of the card before may not be). The bar is not held back, so a focus on a control of the bar stays there.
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
   * Whether the bar has the pair "Card" and "Bird", which lead to the page's two containers: on a
   * bird's page. A hummingbird card's page has none.
   */
  get paired(): boolean {
    return !this.hummingbird
  }

  /**
   * A button of the bar's pair was pressed: that container's head is brought up to the bar's
   * lower edge, and the container takes the focus, so that a screen reader says its name and the
   * keyboard goes on from there. Nothing of the page is hidden for it.
   */
  jump(to: PagePart) {
    // While the page is held back its containers are not shown, and what is not shown takes no focus:
    // the wish is kept until the page is shown.
    if (this.arriving()) {
      this.wished = to
      return
    }
    const page = this.content?.nativeElement
    const box = page?.querySelector<HTMLElement>(to === 'bird' ? '.bird-box' : '.card-box')
    if (!box)
      return
    page.scrollTop += box.getBoundingClientRect().top - this.barFoot(page)
    box.focus({ preventScroll: true })
    this.mark()
  }

  // Where the bar ends, in the window: the page's own top where it has no bar.
  private barFoot(page: HTMLElement): number {
    const bar = page.querySelector('.page-bar')
    return bar ? bar.getBoundingClientRect().bottom : page.getBoundingClientRect().top
  }

  // Marks the button of the container that has reached the bar. A container has reached it once its
  // top is at the bar's lower edge, or within two pixels of it: a place a scroll ends at is not
  // always a whole pixel.
  private mark() {
    const page = this.content?.nativeElement
    if (!page)
      return
    const line = this.barFoot(page) + 2
    const reached = (box: string) => {
      const top = page.querySelector(box)?.getBoundingClientRect().top
      return top !== undefined && top <= line
    }
    const at: PagePart | null = reached('.bird-box') ? 'bird' : reached('.card-box') ? 'card' : null
    if (at !== this.at())
      this.zone.run(() => this.at.set(at))
  }

  // The marks follow the page as it scrolls. Heard outside Angular's zone: a scroll that changes no
  // mark draws nothing.
  private followScroll() {
    const page = this.content?.nativeElement
    if (!page || this.scrolled)
      return
    this.scrolled = page
    this.zone.runOutsideAngular(() => {
      page.addEventListener('scroll', this.onScroll, { passive: true })
      window.addEventListener('resize', this.onScroll, { passive: true })
    })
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

  /**
   * The place that says what a hand-made picture of the page's bird is asked to be is open exactly
   * while the address names it: the card's own address with `PLACE_FRAGMENT` after it. The sign
   * under the card leads there, and so does a copied address, for any bird or hummingbird, with a
   * sign or without. Back, or the address of the card alone, closes it. Asked when the page opens
   * and whenever the router has arrived somewhere.
   */
  private followPlace() {
    const url = this.router.url
    const asked = url.startsWith('/card/') && this.router.parseUrl(url).fragment === PLACE_FRAGMENT
    if (asked && !this.place)
      this.showPlace()
    else if (!asked)
      this.place?.close()
  }

  // The place lies over the page, and the page stays as it is under it: its scroll, its card, the
  // sign. It does not close itself. "Close", Escape and a click beside it ask to leave it, which is
  // a step back to the card's entry of the history, or, where the visit started on the place, the
  // card's address in the place's stead (WayBackService); the address that step ends at closes it.
  private showPlace() {
    const leave = (by?: Event) => this.wayBack.leaveOver(`/card/${this.data.card.id}`, by)
    const place = openDrawAsk(this.dialog, {
      card: this.shownCard,
      sent: computed(() => this.sentByPlayer(this.shownCard())),
      leave,
    })
    this.place = place
    wishesToLeave(place).subscribe(leave)
    place.afterClosed().subscribe(() => {
      if (this.place === place)
        this.place = null
      if (this.gone)
        return
      // The keyboard comes back to the sign. The dialog has handed it back to what had it by now,
      // which is the sign after a press on it; a place that was opened by its address had no sign
      // before it, and the page's own sign is where its way back begins.
      const sign = this.host.nativeElement.querySelector<HTMLElement>('app-art-wanted a')
      if (sign) {
        if (document.activeElement !== sign)
          sign.focus()
        return
      }
      // A page without a sign (a bird with a plate, a visitor with another display) whose place was
      // opened by its address: the place opened while the page was opening, so nothing of the page
      // had the keyboard before it, and the dialog hands it to the document, behind the page, where
      // the keys that scroll do nothing and Tab goes on to the list's band. The page's own dialog
      // takes it, as when a page opens. A control of the page that had it keeps it.
      const dialog = this.content?.nativeElement.closest<HTMLElement>('mat-dialog-container')
      if (dialog && !dialog.contains(document.activeElement))
        dialog.focus({ preventScroll: true })
    })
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

  // Beside the page the ground shows, and a click there leaves the card, as a click beside the
  // card always did. The button has to be pressed there and let go there as well: a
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
   * The visitor asks to leave the card: by "Back" in the bar or by a click beside the page, with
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
    this.followScroll()
  }

  // The page opens with the focus on the dialog itself, so that a screen reader says the card's name,
  // and the keys that scroll are handed on from there to the page (`scrollKeysTo`).
  private forwardScrollKeys() {
    const from = this.content?.nativeElement.closest<HTMLElement>('mat-dialog-container')
    if (from && !this.keys)
      this.keys = scrollKeysTo(() => this.content.nativeElement, from)
  }

  // The heading whose leaving the screen puts the card's name into the bar: the page's own, in its
  // head. It is looked up again after every pass.
  private watchHeading() {
    const page = this.content?.nativeElement
    const heading = page?.querySelector('h1') ?? null
    if (heading === this.heading)
      return
    this.heading = heading
    this.headingWatcher?.disconnect()
    this.headingWatcher = heading ? headingWatcher(page, heading, out => this.nameInBar.set(out)) : null
  }
}
