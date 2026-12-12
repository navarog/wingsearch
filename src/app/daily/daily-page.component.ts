import { BlockScrollStrategy, createBlockScrollStrategy } from '@angular/cdk/overlay'
import { DOCUMENT, Location, NgTemplateOutlet } from '@angular/common'
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, TemplateRef, afterNextRender, computed, effect, inject, input,
  signal, untracked, viewChild, viewChildren,
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { MatDialog, MatDialogRef } from '@angular/material/dialog'
import { RouterLink } from '@angular/router'
import { Store } from '@ngrx/store'
import { take } from 'rxjs/operators'
import ExtraAssets from '../../assets/data/extra-assets.json'
import { AnalyticsService } from '../analytics.service'
import { BirdCardDetailComponent } from '../bird-card/bird-card-detail/bird-card-detail.component'
import { cardPageDialog, holdWidthBehind, releaseWidthBehind, wishesToLeave } from '../bird-card/card-page-dialog'
import { ShareWay } from '../count-families'
import { CountService } from '../count.service'
import { AppState, BirdCard, englishOnly } from '../store/app.interfaces'
import { birdCards as englishBirds } from '../store/card-data'
import { NOWHERE_AFTER, ownWish } from '../way-back.service'
import { CountDirective } from '../count.directive'
import { WordsModule } from '../words.directive'
import { CLUES, GUESS_LIMIT, allMatch, valuesOf } from './daily-clues'
import { Game, HINT_AFTER, answerOf, gameOf, guessable, wasSent, withGiveUp, withGuess, withHint, withSent } from './daily-game'
import { DailyHelpComponent } from './daily-help.component'
import { DailyLegendComponent } from './daily-legend.component'
import { birdFinder } from './daily-names'
import { PackIndex, guessPicture } from './daily-picture'
import { Progress, SENT, STORAGE_KEY, emptyProgress, hasPlayed, openProgressStore, statsOf } from './daily-progress'
import { DailyRevealComponent } from './daily-reveal.component'
import { DAILY_NAME } from './daily-route'
import { DailyRowComponent } from './daily-row.component'
import { nextBird, puzzleNumber, scheduleKey } from './daily-schedule'
import { shareText } from './daily-share'
import { DailyStatsComponent } from './daily-stats.component'
import { ownTiles, rowSpoken, tilesOf } from './daily-tiles'
import { useWords } from './daily-translate'
import { WORDS, endWords } from './daily-words'

/** How many birds the guess box lists for what is typed. */
const OPTIONS = 8
/** The room between the guess box and the names of the clues, when a new row is brought under the box. */
const UNDER_BOX = 8

/**
 * The mark of a history entry on which a bird's card is open over the puzzle: the bird's id, in the
 * entry's state. Not in the address, which stays the puzzle's own whatever is open.
 */
export const CARD_MARK = 'birdleCard'
/** Beside the mark, where the card was opened from when that was the reveal and not a row: the keyboard returns there. */
export const FROM_REVEAL = 'birdleReveal'
/** The id of that card's dialog. Not one of the list's ('0', '1', '2'), which can open while this one closes. */
export const CARD_DIALOG = 'birdle-card'

/** The bird a history entry's state names, or null. The state holds whatever else was put there, the router's numbers too. */
const cardIn = (state: unknown): number | null => {
  const id = (state as Record<string, unknown> | null)?.[CARD_MARK]
  return typeof id === 'number' && Number.isInteger(id) ? id : null
}

/** A card that is open over the puzzle: whose it is, where it was opened from, its dialog, and what holds the puzzle still behind it. */
interface OpenCard {
  id: number
  fromReveal: boolean
  page: MatDialogRef<BirdCardDetailComponent>
  pin: BlockScrollStrategy
  /** The visitor has asked to leave the card, and the browser has not made the step back yet. */
  asked: boolean
  /** What ends the wait for a step back that never comes. */
  nowhere: ReturnType<typeof setTimeout> | null
}

/**
 * Birdle, "Guess today's bird": the page at `/birdle`.
 *
 * Everything it shows is worked out from the card data, the visitor's clock and what the browser
 * keeps under one key (`daily-progress.ts`). The day's bird is on the page only once the game is
 * over. Nothing typed in the guess box is the site's search: it is not sent to the store and
 * never written to the address.
 *
 * **What Analytics is told** is six events, each with `puzzle_number` and nothing but whole
 * numbers, and only for a visitor who accepted: `puzzle_view` once for each puzzle a browser
 * shows; `puzzle_start` at a game's first guess; `puzzle_guess` with `guess_number` for each
 * guess; `puzzle_solved` with `guesses`; `puzzle_gave_up`; `puzzle_share`. A game is counted from
 * its first guess: one that was started before the visitor accepted sends none of the later
 * events, so every count is a part of the count before it. Which of them a puzzle has sent is
 * kept with the game, so a page loaded again sends nothing twice.
 *
 * **What the count without cookies is told** (CountService), for every visitor: of a guess its
 * number in the game and whether it solved the puzzle, and of a game that ends unsolved whether
 * it ran out of guesses or was given up. Never the bird, the puzzle's number or the day. Nothing
 * is kept for it: "once" is the game's own record, in which a guess has its number once and a
 * game ends once, and for as long as a page is open what that page has told (`told`).
 *
 * **A bird's card** opens over the puzzle from the button of a guess's row and, once the game is
 * over, from the day's bird's card in the reveal: the page the list opens for a card
 * (`cardPageDialog`), with a way out of its own. The address stays
 * `/birdle`. Opening adds one entry to the history, told apart by a mark in its state
 * (`CARD_MARK`), so Back closes the card, Forward opens it again, and a page loaded again on that
 * entry shows the puzzle with the card open: the browser keeps an entry's state. The cross in the
 * card's bar, Escape and a click beside the sheet are that same step Back (`leaveCard`) and close
 * nothing themselves, so they cannot end anywhere but where Back ends: at the puzzle as it was.
 * Nothing is sent for it, and nothing of it is in the address for another script to read.
 */
@Component({
  selector: 'app-daily-page',
  imports: [NgTemplateOutlet, RouterLink, DailyRowComponent, DailyLegendComponent, DailyRevealComponent, DailyHelpComponent,
    DailyStatsComponent, WordsModule, CountDirective],
  templateUrl: './daily-page.component.html',
  styleUrls: ['./daily-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyPageComponent {
  /** The cookie question, while it is unanswered: the shell hands it over and the page gives it its place. */
  readonly question = input<TemplateRef<unknown> | null>(null)

  private readonly store = inject<Store<{ app: AppState }>>(Store)
  private readonly analytics = inject(AnalyticsService)
  private readonly cookieless = inject(CountService)
  private readonly document = inject(DOCUMENT)
  private readonly injector = inject(Injector)
  private readonly location = inject(Location)
  private readonly dialog = inject(MatDialog)
  readonly w = useWords()
  readonly words = WORDS
  readonly name = DAILY_NAME
  readonly limit = GUESS_LIMIT
  readonly clues = CLUES

  private readonly cards = toSignal(this.store.select(({ app }) => app.birdCards), { requireSync: true })
  private readonly chosen = toSignal(this.store.select(({ app }) => app.assetPack), { requireSync: true })
  private readonly closest = toSignal(this.store.select(({ app }) => app.search.names), { requireSync: true })
  private readonly packs = ExtraAssets as unknown as PackIndex

  /** Every bird that can be guessed, with its name in the site's language. */
  private readonly birds = computed(() => guessable(this.cards()))
  private readonly byId = computed(() => new Map(this.birds().map(bird => [bird.id, bird])))
  private readonly englishNames = new Map(englishBirds.map(bird => [bird.id, bird['Common name']]))

  private readonly keeper = openProgressStore()
  private readonly progress = signal<Progress>(this.keeper.load())
  /** False where the browser refuses to keep anything. */
  readonly kept = signal(this.keeper.kept)

  /** The number of the puzzle the visitor's clock says it is, and the minutes until the next one. */
  readonly number = signal(puzzleNumber(new Date()))
  readonly minutesLeft = signal(0)
  /** The day changed while the page was open. */
  readonly newDay = signal(false)

  private readonly answer = computed(() => answerOf(this.birds(), this.number()))
  readonly game = computed(() => gameOf(this.progress(), this.number(), this.birds(), this.answer()))
  readonly stats = computed(() => statsOf(this.progress(), this.number()))

  /** The guesses as rows, newest first: the newest is where the eye is, under the guess box. */
  readonly rows = computed(() => {
    const game = this.game()
    return game.guesses.map((bird, index) => {
      const tiles = tilesOf(valuesOf(bird), game.rows[index], this.w)
      const twin = allMatch(game.rows[index]) && scheduleKey(bird) !== scheduleKey(game.answer)
      const label = this.w(WORDS.guessNumber, { n: index + 1 })
      // What of the row is English shown in another language: the row marks each (`appEnglish`).
      // `spoken` is for the line a screen reader is told, which holds the whole row.
      const english = {
        label: this.w.english(WORDS.guessNumber),
        name: englishOnly(bird, 'Common name'),
        note: this.w.english(WORDS.twin),
        opens: this.w.english(WORDS.openCard),
        spoken: this.w.english(WORDS.guessNumber, ...(twin ? [WORDS.twin] : [])) && tiles.every(tile => tile.english),
      }
      return {
        id: bird.id,
        label,
        name: bird['Common name'],
        opens: this.w(WORDS.openCard, { bird: bird['Common name'] }),
        picture: guessPicture(bird.id, this.chosen(), this.packs).url,
        tiles,
        note: twin ? this.w(WORDS.twin) : '',
        spoken: `${label}: ${bird['Common name']}. ${rowSpoken(tiles)}${twin ? ' ' + this.w(WORDS.twin) + '.' : ''}`,
        english,
      }
    }).reverse()
  })

  /** The day's bird's own values, as tiles, for the reveal of a game that did not find them. */
  readonly answerTiles = computed(() => ownTiles(valuesOf(this.game().answer), this.w))
  /** What the day's bird's card is called as a button, in the reveal: the name a row's button has. */
  readonly answerOpens = computed(() => this.w(WORDS.openCard, { bird: this.game().answer['Common name'] }))

  /** The hints shown so far, as sentences. */
  readonly hints = computed(() => {
    const { hints, answer } = this.game()
    const letter = [...answer['Common name']].find(character => /\p{L}/u.test(character)) ?? ''
    return [
      this.w(WORDS.hintSet, { set: this.w(WORDS.set[answer.Set] ?? String(answer.Set)) }),
      this.w(WORDS.hintLetter, { letter: letter.toLocaleUpperCase() }),
    ].slice(0, hints)
  })
  /** Of each of those sentences, whether it is English shown in another language. */
  readonly hintsEnglish = computed(() => {
    const { hints, answer } = this.game()
    return [
      this.w.english(WORDS.hintSet, WORDS.set[answer.Set] ?? String(answer.Set)),
      this.w.english(WORDS.hintLetter),
    ].slice(0, hints)
  })
  /** How many guesses the next hint needs, or 0 when there is none left to wait for. */
  readonly hintAfter = computed(() => this.game().hints < HINT_AFTER.length ? HINT_AFTER[this.game().hints] : 0)

  // The guess box.
  readonly typed = signal('')
  readonly active = signal(0)
  private readonly focused = signal(false)
  private readonly dismissed = signal(false)
  private readonly find = computed(() => birdFinder(
    this.birds().map(bird => ({ id: bird.id, names: [bird['Common name'], this.englishNames.get(bird.id)] })),
    (text, limit) => this.closest().suggest(text, limit),
  ))
  readonly options = computed(() => {
    const guessed = new Set(this.game().guesses.map(bird => bird.id))
    return this.find()(this.typed(), guessed, OPTIONS).map(id => {
      const bird = this.byId().get(id)
      const english = this.englishNames.get(id)
      return {
        bird, name: bird['Common name'], also: english && english !== bird['Common name'] ? english : '',
        // A bird whose name the language file lacks is listed by its English name, which says so.
        english: englishOnly(bird, 'Common name'),
      }
    })
  })
  readonly listOpen = computed(() => this.focused() && !this.dismissed() && this.typed().trim().length > 0)

  readonly givingUp = signal(false)
  /** The id of the bird guessed last while the page was open: its row arrives with a movement. */
  readonly freshRow = signal<number | null>(null)
  /** The game ended while the page was open. */
  readonly arriving = signal(false)
  /** What a screen reader is told after each move, and whether that is English shown in another language. */
  readonly said = signal('')
  readonly saidEnglish = signal(false)
  /** What the share button did, in a sentence, and the same of it. */
  readonly shareNote = signal('')
  readonly shareNoteEnglish = signal(false)
  readonly shareFallback = signal('')
  /** The puzzle whose results the visitor cleared on this page: Analytics is sent nothing more for it. */
  private uncounted: number | null = null
  /**
   * What the count without cookies has been told of a puzzle, by its number, as far as this page
   * knows: the highest number of a guess, and that a game of it has ended. In memory only.
   */
  private readonly told = new Map<number, { guesses: number, over: boolean }>()
  /** The card that is open over the puzzle, if one is. */
  private card: OpenCard | null = null
  /** The page has been taken down: the address is no longer the puzzle's. */
  private gone = false

  private readonly input = viewChild<ElementRef<HTMLInputElement>>('guessInput')
  private readonly guessBox = viewChild<ElementRef<HTMLElement>>('guessBox')
  private readonly rowLabels = viewChild<ElementRef<HTMLElement>>('rowLabels')
  private readonly rowList = viewChild<ElementRef<HTMLElement>>('rowList')
  private readonly keepGuessing = viewChild<ElementRef<HTMLElement>>('keepGuessing')
  private readonly reveal = viewChild(DailyRevealComponent)
  private readonly rowParts = viewChildren(DailyRowComponent)
  private readonly help = viewChild.required(DailyHelpComponent)
  private readonly statsSheet = viewChild.required(DailyStatsComponent)

  constructor() {
    const window = this.document.defaultView
    this.tick()
    const timer = window.setInterval(() => this.tick(), 1000)
    // A tab that slept through midnight is put right the moment it is looked at again.
    const onShown = () => this.tick()
    // Another tab of the same browser has played: this one shows the same game.
    const onStored = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null)
        this.progress.set(this.keeper.load())
    }
    this.document.addEventListener('visibilitychange', onShown)
    window.addEventListener('storage', onStored)
    // Back and Forward: the entry the browser is on now says whether a card is open over the puzzle.
    // Through Angular's Location, which hears of both before the site ends the event (browser-history.ts).
    const moves = this.location.subscribe(() => this.followEntry())
    inject(DestroyRef).onDestroy(() => {
      window.clearInterval(timer)
      this.document.removeEventListener('visibilitychange', onShown)
      window.removeEventListener('storage', onStored)
      moves.unsubscribe()
      this.leave()
    })

    // Counted once for each puzzle this browser shows, from the moment the visitor accepts.
    effect(() => {
      this.number()
      if (this.analytics.counting())
        untracked(() => this.count(SENT.view, 'puzzle_view'))
    })

    // A language file that arrives while a card is open: the card is handed over again in that
    // language, as the list hands over the card of an address.
    effect(() => {
      const birds = this.byId()
      untracked(() => {
        const bird = this.card && birds.get(this.card.id)
        if (bird && bird !== this.card.page.componentInstance?.data.card)
          this.card.page.componentInstance?.showCard(bird)
      })
    })

    // A visitor who has not played here yet is shown how.
    const newcomer = !hasPlayed(this.progress())
    afterNextRender(() => {
      // A page loaded again on the entry of an open card, or reached by Back from another page:
      // the card is open over the puzzle, and has the keyboard.
      if (this.followEntry())
        return
      if (newcomer)
        this.help().open(true)
      else
        this.focusGuess(true)
    })
  }

  /**
   * A row's button was pressed, or the card in the reveal: the bird's card opens over the puzzle.
   * That is a step of its own in the history, so Back closes the card, and the entry before it is
   * the puzzle as it was left. The address is the same on both: the new entry is told by the mark
   * in its state.
   */
  showCard(id: number, fromReveal = false) {
    if (this.card || !this.shown(id))
      return
    // The count is told that a card was opened over the puzzle, by one fixed name: never which
    // card, which would say a guessed bird or the day's.
    this.cookieless.used('birdle-card')
    this.location.go(this.location.path(true), '', { [CARD_MARK]: id, ...(fromReveal ? { [FROM_REVEAL]: true } : {}) })
    this.followEntry()
  }

  /**
   * The bird with this id, if the page shows it: a bird of today's rows, or the day's bird once
   * the game is over. Until then the day's bird is no different from a bird that was not guessed.
   */
  private shown(id: number): BirdCard | undefined {
    const game = this.game()
    return game.guesses.find(bird => bird.id === id) ?? (game.result && game.answer.id === id ? game.answer : undefined)
  }

  /**
   * Shows what the history entry the browser is on says: the card of the bird it names, open over
   * the puzzle, or no card. Answers whether a card is open, or about to be. A mark that names no
   * bird the page shows today (an entry of another day) opens nothing.
   */
  private followEntry(): boolean {
    const state = this.location.getState()
    const id = cardIn(state)
    const bird = id === null ? undefined : this.shown(id)
    const fromReveal = !!(state as Record<string, unknown> | null)?.[FROM_REVEAL]
    // The browser has moved: a step back that the visitor asked for has been made.
    if (this.card) {
      clearTimeout(this.card.nowhere)
      this.card.asked = false
    }
    if (!bird) {
      this.card?.page.close()
      return false
    }
    if (this.card?.id === id)
      return true
    if (this.card) {
      this.card.id = id
      this.card.fromReveal = fromReveal
      this.card.page.componentInstance.showCard(bird)
      return true
    }
    // Reached by Back from a card of the list's (a link in this card leads to one), the list's card
    // is still closing and has the page pinned; a second dialog over it would pin nothing.
    this.dialog.afterAllClosed.pipe(take(1)).subscribe(() => {
      if (!this.gone && !this.card && cardIn(this.location.getState()) === id)
        this.openCard(bird, fromReveal)
    })
    return true
  }

  /** Opens the page the list opens for a card, over the puzzle. */
  private openCard(bird: BirdCard, fromReveal: boolean) {
    const pin = createBlockScrollStrategy(this.injector)
    holdWidthBehind(this.document)
    const page = this.dialog.open(BirdCardDetailComponent, {
      // No address names this card for the page to leave by, so the page is handed its way out, and
      // the dialog does not close itself: the cross, a click beside the sheet and Escape each ask
      // to leave (`leaveCard`), as on a card of the list's.
      ...cardPageDialog(CARD_DIALOG, { card: bird, leave: by => this.leaveCard(by) }),
      disableClose: true,
      // The dialog's usual way of holding the page behind it, made here so that `leave` can end it at once.
      scrollStrategy: pin,
    })
    wishesToLeave(page).subscribe(by => this.leaveCard(by))
    const card: OpenCard = this.card = { id: bird.id, fromReveal, page, pin, asked: false, nowhere: null }
    // The page behind an open card is pinned and reads as scrolled to the top. Left to restore
    // that, Forward to this entry would put the puzzle at its top before the card opens.
    const history = this.document.defaultView.history
    if ('scrollRestoration' in history)
      history.scrollRestoration = 'manual'
    page.afterClosed().subscribe(() => this.cardClosed(card))
  }

  /**
   * The visitor asks to leave the open card: by the cross in its bar, by Escape, by a click beside
   * the sheet. That is the browser's own step back, the step Back is: the entry before the card's
   * is the puzzle's, and the card closes when the browser has arrived there (`followEntry`). So
   * the three and Back end at the same place in the same way, with the puzzle where the browser
   * and the page put it, and no entry is added.
   *
   * A press or a key that is no wish of its own (the second press of a double press, an Escape that
   * is held) is not counted, and neither is a wish made again before the step is made: a second step
   * would leave the puzzle. A tab whose history begins at the card's entry has nothing to step back
   * to, and a step that is not heard of within `NOWHERE_AFTER` had nothing either (a browser keeps
   * a limited number of entries, and a visitor can clear them): the card then closes where it
   * stands, and `cardClosed` takes the mark off its entry.
   */
  private leaveCard(by?: Event) {
    const card = this.card
    if (!card || card.asked || !ownWish(by))
      return
    card.asked = true
    if (cardIn(this.location.getState()) === card.id && this.document.defaultView.history.length > 1) {
      card.nowhere = setTimeout(() => card.page.close(), NOWHERE_AFTER)
      this.location.back()
    } else
      card.page.close()
  }

  /**
   * The card has closed: the browser has left its entry, by Back or by the step back the visitor's
   * wish made, and `followEntry` closed it. The keyboard returns to what opened the card: the
   * button of the bird's row, or the card in the reveal.
   *
   * A card that closed with the browser still on its entry had nothing behind it to step back to
   * (`leaveCard`), and the mark is taken off the entry. Closed in any other way than by a wish to
   * leave, it leaves its entry the way Back does.
   */
  private cardClosed(card: OpenCard) {
    clearTimeout(card.nowhere)
    if (this.card === card)
      this.card = null
    if (this.gone)
      return
    releaseWidthBehind(this.document)
    if (cardIn(this.location.getState()) === card.id) {
      if (!card.asked && this.document.defaultView.history.length > 1)
        this.location.back()
      else
        this.location.replaceState(this.location.path(true))
    }
    const row = this.rowParts().find(part => part.bird() === card.id)
    if (card.fromReveal && this.reveal())
      this.reveal().focusCard()
    else if (row)
      row.focusOpener()
    else
      // Neither is on the page any more: midnight passed while the card was open.
      this.focusGuess(true)
  }

  /**
   * The page is taken down. With a card open, the address has gone to another page (a link in the
   * card leads to another card, which the list opens): the puzzle lets go of the window now and
   * not when its dialog has finished closing. The list's card opens in the same pass, and a window
   * that another dialog still holds is not held for it once that dialog is gone.
   */
  private leave() {
    this.gone = true
    if (!this.card)
      return
    this.card.pin.disable()
    releaseWidthBehind(this.document)
    this.document.defaultView.scrollTo(0, 0)
    this.card.page.close()
  }

  /** Reads the clock: which puzzle it is, and how long until the next. */
  private tick() {
    const now = new Date()
    const number = puzzleNumber(now)
    this.minutesLeft.set(Math.max(1, Math.ceil((nextBird(now).getTime() - now.getTime()) / 60000)))
    if (number === this.number())
      return
    // Midnight has passed with the page open: the new day's bird, and nothing left over from the old game.
    this.number.set(number)
    this.newDay.set(true)
    this.typed.set('')
    this.givingUp.set(false)
    this.freshRow.set(null)
    this.arriving.set(false)
    this.shareSays('')
    this.shareFallback.set('')
    this.say(this.w(WORDS.newDay), this.w.english(WORDS.newDay))
  }

  /** Tells a screen reader `words`; `english` is whether every sentence in them is English shown in another language. */
  private say(words: string, english: boolean) {
    this.said.set(words)
    this.saidEnglish.set(english)
  }

  /** Says under the share button what it did: one of the sentences of `WORDS`, or nothing. */
  private shareSays(words: string) {
    this.shareNote.set(words && this.w(words))
    this.shareNoteEnglish.set(!!words && this.w.english(words))
  }

  private update(change: (progress: Progress) => Progress) {
    const next = change(this.progress())
    if (next === this.progress())
      return
    this.progress.set(next)
    this.keeper.save(next, this.number())
    this.kept.set(this.keeper.kept)
  }

  /** Sends an event that a puzzle sends at most once, and remembers that it went. */
  private count(bit: number, name: string, values: Record<string, number> = {}) {
    const number = this.number()
    if (!this.analytics.counting() || number === this.uncounted || wasSent(this.progress(), number, bit))
      return
    this.analytics.sendEvent(name, { puzzle_number: number, ...values })
    this.update(progress => withSent(progress, number, bit))
  }

  /**
   * What the count without cookies has been told of the puzzle of `game`. A puzzle this page is
   * first asked about begins with what the game's record holds then: those guesses, and that
   * end, were told by the page they were made on.
   */
  private toldOf(game: Game) {
    let told = this.told.get(game.number)
    if (!told) {
      told = { guesses: game.guesses.length, over: !!game.result }
      this.told.set(game.number, told)
    }
    return told
  }

  /**
   * Tells the count without cookies of a guess that the game took, and of the end it brought if
   * the game ran out of guesses. `before` is the game as it was before the guess.
   *
   * No number of a guess is told twice for a puzzle while this page is open, and nothing once a
   * game of the puzzle has ended here. So a game played again on this page after the results
   * were cleared tells only the guesses beyond those that were told, and a game that had ended
   * tells nothing.
   */
  private countGuess(before: Game, game: Game) {
    const told = this.toldOf(before)
    if (told.over)
      return
    const made = game.guesses.length
    if (made > told.guesses) {
      told.guesses = made
      this.cookieless.guessed(made, game.result === 'won')
    }
    if (game.result) {
      told.over = true
      if (game.result === 'lost')
        this.cookieless.ended('lost')
    }
  }

  /** Tells the count without cookies that the game was given up, once for a puzzle while this page is open. */
  private countGivenUp(before: Game) {
    const told = this.toldOf(before)
    if (told.over)
      return
    told.over = true
    this.cookieless.ended('gave')
  }

  /** Whether this puzzle's game is one Analytics is told about: its first guess was counted. */
  private counted(): boolean {
    return this.analytics.counting() && this.number() !== this.uncounted && wasSent(this.progress(), this.number(), SENT.start)
  }

  onType(text: string) {
    this.typed.set(text)
    this.active.set(0)
    this.dismissed.set(false)
  }

  onFocus() {
    this.focused.set(true)
    this.dismissed.set(false)
    // On a phone the keyboard takes the lower half of the screen: the box goes to the top, so the
    // birds it lists and the newest row are above the keyboard.
    if (this.document.defaultView.matchMedia('(max-width: 699px)').matches)
      this.guessBox()?.nativeElement.scrollIntoView({ block: 'start' })
  }

  onBlur() {
    this.focused.set(false)
  }

  onKey(event: KeyboardEvent) {
    const options = this.options()
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault()
        if (!this.listOpen())
          this.dismissed.set(false)
        else if (options.length)
          this.active.set((this.active() + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length)
        break
      case 'Enter':
        // An Enter that belongs to an input method picks a candidate there.
        if (event.isComposing || event.keyCode === 229)
          return
        event.preventDefault()
        // With the list put away by Escape, Enter brings it back and guesses nothing unseen.
        if (this.dismissed())
          this.dismissed.set(false)
        else
          this.choose()
        break
      case 'Escape':
        if (this.listOpen())
          this.dismissed.set(true)
        else
          this.typed.set('')
        break
    }
  }

  /** Guesses the bird that is marked in the list. */
  choose() {
    const option = this.options()[this.active()] ?? this.options()[0]
    if (option)
      this.guess(option.bird)
    else if (this.typed().trim())
      this.say(this.w(WORDS.noSuchBird), this.w.english(WORDS.noSuchBird))
    this.focusGuess()
  }

  guess(bird: BirdCard) {
    const number = this.number()
    const before = this.game()
    this.update(progress => withGuess(progress, number, bird, before.answer))
    const game = this.game()
    if (game.guesses.length === before.guesses.length)
      return
    const made = game.guesses.length
    this.typed.set('')
    // The box itself as well. When a name and its guess arrive before the page is drawn again, what
    // is typed goes from nothing to the name and back, the page sees no change, and the name would
    // stay in the box for the next one to be typed after it.
    const box = this.input()?.nativeElement
    if (box)
      box.value = ''
    this.active.set(0)
    this.givingUp.set(false)
    this.newDay.set(false)
    this.freshRow.set(bird.id)

    this.countGuess(before, game)
    if (made === 1)
      this.count(SENT.start, 'puzzle_start')
    if (this.counted()) {
      this.analytics.sendEvent('puzzle_guess', { puzzle_number: number, guess_number: made })
      if (game.result === 'won')
        this.count(SENT.solved, 'puzzle_solved', { guesses: made })
    }

    const row = this.rows()[0]
    if (game.result) {
      this.say(`${row.spoken} ${this.ending()}`, row.english.spoken && this.endingEnglish())
      this.finish()
    } else {
      const left = game.left === 1 ? this.w(WORDS.oneGuessLeft) : this.w(WORDS.guessesLeft, { n: game.left })
      this.say(`${row.spoken} ${left}`, row.english.spoken && this.w.english(game.left === 1 ? WORDS.oneGuessLeft : WORDS.guessesLeft))
      afterNextRender(() => this.showNewestRow(), { injector: this.injector })
    }
  }

  /**
   * Brings the newest row to just under the guess box when it is not in sight. The box stays at
   * the top of the screen while the rows scroll under it, and a new row is added above the older
   * ones: for a player who had scrolled down to read those, it would arrive above the screen.
   */
  private showNewestRow() {
    const view = this.document.defaultView
    const box = this.guessBox()?.nativeElement.getBoundingClientRect()
    const labels = this.rowLabels()?.nativeElement.getBoundingClientRect()
    const row = this.rowList()?.nativeElement.firstElementChild?.getBoundingClientRect()
    if (!box || !labels || !row)
      return
    if (row.top < box.bottom)
      // Behind the box or above the screen: up, until the names of the clues are clear of the box.
      view.scrollBy({ top: labels.top - box.bottom - UNDER_BOX, behavior: 'instant' })
    else if (row.bottom > view.innerHeight && box.top > 0)
      // Below the screen: down, and no further than the box goes, which is the top.
      view.scrollBy({ top: Math.min(box.top, row.bottom - view.innerHeight), behavior: 'instant' })
  }

  showHint() {
    const number = this.number()
    this.update(progress => withHint(progress, number))
    this.say(this.hints().at(-1) ?? '', this.hintsEnglish().at(-1) ?? false)
    this.focusGuess()
  }

  giveUp() {
    const number = this.number()
    // A game that is over ends no second time.
    const before = this.game()
    const over = !!before.result
    this.givingUp.set(false)
    this.update(progress => withGiveUp(progress, number))
    if (over || this.game().result !== 'gave')
      return
    this.countGivenUp(before)
    if (this.counted())
      this.count(SENT.gaveUp, 'puzzle_gave_up')
    this.say(this.ending(), this.endingEnglish())
    this.finish()
  }

  /** The end of a game in a sentence: how it went, and which bird it was. */
  private ending(): string {
    const { result, guesses, answer } = this.game()
    const how = result === 'won' ? this.w(WORDS.solvedIn, { n: guesses.length })
      : this.w(result === 'lost' ? WORDS.outOfGuesses : WORDS.gaveUp) + '.'
    return `${how} ${this.w(WORDS.todaysBird)}: ${answer['Common name']}.`
  }

  /** Whether that sentence is English shown in another language. */
  private endingEnglish(): boolean {
    return this.w.english(endWords(this.game().result), WORDS.todaysBird)
  }

  /** The game has ended while the page was open: solved, out of guesses or given up. */
  private finish() {
    this.arriving.set(true)
    afterNextRender(() => this.reveal()?.focus(), { injector: this.injector })
  }

  /**
   * Shares the result: the device's own share sheet where the browser has one, the clipboard
   * otherwise, and where neither works the text is shown to be copied by hand.
   */
  async share() {
    const game = this.game()
    if (!game.result)
      return
    const text = shareText({ number: game.number, rows: game.rows, result: game.result, hints: game.hints }, this.w)
    const navigator = this.document.defaultView.navigator
    this.shareFallback.set('')
    let note = ''
    // How the result went out, for the count: one of three words, and nothing of the result. The
    // press itself is counted by the button, as it always was, so a share sheet that the visitor
    // closed is a press and no way.
    let way: ShareWay = 'failed'
    try {
      if (typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ text }))) {
        await navigator.share({ text })
        note = WORDS.sharedDone
        way = 'sheet'
      }
    } catch (error) {
      // The visitor closed the share sheet: nothing was shared and nothing needs saying.
      if ((error as DOMException)?.name === 'AbortError')
        return
    }
    if (!note) {
      try {
        await navigator.clipboard.writeText(text)
        note = WORDS.copied
        way = 'copied'
      } catch {
        this.cookieless.used('birdle-share', way)
        this.shareSays(WORDS.shareFailed)
        this.shareFallback.set(text)
        return
      }
    }
    this.shareSays(note)
    this.cookieless.used('birdle-share', way)
    if (this.counted())
      this.count(SENT.share, 'puzzle_share')
  }

  openHelp() {
    this.help().open()
  }

  openStats() {
    this.statsSheet().open()
  }

  /** The how-to-play sheet has closed: on with the game. */
  onHelpClosed() {
    this.focusGuess(true)
  }

  /**
   * Removes everything the browser kept for the puzzle, today's game with it. What Analytics was
   * sent for today's puzzle is forgotten too, so for as long as the page stays open it is sent
   * nothing more for it: a game played again on the same page is not counted a second time. The
   * count without cookies keeps its own "once" for the page (`told`), which is asked here for
   * what the record holds of today's game before the record goes.
   */
  clearStats() {
    this.toldOf(this.game())
    this.uncounted = this.number()
    this.keeper.clear()
    this.progress.set(emptyProgress())
    this.kept.set(this.keeper.kept)
    this.freshRow.set(null)
    this.arriving.set(false)
    this.shareSays('')
    this.shareFallback.set('')
  }

  /**
   * Puts the keyboard in the guess box. `unasked` is for the moments the visitor did not touch the
   * box themself (the page has opened, a sheet has closed): on a touch screen the focus would bring
   * up the keyboard over half the page, so there it is left alone.
   */
  private focusGuess(unasked = false) {
    if (unasked && !this.document.defaultView.matchMedia('(pointer: fine)').matches)
      return
    this.input()?.nativeElement.focus({ preventScroll: true })
  }

  /** The player asked to give up: the question that follows starts at the safe answer. */
  askGiveUp() {
    this.givingUp.set(true)
    afterNextRender(() => this.keepGuessing()?.nativeElement.focus(), { injector: this.injector })
  }

  keepOn() {
    this.givingUp.set(false)
    this.focusGuess()
  }
}
