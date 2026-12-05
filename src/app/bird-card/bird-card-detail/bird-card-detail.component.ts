import {
  AfterViewChecked, ChangeDetectorRef, Component, ElementRef, Injector, NgZone, OnDestroy, OnInit, ViewChild,
  afterNextRender, inject, signal
} from '@angular/core'
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog'
import { Store } from '@ngrx/store'
import { combineLatest, Observable, Subscription } from 'rxjs'
import { map, take } from 'rxjs/operators'
import { AppState, BirdCard, BonusCard, isHummingbirdCard } from '../../store/app.interfaces'
import { compatibleBonusCards } from '../../store/carousel-bonuses'
import { beakDirectionIcons, fanArtBeakDiffers, hasFanArtCard } from '../../store/fan-art'
import { POWER_TITLES, powerIcons } from '../../store/card-words'
import { PagePlates, Plate } from '../../page-plate/page-plates.service'
import { SpeciesLinksService } from '../../species-links/species-links.service'
import { TranslatePipe } from '../../translate.pipe'

/** Up to this width the page is one column and the card's numbers are folded under one line. */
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
 * `DisplayComponent` opens it as a dialog the size of the window, over the list, so it is still closed by
 * Escape and by Back, and the list behind it keeps its place.
 */
@Component({
  standalone: false,
  selector: 'app-bird-card-detail',
  templateUrl: './bird-card-detail.component.html',
  styleUrls: ['./bird-card-detail.component.scss']
})
export class BirdCardDetailComponent implements OnInit, AfterViewChecked, OnDestroy {
  data = inject<{
    card: BirdCard;
    // Whether the card was opened from a rules question, which is where the bar's way back then leads.
    fromQuestion?: boolean;
}>(MAT_DIALOG_DATA)
  private store = inject<Store<{
    app: AppState;
}>>(Store)
  private changeDetector = inject(ChangeDetectorRef)
  private translate = inject(TranslatePipe)
  private plates = inject(PagePlates)
  private species = inject(SpeciesLinksService)
  private dialogRef = inject(MatDialogRef, { optional: true })
  private injector = inject(Injector)
  private zone = inject(NgZone)

  // The whole page: it is what scrolls, at every width.
  @ViewChild('content', { read: ElementRef })
  content: ElementRef<HTMLElement>

  phone = false
  bonusCards$: Observable<BonusCard[]>
  plate$: Observable<Plate | null>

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
   * Whether the sheet's content and the bar's way back are still held back. A page is put on screen
   * once, whole. Its symbols are files of their own and so are its fonts, and they arrive after the page
   * is drawn, one by one: a symbol takes its room only then and pushes what stands beside it (the beak
   * on the card went down by the height of the eggs, a tile's number went sideways by its symbol), and
   * a text is set anew when its font comes and fitted anew after that. So all of it is laid out but not
   * shown until those files are here, and then shown as it will stay. See `holdUntilWhole()`.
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
  // a click inside the page, which marks it as a side effect. Only the card changes: a page that was
  // opened from a rules question still leads back to it from the next card.
  showCard(card: BirdCard) {
    this.data = { ...this.data, card }
    this.show()
    this.changeDetector.markForCheck()
  }

  private show() {
    this.cards = [this.data.card]
    this.initBonuses()
    this.plate$ = this.plates.plateOf(this.data.card.id)
    this.linksAnswer?.unsubscribe()
    this.links.set('pending')
    // The answer comes while this line runs when the language's file is already here, which is every
    // card but the first of a visit.
    let asked = false
    this.linksAnswer = this.species.linksFor(this.data.card['Scientific name']).pipe(take(1))
      .subscribe(() => this.links.set(asked ? 'late' : 'at once'))
    asked = true
    this.content?.nativeElement.scroll(0, 0)
    this.holdUntilWhole()
  }

  // Holds the sheet's content back until the card's symbols and the page's fonts have arrived, and then
  // two frames more, in which the cards fit their texts to the faces and the symbols that have come
  // (`FitTextDirective` fits on the frame after either). A file that fails counts as arrived. A page
  // whose files are all here, which is every page opened from the list, is held for those frames only.
  // After `WHOLE_WITHIN` the page shows what it has: a file that never answers must not keep a card
  // from being read. The bird's own picture and the other backgrounds are not waited for: they take no
  // room, so nothing moves when they come. Neither are the species links, whose place is held.
  private holdUntilWhole() {
    const held = ++this.held
    const show = () => {
      if (held !== this.held)
        return
      clearTimeout(this.givingUp)
      this.arriving.set(false)
    }
    const frame = () => new Promise<void>(done => requestAnimationFrame(() => done()))
    this.arriving.set(true)
    clearTimeout(this.givingUp)
    this.zone.runOutsideAngular(() => {
      this.givingUp = setTimeout(show, WHOLE_WITHIN)
      // Once the card is in the document: a face is asked for when a text that needs it is laid out.
      afterNextRender(() => {
        const sheet = this.content?.nativeElement.querySelector('.sheet')
        if (!sheet || held !== this.held)
          return
        sheet.getBoundingClientRect()
        // Not the plate's picture: its place is held at the plate's shape.
        const pictures = Array.from(sheet.querySelectorAll('img'))
          .filter(picture => !picture.complete && !picture.closest('app-page-plate'))
        const arrived = (picture: HTMLImageElement) => new Promise<void>(done => {
          picture.addEventListener('load', () => done(), { once: true })
          picture.addEventListener('error', () => done(), { once: true })
        })
        Promise.all([document.fonts?.ready, ...pictures.map(arrived)]).then(frame).then(frame).then(show, show)
      }, { injector: this.injector })
    })
  }

  // Through the pipe's `transform()` and not `| translate`: the pipe is pure, so it would not run again
  // when the language file arrives, and on a card's own address the page is drawn before it has.
  words(text: string): string {
    return this.translate.transform(text)
  }

  // Getters rather than fields set in ngOnInit: `DisplayComponent` reuses an open page for the next
  // bird by replacing `data`, so anything worked out once would describe the previous card.
  get hummingbird(): boolean {
    return isHummingbirdCard(this.data.card)
  }

  get powerTitle(): string {
    return this.words(POWER_TITLES[this.data.card.Color])
  }

  get powerIcons(): string {
    return powerIcons(this.data.card)
  }

  // The card's own rule: on a coloured power the symbols are drawn in their dark and glowing forms.
  get powerOnColor(): boolean {
    return this.data.card.Color !== 'white'
  }

  get hasFanArtCard(): boolean {
    return hasFanArtCard(this.data.card)
  }

  get fanArtBeakDiffers(): boolean {
    return fanArtBeakDiffers(this.data.card)
  }

  get fanArtBeakIcons(): string {
    return beakDirectionIcons(this.data.card['Fan art beak direction'])
  }

  get regularBeakIcons(): string {
    return beakDirectionIcons(this.data.card['Beak direction'])
  }

  // The heading the dialog always gave the general rulings a card shares with others.
  get relatedHeading(): string {
    return this.data.card.rulings?.length ? 'Additional related rulings' : 'Related rulings'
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

  // Around the sheet the page shows the site's background, and a click there goes back to the list, as
  // a click beside the card always did. The button has to be pressed there and let go there as well: a
  // click on the page is also what a browser reports when a selection of text is dragged out of the
  // sheet and let go beside it, and when one is begun beside the sheet and let go on the text.
  onPress(event: MouseEvent) {
    this.pressedOnBackground = event.target === event.currentTarget
    this.releasedOnBackground = false
  }

  onRelease(event: MouseEvent) {
    this.releasedOnBackground = event.target === event.currentTarget
  }

  onClick(event: MouseEvent) {
    if (this.pressedOnBackground && this.releasedOnBackground && event.target === event.currentTarget)
      this.dialogRef?.close()
    this.pressedOnBackground = this.releasedOnBackground = false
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
