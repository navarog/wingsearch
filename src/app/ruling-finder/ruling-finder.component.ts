import { Component, ElementRef, OnDestroy, afterNextRender, computed, inject, signal } from '@angular/core'
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog'
import { Store } from '@ngrx/store'
import { QuestionOutcome } from '../count-families'
import { CountService } from '../count.service'
import { BirdCard, BonusCard, englishOnly, isBonusCard } from '../store/app.interfaces'
import { State } from '../store/router'
import { CLOSE_LIMIT, NEAREST_LIMIT, RulingEntry, RulingSearchResult, cardName, rulingFinder } from '../store/ruling-finder'
import { RulingTexts } from '../ruling-texts.service'
import { Fill, TranslatePipe, phrase } from '../translate.pipe'
import { ViewAddressService } from '../view-address.service'

/** A text of the page and what fills its places: what the template hands to the lookup. */
export interface Said {
  words: string
  fill?: Fill
}

const NOTHING: Said = { words: '' }

/**
 * One list of rulings on the page: the ones the question's words found, or the page of a card the
 * question names.
 */
export interface RulingGroup {
  /** The named card whose page this is; null for the rulings found by wording. */
  card: BirdCard | BonusCard | null
  /** What a screen reader calls the list. */
  label: string
  /** For a named card: the sentence that names it and says what its page holds. */
  line: Said
  entries: RulingEntry[]
}

export const RULING_FINDER_TITLE_ID = 'ruling-finder-title'

/**
 * Where the reader was on the page when a link took them to a card: how far down the results, on
 * which card link, and which card lists were open. The dialog is closed for the card and built
 * again on the way back, and without this it came back at the top with the focus on nothing, where
 * the list puts both back (see "Routing and card detail" in CLAUDE.md).
 */
export interface RulingFinderPlace {
  question: string
  top: number
  /** The focused card link, counted among the page's card links; -1 when the focus was elsewhere. */
  link: number
  expanded: number[]
}

export interface RulingFinderData {
  question: string
  place?: RulingFinderPlace
}

// How long the question has to rest before the page says what it found and writes it into the
// address. Long enough that typing does not rewrite the address at every letter (Safari allows 100
// history changes in 30 seconds) and that a half-typed word is not judged, short enough that the
// address is there by the time anybody copies it or follows a link.
export const REST_DELAY = 400

/**
 * What the line above the results says: the status a screen reader is told, then what to make of it.
 * Each as it reads in English, with its places filled, and as the text of the lookup that the page
 * hands to the translation, with what fills its places.
 */
export interface RulingFinderLine {
  outcome: string
  caveat: string
  said: { outcome: Said, caveat: Said }
}

/** A text in English with its places filled. */
const inEnglish = ({ words, fill }: Said): string =>
  words.replace(/\{(\w+)\}/g, (place, name) => fill && name in fill ? String(fill[name]) : place)

/**
 * The line for a page of `hits` rulings that is close to its question or not; `named` is whether
 * the question names a card, which only matters when there is no ruling to show.
 */
export function lineFor(close: boolean, hits: number, named: boolean): RulingFinderLine {
  const said: { outcome: Said, caveat: Said } = close ? {
    outcome: hits === 1 ? { words: phrase('The closest ruling.') }
      : { words: phrase('The {count} closest rulings, best match first.'), fill: { count: hits } },
    // The line that keeps a ruling from being read as an answer. One text, so that a translation can
    // order its two sentences as it likes.
    caveat: {
      // eslint-disable-next-line max-len
      words: phrase('Rulings this site already holds, not an answer to your question. A ruling can be older than a newer reply from the publisher.'),
    },
  } : {
    outcome: { words: phrase('No ruling on this site is close to this question.') },
    caveat: hits === 1 ? { words: phrase('This one is only the nearest by wording, and may be about something else.') }
      : hits ? { words: phrase('These {count} are only the nearest by wording, and may be about something else.'), fill: { count: hits } }
      // A card the question names was recognised, and its page follows: no telling the reader to name it.
      : named ? { words: phrase('Try the words printed on the card.') }
        : { words: phrase('Try the words printed on the card, or name the card.') },
  }
  return { outcome: inEnglish(said.outcome), caveat: inEnglish(said.caveat), said }
}

/**
 * Every line the page can say. The template lays them all in the line's place, out of sight, so
 * that the place is as tall as the tallest of them at the width in use: the line then has one
 * height whatever it says, and no ruling under it moves when it changes (see the stylesheet).
 */
export const EVERY_LINE: RulingFinderLine[] = [
  ...Array.from({ length: CLOSE_LIMIT }, (_, index) => lineFor(true, index + 1, false)),
  ...Array.from({ length: NEAREST_LIMIT }, (_, index) => lineFor(false, index + 1, false)),
  lineFor(false, 0, true),
  lineFor(false, 0, false),
]

/**
 * The rules question page: a question in plain words, and under it the rulings the site holds that
 * come closest to it (see store/ruling-finder.ts). Nothing here is written by the app: a result is
 * a ruling as the card dialogs show it, the cards it is filed under, and its source.
 *
 * It is a dialog over the list, opened by RulingFinderLinkComponent from the address, so the page
 * under it and the card search are left as they are. The question lives in the address (`?ask=`),
 * which is what a shared link, Back and Forward carry. ViewAddressService writes it there, as it
 * writes the view, and so keeps it from any other script on the page.
 *
 * The page's own words go through the lookup, like every text of the site, and are rows of the
 * translation sheets. The rulings exist in English only, in every language of the site, and say so
 * (`appEnglish`); the example questions are questions to those rulings and stay English with them.
 */
@Component({
  standalone: false,
  selector: 'app-ruling-finder',
  templateUrl: './ruling-finder.component.html',
  styleUrls: ['./ruling-finder.component.scss']
})
export class RulingFinderComponent implements OnDestroy {
  private store = inject<Store<State>>(Store)
  private address = inject(ViewAddressService)
  private count = inject(CountService)
  private ref = inject<DialogRef<void>>(DialogRef)
  private data = inject<RulingFinderData>(DIALOG_DATA)
  private host: HTMLElement = inject(ElementRef).nativeElement
  private translate = inject(TranslatePipe)
  /** A ruling's text and heading in the site's language, where the language has them. */
  protected readonly rulingTexts = inject(RulingTexts)

  readonly titleId = RULING_FINDER_TITLE_ID
  readonly EVERY_LINE = EVERY_LINE
  // The widest general ruling reaches 315 cards; the rest are behind a button, as in the rulings view.
  readonly CARD_LIMIT = 8

  readonly moreCards = phrase('+{count} more cards')
  readonly fewerCards = phrase('Show fewer cards')
  // Here and not in the template because it holds an apostrophe.
  // eslint-disable-next-line max-len
  readonly intro = phrase('Type a question about the rules of Wingspan. This page looks through the {total} rulings collected on this site and shows the closest ones, each in this site\'s summary, with its cards and its source. It does not write an answer of its own.')

  // The first questions anybody asks here. Each is settled by the first ruling it shows: one about
  // a card, one about a rule that many cards share, one about the game itself.
  // English in every language: a question is asked of the rulings as it is written here.
  readonly examples = [
    'Can the Bronzed Cowbird hold any eggs?',
    'Does a bird with a star nest count for a goal that asks for a bowl nest?',
    'Can I look through the discard pile?',
  ]

  readonly question = signal(this.data.question)
  // The question as it stood when the typing last rested. The rulings follow the letters; what the
  // page says about them waits for this. Judged at every letter, a half-typed word is a word no
  // ruling holds: the sentence went from "the closest rulings" to "no ruling is close" and back
  // eight times in one question, each time with the other bar, each time told to a screen reader.
  private readonly rested = signal(this.data.question.trim())
  /** True while the question is being typed: the page has not yet said what this one found. */
  readonly waiting = computed(() => this.question().trim() !== this.rested())

  // The cards of the language in use, so that a ruling's card links carry the names the list shows.
  private readonly birdCards = this.store.selectSignal(({ app }) => app.birdCards)
  private readonly bonusCards = this.store.selectSignal(({ app }) => app.bonusCards)
  private readonly finder = computed(() => rulingFinder(this.birdCards(), this.bonusCards()))

  /** What the rested question found, or null when there was none: what the page speaks about. */
  readonly verdict = computed<RulingSearchResult | null>(() => {
    const question = this.rested()
    return question ? this.finder().search(question) : null
  })

  /** What the question in the box finds, at every letter, or null while there is no question. */
  readonly result = computed<RulingSearchResult | null>(() => {
    const question = this.question().trim()
    if (!this.waiting()) return this.verdict()
    return question ? this.finder().search(question) : null
  })

  /** What the page says of what the rested question found, or null while there is none. */
  private readonly line = computed<RulingFinderLine | null>(() => {
    const page = this.verdict()
    return page ? lineFor(page.close, page.hits.length, page.namedCards.length > 0) : null
  })

  /** What the question found, in one sentence. Empty while there is no question. */
  readonly outcome = computed<Said>(() => this.line()?.said.outcome ?? NOTHING)

  /** What to make of it: the line that keeps a ruling from being read as an answer. */
  readonly caveat = computed<Said>(() => this.line()?.said.caveat ?? NOTHING)

  /**
   * The lists the page shows: the rulings the question's words found, then the page of each card it
   * names when none of those rulings is on it (see `search` in store/ruling-finder.ts).
   */
  readonly groups = computed<RulingGroup[]>(() => {
    const page = this.result()
    if (!page) return []
    // Each a whole sentence with the card's place in it: how many rulings there are changes more
    // than a number in most languages.
    const holds = (rulings: RulingEntry[]): Said => rulings.length > 1
      ? { words: phrase('Your question names {card}. Its page has {count} rulings:'), fill: { count: rulings.length } }
      : rulings.length ? { words: phrase('Your question names {card}. Its page has one ruling:') }
        : { words: phrase('Your question names {card}. Its page has no rulings.') }
    // Five bonus cards carry a marker before their name, which the link draws as an icon.
    const plain = (card: BirdCard | BonusCard) => cardName(card).replace(/\[[^\]]*\]\s*/g, '')
    const found = page.hits.map(hit => hit.entry)
    const label = page.close ? this.translate.transform('Closest rulings') : this.translate.transform('Nearest rulings by wording')
    return [
      { card: null, label, line: NOTHING, entries: found },
      ...page.cardPages.map(({ card, rulings }) => ({
        card, label: this.translate.transform('Rulings on the page of {card}', { card: plain(card) }),
        line: holds(rulings), entries: rulings,
      })),
    ]
  })

  /** The general rulings whose whole card list has been asked for, by `entry.key`. */
  readonly expanded = signal<ReadonlySet<number>>(new Set(this.data.place?.expanded))

  // The question the address holds, as far as this dialog knows. The address follows the typing a
  // moment late, so an address that only repeats what was written to it must not undo the typing.
  private written = this.data.question
  private timer: ReturnType<typeof setTimeout>

  constructor() {
    // Nobody has typed yet; the index can be ready by the time somebody does.
    this.finder().warm()
    const place = this.data.place
    // Back from a card: the results where they were, and the focus on the link that was followed.
    if (place) afterNextRender(() => {
      this.body.scrollTop = place.top
      this.cardLinks[place.link]?.focus({ preventScroll: true })
    })
  }

  private get body(): HTMLElement {
    return this.host.querySelector('.finder-body')
  }

  private get cardLinks(): HTMLElement[] {
    return Array.from(this.host.querySelectorAll<HTMLElement>('a.card-link'))
  }

  /** Where the reader is, for RulingFinderLinkComponent to hand back when the page is opened again. */
  place(): RulingFinderPlace {
    return {
      question: this.written,
      top: this.body.scrollTop,
      link: this.cardLinks.indexOf(document.activeElement as HTMLElement),
      expanded: Array.from(this.expanded()),
    }
  }

  get total(): number {
    return this.finder().entries.length
  }

  onInput(value: string) {
    this.question.set(value)
    this.expanded.set(new Set())
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.rest(), REST_DELAY)
  }

  ask(question: string, input: HTMLInputElement) {
    this.onInput(question)
    this.rest(false)
    input.focus()
  }

  /**
   * The typing has rested, or the reader has left the box: the page says what the question found,
   * and the question goes into the address, in place of the entry already there.
   */
  rest(typed = true) {
    clearTimeout(this.timer)
    const q = this.question().trim()
    this.rested.set(q)
    if (q === this.written) return
    this.written = q
    this.address.ask(q)
    // The count is told that a question was typed and what the page says of it, whether a ruling
    // is close to it or none is: one of two words, and never the question. An example that was
    // pressed is told by its button.
    const page = typed ? this.verdict() : null
    const outcome: QuestionOutcome = page?.close ? 'found' : 'nothing'
    if (page)
      this.count.used('rulings-asked', outcome)
  }

  /** The address changed under the open dialog: Back or Forward between two questions. */
  showQuestion(question: string) {
    if (question === this.written) return
    clearTimeout(this.timer)
    this.written = question
    this.question.set(question)
    this.rested.set(question.trim())
    this.expanded.set(new Set())
  }

  close() {
    this.ref.close()
  }

  cardName(card: BirdCard | BonusCard): string {
    return cardName(card)
  }

  /** Whether the card's name is the English one, because the language's file has none for it. */
  nameInEnglish(card: BirdCard | BonusCard): boolean {
    return englishOnly(card, isBonusCard(card) ? 'Bonus card' : 'Common name')
  }

  shownCards(entry: RulingEntry): (BirdCard | BonusCard)[] {
    return entry.general && !this.expanded().has(entry.key) ? entry.cards.slice(0, this.CARD_LIMIT) : entry.cards
  }

  hiddenCount(entry: RulingEntry): number {
    return entry.cards.length - this.shownCards(entry).length
  }

  toggleCards(entry: RulingEntry) {
    const expanded = new Set(this.expanded())
    if (!expanded.delete(entry.key)) expanded.add(entry.key)
    this.expanded.set(expanded)
  }

  ngOnDestroy() {
    clearTimeout(this.timer)
  }
}
