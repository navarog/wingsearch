import { DOCUMENT, NgTemplateOutlet } from '@angular/common'
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, TemplateRef, afterNextRender, computed, effect, inject, input,
  signal, untracked, viewChild,
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { RouterLink } from '@angular/router'
import { Store } from '@ngrx/store'
import ExtraAssets from '../../assets/data/extra-assets.json'
import { AnalyticsService } from '../analytics.service'
import { AppState, BirdCard, englishOnly } from '../store/app.interfaces'
import { birdCards as englishBirds } from '../store/card-data'
import { WordsModule } from '../words.directive'
import { CLUES, GUESS_LIMIT, allMatch, valuesOf } from './daily-clues'
import { HINT_AFTER, answerOf, gameOf, guessable, wasSent, withGiveUp, withGuess, withHint, withSent } from './daily-game'
import { DailyHelpComponent } from './daily-help.component'
import { DailyLegendComponent } from './daily-legend.component'
import { birdFinder } from './daily-names'
import { PackIndex, guessPicture, revealPicture } from './daily-picture'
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
 */
@Component({
  selector: 'app-daily-page',
  imports: [NgTemplateOutlet, RouterLink, DailyRowComponent, DailyLegendComponent, DailyRevealComponent, DailyHelpComponent,
    DailyStatsComponent, WordsModule],
  templateUrl: './daily-page.component.html',
  styleUrls: ['./daily-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyPageComponent {
  /** The cookie question, while it is unanswered: the shell hands it over and the page gives it its place. */
  readonly question = input<TemplateRef<unknown> | null>(null)

  private readonly store = inject<Store<{ app: AppState }>>(Store)
  private readonly analytics = inject(AnalyticsService)
  private readonly document = inject(DOCUMENT)
  private readonly injector = inject(Injector)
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
        spoken: this.w.english(WORDS.guessNumber, ...(twin ? [WORDS.twin] : [])) && tiles.every(tile => tile.english),
      }
      return {
        id: bird.id,
        label,
        name: bird['Common name'],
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
  readonly answerPicture = computed(() => revealPicture(this.game().answer.id, this.chosen(), this.packs))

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
  /** The puzzle whose results the visitor cleared on this page: nothing more is sent for it. */
  private uncounted: number | null = null

  private readonly input = viewChild<ElementRef<HTMLInputElement>>('guessInput')
  private readonly guessBox = viewChild<ElementRef<HTMLElement>>('guessBox')
  private readonly rowLabels = viewChild<ElementRef<HTMLElement>>('rowLabels')
  private readonly rowList = viewChild<ElementRef<HTMLElement>>('rowList')
  private readonly keepGuessing = viewChild<ElementRef<HTMLElement>>('keepGuessing')
  private readonly reveal = viewChild(DailyRevealComponent)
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
    inject(DestroyRef).onDestroy(() => {
      window.clearInterval(timer)
      this.document.removeEventListener('visibilitychange', onShown)
      window.removeEventListener('storage', onStored)
    })

    // Counted once for each puzzle this browser shows, from the moment the visitor accepts.
    effect(() => {
      this.number()
      if (this.analytics.counting())
        untracked(() => this.count(SENT.view, 'puzzle_view'))
    })

    // A visitor who has not played here yet is shown how.
    const newcomer = !hasPlayed(this.progress())
    afterNextRender(() => {
      if (newcomer)
        this.help().open(true)
      else
        this.focusGuess(true)
    })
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
    this.givingUp.set(false)
    this.update(progress => withGiveUp(progress, number))
    if (this.game().result !== 'gave')
      return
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
    try {
      if (typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ text }))) {
        await navigator.share({ text })
        note = WORDS.sharedDone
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
      } catch {
        this.shareSays(WORDS.shareFailed)
        this.shareFallback.set(text)
        return
      }
    }
    this.shareSays(note)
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
   * Removes everything the browser kept for the puzzle, today's game with it. What was sent for
   * today's puzzle is forgotten too, so for as long as the page stays open nothing more is sent
   * for it: a game played again on the same page is not counted a second time.
   */
  clearStats() {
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
