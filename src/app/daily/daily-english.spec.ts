import { Component, NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { RouterLink, provideRouter } from '@angular/router'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { BirdCardComponent } from '../bird-card/bird-card.component'
import { CountService } from '../count.service'
import { IconizePipe } from '../iconize.pipe'
import { BirdCard } from '../store/app.interfaces'
import { initialState } from '../store/app.reducer'
import { birdCards } from '../store/card-data'
import { TranslatePipe } from '../translate.pipe'
import { WORDS as SAID } from '../words.directive'
import { compare, valuesOf } from './daily-clues'
import { answerOf } from './daily-game'
import { DailyLinkComponent } from './daily-link.component'
import { DailyPageComponent } from './daily-page.component'
import { STORAGE_KEY } from './daily-progress'
import { SHELL_WORDS } from './daily-route'
import { dateOf, inPool, scheduleKey } from './daily-schedule'
import { hintWords, shareText } from './daily-share'
import { ownTiles, tilesOf } from './daily-tiles'
import Hints from './daily-hints.json'
import { useWords } from './daily-translate'
import { WORDS, fill } from './daily-words'

// English shown in another language says so (`lang="en" dir="ltr"`), in the puzzle as on the rest
// of the site: a sentence of daily-words.ts the language has no row for, and a bird's name its
// file lacks. The stand-in language has a few of the puzzle's rows and none of the others.
const HAS: Record<string, string> = {
  [WORDS.guessButton]: 'Raten',
  [WORDS.guessNumber]: 'Versuch {n}',
  [WORDS.verdict.hit]: 'Treffer.',
  [WORDS.power.brown]: 'braun',
  [WORDS.shareHint]: '1 Tipp',
  [WORDS.hintLetter]: 'Der Name beginnt mit „{letter}“.',
}
const rows = (has: Record<string, string>) => Object.fromEntries(Object.entries(has).map(([text, Translated]) => [text, { Translated }]))
/** The store of a site shown in the stand-in language, whose cards are `cards`. */
const elsewhere = (cards: BirdCard[] = birdCards) =>
  ({ app: { ...initialState, birdCards: cards, language: 'de', translatedContent: rows(HAS) } })
const english = (element: Element | null) => element?.getAttribute('lang') === 'en' && element.getAttribute('dir') === 'ltr'
const unmarked = (element: Element | null) => !!element && !element.hasAttribute('lang') && !element.hasAttribute('dir')

describe('the daily puzzle\'s words in another language', () => {
  const translation = (state: object) => {
    TestBed.configureTestingModule({ providers: [provideMockStore({ initialState: state }), TranslatePipe] })
    return TestBed.runInInjectionContext(() => useWords())
  }

  it('says of a sentence whether it is English shown in another language', () => {
    const w = translation(elsewhere())
    expect(w(WORDS.guessButton)).toBe('Raten')
    expect(w.english(WORDS.guessButton)).toBe(false)
    expect(w(WORDS.guessOf, { n: 2, limit: 8 })).toBe('Guess 2 of 8')
    expect(w.english(WORDS.guessOf)).toBe(true)
    // A sentence made of two rows is English when both are, and is neither when one is not.
    expect(w.english(WORDS.hintSet, WORDS.set.core)).toBe(true)
    expect(w.english(WORDS.guessNumber, WORDS.twin)).toBe(false)
  })

  it('calls nothing English on the English site', () => {
    const w = translation({ app: initialState })
    expect(w.english(WORDS.guessOf)).toBe(false)
    expect(w.english(WORDS.hintSet, WORDS.set.core)).toBe(false)
  })

  it('notes on a tile whether its sentence and its word are the English ones', () => {
    const named = (name: string) => valuesOf(birdCards.find(card => card['Common name'] === name))
    const w = (text: string, values?: Record<string, string | number>) => fill(HAS[text] ?? text, values)
    const [habitat, food, , wingspan, , , power] = tilesOf(named('Mallard'), compare(named('Mallard'), named('Trumpeter Swan')), w)
    // "Habitat: wetland. Treffer." has a part the language has; "Food: … Partly: some in common." has none.
    expect(habitat.spoken).toBe('Habitat: wetland. Treffer.')
    expect(habitat.english).toBe(false)
    expect(food.english).toBe(true)
    // A figure is no word; the colour of the power is one, and the language has it.
    expect([wingspan.text, wingspan.textEnglish]).toEqual(['89', false])
    expect([power.text, power.textEnglish, power.english]).toEqual(['braun', false, false])
    const pink = tilesOf(named('Belted Kingfisher'), compare(named('Belted Kingfisher'), named('Mallard')), w)[6]
    expect([pink.text, pink.textEnglish, pink.english]).toEqual(['pink', true, true])
    const own = ownTiles(named('Mallard'), w)
    expect([own[0].english, own[6].english, own[6].textEnglish]).toEqual([true, false, false])
    // In English every tile's words are the English ones: the page marks none there (appEnglish).
    expect(tilesOf(named('Mallard'), compare(named('Mallard'), named('Mallard')), fill).every(tile => tile.english)).toBe(true)
  })

  it('says the shared text\'s line about the hints in the site\'s language, and in English without one', () => {
    const w = (text: string, values?: Record<string, string | number>) => fill(HAS[text] ?? text, values)
    const game = { number: 8, rows: [], result: 'gave' as const }
    expect(shareText({ ...game, hints: 1 }, w).split('\n')[1]).toBe('💡 1 Tipp')
    expect(shareText({ ...game, hints: 2 }, w).split('\n')[1]).toBe('💡 2 hints')
    expect(shareText({ ...game, hints: 1 }).split('\n')[1]).toBe('💡 1 hint')
    expect(shareText({ ...game, hints: 0 }, w).split('\n').length).toBe(2)
    expect([hintWords(0), hintWords(1), hintWords(2)]).toEqual([[], [WORDS.shareHint], [WORDS.shareHints]])
  })
})

describe('DailyPageComponent in another language', () => {
  const TODAY = 8
  let fixture: ComponentFixture<DailyPageComponent>
  let page: DailyPageComponent
  let element: HTMLElement
  let store: MockStore

  const answer = answerOf(birdCards, TODAY)
  const wrong = birdCards.filter(card => inPool(card) && scheduleKey(card) !== scheduleKey(answer))
  const named = (name: string) => birdCards.find(card => card['Common name'] === name)
  /** The cards as a language file leaves them: the Osprey has a name in the language, the others do not. */
  const cards = birdCards.map(card => card['Common name'] === 'Osprey'
    ? { ...card, 'Common name': 'Fischadler', translated: ['Common name'] } : { ...card, translated: [] })
  const osprey = cards.find(card => card['Common name'] === 'Fischadler')

  // `countsGames`: whether the build counts without cookies, a game's guesses with the visits, which the two sheets then say.
  function open(state: object = elsewhere(cards), countsGames = false) {
    const [year, month, day] = dateOf(TODAY).split('-').map(Number)
    jasmine.clock().mockDate(new Date(year, month - 1, day, 12))
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({
      imports: [DailyPageComponent],
      // The reveal draws the day's bird with the list's own card, which belongs to the list's module.
      declarations: [BirdCardComponent, IconizePipe, TranslatePipe],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        provideMockStore({ initialState: state }), provideRouter([]), TranslatePipe,
        {
          provide: CountService,
          useValue: {
            countsVisits: countsGames, countsViews: false, guessed: () => undefined, ended: () => undefined, used: () => undefined,
          },
        },
      ],
    })
    store = TestBed.inject(MockStore)
    fixture = TestBed.createComponent(DailyPageComponent)
    page = fixture.componentInstance
    element = fixture.nativeElement
    fixture.detectChanges()
    fixture.detectChanges()
  }

  function guess(...birds: BirdCard[]) {
    for (const bird of birds) {
      page.guess(cards.find(card => card.id === bird.id))
      fixture.detectChanges()
    }
  }

  const all = (selector: string) => [...element.querySelectorAll(selector)]
  const one = <T extends Element = Element>(selector: string) => element.querySelector<T>(selector)

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY)
    jasmine.clock().install()
  })

  afterEach(() => {
    fixture?.destroy()
    jasmine.clock().uninstall()
    localStorage.removeItem(STORAGE_KEY)
  })

  it('marks what the language lacks on the board, and nothing it has', () => {
    open()
    for (const selector of ['.what', '.number', '.open-help', '.open-stats', 'label[for=daily-guess]', '.count', '.start',
      '#daily-legend-title'])
      expect(english(one(selector))).withContext(selector).toBe(true)
    expect(all('.side app-daily-legend li').map(english)).toEqual([true, true, true, true, true])
    // "Guess" is a row the language has, and the puzzle's name is a name.
    expect(one('.go').textContent).toBe('Raten')
    expect(unmarked(one('.go'))).toBe(true)
    expect(unmarked(one('h1'))).toBe(true)
    // What is typed into the box is a bird's name in the site's language: the box says nothing of English.
    expect(one('#daily-guess').getAttribute('placeholder')).toBe('Type a bird\'s name')
    expect(unmarked(one('#daily-guess'))).toBe(true)
  })

  it('marks every sentence of "How to play" and of the results', () => {
    open()
    expect(all('app-daily-help h2, app-daily-help p, app-daily-help button').map(english).every(Boolean)).toBe(true)
    expect(all('app-daily-help h2, app-daily-help p, app-daily-help button').length).toBe(8)
    expect(all('app-daily-help app-daily-legend li').map(english)).toEqual([true, true, true, true, true])
    page.openStats()
    fixture.detectChanges()
    const sheet = ['h2', 'dt', 'h3', 'p.kept', 'p.counted', 'button'].map(part => `app-daily-stats ${part}`).join(', ')
    expect(all(sheet).length).toBe(9)
    expect(all(sheet).map(english).every(Boolean)).toBe(true)
    // The figures are figures.
    expect(all('app-daily-stats dd').every(unmarked)).toBe(true)
    one('app-daily-stats .clear').dispatchEvent(new MouseEvent('click'))
    fixture.detectChanges()
    expect(all('app-daily-stats .sure, app-daily-stats .clear-yes, app-daily-stats .clear-no').map(english)).toEqual([true, true, true])
  })

  // On a build that counts without cookies both sheets have a sentence more, a row like the others.
  it('marks the sentence about the count without cookies in both sheets, and not once the language has it', () => {
    open(elsewhere(cards), true)
    const lines = () => all('app-daily-help .counted-all, app-daily-stats .counted-all')
    expect(lines().length).toBe(2)
    expect(lines().map(line => line.textContent)).toEqual([WORDS.countedAll, WORDS.countedAll])
    expect(lines().map(english)).toEqual([true, true])

    const state = elsewhere(cards) as { app: { translatedContent: object } }
    store.setState({ app: { ...state.app, translatedContent: {
      ...state.app.translatedContent, [WORDS.countedAll]: { Translated: 'Gezählt wird ohne Cookies.' },
    } } })
    fixture.detectChanges()
    expect(lines().map(line => line.textContent)).toEqual(['Gezählt wird ohne Cookies.', 'Gezählt wird ohne Cookies.'])
    expect(lines().every(unmarked)).toBe(true)
  })

  it('marks in a row what is English: a name the language file lacks, a tile whose sentence is, a word', () => {
    open()
    one<HTMLDialogElement>('app-daily-help dialog').close()
    guess(named('Belted Kingfisher'), osprey)
    const [second, first] = all('app-daily-row')
    // "Versuch {n}" is a row the language has.
    expect(first.querySelector('.label').textContent).toBe('Versuch 1')
    expect(unmarked(first.querySelector('.label'))).toBe(true)
    expect(english(first.querySelector('.name'))).toBe(true)
    expect(second.querySelector('.name').textContent).toBe('Fischadler')
    expect(unmarked(second.querySelector('.name'))).toBe(true)
    // The row's own name for a screen reader holds the bird's name: the row says nothing of English.
    expect(unmarked(first.querySelector('.row'))).toBe(true)
    // Its button holds a picture and no word, so the button's name is all it says, and that is
    // English words whichever name fills them: around an English name and around a German one.
    expect(first.querySelector('button.open').getAttribute('aria-label')).toBe('Open the card of Belted Kingfisher')
    expect(second.querySelector('button.open').getAttribute('aria-label')).toBe('Open the card of Fischadler')
    expect([first, second].map(row => english(row.querySelector('button.open')))).toEqual([true, true])
    const state = elsewhere(cards) as { app: { translatedContent: object } }
    store.setState({ app: { ...state.app, translatedContent: {
      ...state.app.translatedContent, [WORDS.openCard]: { Translated: 'Karte öffnen: {bird}' },
    } } })
    fixture.detectChanges()
    expect(second.querySelector('button.open').getAttribute('aria-label')).toBe('Karte öffnen: Fischadler')
    expect([first, second].every(row => unmarked(row.querySelector('button.open')))).toBe(true)
    store.setState(state)
    fixture.detectChanges()
    const tiles = [...first.querySelectorAll('app-daily-tile')]
    expect(tiles.map(tile => tile.getAttribute('aria-label').endsWith('Treffer.'))).toEqual(tiles.map(tile => !english(tile)))
    expect(tiles.some(english)).toBe(true)
    // The Belted Kingfisher's power is pink, which the language lacks; the Osprey's is brown, which it has.
    expect(first.querySelector('.power .text').textContent).toBe('pink')
    expect(english(first.querySelector('.power .text'))).toBe(true)
    expect(second.querySelector('.power .text').textContent).toBe('braun')
    expect(unmarked(second.querySelector('.power .text'))).toBe(true)
    expect(all('.labels-tiles span').map(english)).toEqual([true, true, true, true, true, true, true])
    // The bird listed by its English name beside the name of the language.
    page.onFocus()
    page.onType('Fischad')
    fixture.detectChanges()
    expect(all('.options .option-name').length).toBe(0)
    page.onType('Mallard')
    fixture.detectChanges()
    expect(english(one('.options .option-name'))).toBe(true)
  })

  it('marks the line a screen reader is told where all of it is English', () => {
    open()
    one<HTMLDialogElement>('app-daily-help dialog').close()
    page.onType('no such bird at all')
    page.choose()
    fixture.detectChanges()
    expect(one('.said').textContent).toBe('No bird by that name')
    expect(english(one('.said'))).toBe(true)
    // "Versuch 1: …" begins with a row the language has.
    guess(wrong[0])
    expect(one('.said').textContent).toContain('Versuch 1')
    expect(unmarked(one('.said'))).toBe(true)
    guess(wrong[1], wrong[2])
    page.showHint()
    fixture.detectChanges()
    // The first hint is the sentence about the bird. The stand-in language has no flavour text of
    // any card, so the sentence is the English one, and says so.
    expect(all('.hints li').map(line => line.textContent)).toEqual([Hints.hints[answer['Scientific name']]])
    expect(all('.hints li').map(english)).toEqual([true])
    expect(english(one('.said'))).toBe(true)
    // The second, the bird's set, is a sentence the language has no row for.
    page.showHint()
    fixture.detectChanges()
    expect(all('.hints li').map(english)).toEqual([true, true])
    expect(english(one('.said'))).toBe(true)
    guess(wrong[3], wrong[4])
    page.showHint()
    fixture.detectChanges()
    // The third hint is a row the language has.
    expect(all('.hints li').map(english)).toEqual([true, true, false])
    expect(unmarked(one('.said'))).toBe(true)
  })

  it('marks the reveal: its title, the bird\'s name where the file lacks it, the buttons, and what the share button says', async () => {
    open()
    one<HTMLDialogElement>('app-daily-help dialog').close()
    guess(wrong[0])
    page.giveUp()
    fixture.detectChanges()
    for (const selector of ['.result', '.kicker', '.name', '.share', '.results', '.says', '.next'])
      expect(english(one(`app-daily-reveal ${selector}`))).withContext(selector).toBe(true)
    // The bird's card is one button. Its name is English here and cannot say so: a mark on the
    // button would be the language of the whole card inside it, whose texts say their own.
    expect(one('app-daily-reveal .card').getAttribute('aria-label')).toBe(`Open the card of ${answer['Common name']}`)
    expect(unmarked(one('app-daily-reveal .card'))).toBe(true)
    // The bird's own values: each tile's sentence is English here, and the scientific name is Latin.
    expect(all('app-daily-reveal app-daily-tile').map(english).filter(Boolean).length).toBeGreaterThan(4)
    expect(unmarked(one('app-daily-reveal .latin'))).toBe(true)
    expect(one('app-daily-reveal .share-note').textContent).toBe('')
    expect(unmarked(one('app-daily-reveal .share-note'))).toBe(true)

    spyOn(navigator.clipboard, 'writeText').and.rejectWith(new Error('refused'))
    await page.share()
    fixture.detectChanges()
    expect(one('app-daily-reveal .share-note').textContent).toBe('Could not copy. Select the text below and copy it.')
    expect(english(one('app-daily-reveal .share-note'))).toBe(true)
    // The text to share: the puzzle's name, figures, squares and an address, and no line of words.
    const box = one<HTMLTextAreaElement>('app-daily-reveal .share-text')
    expect(box.value.split('\n').length).toBe(3)
    expect(box.getAttribute('aria-label')).toBe('The text to share')
    expect(english(box)).toBe(true)
  })

  it('does not call the text to share English when its line about the hints is in the language', async () => {
    open()
    one<HTMLDialogElement>('app-daily-help dialog').close()
    guess(wrong[0], wrong[1], wrong[2])
    page.showHint()
    page.giveUp()
    fixture.detectChanges()
    spyOn(navigator.clipboard, 'writeText').and.rejectWith(new Error('refused'))
    await page.share()
    fixture.detectChanges()
    const box = one<HTMLTextAreaElement>('app-daily-reveal .share-text')
    expect(box.value.split('\n')[4]).toBe('💡 1 Tipp')
    expect(unmarked(box)).toBe(true)
  })

  it('follows a language file that arrives after the page is drawn, and marks nothing in English', () => {
    open({ app: { ...initialState, birdCards: cards } })
    one<HTMLDialogElement>('app-daily-help dialog').close()
    guess(named('Belted Kingfisher'))
    expect(element.querySelectorAll('[lang], [dir]').length).toBe(0)
    expect(one('.go').textContent).toBe('Guess')

    store.setState(elsewhere(cards))
    fixture.detectChanges()
    expect(one('.go').textContent).toBe('Raten')
    expect(english(one('.what'))).toBe(true)
    expect(one('app-daily-row .label').textContent).toBe('Versuch 1')
    expect(english(one('app-daily-row .name'))).toBe(true)

    store.setState({ app: { ...initialState, birdCards: cards } })
    fixture.detectChanges()
    expect(element.querySelectorAll('[lang], [dir]').length).toBe(0)
  })
})

// The door of the band that leads to the puzzle: the name is a name, the words are rows.
describe('DailyLinkComponent in another language', () => {
  @Component({ standalone: false, template: '<app-daily-link></app-daily-link>' })
  class HostComponent {}

  function draw(state: object) {
    TestBed.configureTestingModule({
      imports: [RouterLink],
      declarations: [HostComponent, DailyLinkComponent, ...SAID],
      providers: [provideMockStore({ initialState: state }), provideRouter([]), TranslatePipe],
    })
    const fixture = TestBed.createComponent(HostComponent)
    fixture.detectChanges()
    return { fixture, link: fixture.nativeElement.querySelector('a.daily-link') as HTMLElement, store: TestBed.inject(MockStore) }
  }

  it('reads as it did, and marks nothing, on the English site', () => {
    const { link } = draw({ app: initialState })
    expect(link.textContent).toBe('Birdle Guess today\'s bird Play')
    expect(link.querySelectorAll('[lang], [dir]').length).toBe(0)
  })

  it('marks its words as English where the language lacks them, and follows a file that arrives late', () => {
    const { fixture, link, store } = draw({ app: { ...initialState, language: 'de', translatedContent: {} } })
    // The name, and after it, in one element, what the puzzle is and the word that asks to play.
    const [name, what, action] = [link.querySelector(':scope > .name'), ...link.querySelectorAll(':scope > .about > span')]
    expect(action.classList).toContain('action')
    expect([unmarked(name), english(what), english(action)]).toEqual([true, true, true])
    store.setState({ app: { ...initialState, language: 'de', translatedContent: rows({ [SHELL_WORDS.play]: 'Spielen' }) } })
    fixture.detectChanges()
    expect(link.textContent).toBe('Birdle Guess today\'s bird Spielen')
    expect([english(what), unmarked(action)]).toEqual([true, true])
  })
})
