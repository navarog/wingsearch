import { BlockScrollStrategy } from '@angular/cdk/overlay'
import { Location } from '@angular/common'
import { provideLocationMocks } from '@angular/common/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatDialog, MatDialogConfig } from '@angular/material/dialog'
import { provideRouter } from '@angular/router'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { Observable, Subject, of } from 'rxjs'
import { CountService } from '../count.service'
import { BirdCardDetailComponent } from '../bird-card/bird-card-detail/bird-card-detail.component'
import { BirdCardComponent } from '../bird-card/bird-card.component'
import { CardPageData, cardPageDialog } from '../bird-card/card-page-dialog'
import { IconizePipe } from '../iconize.pipe'
import { BirdCard, isBirdCard } from '../store/app.interfaces'
import { initialState } from '../store/app.reducer'
import { DEFAULT_ASSET_PACK, PLATES, SILHOUETTES, hasPlate } from '../store/asset-packs'
import { birdCards } from '../store/card-data'
import { TranslatePipe } from '../translate.pipe'
import { DRAWN_BESIDE } from '../page-swipe/page-swipe.service'
import { NOWHERE_AFTER } from '../way-back.service'
import { GUESS_LIMIT } from './daily-clues'
import { answerOf, guessable, withGiveUp, withGuess } from './daily-game'
import Hints from './daily-hints.json'
import { CARD_DIALOG, CARD_MARK, DailyPageComponent, FROM_REVEAL } from './daily-page.component'
import { Progress, STORAGE_KEY, emptyProgress, parseProgress, serializeProgress } from './daily-progress'
import { dateOf, inPool, keyOfDay, poolOf, scheduleKey } from './daily-schedule'
import { WORDS } from './daily-words'

/** A card's page as the stand-in for `MatDialog` opened it: what it was opened with, and its own two methods. */
interface OpenedPage {
  component: unknown
  config: MatDialogConfig<CardPageData>
  instance: { data: CardPageData, showCard: jasmine.Spy }
  close: jasmine.Spy
  open: boolean
  /** What the dialog hands on and does not act on, being opened with `disableClose`: its keys, and a click on its backdrop. */
  keys: Subject<KeyboardEvent>
  backdrop: Subject<MouseEvent>
}

// The page itself, drawn for real against the card data, with the clock held. The browser's
// storage is the test browser's own, and is emptied of the page's one key around each spec. The address and the history are Angular's
// stand-ins, so nothing is written to the address of the page the specs run in, and a card's page
// is opened by a stand-in for `MatDialog` that keeps what it was asked for.
describe('DailyPageComponent', () => {
  const TODAY = 8
  let fixture: ComponentFixture<DailyPageComponent>
  let page: DailyPageComponent
  let element: HTMLElement
  /** What the count without cookies was told of a game: every call, with everything it was handed. */
  let games: unknown[][]
  /** The names of the controls the count was handed: one for each press of a button of the page that is counted. */
  let controls: string[]
  /** Everything the count was handed with a control's name: the name, and after it which one where the page says so. */
  let uses: unknown[][]
  /** A guess as the count is told it, by its number and whether it solved the puzzle, and an end. */
  const tried = (number: number, solved = false) => ['guessed', number, solved]
  const solvedAt = (number: number) => tried(number, true)
  const upTo = (number: number) => Array.from({ length: number }, (_, at) => tried(at + 1))
  const OUT_OF_GUESSES = ['ended', 'lost']
  const GAVE_UP = ['ended', 'gave']
  let store: MockStore
  let location: Location
  /** Every card's page that was opened, oldest first. */
  let pages: OpenedPage[]
  /** While set, a dialog of the list's is still closing: the stand-in says "all closed" only when this does. */
  let listCardClosing: Subject<void> | null
  let entriesOfTheTab: jasmine.Spy | null
  /**
   * How many entries the tab's history has. A card that the visitor closes goes Back when there is
   * an entry to go back to, and the browser the specs run in has as many as the specs before this
   * one happened to add, so every page here is opened in a tab that says how many it has.
   */
  const tabHas = (entries: number) => (entriesOfTheTab ??= spyOnProperty(History.prototype, 'length', 'get')).and.returnValue(entries)

  const named = (name: string) => birdCards.find(card => card['Common name'] === name)
  const answer = (number = TODAY) => answerOf(birdCards, number)
  const wrong = (count: number, number = TODAY): BirdCard[] =>
    birdCards.filter(card => inPool(card) && scheduleKey(card) !== scheduleKey(answer(number))).slice(0, count)

  /**
   * Opens the page at noon of the day of puzzle No. `number` (No. 0 is the day before the first),
   * for a visitor whose "Bird display" is `display`.
   */
  function open({ number = TODAY, hour = 12, minute = 0, display = DEFAULT_ASSET_PACK,
    entry = null as Record<string, unknown> | null, countsGames = false, beside = false } = {}) {
    const [year, month, day] = dateOf(number).split('-').map(Number)
    jasmine.clock().mockDate(new Date(year, month - 1, day, hour, minute))
    pages = []
    listCardClosing = null
    // Entries before the one the page is on, as a tab has that came here from the list.
    tabHas(3)
    const dialog = {
      open: (component: unknown, config: MatDialogConfig<CardPageData>) => {
        const closed = new Subject<void>()
        const opened: OpenedPage = {
          component, config, open: true, keys: new Subject<KeyboardEvent>(), backdrop: new Subject<MouseEvent>(),
          instance: { data: config.data, showCard: jasmine.createSpy('showCard').and.callFake(card => opened.instance.data.card = card) },
          close: jasmine.createSpy('close').and.callFake(() => {
            if (!opened.open) return
            opened.open = false
            closed.next()
            closed.complete()
          }),
        }
        pages.push(opened)
        return {
          componentInstance: opened.instance, close: opened.close, afterClosed: () => closed.asObservable(),
          keydownEvents: () => opened.keys.asObservable(), backdropClick: () => opened.backdrop.asObservable(),
        }
      },
      get afterAllClosed(): Observable<void> {
        return listCardClosing ?? of(undefined)
      },
    }
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({
      imports: [DailyPageComponent],
      // The reveal draws the bird with the list's own card, which belongs to the list's module.
      declarations: [BirdCardComponent, IconizePipe, TranslatePipe],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        provideMockStore({ initialState: { app: { ...initialState, assetPack: display } } }),
        provideRouter([]),
        provideLocationMocks(),
        { provide: MatDialog, useValue: dialog },
        TranslatePipe,
        // The count without cookies: whether this build counts anything, and what the page tells it of a game.
        { provide: CountService, useValue: {
          countsVisits: countsGames, countsViews: false,
          guessed: (...told: unknown[]) => games.push(['guessed', ...told]),
          ended: (...told: unknown[]) => games.push(['ended', ...told]),
          used: (...told: unknown[]) => { controls.push(told[0] as string); uses.push(told) },
        } },
        // Drawn beside the list's page while a finger drags that page away: not the page yet.
        ...(beside ? [{ provide: DRAWN_BESIDE, useValue: true }] : []),
      ],
    })
    store = TestBed.inject(MockStore)
    spyOn(store, 'dispatch').and.callThrough()
    location = TestBed.inject(Location)
    // The history entry the page is loaded on: the puzzle's address, with what the entry's state holds.
    location.replaceState('/birdle', '', entry)
    spyOn(location, 'back').and.callThrough()
    fixture = TestBed.createComponent(DailyPageComponent)
    page = fixture.componentInstance
    element = fixture.nativeElement
    fixture.detectChanges()
    // What the first drawing set off (the how-to-play sheet for a newcomer) is drawn too.
    fixture.detectChanges()
  }

  /** Closes the how-to-play sheet a newcomer is shown, as its button does. */
  function start() {
    element.querySelector<HTMLDialogElement>('app-daily-help dialog').close()
    fixture.detectChanges()
  }

  function guess(...birds: BirdCard[]) {
    for (const bird of birds) {
      page.guess(bird)
      fixture.detectChanges()
    }
  }

  /** The hints the page shows, in their order. */
  const lines = () => [...element.querySelectorAll('.hints li')].map(line => line.textContent)

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY)
    jasmine.clock().install()
    games = []
    controls = []
    uses = []
    entriesOfTheTab = null
  })

  afterEach(() => {
    fixture?.destroy()
    jasmine.clock().uninstall()
    localStorage.removeItem(STORAGE_KEY)
  })

  it('is headed with its name, says under it what it is, and shows the number of the visitor\'s day', () => {
    open()
    expect(element.querySelector('h1').textContent).toBe('Birdle')
    expect(element.querySelector('.what').textContent).toBe('Guess today\'s bird')
    expect(element.querySelector('.number').textContent).toBe('No. 8')
    expect(element.querySelector('.board').getAttribute('aria-label')).toBe('Birdle')
    expect(element.querySelector('app-daily-help h2').textContent).toBe('How to play Birdle')
    expect(element.querySelector('.count').textContent).toBe('Guess 1 of 8')
  })

  // The band at the page's head stands above the puzzle as above the list, and its door "Cards" is
  // the way to the list. The puzzle's page has no link of its own: its head is the name with its
  // line and the two buttons that open a sheet, and the page holds the one heading of its rank.
  it('has no way to the list of its own: its head is its name with the line under it and the two buttons that open a sheet', () => {
    open()
    start()
    const head = element.querySelector('main.daily > header.head')
    expect(Array.from(head.children, part => part.className)).toEqual(['title', 'tools'])
    expect(Array.from(head.querySelector('.title').children, part => part.tagName.toLowerCase())).toEqual(['h1', 'div'])
    expect(Array.from(head.querySelectorAll('.tools > *'), part => `${part.tagName.toLowerCase()}.${part.className}`))
      .toEqual(['button.open-help', 'button.open-stats'])
    expect(element.querySelectorAll('a').length).toBe(0)
    expect(element.querySelectorAll('h1').length).toBe(1)
    expect(element.querySelectorAll('main').length).toBe(1)
    // And nothing of the page tells the count of a way back: the band's door does.
    guess(wrong(1)[0])
    expect(element.querySelectorAll('a').length).toBe(0)
    expect(controls).toEqual([])
  })

  it('explains itself to a visitor who has not played here, and not again once they have', () => {
    open()
    const sheet = element.querySelector<HTMLDialogElement>('app-daily-help dialog')
    expect(sheet.open).toBe(true)
    expect(sheet.querySelector('.done').textContent).toBe('Start guessing')
    sheet.close()
    guess(wrong(1)[0])
    fixture.destroy()
    open()
    expect(element.querySelector<HTMLDialogElement>('app-daily-help dialog').open).toBe(false)
    // The sheet a newcomer is shown, and a guess, are no press of a control that is counted.
    expect(controls).toEqual([])
    element.querySelector<HTMLElement>('.open-help').click()
    fixture.detectChanges()
    expect(element.querySelector<HTMLDialogElement>('app-daily-help dialog').open).toBe(true)
    expect(element.querySelector('app-daily-help .done').textContent).toBe('Close')
    // The button that opens the sheet hands the count its name, and nothing else.
    expect(controls).toEqual(['birdle-sheet'])
  })

  // A finger that drags the list's page away has the puzzle drawn beside the list (PageSwipe, since
  // December 2026). Until the drag is carried across, that puzzle is not the page: it opens no
  // sheet, takes no keyboard, follows no entry of the history and keeps and counts nothing. Carried
  // across, the shell draws the puzzle in the page, which is the page as its door opens it.
  describe('drawn beside the list while a finger drags the list away', () => {
    const sheet = () => element.querySelector<HTMLDialogElement>('app-daily-help dialog')
    const SEEN_ONLY = '{"v":1,"days":{},"seen":true}'

    it('is the puzzle as it stands: its head, its guess field and the game the browser keeps', () => {
      open()
      start()
      const [first, second] = wrong(2)
      guess(first, second)
      fixture.destroy()

      open({ beside: true })

      expect(element.querySelector('h1').textContent).toBe('Birdle')
      expect(element.querySelector('#daily-guess')).not.toBeNull()
      // The newest guess first, as the page shows them.
      expect(Array.from(element.querySelectorAll('app-daily-row .name'), name => name.textContent.trim()))
        .toEqual([second, first].map(bird => bird['Common name']))
    })

    it('opens no sheet for a newcomer, who is shown how to play when the puzzle is the page', () => {
      open({ beside: true })
      expect(sheet().open).withContext('beside the list').toBe(false)
      expect(localStorage.getItem(STORAGE_KEY)).withContext('nothing is kept').toBeNull()
      fixture.destroy()

      open()
      expect(sheet().open).withContext('as the page').toBe(true)
    })

    it('does not take the keyboard into its guess field, which it does when the puzzle is the page', () => {
      localStorage.setItem(STORAGE_KEY, SEEN_ONLY)
      // A device whose pointer is fine: on any other the page leaves the keyboard alone as it opens.
      const asked = window.matchMedia.bind(window)
      spyOn(window, 'matchMedia').and.callFake((query: string) =>
        query === '(pointer: fine)' ? { matches: true } as MediaQueryList : asked(query))
      open({ beside: true })
      expect(document.activeElement).withContext('beside the list').not.toBe(element.querySelector('#daily-guess'))
      fixture.destroy()

      open()
      expect(document.activeElement).withContext('as the page').toBe(element.querySelector('#daily-guess'))
    })

    it('follows no entry of the history: the entry is the list\'s, and a mark on it opens no card', () => {
      open()
      start()
      const [first] = wrong(1)
      guess(first)
      fixture.destroy()

      open({ beside: true, entry: { [CARD_MARK]: first.id } })
      expect(pages.length).withContext('as it is drawn').toBe(0)
      location.go('/birdle', '', { [CARD_MARK]: first.id })
      location.back()
      location.forward()
      fixture.detectChanges()

      expect(pages.length).withContext('at a step of the history').toBe(0)
    })

    it('tells the count nothing and writes nothing to the browser as it is drawn and taken away again', () => {
      localStorage.setItem(STORAGE_KEY, SEEN_ONLY)
      open({ beside: true, countsGames: true })
      fixture.destroy()

      expect(games).toEqual([])
      expect(uses).toEqual([])
      expect(localStorage.getItem(STORAGE_KEY)).toBe(SEEN_ONLY)
      expect(store.dispatch).not.toHaveBeenCalled()
    })
  })

  // The sheet opens by itself until it has been closed once in the browser, and from then on only
  // from its button. Until December 2026 the page asked only whether the browser kept a game, so a
  // visitor who closed the sheet and guessed nothing was shown it again at every visit.
  describe('the sheet that says how to play', () => {
    const sheet = () => element.querySelector<HTMLDialogElement>('app-daily-help dialog')
    const SEEN_ONLY = '{"v":1,"days":{},"seen":true}'

    /**
     * Closes the sheet and waits until the page has heard of it: the browser tells of a closed
     * dialog a moment after it has closed it, and the page writes what it keeps then.
     */
    async function closeSheet(by: (sheet: HTMLDialogElement) => void = sheet => sheet.querySelector<HTMLElement>('.done').click()) {
      const told = new Promise<void>(done => sheet().addEventListener('close', () => done(), { once: true }))
      by(sheet())
      await told
      fixture.detectChanges()
    }

    const WAYS: [string, (sheet: HTMLDialogElement) => void][] = [
      ['its button', sheet => sheet.querySelector<HTMLElement>('.done').click()],
      // A click whose target is the sheet itself is a click on what dims the page beside it.
      ['a click beside the sheet', sheet => sheet.click()],
      // Escape is the browser's own way out of its dialog, and no key that a spec sends is taken
      // for it: the sheet is closed as the browser closes it.
      ['Escape, which is the browser closing its dialog', sheet => sheet.close()],
    ]
    for (const [way, leave] of WAYS) {
      it(`opens by itself for a visitor until they have closed it, and not again once they have closed it by ${way}`, async () => {
        open()
        expect(sheet().open).toBe(true)
        expect(sheet().querySelector('.done').textContent).toBe('Start guessing')
        // Nothing is kept while it stands open: the mark is written when it closes.
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
        await closeSheet(leave)
        expect(sheet().open).toBe(false)
        expect(localStorage.getItem(STORAGE_KEY)).toBe(SEEN_ONLY)
        // The next visit, with no guess made, and the day after it.
        fixture.destroy()
        open()
        expect(sheet().open).toBe(false)
        fixture.destroy()
        open({ number: TODAY + 1 })
        expect(sheet().open).toBe(false)
        expect(localStorage.getItem(STORAGE_KEY)).toBe(SEEN_ONLY)
        // Its button still opens it, with "Close".
        element.querySelector<HTMLElement>('.open-help').click()
        fixture.detectChanges()
        expect(sheet().open).toBe(true)
        expect(sheet().querySelector('.done').textContent).toBe('Close')
        // The sheet that opened by itself and its closing were no press that is counted, and no
        // game: the button's press is the one name.
        expect(controls).toEqual(['birdle-sheet'])
        expect(games).toEqual([])
        // One entry of the browser's storage, and nothing in the tab's own.
        expect(Object.keys(localStorage).filter(key => /daily|birdle|seen|help/i.test(key))).toEqual([STORAGE_KEY])
        expect(Object.keys(sessionStorage).filter(key => /daily|birdle|seen|help/i.test(key))).toEqual([])
      })
    }

    it('is shown again where it was never closed: a page that is left while the sheet stands open has written nothing', () => {
      open()
      expect(sheet().open).toBe(true)
      fixture.destroy()
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
      open()
      expect(sheet().open).toBe(true)
      expect(sheet().querySelector('.done').textContent).toBe('Start guessing')
    })

    // An entry from before December 2026 holds a game and no mark.
    it('is not opened where the browser keeps a game and no mark; closed from its button it adds the mark and keeps the game', async () => {
      const game = serializeProgress(withGuess(emptyProgress(), TODAY, wrong(1)[0], answer()), TODAY)
      expect(game).toMatch(/^\{"v":1,"days":\{"8":\{"g":\[\d+\]\}\}\}$/)
      localStorage.setItem(STORAGE_KEY, game)
      open()
      expect(sheet().open).toBe(false)
      expect(element.querySelectorAll('app-daily-row').length).toBe(1)
      // Opening the page writes nothing.
      expect(localStorage.getItem(STORAGE_KEY)).toBe(game)
      element.querySelector<HTMLElement>('.open-help').click()
      fixture.detectChanges()
      expect(sheet().querySelector('.done').textContent).toBe('Close')
      await closeSheet()
      expect(localStorage.getItem(STORAGE_KEY)).toBe(game.replace(/\}$/, ',"seen":true}'))
      expect(element.querySelectorAll('app-daily-row').length).toBe(1)
      // Closed a second time, it writes nothing more.
      const write = spyOn(Storage.prototype, 'setItem').and.callThrough()
      element.querySelector<HTMLElement>('.open-help').click()
      fixture.detectChanges()
      await closeSheet()
      expect(write.calls.allArgs().filter(([key]) => key === STORAGE_KEY)).toEqual([])
    })

    it('goes with the entry at "Clear my results": no sheet in that visit, and the next visit is a first visit', async () => {
      open()
      await closeSheet()
      guess(wrong(1)[0])
      expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toEqual({ v: 1, days: { [TODAY]: { g: [jasmine.any(Number)] } }, seen: true })
      page.clearStats()
      fixture.detectChanges()
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
      expect(sheet().open).toBe(false)
      fixture.destroy()
      open()
      expect(sheet().open).toBe(true)
      expect(sheet().querySelector('.done').textContent).toBe('Start guessing')
    })

    it('closes where the browser refuses storage as it does anywhere, and is shown again by a page that is made again', async () => {
      spyOn(Storage.prototype, 'setItem').and.throwError(new DOMException('denied', 'SecurityError'))
      open()
      expect(sheet().open).toBe(true)
      await closeSheet()
      expect(sheet().open).toBe(false)
      expect(page.kept()).toBe(false)
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
      guess(wrong(1)[0])
      expect(element.querySelectorAll('app-daily-row').length).toBe(1)
      // What was seen is the page's own memory there, like the game: a page that is made again has none.
      fixture.destroy()
      open()
      expect(sheet().open).toBe(true)
    })
  })

  // Three buttons open a sheet and share one name. The service sends a name once for a page load,
  // so a button is held to the name only by a press of its own: each is pressed here by itself.
  it('hands the count the sheet\'s name from each of its three buttons: "How to play", "Results" and "Your results"', () => {
    open()
    element.querySelector<HTMLDialogElement>('app-daily-help dialog').close()
    expect(controls).toEqual([])
    const press = (button: string) => {
      controls.length = 0
      const pressed = element.querySelector<HTMLElement>(button)
      pressed.click()
      fixture.detectChanges()
      return [pressed.textContent.trim(), ...controls]
    }
    expect(press('.head .open-help')).toEqual(['How to play', 'birdle-sheet'])
    expect(press('.head .open-stats')).toEqual(['Results', 'birdle-sheet'])
    guess(answer())
    expect(press('app-daily-reveal button.results')).toEqual(['Your results', 'birdle-sheet'])
  })

  // Decision: the day's bird is nowhere but on the solved page.
  it('does not hold the day\'s bird anywhere on the page until the game is over', () => {
    open()
    const bird = answer()
    const holds = () => element.innerHTML.includes(bird['Common name']) || element.innerHTML.includes(bird['Scientific name'])
      || element.innerHTML.includes(`/${bird.id}.webp`) || element.innerHTML.includes(`card/${bird.id}`)
    expect(holds()).toBe(false)
    guess(...wrong(3))
    page.showHint()
    fixture.detectChanges()
    expect(holds()).toBe(false)
    // No card of the list's is made before the end, the day's bird's least of all.
    expect(element.querySelector('app-bird-card')).toBeNull()
    expect(localStorage.getItem(STORAGE_KEY)).not.toContain(bird['Common name'])
    guess(bird)
    expect(holds()).toBe(true)
    expect(element.querySelectorAll('app-bird-card').length).toBe(1)
    expect(element.querySelector('app-daily-reveal .name').textContent).toBe(bird['Common name'])
  })

  it('answers a guess with a row of seven tiles, the newest row first', () => {
    open()
    const [first, second] = wrong(2)
    guess(first, second)
    const rows = [...element.querySelectorAll('app-daily-row')]
    expect(rows.map(row => row.querySelector('.name').textContent)).toEqual([second['Common name'], first['Common name']])
    expect(rows[0].querySelectorAll('app-daily-tile').length).toBe(7)
    expect(rows[0].querySelector('.label').textContent).toBe('Guess 2')
    // Each tile is a picture with a sentence for a name, and the row can take the focus and says it all.
    const tile = rows[0].querySelector('app-daily-tile')
    expect(tile.getAttribute('role')).toBe('img')
    expect(tile.getAttribute('aria-label')).toMatch(/^Habitat: [a-z, ]+\. (A match|Partly: some in common|No match)\.$/)
    const row = rows[0].querySelector('.row')
    expect(row.getAttribute('tabindex')).toBe('0')
    expect(row.getAttribute('aria-label')).toContain(`Guess 2: ${second['Common name']}. Habitat: `)
    expect(element.querySelector('.said').textContent).toContain('6 guesses left.')
    expect(element.querySelector('.count').textContent).toBe('Guess 3 of 8')
  })

  /** The picture a card of the list's is painted with, as its component writes it. */
  const paintedWith = (card: Element) => card.querySelector<HTMLElement>('.content-wrapper').style.backgroundImage

  it('reveals the bird as its card, with the card\'s own flavour text and the result', () => {
    open()
    const bird = answer()
    guess(...wrong(2), bird)
    const reveal = element.querySelector('app-daily-reveal')
    expect(reveal.querySelector('.result').textContent).toBe('Solved in 3!')
    expect(reveal.querySelector('.flavour').textContent).toBe(bird['Flavor text'])
    expect(bird['Flavor text'].length).toBeGreaterThan(20)
    // The card is the list's own component, drawn for the day's bird.
    const card = reveal.querySelector('.card app-bird-card')
    expect(card.querySelector('.title').textContent.trim()).toBe(bird['Common name'])
    expect(card.querySelector('.scientific').textContent).toBe(bird['Scientific name'])
    expect(card.querySelector('.wingspan-value').textContent).toBe(`${bird.Wingspan}cm`)
    expect(card.querySelectorAll('.egg').length).toBe(bird['Egg limit'])
    // The day's bird has a historical plate, which a visitor who chose nothing is shown.
    expect(hasPlate(bird.id)).toBe(true)
    expect(paintedWith(card)).toBe(`url("assets/cards/birds-plates/${bird.id}.webp")`)
    // The card is the one way to the bird's page: the reveal has no link, and so nothing with an address in it.
    expect(reveal.querySelector('a')).toBeNull()
    expect(reveal.querySelectorAll('button, [role=button]').length).toBe(3)
    expect(element.querySelector('#daily-guess')).toBeNull()
    expect(element.querySelector('.said').textContent).toContain(`Solved in 3! Today's bird: ${bird['Common name']}.`)
  })

  // The plates are the display a visitor starts with, and the reveal's card shows what a card of the list shows.
  it('reveals the bird as its plate to a visitor who chose nothing, and as a silhouette to one who chose the silhouettes', () => {
    const bird = answer()
    const [withPlate, withoutPlate] = [true, false].map(has => wrong(400).find(card => hasPlate(card.id) === has))
    const drawn = () => [
      paintedWith(element.querySelector('app-daily-reveal .card app-bird-card')).replace(/^url\("(.*)"\)$/, '$1'),
      ...[...element.querySelectorAll('app-daily-row img.thumb')].map(picture => picture.getAttribute('src')),
    ]

    expect(DEFAULT_ASSET_PACK).toBe(PLATES)
    open()
    guess(withPlate, withoutPlate, bird)
    // The reveal, then the rows, newest first: a plate for each bird that has one.
    expect(drawn()).toEqual([
      `assets/cards/birds-plates/${bird.id}.webp`,
      `assets/cards/birds-plates/${bird.id}.webp`,
      `assets/cards/birds/${withoutPlate.id}.webp`,
      `assets/cards/birds-plates/${withPlate.id}.webp`,
    ])

    localStorage.removeItem(STORAGE_KEY)
    open({ display: SILHOUETTES })
    guess(withPlate, withoutPlate, bird)
    expect(drawn()).toEqual([bird.id, bird.id, withoutPlate.id, withPlate.id].map(id => `assets/cards/birds/${id}.webp`))
  })

  // Without a connection the service worker has only the birds this browser has been shown. The
  // reveal's card paints its bird as a background, as a card of the list does, so a picture that
  // does not arrive leaves nothing broken there by itself.
  it('draws nothing in the place of a picture that does not arrive beside a guess', () => {
    open()
    guess(wrong(1)[0], answer())
    const picture = element.querySelector<HTMLImageElement>('app-daily-row img.thumb')
    expect(getComputedStyle(picture).visibility).toBe('visible')
    picture.dispatchEvent(new Event('error'))
    fixture.detectChanges()
    expect(getComputedStyle(picture).visibility).withContext('lost').toBe('hidden')
    // Its room is kept, so nothing on the page moves.
    expect(getComputedStyle(picture).display).not.toBe('none')
    picture.dispatchEvent(new Event('load'))
    fixture.detectChanges()
    expect(getComputedStyle(picture).visibility).withContext('arrived after all').toBe('visible')
    expect(element.querySelector('app-daily-reveal img.thumb, app-daily-reveal .card > img')).toBeNull()
  })

  it('shows a lost game and a given-up game the same reveal, with the bird\'s own values', () => {
    open()
    guess(...wrong(8))
    expect(element.querySelector('app-daily-reveal .result').textContent).toBe('Out of guesses')
    expect(element.querySelector('app-daily-reveal .name').textContent).toBe(answer()['Common name'])
    expect(element.querySelectorAll('app-daily-reveal .values app-daily-tile').length).toBe(7)
    fixture.destroy()
    localStorage.removeItem(STORAGE_KEY)

    open()
    expect(element.querySelector('.give-up')).withContext('nothing to give up before the first guess').toBeNull()
    guess(wrong(1)[0])
    element.querySelector<HTMLElement>('.give-up').click()
    fixture.detectChanges()
    expect(element.querySelector('app-daily-reveal')).toBeNull()
    element.querySelector<HTMLElement>('.give-yes').click()
    fixture.detectChanges()
    expect(element.querySelector('app-daily-reveal .result').textContent).toBe('Not this time')
  })

  it('offers the sentence about the bird and its set from the third guess and the letter from the fifth, and shows none unasked', () => {
    open()
    const bird = answer()
    guess(...wrong(2))
    expect(element.querySelector('.hint')).toBeNull()
    expect(element.querySelector('.hint-later').textContent).toBe('You can ask for a hint after 3 guesses.')
    guess(wrong(3)[2])
    expect(element.querySelector('.hints')).toBeNull()
    // The sentence is not in the page until it is asked for.
    expect(element.innerHTML).not.toContain(Hints.hints[bird['Scientific name']])
    element.querySelector<HTMLElement>('.hint').click()
    fixture.detectChanges()
    // First the sentence, as the hints' file has it for the bird, and the button is still there for the set.
    expect(Hints.hints[bird['Scientific name']].length).toBeGreaterThan(20)
    expect(lines()).toEqual([Hints.hints[bird['Scientific name']]])
    expect(element.querySelector('.hint')).not.toBeNull()
    expect(element.querySelector('.hint-later')).toBeNull()
    element.querySelector<HTMLElement>('.hint').click()
    fixture.detectChanges()
    expect(lines()[1]).toMatch(/^Today's bird is from: (Base game|European expansion|Oceania expansion|Asia|Americas expansion)$/)
    expect(element.querySelector('.hint')).toBeNull()
    expect(element.querySelector('.hint-later').textContent).toBe('You can ask for a hint after 5 guesses.')
    guess(...wrong(5).slice(3))
    element.querySelector<HTMLElement>('.hint').click()
    fixture.detectChanges()
    expect(lines().length).toBe(3)
    expect(lines()[2]).toBe(`Its name begins with “${bird['Common name'][0]}”.`)
    expect(element.querySelector('.hint')).toBeNull()
    expect(element.querySelector('.hint-later')).toBeNull()
    expect(page.game().hints).toBe(3)
    // What the browser keeps of them is how many, never which or what they say.
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).days[TODAY].h).toBe(3)
    expect(localStorage.getItem(STORAGE_KEY)).not.toMatch(/[a-z]{5,}/i)
    // The button hands the count its name at each press (once for a page load is the service's to keep); a guess hands it none.
    expect(controls).toEqual(['birdle-hint', 'birdle-hint', 'birdle-hint'])
  })

  it('offers a bird without a sentence a hint from the third guess and a second from the fifth, and no third', () => {
    // The first day whose bird has no sentence in the hints' file.
    const number = [1, 2, 3, 4, 5, 6, 7].find(day => !(answer(day)['Scientific name'] in Hints.hints))
    const bird = answer(number)
    open({ number })
    guess(...wrong(3, number))
    element.querySelector<HTMLElement>('.hint').click()
    fixture.detectChanges()
    expect(element.querySelector('.hints').textContent).toMatch(/^Today's bird is from: (Base game|European expansion|Oceania expansion|Asia|Americas expansion)$/)
    expect(element.querySelector('.hint')).toBeNull()
    expect(element.querySelector('.hint-later').textContent).toBe('You can ask for a hint after 5 guesses.')
    guess(...wrong(5, number).slice(3))
    element.querySelector<HTMLElement>('.hint').click()
    fixture.detectChanges()
    expect(element.querySelectorAll('.hints li')[1].textContent).toBe(`Its name begins with “${bird['Common name'][0]}”.`)
    expect(element.querySelector('.hint')).toBeNull()
    expect(element.querySelector('.hint-later')).toBeNull()
    expect(page.game().hints).toBe(2)
    expect(controls).toEqual(['birdle-hint', 'birdle-hint'])
  })

  // A game that was under way when the sentence became the first hint: the browser kept how many
  // hints were shown, not which, so one hint shown before is the sentence now and the set is one
  // press away, and two shown before are the sentence and the set, with the letter one press away.
  it('shows a game that was kept with one hint or two the first of the three, and offers the next', () => {
    const kept = (h: number, guesses: number) => {
      let progress = emptyProgress()
      for (const bird of wrong(guesses)) progress = withGuess(progress, TODAY, bird, answer())
      const stored = JSON.parse(serializeProgress(progress, TODAY))
      stored.days[TODAY].h = h
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
    }
    kept(1, 3)
    open()
    expect(lines()).toEqual([Hints.hints[answer()['Scientific name']]])
    expect(element.querySelector('.hint')).not.toBeNull()
    fixture.destroy()
    kept(2, 5)
    open()
    expect(lines().length).toBe(2)
    expect(lines()[1]).toMatch(/^Today's bird is from: /)
    expect(element.querySelector('.hint')).not.toBeNull()
    element.querySelector<HTMLElement>('.hint').click()
    fixture.detectChanges()
    expect(lines()[2]).toBe(`Its name begins with “${answer()['Common name'][0]}”.`)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).v).toBe(1)
  })

  // Two birds of the pool share all seven clues. On the day of one of them the other gets a row
  // of seven matches, and the page says that it is not the bird.
  it('says so when a guess matches on every clue and is not the day\'s bird', () => {
    const pool = poolOf(birdCards)
    const chickadee = scheduleKey(named('Mountain Chickadee'))
    let number = 1
    while (keyOfDay(pool, number) !== chickadee) number++
    open({ number })
    guess(named('Red-Breasted Nuthatch'))
    expect(page.game().result).toBeUndefined()
    const row = element.querySelector('app-daily-row')
    expect([...row.querySelectorAll('app-daily-tile')].every(tile => tile.classList.contains('hit'))).toBe(true)
    expect(row.querySelector('.note').textContent).toBe('Same clues, another bird')
    expect(element.querySelector('.said').textContent).toContain('Same clues, another bird.')
    guess(named('Mountain Chickadee'))
    expect(page.game().result).toBe('won')
  })

  describe('a bird\'s card over the puzzle', () => {
    const rowOf = (bird: BirdCard) => [...element.querySelectorAll('app-daily-row')]
      .find(row => row.querySelector('.name').textContent === bird['Common name'])
    const buttonOf = (bird: BirdCard) => rowOf(bird).querySelector<HTMLButtonElement>('button.open')
    const revealCard = () => element.querySelector<HTMLElement>('app-daily-reveal .card')
    const mark = () => location.getState() as Record<string, unknown> | null
    /** Presses a key on the reveal's card, as a keyboard does. */
    const key = (name: string, repeat = false) => {
      const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, repeat })
      revealCard().dispatchEvent(event)
      fixture.detectChanges()
      return event
    }
    it('gives a guess\'s row one button, the bird\'s picture, named after the bird, with the name as its label', () => {
      open()
      const [first, second] = wrong(2)
      guess(first, second)
      for (const bird of [first, second]) {
        const row = rowOf(bird)
        const buttons = row.querySelectorAll('button, a, [role=button]')
        expect(buttons.length).withContext('one control in a row').toBe(1)
        const button = buttons[0] as HTMLButtonElement
        expect(button.tagName).toBe('BUTTON')
        expect(button.type).toBe('button')
        expect(button.getAttribute('aria-label')).toBe(`Open the card of ${bird['Common name']}`)
        // The picture is in the button and says nothing of its own: the button is named already.
        expect(button.querySelector('img.thumb').getAttribute('alt')).toBe('')
        // The name is the button's label, so a press on it presses the button.
        const name = row.querySelector<HTMLLabelElement>('label.name')
        expect(name.textContent).toBe(bird['Common name'])
        expect(name.control).toBe(button)
        // The clues are no part of it.
        expect(button.querySelector('app-daily-tile')).toBeNull()
        expect(name.querySelector('app-daily-tile')).toBeNull()
        expect(row.querySelectorAll('.tiles app-daily-tile').length).toBe(7)
      }
      expect(buttonOf(first).id).not.toBe(buttonOf(second).id)
    })

    it('opens the page the list opens for a card, on a history entry of its own, and leaves the address alone', () => {
      open()
      const [first, second] = wrong(2)
      guess(first, second)
      const address = location.path()
      buttonOf(first).click()
      fixture.detectChanges()
      expect(pages.length).toBe(1)
      const { component, config } = pages[0]
      expect(component).toBe(BirdCardDetailComponent)
      // What the list opens a card's page with, under an id of its own.
      const { data, ...asTheList } = cardPageDialog(CARD_DIALOG, { card: first })
      expect(config).toEqual(jasmine.objectContaining(asTheList))
      expect(data.card).toBe(first)
      expect(config.data.card).toBe(first)
      // And with a way out of its own, the step back: the dialog closes nothing by itself.
      expect(config.data.leave).toEqual(jasmine.any(Function))
      expect(config.disableClose).toBe(true)
      expect(config.scrollStrategy instanceof BlockScrollStrategy).toBe(true)
      // The address is the puzzle's still; the entry is told by its mark.
      expect(location.path()).toBe(address)
      expect(mark()).toEqual({ [CARD_MARK]: first.id })
      // One entry was added: one step Back is the puzzle without a card.
      location.back()
      expect(mark()).toBeNull()
      expect(location.path()).toBe(address)
      expect(pages[0].open).toBe(false)
    })

    it('opens the card by a press on the bird\'s name too', () => {
      open()
      const [first, second] = wrong(2)
      guess(first, second)
      rowOf(second).querySelector<HTMLElement>('label.name').click()
      fixture.detectChanges()
      expect(pages.map(({ config }) => config.data.card)).toEqual([second])
      // A second press while the card is open opens no second card and adds no entry.
      page.showCard(first.id)
      expect(pages.length).toBe(1)
      expect(mark()).toEqual({ [CARD_MARK]: second.id })
    })

    // The cross in the card's bar and a click beside the sheet are the way out the page was handed,
    // and Escape and a click on the backdrop are handed on by the dialog, which does not close
    // itself. Each is the step Back is, and the card closes when the browser has made it.
    const WISHES: [string, (opened: OpenedPage) => void][] = [
      ['the cross of its bar', opened => opened.config.data.leave(new MouseEvent('click', { detail: 1 }))],
      ['Enter on the cross', opened => opened.config.data.leave(new MouseEvent('click', { detail: 0 }))],
      ['Escape', opened => opened.keys.next(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))],
      ['a click on the backdrop', opened => opened.backdrop.next(new MouseEvent('click', { detail: 1, cancelable: true }))],
    ]
    for (const [wish, make] of WISHES) {
      it(`goes Back once when the visitor leaves the card by ${wish}, and puts the keyboard on the row's button`, () => {
        open()
        start()
        const [first, second] = wrong(2)
        guess(first, second)
        buttonOf(first).click()
        fixture.detectChanges()
        make(pages[0])
        // The step, and nothing else: the card was closed by the entry the step ended at.
        expect(location.back).toHaveBeenCalledTimes(1)
        expect(pages[0].close).toHaveBeenCalledTimes(1)
        fixture.detectChanges()
        expect(mark()).toBeNull()
        expect(document.activeElement).toBe(buttonOf(first))
        expect(page.game().guesses).toEqual([first, second])
        // The same wish again, on a card that has closed, goes no step further.
        make(pages[0])
        jasmine.clock().tick(NOWHERE_AFTER)
        fixture.detectChanges()
        expect(pages[0].close).toHaveBeenCalledTimes(1)
        expect(location.back).toHaveBeenCalledTimes(1)
      })
    }

    it('takes one wish for one step: not the second press of a double press, not a held key, not a wish made again before the step', () => {
      open()
      start()
      const [first, second] = wrong(2)
      guess(first, second)
      buttonOf(first).click()
      fixture.detectChanges()
      // No wishes of their own.
      pages[0].config.data.leave(new MouseEvent('click', { detail: 2 }))
      pages[0].keys.next(new KeyboardEvent('keydown', { key: 'Escape', repeat: true }))
      // Not Escape, and Escape with a key held that makes it something else.
      pages[0].keys.next(new KeyboardEvent('keydown', { key: 'Enter' }))
      pages[0].keys.next(new KeyboardEvent('keydown', { key: 'Escape', altKey: true }))
      expect(location.back).not.toHaveBeenCalled()
      expect(pages[0].open).toBe(true)
      // A browser that is slow to make the step: three wishes before it has.
      const back = (location.back as jasmine.Spy).and.stub()
      pages[0].config.data.leave(new MouseEvent('click', { detail: 1 }))
      pages[0].keys.next(new KeyboardEvent('keydown', { key: 'Escape' }))
      pages[0].config.data.leave(new MouseEvent('click', { detail: 1 }))
      expect(back).toHaveBeenCalledTimes(1)
      expect(pages[0].open).toBe(true)
      // The step is made: the card closes, and the puzzle is where one step leads.
      back.and.callThrough()
      location.back()
      fixture.detectChanges()
      expect(pages[0].open).toBe(false)
      expect(mark()).toBeNull()
      expect(location.path()).toBe('/birdle')
      jasmine.clock().tick(NOWHERE_AFTER)
      expect(back).toHaveBeenCalledTimes(2)   // the wish's, and the test's own
    })

    it('closes the card where it stands when the step back is not heard of, and takes the mark off its entry', () => {
      open()
      start()
      const [first] = wrong(1)
      guess(first)
      buttonOf(first).click()
      fixture.detectChanges()
      // A browser that has nothing behind the entry after all goes nowhere and says nothing.
      const back = (location.back as jasmine.Spy).and.stub()
      pages[0].config.data.leave(new MouseEvent('click', { detail: 1 }))
      expect(back).toHaveBeenCalledTimes(1)
      jasmine.clock().tick(NOWHERE_AFTER - 1)
      expect(pages[0].open).toBe(true)
      jasmine.clock().tick(1)
      fixture.detectChanges()
      expect(pages[0].open).toBe(false)
      expect(back).toHaveBeenCalledTimes(1)
      expect(mark()).toBeNull()
      expect(document.activeElement).toBe(buttonOf(first))
    })

    it('closes the card on Back without going back again, and opens it again on Forward', () => {
      open()
      start()
      const [first, second] = wrong(2)
      guess(first, second)
      buttonOf(second).click()
      fixture.detectChanges()
      location.back()
      fixture.detectChanges()
      expect(pages[0].close).toHaveBeenCalledTimes(1)
      // The one call is the test's own: the page did not go back a second time.
      expect(location.back).toHaveBeenCalledTimes(1)
      expect(document.activeElement).toBe(buttonOf(second))
      location.forward()
      fixture.detectChanges()
      expect(pages.length).toBe(2)
      expect(pages[1].config.data.card).toBe(second)
      expect(pages[1].open).toBe(true)
      expect(mark()).toEqual({ [CARD_MARK]: second.id })
    })

    it('shows the card again on a page that is loaded on the card\'s entry, with the game as it was', () => {
      open()
      const [first, second] = wrong(2)
      guess(first, second)
      fixture.destroy()
      open({ entry: { [CARD_MARK]: first.id, navigationId: 1 } })
      expect(pages.map(({ config }) => config.data.card)).toEqual([first])
      expect(page.game().guesses).toEqual([first, second])
      expect(element.querySelectorAll('app-daily-row').length).toBe(2)
      // The keyboard is the card's: the guess box did not take it.
      expect(document.activeElement).not.toBe(element.querySelector('#daily-guess'))
      // A tab whose history begins on this entry has nowhere to go back to: the card closes where
      // it stands and the mark is taken off.
      tabHas(1)
      pages[0].config.data.leave(new MouseEvent('click', { detail: 1 }))
      fixture.detectChanges()
      expect(pages[0].open).toBe(false)
      expect(location.back).not.toHaveBeenCalled()
      expect(mark()).toBeNull()
      expect(document.activeElement).toBe(buttonOf(first))
    })

    it('opens nothing for a mark that names no bird of today\'s rows', () => {
      const stranger = wrong(5)[4]
      open({ entry: { [CARD_MARK]: stranger.id } })
      guess(...wrong(2))
      expect(pages.length).toBe(0)
      page.showCard(stranger.id)
      expect(pages.length).toBe(0)
      for (const entry of [{ [CARD_MARK]: 'x' }, { [CARD_MARK]: 1.5 }, { [CARD_MARK]: null }, {}]) {
        fixture.destroy()
        open({ entry })
        expect(pages.length).withContext(JSON.stringify(entry)).toBe(0)
      }
    })

    // Until the game is over the day's bird is a bird like any that was not guessed.
    it('does not open the day\'s bird\'s card before the game is over, whatever asks for it', () => {
      const bird = answer()
      open({ entry: { [CARD_MARK]: bird.id, [FROM_REVEAL]: true } })
      guess(...wrong(2))
      expect(pages.length).toBe(0)
      const before = mark()
      page.showCard(bird.id)
      page.showCard(bird.id, true)
      expect(pages.length).toBe(0)
      expect(mark()).toEqual(before)
      location.go('/birdle', '', { [CARD_MARK]: bird.id })
      location.back()
      location.forward()
      expect(pages.length).toBe(0)
    })

    it('makes the reveal\'s card one button, named as a row\'s, that opens the bird\'s page by a click, Enter and Space', () => {
      open()
      start()
      const bird = answer()
      const other = wrong(1)[0]
      guess(other, bird)
      const card = revealCard()
      expect(card.getAttribute('role')).toBe('button')
      expect(card.getAttribute('tabindex')).toBe('0')
      expect(card.getAttribute('aria-label')).toBe(`Open the card of ${bird['Common name']}`)
      expect(card.getAttribute('aria-label')).toBe(buttonOf(bird).getAttribute('aria-label'))
      // Nothing inside the card is a control of its own.
      expect(card.querySelector('a, button, [tabindex]')).toBeNull()

      card.click()
      fixture.detectChanges()
      expect(pages.length).toBe(1)
      expect(pages[0].config.data.card).toBe(bird)
      expect(pages[0].config.data.leave).toEqual(jasmine.any(Function))
      expect(mark()).toEqual({ [CARD_MARK]: bird.id, [FROM_REVEAL]: true })
      pages[0].close()
      fixture.detectChanges()
      expect(mark()).toBeNull()
      // The keyboard is back on the card, not on the button of the bird's row.
      expect(document.activeElement).toBe(card)

      for (const name of ['Enter', ' ']) {
        const event = key(name)
        // Space would scroll the puzzle behind the page it opens.
        expect(event.defaultPrevented).withContext(name).toBe(true)
        expect(pages.at(-1).open).withContext(name).toBe(true)
        expect(pages.at(-1).config.data.card).toBe(bird)
        pages.at(-1).close()
        fixture.detectChanges()
        expect(document.activeElement).withContext(name).toBe(card)
      }
      expect(pages.length).toBe(3)
      // A key that is held down presses once.
      key('Enter', true)
      expect(pages.length).toBe(3)
      // The bird's own row opens the same card, and gets the keyboard back itself.
      buttonOf(bird).click()
      fixture.detectChanges()
      expect(pages.at(-1).config.data.card).toBe(bird)
      expect(mark()).toEqual({ [CARD_MARK]: bird.id })
      pages.at(-1).close()
      fixture.detectChanges()
      expect(document.activeElement).toBe(buttonOf(bird))
      expect(page.game().result).toBe('won')
    })

    // A link in the card leads to another card, which the list opens; Back from there comes here
    // while the list's dialog is still closing.
    it('waits for a card of the list\'s that is still closing', () => {
      open()
      const [first] = wrong(1)
      guess(first)
      listCardClosing = new Subject<void>()
      buttonOf(first).click()
      fixture.detectChanges()
      expect(pages.length).toBe(0)
      listCardClosing.next()
      expect(pages.map(({ config }) => config.data.card)).toEqual([first])
    })

    it('opens nothing if the card\'s entry is left while it waits', () => {
      open()
      const [first] = wrong(1)
      guess(first)
      listCardClosing = new Subject<void>()
      buttonOf(first).click()
      expect(mark()).toEqual({ [CARD_MARK]: first.id })
      location.back()
      expect(mark()).toBeNull()
      listCardClosing.next()
      fixture.detectChanges()
      expect(pages.length).toBe(0)
    })

    it('hands the open card over again in the language that arrives', () => {
      open()
      const [first] = wrong(1)
      guess(first)
      buttonOf(first).click()
      fixture.detectChanges()
      expect(pages[0].instance.showCard).not.toHaveBeenCalled()
      const translated = initialState.birdCards.map(card => ({ ...card, 'Common name': `${card['Common name']} (pl)` }))
      store.setState({ app: { ...initialState, birdCards: translated } })
      fixture.detectChanges()
      expect(pages[0].instance.showCard).toHaveBeenCalledOnceWith(translated.find(card => card.id === first.id))
      // The same cards again are no news.
      fixture.detectChanges()
      expect(pages[0].instance.showCard).toHaveBeenCalledTimes(1)
    })

    // A link in the card leads to another card: the address is the list's then, and the puzzle is taken down.
    it('lets go of the window at once when it is taken down with a card open, and does not go back', () => {
      open()
      const [first] = wrong(1)
      guess(first)
      buttonOf(first).click()
      fixture.detectChanges()
      expect(document.body.style.width).not.toBe('')
      const strategy = pages[0].config.scrollStrategy
      spyOn(strategy, 'disable').and.callThrough()
      fixture.destroy()
      expect(pages[0].close).toHaveBeenCalledTimes(1)
      expect(strategy.disable).toHaveBeenCalledTimes(1)
      expect(document.body.style.width).toBe('')
      expect(location.back).not.toHaveBeenCalled()
      // The entry keeps its mark: Back from the other card returns to this one.
      expect(mark()).toEqual({ [CARD_MARK]: first.id })
    })

    it('changes nothing in the store for a card that is opened or closed', () => {
      open()
      const [first] = wrong(1)
      guess(first, answer())
      buttonOf(first).click()
      pages.at(-1).close()
      revealCard().click()
      location.back()
      location.forward()
      pages.at(-1).close()
      fixture.detectChanges()
      expect(pages.length).toBe(3)
      expect(store.dispatch).not.toHaveBeenCalled()
    })
  })

  describe('the guess box', () => {
    function type(value: string) {
      const input = element.querySelector<HTMLInputElement>('#daily-guess')
      input.focus()
      input.value = value
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      return input
    }
    const press = (input: HTMLInputElement, key: string) => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
      fixture.detectChanges()
    }
    const options = () => [...element.querySelectorAll('#daily-options li')].map(option => option.textContent.trim())

    it('lists birds for what is typed, and Enter guesses the marked one', () => {
      open()
      start()
      const input = type('osprey')
      expect(input.getAttribute('aria-expanded')).toBe('true')
      expect(options()[0]).toBe('Osprey')
      expect(input.getAttribute('aria-activedescendant')).toBe('daily-option-0')
      press(input, 'Enter')
      expect(page.game().guesses.map(bird => bird['Common name'])).toEqual(['Osprey'])
      expect(input.value).toBe('')
      expect(document.activeElement).toBe(input)
    })

    it('moves through the list with the arrow keys, and Escape closes it', () => {
      open()
      start()
      const input = type('barn')
      const listed = options()
      expect(listed.length).toBeGreaterThan(1)
      press(input, 'ArrowDown')
      expect(input.getAttribute('aria-activedescendant')).toBe('daily-option-1')
      expect(element.querySelector('#daily-option-1').getAttribute('aria-selected')).toBe('true')
      press(input, 'ArrowUp')
      press(input, 'ArrowUp')
      expect(input.getAttribute('aria-activedescendant')).toBe(`daily-option-${listed.length - 1}`)
      press(input, 'Escape')
      expect(input.getAttribute('aria-expanded')).toBe('false')
      expect(element.querySelector<HTMLElement>('#daily-options').hidden).toBe(true)
      // Enter does not guess a bird of a list that is put away: it brings the list back.
      press(input, 'Enter')
      expect(page.game().guesses).toEqual([])
      expect(input.getAttribute('aria-expanded')).toBe('true')
      press(input, 'Enter')
      expect(page.game().guesses.map(bird => bird['Common name'])).toEqual([listed[listed.length - 1]])
    })

    it('says when no bird goes by what is typed, and guesses nothing', () => {
      open()
      start()
      const input = type('zzzzqqq')
      expect(options()).toEqual(['No bird by that name'])
      expect(element.querySelector<HTMLButtonElement>('.go').disabled).toBe(true)
      press(input, 'Enter')
      expect(page.game().guesses).toEqual([])
    })

    it('does not offer a bird that was guessed already', () => {
      open()
      start()
      expect(type('osprey') && options()).toContain('Osprey')
      guess(named('Osprey'))
      type('osprey')
      expect(options()).not.toContain('Osprey')
    })

    // A whole name and Enter before the page is drawn again, as an input method may hand them
    // over: what is typed goes from nothing to the name and back, so the page sees no change.
    it('is emptied by a guess even when the name and Enter arrive together', () => {
      open()
      start()
      const input = element.querySelector<HTMLInputElement>('#daily-guess')
      input.focus()
      input.value = 'Osprey'
      input.dispatchEvent(new Event('input'))
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      fixture.detectChanges()
      expect(page.game().guesses.map(bird => bird['Common name'])).toEqual(['Osprey'])
      expect(input.value).toBe('')
    })

    // Decision: promo-pack birds can be guessed, and none is ever the day's bird.
    it('lists a promo-pack bird and takes it as a guess', () => {
      open()
      start()
      const promo = birdCards.filter(card => isBirdCard(card) && /^promo/.test(String(card.Set)))
      expect(promo.length).toBe(150)
      expect(promo.some(inPool)).toBe(false)
      expect(promo.filter(card => !guessable(birdCards).includes(card))).toEqual([])
      const bird = promo[0]
      type(bird['Common name'])
      const listed = [...element.querySelectorAll<HTMLElement>('#daily-options li')]
        .find(option => option.querySelector('.option-name')?.textContent === bird['Common name'])
      expect(listed).withContext(bird['Common name']).toBeTruthy()
      listed.click()
      fixture.detectChanges()
      expect(page.game().guesses).toEqual([bird])
      expect(element.querySelectorAll('app-daily-row').length).toBe(1)
      expect(page.game().result).toBeUndefined()
    })

    // Decision: what is typed here is not the site's search. It goes to no store action and
    // never into the address.
    it('is not the site\'s search: nothing typed reaches the store or the address', () => {
      open()
      start()
      const location = TestBed.inject(Location)
      const before = [location.path(), window.location.href]
      const input = type('osprey')
      press(input, 'Enter')
      type('mallard')
      expect(store.dispatch).not.toHaveBeenCalled()
      expect([location.path(), window.location.href]).toEqual(before)
      expect(input.getAttribute('name')).toBeNull()
      expect(input.closest('form')).toBeNull()
    })
  })

  // The count without cookies (CountService) is told of a game, for every visitor: of a guess its number and whether it solved the puzzle, and of a game that ends
  // unsolved how it ended. Nothing else: no bird and no puzzle's number. The page keeps "once"
  // from the game's own record and from what it has told while it is open; nothing is stored for it.
  // What the service sends for each of these calls, and where, is count.service.spec.ts.
  describe('what the count without cookies is told', () => {
    /** Another tab of the same browser plays: the record changes, and this page hears of it. */
    function otherTab(change: (progress: Progress) => Progress) {
      localStorage.setItem(STORAGE_KEY, serializeProgress(change(parseProgress(localStorage.getItem(STORAGE_KEY))), TODAY))
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }))
      fixture.detectChanges()
    }
    /** The page is closed and loaded again, with what the browser kept. */
    function reload(how: Parameters<typeof open>[0] = {}) {
      fixture.destroy()
      open(how)
    }

    describe('of a game', () => {
      it('a game won in three: each guess by its number, the last as the one that solved it, and no other end', () => {
        open()
        expect(games).toEqual([])
        guess(wrong(1)[0])
        expect(games).toEqual([tried(1)])
        guess(wrong(2)[1])
        expect(games).toEqual([tried(1), tried(2)])
        guess(answer())
        expect(games).toEqual([tried(1), tried(2), solvedAt(3)])
      })

      it('a game won at the first guess: that guess, solved', () => {
        open()
        guess(answer())
        expect(games).toEqual([solvedAt(1)])
      })

      it('a game lost at the limit: every guess as one that did not solve it, and after the last that the game ran out', () => {
        open()
        guess(...wrong(GUESS_LIMIT - 1))
        expect(games).toEqual(upTo(GUESS_LIMIT - 1))
        guess(wrong(GUESS_LIMIT)[GUESS_LIMIT - 1])
        expect(page.game().result).toBe('lost')
        expect(games).toEqual([...upTo(GUESS_LIMIT), OUT_OF_GUESSES])
      })

      it('a game won at the last guess: that guess, solved, and no end', () => {
        open()
        guess(...wrong(GUESS_LIMIT - 1), answer())
        expect(page.game().result).toBe('won')
        expect(games).toEqual([...upTo(GUESS_LIMIT - 1), solvedAt(GUESS_LIMIT)])
      })

      it('a game given up after two guesses: the two, and that it was given up, once', () => {
        open()
        guess(...wrong(2))
        page.giveUp()
        expect(page.game().result).toBe('gave')
        expect(games).toEqual([tried(1), tried(2), GAVE_UP])
        // Asked again, a game that is over ends no second time, and takes no guess.
        page.giveUp()
        guess(answer())
        expect(games).toEqual([tried(1), tried(2), GAVE_UP])
      })

      // The page draws "Give up" only once a guess was made, so no visitor ends a game before
      // its first guess. The page's method, called all the same, tells the end alone.
      it('a game given up before its first guess, for which the page has no button: that it was given up, and nothing else', () => {
        open()
        page.giveUp()
        expect(page.game().result).toBe('gave')
        expect(games).toEqual([GAVE_UP])
      })

      it('nothing for a guess the game refuses: a bird guessed before, a guess after the end, a guess beyond the limit', () => {
        open()
        const [first, second] = wrong(2)
        guess(first, first, second, first, second)
        expect(games).toEqual([tried(1), tried(2)])
        guess(answer())
        guess(...wrong(4))
        expect(games).toEqual([tried(1), tried(2), solvedAt(3)])
        fixture.destroy()
        localStorage.removeItem(STORAGE_KEY)
        games = []

        open()
        guess(...wrong(GUESS_LIMIT + 3), answer())
        expect(page.game().guesses.length).toBe(GUESS_LIMIT)
        expect(games).toEqual([...upTo(GUESS_LIMIT), OUT_OF_GUESSES])
      })

      it('nothing when the page is loaded again in the middle of a game or on a finished one, then the next guess by its number', () => {
        open()
        guess(wrong(1)[0])
        fixture.destroy()
        open()
        expect(element.querySelectorAll('app-daily-row').length).toBe(1)
        expect(games).toEqual([tried(1)])
        guess(wrong(2)[1])
        expect(games).toEqual([tried(1), tried(2)])
        guess(answer())
        fixture.destroy()
        open()
        expect(element.querySelector('app-daily-reveal .result').textContent).toBe('Solved in 3!')
        // The finished game is drawn from its record, and can be neither guessed at nor given up.
        guess(wrong(4)[3])
        page.giveUp()
        expect(games).toEqual([tried(1), tried(2), solvedAt(3)])
      })

      it('nothing for opening the page, the results or how to play, for a hint or for sharing', async () => {
        open()
        start()
        page.openStats()
        page.openHelp()
        expect(games).toEqual([])
        guess(...wrong(3))
        page.showHint()
        guess(answer())
        const before = [...games]
        spyOn(navigator.clipboard, 'writeText').and.resolveTo()
        await page.share()
        page.openStats()
        fixture.detectChanges()
        expect(games).toEqual(before)
        expect(games).toEqual([...upTo(3), solvedAt(4)])
      })
    })

    // A card opened over the puzzle is one fixed name, whichever card it is and wherever it was opened
    // from: the card's number would say a guessed bird, or the day's. A bird the page does not show
    // opens nothing and says nothing.
    it('is handed one name for a card opened from a guess\'s row, and never the card', () => {
      open()
      const [first, stranger] = wrong(2)
      guess(first)
      uses.length = 0
      page.showCard(stranger.id)
      page.showCard(answer().id, true)
      expect(uses).withContext('a bird that was not guessed, and the day\'s bird before the game is over').toEqual([])
      page.showCard(first.id)
      // A second wish while the card is open opens nothing and says nothing.
      page.showCard(first.id)
      expect(uses).toEqual([['birdle-card']])
    })

    it('is handed the same one name for the card of the reveal, and never the day\'s bird', () => {
      open()
      guess(answer())
      uses.length = 0
      page.showCard(answer().id, true)
      expect(uses).toEqual([['birdle-card']])
    })

    // The press on "Share" is counted by the button itself (daily-reveal.component.html). After it
    // the page says how the result went out, by one of three words of the code, and nothing of the
    // result. A share sheet that the visitor closes shared nothing, and says nothing.
    it('is handed how a result went out: copied, by the device\'s sheet, or neither; and nothing for a sheet that is closed', async () => {
      open()
      guess(answer())
      uses.length = 0
      const browser = navigator as unknown as { share?: unknown, canShare?: unknown }
      try {
        // This browser has no share sheet, and the clipboard takes the text.
        browser.share = undefined
        const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo()
        await page.share()
        expect(uses).toEqual([['birdle-share', 'copied']])
        fixture.detectChanges()
        expect(element.querySelector('.share-note').textContent).toBe('Copied. Paste it wherever you like.')
        // The clipboard refuses: the page shows the text to be copied by hand.
        uses.length = 0
        write.and.rejectWith(new Error('refused'))
        await page.share()
        expect(uses).toEqual([['birdle-share', 'failed']])
        // A device with a share sheet of its own.
        uses.length = 0
        browser.canShare = undefined
        browser.share = () => Promise.resolve()
        await page.share()
        expect(uses).toEqual([['birdle-share', 'sheet']])
        // The sheet closed by the visitor.
        uses.length = 0
        browser.share = () => Promise.reject(new DOMException('closed', 'AbortError'))
        await page.share()
        expect(uses).toEqual([])
      } finally {
        delete browser.share
        delete browser.canShare
      }
    })

    it('is handed a guess\'s number, whether it solved the puzzle and one of two ends: nothing of the bird, the puzzle or the day', () => {
      const plays = [
        () => guess(...wrong(2, 31), answer(31)),
        () => guess(...wrong(GUESS_LIMIT, 31)),
        () => { guess(wrong(1, 31)[0]); page.giveUp() },
        () => page.giveUp(),
      ]
      const all: unknown[][] = []
      for (const play of plays) {
        open({ number: 31 })
        play()
        expect(element.querySelector('.number').textContent).toBe('No. 31')
        all.push(...games)
        fixture.destroy()
        localStorage.removeItem(STORAGE_KEY)
        games = []
      }
      expect(all.length).toBe(3 + GUESS_LIMIT + 1 + 2 + 1)
      for (const [what, ...handed] of all) {
        if (what === 'guessed') {
          expect(handed.length).toBe(2)
          const number = handed[0] as number
          expect(Number.isInteger(number) && number >= 1 && number <= GUESS_LIMIT).withContext(String(number)).toBe(true)
          expect(typeof handed[1]).toBe('boolean')
        } else {
          expect(what).toBe('ended')
          expect(handed.length).toBe(1)
          expect(['lost', 'gave']).toContain(handed[0] as string)
        }
      }
      // The same calls on any day: nothing in them tells one puzzle from another.
      open({ number: 8 })
      guess(...wrong(2, 8), answer(8))
      expect(games).toEqual(all.slice(0, 3))
    })

    it('keeps nothing in the browser for it: the record of a game has no mark of what was told', () => {
      open()
      guess(...wrong(2), answer())
      expect(games.length).toBe(3)
      expect(localStorage.getItem(STORAGE_KEY)).not.toContain('"e"')
      expect(Object.keys(localStorage).filter(key => /count|goat|daily/i.test(key))).toEqual([STORAGE_KEY])
      expect(Object.keys(sessionStorage).filter(key => /count|goat|daily/i.test(key))).toEqual([])
    })

    // The game is then kept in memory, and is gone with the page: a page loaded again has no record
    // to know it by, and its game is a game from its first guess.
    it('is told where the browser refuses storage, too, and again from the first guess once the page is loaded again', () => {
      spyOn(Storage.prototype, 'setItem').and.throwError(new DOMException('denied', 'SecurityError'))
      open()
      guess(...wrong(2))
      expect(games).toEqual([tried(1), tried(2)])
      reload()
      expect(element.querySelectorAll('app-daily-row').length).toBe(0)
      guess(wrong(1)[0], answer())
      expect(games).toEqual([tried(1), tried(2), tried(1), solvedAt(2)])
    })

    // The page tells the service of a guess whether or not it is in sight. What the service does
    // with it then is its own rule (count.service.spec.ts: sent, once the page has been seen).
    it('is told of a guess that is made while the page is out of sight', () => {
      open()
      const hidden = spyOnProperty(document, 'visibilityState', 'get').and.returnValue('hidden')
      document.dispatchEvent(new Event('visibilitychange'))
      guess(wrong(1)[0])
      hidden.and.returnValue('visible')
      document.dispatchEvent(new Event('visibilitychange'))
      guess(answer())
      expect(games).toEqual([tried(1), solvedAt(2)])
    })

    describe('after the results were cleared, on the same page', () => {
      it('nothing of a finished game that is played again', () => {
        open()
        guess(wrong(1)[0], answer())
        expect(games).toEqual([tried(1), solvedAt(2)])
        page.clearStats()
        fixture.detectChanges()
        guess(...wrong(3), answer())
        expect(page.game().result).toBe('won')
        page.clearStats()
        fixture.detectChanges()
        guess(wrong(1)[0])
        page.giveUp()
        expect(games).toEqual([tried(1), solvedAt(2)])
      })

      it('nothing of a game that was given up before its first guess, however it is played afterwards', () => {
        open()
        page.giveUp()
        page.clearStats()
        fixture.detectChanges()
        guess(...wrong(2), answer())
        expect(games).toEqual([GAVE_UP])
      })

      // The game is the one that was begun: its first guesses were told, and are not told again.
      it('no number of a guess a second time: a game cleared half-way tells the guesses beyond those it had told, and its end', () => {
        open()
        guess(...wrong(2))
        expect(games).toEqual([tried(1), tried(2)])
        page.clearStats()
        fixture.detectChanges()
        guess(...wrong(2))
        expect(games).withContext('the first two guesses of the game played again').toEqual([tried(1), tried(2)])
        guess(wrong(3)[2])
        expect(games).toEqual([tried(1), tried(2), tried(3)])
        guess(answer())
        expect(page.game().result).toBe('won')
        expect(games).toEqual([tried(1), tried(2), tried(3), solvedAt(4)])
        // And nothing more however often it is cleared and played again.
        page.clearStats()
        fixture.detectChanges()
        guess(...wrong(GUESS_LIMIT))
        expect(games).toEqual([tried(1), tried(2), tried(3), solvedAt(4)])
      })

      it('the end of a game cleared half-way that is then given up or runs out of guesses', () => {
        open()
        guess(...wrong(2))
        page.clearStats()
        fixture.detectChanges()
        guess(wrong(1)[0])
        page.giveUp()
        expect(games).toEqual([tried(1), tried(2), GAVE_UP])
        fixture.destroy()
        localStorage.removeItem(STORAGE_KEY)
        games = []

        open()
        guess(...wrong(2))
        page.clearStats()
        fixture.detectChanges()
        guess(...wrong(GUESS_LIMIT))
        expect(games).toEqual([...upTo(GUESS_LIMIT), OUT_OF_GUESSES])
      })

      // A guess of that number was told as one that did not solve the puzzle. The game played
      // again is solved by a guess of the same number: told, it would be the same guess both ways.
      it('nothing where the game played again ends at a guess whose number was told, and nothing after that', () => {
        open()
        guess(...wrong(3))
        page.clearStats()
        fixture.detectChanges()
        guess(wrong(1)[0], answer())
        expect(page.game().result).toBe('won')
        expect(games).toEqual(upTo(3))
        page.clearStats()
        fixture.detectChanges()
        guess(...wrong(GUESS_LIMIT))
        expect(page.game().result).toBe('lost')
        expect(games).toEqual(upTo(3))
      })

      it('everything of a game that is first played after the results were cleared, before any guess of the day', () => {
        open()
        page.clearStats()
        fixture.detectChanges()
        guess(wrong(1)[0], answer())
        expect(games).toEqual([tried(1), solvedAt(2)])
      })

      // The page that is loaded on a game knows of it by its record, and takes what the record
      // holds for told: by the page the guesses were made on.
      it('nothing a record held when the page was loaded: its guesses are not told again, and a finished game not at all', () => {
        open()
        guess(...wrong(2))
        reload()
        expect(games).toEqual([tried(1), tried(2)])
        page.clearStats()
        fixture.detectChanges()
        guess(...wrong(3))
        expect(games).toEqual([tried(1), tried(2), tried(3)])
        guess(answer())
        expect(games).toEqual([tried(1), tried(2), tried(3), solvedAt(4)])
        reload()
        page.clearStats()
        fixture.detectChanges()
        guess(wrong(1)[0])
        page.giveUp()
        expect(games).toEqual([tried(1), tried(2), tried(3), solvedAt(4)])
      })
    })

    // Nothing is kept for the count, so a page that is loaded again knows a game only by its record,
    // and the record is what "Clear my results" removes: the game played after that is a game.
    it('is told a game from its first guess again once the results were cleared and the page loaded again: nothing is kept for it', () => {
      open()
      guess(wrong(1)[0])
      page.clearStats()
      reload()
      guess(wrong(1)[0], answer())
      expect(games).toEqual([tried(1), tried(1), solvedAt(2)])
    })

    it('is told the next day\'s game from its first guess when the day turns while the page is open, by the same words', () => {
      open({ hour: 23, minute: 59 })
      guess(wrong(1)[0], answer())
      expect(games).toEqual([tried(1), solvedAt(2)])
      jasmine.clock().tick(2 * 60 * 1000)
      fixture.detectChanges()
      expect(page.number()).toBe(9)
      expect(games).toEqual([tried(1), solvedAt(2)])
      guess(wrong(1, 9)[0])
      page.giveUp()
      expect(games).toEqual([tried(1), solvedAt(2), tried(1), GAVE_UP])
      // Nothing that was handed over tells the two days apart.
      expect(JSON.stringify(games)).not.toMatch(/[89]/)
    })

    it('is told nothing for what another tab of the browser plays, and this tab\'s next guess by the number it then has', () => {
      open()
      guess(wrong(1)[0])
      otherTab(progress => withGuess(progress, TODAY, wrong(2)[1], answer()))
      expect(element.querySelectorAll('app-daily-row').length).toBe(2)
      expect(games).toEqual([tried(1)])
      guess(wrong(3)[2])
      expect(games).toEqual([tried(1), tried(3)])
      otherTab(progress => withGiveUp(progress, TODAY))
      expect(page.game().result).toBe('gave')
      page.giveUp()
      guess(answer())
      expect(games).toEqual([tried(1), tried(3)])
    })

    it('is told nothing again when another tab clears the results and the game is played again in this one', () => {
      open()
      guess(...wrong(2))
      otherTab(() => emptyProgress())
      expect(element.querySelectorAll('app-daily-row').length).toBe(0)
      guess(...wrong(3))
      expect(games).toEqual([tried(1), tried(2), tried(3)])
    })

    // A page that has told nothing of a puzzle knows its game by the record alone. Where another
    // tab played and then cleared the results, the record is gone as it is after results cleared
    // and a page loaded again, and this page's game is told from its first guess.
    it('is told a game from its first guess where another tab played and cleared the results before this page told anything', () => {
      open()
      otherTab(progress => withGuess(withGuess(progress, TODAY, wrong(2)[0], answer()), TODAY, wrong(2)[1], answer()))
      expect(element.querySelectorAll('app-daily-row').length).toBe(2)
      expect(games).toEqual([])
      otherTab(() => emptyProgress())
      expect(element.querySelectorAll('app-daily-row').length).toBe(0)
      guess(wrong(1)[0])
      expect(games).toEqual([tried(1)])
    })

    // Both sheets say what is counted of a game. The sentence about the count without cookies
    // is there wherever this build counts visits, and the sheets are what they were otherwise.
    it('is spoken of in the results and in how to play wherever visits are counted, and nowhere else', () => {
      const kept = 'Your results and streak are kept in this browser.'
      const all = WORDS.countedAll
      const said = (sheet: string) =>
        [...element.querySelectorAll(`${sheet} .kept, ${sheet} .counted`)].map(line => line.textContent.trim())

      open({ countsGames: false })
      for (const sheet of ['app-daily-stats', 'app-daily-help']) {
        expect(said(sheet)).withContext(sheet).toEqual([kept])
        expect(element.querySelector(sheet).textContent).withContext(sheet).not.toContain('without cookies')
      }
      fixture.destroy()

      open({ countsGames: true })
      for (const sheet of ['app-daily-stats', 'app-daily-help'])
        expect(said(sheet)).withContext(sheet).toEqual([kept, all])
    })

    // What the counter makes of a name it is sent twice by one visitor is the counter's own: the
    // sheets say what is counted and never how often. And they say what is sent: a guess's number,
    // whether it solved the puzzle, how a game ended.
    it('says in that sentence what is told of a game, and promises no count of every guess', () => {
      expect(WORDS.countedAll).toMatch(/without cookies/)
      expect(WORDS.countedAll).toMatch(/guess/)
      expect(WORDS.countedAll).toMatch(/bird/)
      expect(WORDS.countedAll).not.toMatch(/\b(every|each|all)\b/i)
      expect(WORDS.countedAll).not.toMatch(/puzzle's number|start/)
    })
  })

  describe('the day', () => {
    it('brings the next bird at the visitor\'s midnight while the page is open', () => {
      open({ hour: 23 })
      guess(...wrong(2))
      expect(element.querySelector('.number').textContent).toBe('No. 8')
      jasmine.clock().tick(59 * 60 * 1000)
      fixture.detectChanges()
      expect(element.querySelector('.number').textContent).toBe('No. 8')
      expect(element.querySelector('.new-day')).toBeNull()
      jasmine.clock().tick(61 * 1000)
      fixture.detectChanges()
      expect(element.querySelector('.number').textContent).toBe('No. 9')
      expect(element.querySelector('.new-day').textContent).toBe('A new day, a new bird.')
      expect(element.querySelectorAll('app-daily-row').length).toBe(0)
      expect(element.querySelector('.count').textContent).toBe('Guess 1 of 8')
      // Yesterday's game is still what it was.
      guess(answer(9))
      expect(page.stats()).toEqual(jasmine.objectContaining({ played: 1, won: 1, streak: 1 }))
      expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).days[8].g.length).toBe(2)
    })

    it('counts down to the visitor\'s next midnight', () => {
      open({ hour: 9 })
      guess(answer())
      expect(element.querySelector('app-daily-reveal .next').textContent).toBe('Next bird in 15 h 0 min')
      jasmine.clock().tick(61 * 60 * 1000)
      fixture.detectChanges()
      expect(element.querySelector('app-daily-reveal .next').textContent).toBe('Next bird in 13 h 59 min')
    })

    // The day before the first day shows No. 1, and the first day does too: the page does not
    // promise a new bird for the midnight between them.
    it('counts down to the end of the first day when the clock is before it', () => {
      open({ number: 0, hour: 23, minute: 54 })
      expect(element.querySelector('.number').textContent).toBe('No. 1')
      guess(answer(1))
      expect(element.querySelector('app-daily-reveal .next').textContent).toBe('Next bird in 24 h 6 min')
      jasmine.clock().tick(8 * 60 * 1000)
      fixture.detectChanges()
      // Past midnight, on the first day: still No. 1, still solved, and the same moment ahead.
      expect(element.querySelector('.number').textContent).toBe('No. 1')
      expect(element.querySelector('.new-day')).toBeNull()
      expect(element.querySelector('app-daily-reveal .result').textContent).toBe('Solved in 1!')
      expect(element.querySelector('app-daily-reveal .next').textContent).toBe('Next bird in 23 h 58 min')
    })

    // A clock set back a day shows that day's puzzle as it was left: solved, with nothing to guess.
    it('shows a day that was already played as played, when the clock jumps back', () => {
      open({ number: 8 })
      guess(answer(8))
      fixture.destroy()
      open({ number: 9 })
      guess(answer(9))
      expect(page.stats()).toEqual(jasmine.objectContaining({ played: 2, won: 2, streak: 2 }))
      fixture.destroy()
      open({ number: 8 })
      expect(element.querySelector('app-daily-reveal .result').textContent).toBe('Solved in 1!')
      expect(element.querySelector('#daily-guess')).toBeNull()
      page.guess(wrong(1, 8)[0])
      expect(page.stats()).toEqual(jasmine.objectContaining({ played: 2, won: 2, best: 2 }))
    })
  })

  describe('the results', () => {
    it('are kept in the browser under one key, and the sheet says so', () => {
      open()
      guess(answer())
      expect(Object.keys(localStorage).filter(key => key.includes('daily'))).toEqual([STORAGE_KEY])
      page.openStats()
      fixture.detectChanges()
      const sheet = element.querySelector('app-daily-stats')
      expect([...sheet.querySelectorAll('.figures dd')].map(figure => figure.textContent)).toEqual(['1', '1', '1', '1'])
      expect(sheet.querySelector('.kept').textContent).toBe('Your results and streak are kept in this browser.')
    })

    // Where nothing is counted, the sentence about the results is all that both sheets say of
    // what is kept or counted: nothing of an answer about cookies, and nothing of Google Analytics.
    it('are not said to be kept "only" in the browser, and neither sheet speaks of an answer or of Google Analytics', () => {
      open()
      for (const sheet of ['app-daily-stats', 'app-daily-help']) {
        const said = [...element.querySelectorAll(`${sheet} .kept, ${sheet} .counted`)].map(line => line.textContent)
        expect(said).withContext(sheet).toEqual(['Your results and streak are kept in this browser.'])
        expect(said.join(' ')).withContext(sheet).not.toContain('only')
        expect(element.querySelector(sheet).textContent).withContext(sheet).not.toMatch(/Google|Analytics|accept|cookies/i)
      }
    })

    // A record from before the site stopped using Google Analytics holds, for a day, the bits of
    // what that day's game had sent there (`e`). It is read as the game it is, and the next save
    // writes the day without the field.
    it('are read from a record that still has the mark of what was once sent, which the next save leaves out', () => {
      open()
      guess(wrong(1)[0])
      fixture.destroy()
      const old = JSON.parse(localStorage.getItem(STORAGE_KEY))
      old.days[TODAY].e = 7
      localStorage.setItem(STORAGE_KEY, JSON.stringify(old))
      expect(localStorage.getItem(STORAGE_KEY)).toContain('"e":7')

      open()
      expect(element.querySelectorAll('app-daily-row').length).toBe(1)
      guess(answer())
      expect(element.querySelector('app-daily-reveal .result').textContent).toBe('Solved in 2!')
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
      expect(saved.days[TODAY].g.length).toBe(2)
      expect(localStorage.getItem(STORAGE_KEY)).not.toContain('"e"')
    })

    it('are removed by "Clear my results", after a question', () => {
      open()
      guess(answer())
      page.openStats()
      fixture.detectChanges()
      const sheet = element.querySelector('app-daily-stats')
      sheet.querySelector<HTMLElement>('.clear').click()
      fixture.detectChanges()
      expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
      sheet.querySelector<HTMLElement>('.clear-yes').click()
      fixture.detectChanges()
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
      expect([...sheet.querySelectorAll('.figures dd')].map(figure => figure.textContent)).toEqual(['0', '0', '0', '0'])
      expect(sheet.querySelector('.note').textContent).toBe('Cleared.')
      // Today's game is gone with them, and can be played again on this page.
      guess(answer())
      expect(page.game().result).toBe('won')
    })

    // Storage refused: the page still plays, and says that the streak cannot be kept.
    it('plays on where the browser refuses storage, and says the results cannot be kept', () => {
      spyOn(Storage.prototype, 'setItem').and.throwError(new DOMException('denied', 'SecurityError'))
      open()
      expect(element.querySelector('.not-kept').textContent)
        .toBe('This browser does not let the page keep anything, so your results and streak last only until the page is closed.')
      guess(...wrong(2), answer())
      expect(element.querySelector('app-daily-reveal .result').textContent).toBe('Solved in 3!')
      expect(page.stats().streak).toBe(1)
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
      page.openStats()
      fixture.detectChanges()
      expect(element.querySelector('app-daily-stats .kept').textContent).toContain('last only until the page is closed')
      expect(element.querySelector('app-daily-stats .counted')).toBeNull()
    })
  })

  it('has no cookie question and no place for one', () => {
    open()
    expect(element.querySelector('.question, app-consent')).toBeNull()
  })
})
