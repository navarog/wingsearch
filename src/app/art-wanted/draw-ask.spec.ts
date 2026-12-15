import { NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CountSearch } from '../count-search'
import { CountDirective } from '../count.directive'
import { CONTROL_NAMES, CountService } from '../count.service'
import { englishName, submitArtUrl } from '../fan-art/fan-art'
import { initialState } from '../store/app.reducer'
import { BirdCard, isBirdCard, isHummingbirdCard } from '../store/app.interfaces'
import { PLATES, SILHOUETTES, hasPlate, hasRobbieDrawing } from '../store/asset-packs'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { artWanted, tryArtWantedList } from './art-wanted'
import { DRAW_ASK_TITLE, DrawAskComponent, DrawAskData, drawAskDialog } from './draw-ask.component'
import {
  ACCOUNT, CONTINUE, LICENCES, NEXT, NO_PICTURE, PICTURE, PLACE_FRAGMENT, PLACE_TEXTS, SIGN_WORDS, STATEMENTS, STAYS_YOURS, WHAT_FOR,
} from './draw-ask-words'

// The place the sign under a card opens: what a hand-made picture of this bird is asked to be, in
// a few lines, and then the one link that leaves the site, to the form a picture is sent with.
// Here: what it says for which card and in which order, its one heading, its one link and its one
// button, what each tells the count, and what it says in a language that has some of its rows.
// When it is opened and closed is the bird's page's (art-wanted.spec.ts), and that its words are
// the form's is test/draw-ask.test.mjs.

const birds = initialState.birdCards as BirdCard[]
/** A card of the spec's own: a whole row of the card data, under an id and a name that no card has. */
const made = (row: BirdCard, id: number, name: string): BirdCard => ({ ...row, id, 'Common name': name })

// Three cards are the spec's own: a card of the data that has no plate today can get one tomorrow,
// and a card can come onto the repository's list or leave it. Each is a whole row of the card data
// under an id that no card has, so no pack has a picture of it. Two of them are on the list the
// specs try, so hand-made art is asked for them: a bird, whose name has an apostrophe, and a
// hummingbird. The third is a bird that is on no list.
const ASKED = made(birds.find(isBirdCard), 900001, 'The Spec\'s Bird')
const HUMMINGBIRD = made(birds.find(isHummingbirdCard), 900002, 'The Spec\'s Hummingbird')
const UNLISTED = made(birds.find(isBirdCard), 900003, 'The Spec\'s Unlisted Bird')
const MADE = [ASKED, HUMMINGBIRD, UNLISTED]
// Two cards are of the data: the first bird that has a plate, and the first bird there is, whose
// English name the app knows by its id as it knows that of every card of the data.
const PLATED = birds.find(card => isBirdCard(card) && hasPlate(card.id))
const OF_THE_DATA = birds.find(isBirdCard)
// The list the specs try, unless a spec tries another.
const LIST = [ASKED.id, HUMMINGBIRD.id]

const state = (more: object = {}) => ({ app: { translatedContent: {}, language: 'en', assetPack: PLATES, ...more } })
const text = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()

afterEach(() => tryArtWantedList())

describe('DrawAskComponent', () => {
  let fixture: ComponentFixture<DrawAskComponent>
  let store: MockStore
  let used: jasmine.Spy
  let leave: jasmine.Spy
  const card = signal<BirdCard>(ASKED)
  const sent = signal(false)

  beforeEach(() => {
    tryArtWantedList(LIST)
    card.set(ASKED)
    sent.set(false)
    leave = jasmine.createSpy('leave')
    TestBed.configureTestingModule({
      // The directive that tells the count without cookies of a press is at work, as on the site.
      imports: [CountDirective],
      declarations: [DrawAskComponent, TranslatePipe, ...WORDS],
      providers: [
        provideMockStore({ initialState: state() }), TranslatePipe,
        { provide: MAT_DIALOG_DATA, useValue: { card, sent, leave } satisfies DrawAskData },
        { provide: CountService, useValue: jasmine.createSpyObj('CountService', ['used']) },
        { provide: CountSearch, useValue: jasmine.createSpyObj('CountSearch', ['typed']) },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
    used = TestBed.inject(CountService).used as jasmine.Spy
  })

  afterEach(() => fixture?.destroy())

  const show = (of: BirdCard = ASKED): HTMLElement => {
    card.set(of)
    fixture = TestBed.createComponent(DrawAskComponent)
    fixture.detectChanges()
    return fixture.nativeElement
  }
  /** Every text of the place above its link, in the order of the page. */
  const texts = (el: HTMLElement) => Array.from(el.querySelectorAll('.ask > p:not(.go):not(.account), .ask li')).map(text)

  it('takes its cards for what they are: three of its own that no pack has, two of them asked for, and two of the data', () => {
    // The three the spec makes are no cards of the data, of any kind, and no two of them are one.
    const taken = [...birds, ...initialState.bonusCards].map(other => other.id)
    expect(MADE.map(own => taken.includes(own.id))).toEqual([false, false, false])
    expect(new Set(MADE.map(own => own.id)).size).toBe(MADE.length)
    expect([ASKED, HUMMINGBIRD, UNLISTED, PLATED, OF_THE_DATA].map(own => String(own.CardType)))
      .toEqual(['Bird', 'Hummingbird', 'Bird', 'Bird', 'Bird'])
    expect([ASKED, HUMMINGBIRD, UNLISTED, PLATED].map(own => hasPlate(own.id))).toEqual([false, false, false, true])
    expect(MADE.map(own => hasRobbieDrawing(own.id))).toEqual([false, false, false])
    // Hand-made art is asked for the two of the list the specs try, and for neither of the others.
    expect([ASKED, HUMMINGBIRD, UNLISTED, PLATED].map(own => artWanted(own.id))).toEqual([true, true, false, false])
    expect(ASKED['Common name']).toContain('\'')
    // The card of the data is one whose English name the app has: the name the data gives its id.
    expect(englishName(OF_THE_DATA.id)).toBe(OF_THE_DATA['Common name'])
    expect(MADE.map(own => englishName(own.id))).toEqual([undefined, undefined, undefined])
  })

  it('has one heading, which the dialog is named by: the sign\'s words and the bird\'s name', () => {
    const el = show()
    const headings = el.querySelectorAll('h1, h2, h3, h4, h5, h6')

    expect(headings.length).toBe(1)
    expect(headings[0].localName).toBe('h2')
    expect(headings[0].id).toBe(DRAW_ASK_TITLE)
    expect(Array.from(headings[0].children).map(text)).toEqual(['Draw this bird?', ASKED['Common name']])
    expect(text(headings[0])).toBe(`${SIGN_WORDS} ${ASKED['Common name']}`)
    // The dialog is named by that heading, takes the keyboard itself and does not close itself.
    const config = drawAskDialog({ card, sent, leave })
    expect(config.ariaLabelledBy).toBe(headings[0].id)
    expect(config.autoFocus).toBe('dialog')
    expect(config.disableClose).toBe(true)
    expect(config.closeOnNavigation).toBe(false)
  })

  it('says what a picture is for, what it has to be, what its maker keeps and gives and what happens next, in that order', () => {
    const el = show()

    expect(texts(el)).toEqual([NO_PICTURE, WHAT_FOR, ...PICTURE, STAYS_YOURS, ...LICENCES, STATEMENTS, NEXT])
    expect(texts(el)).toEqual([...PLACE_TEXTS])
    // The two lines about the picture and the two licences are lists of two.
    expect(Array.from(el.querySelectorAll('ul')).map(list => list.children.length)).toEqual([2, 2])
    // On the English site nothing says a language.
    expect(el.querySelector('[lang], [dir]')).toBeNull()
  })

  it('says that the site has no painted picture of the bird only where that is so', () => {
    // A bird and a hummingbird that hand-made art is asked for.
    expect(texts(show(ASKED))[0]).toBe(NO_PICTURE)
    expect(texts(show(HUMMINGBIRD))[0]).toBe(NO_PICTURE)
    // A bird that has a plate, and a bird without one that is not on the list: of neither.
    for (const bird of [PLATED, UNLISTED]) {
      const said = texts(show(bird))
      expect(said).withContext(bird['Common name']).toEqual([WHAT_FOR, ...PICTURE, STAYS_YOURS, ...LICENCES, STATEMENTS, NEXT])
      expect(text(fixture.nativeElement)).not.toContain('no painted picture')
    }
    // A card of the list that has a plate.
    tryArtWantedList([PLATED.id])
    expect(texts(show(PLATED))).not.toContain(NO_PICTURE)
  })

  it('does not say it once the page knows of a picture that a player sent, and says it whatever the display is', () => {
    const el = show(ASKED)
    expect(texts(el)[0]).toBe(NO_PICTURE)

    sent.set(true)
    fixture.detectChanges()
    expect(texts(el)).not.toContain(NO_PICTURE)

    sent.set(false)
    store.setState(state({ assetPack: SILHOUETTES }))
    fixture.detectChanges()
    expect(texts(el)[0]).toBe(NO_PICTURE)
  })

  it('has one link, the only one that leaves the site: the form, with this bird filled in, in a tab of its own', () => {
    const el = show()
    const links = el.querySelectorAll('a')

    expect(links.length).toBe(1)
    expect(text(links[0])).toBe('Continue on GitHub')
    expect(links[0].getAttribute('href')).toBe(submitArtUrl(ASKED['Common name'], ASKED.id))
    // The card's own name, with its apostrophe and its spaces escaped, and its id.
    expect(links[0].getAttribute('href'))
      .toBe('https://github.com/navarog/wingsearch/issues/new?template=bird-art.yml'
        + `&title=Bird%20art%3A%20The%20Spec%27s%20Bird&bird=The%20Spec%27s%20Bird&card=${ASKED.id}`)
    const address = new URL(links[0].href)
    expect([...address.searchParams.keys()]).toEqual(['template', 'title', 'bird', 'card'])
    // It leaves the site: a tab of its own, and nothing told to the other site about this page.
    expect(links[0].getAttribute('target')).toBe('_blank')
    expect(links[0].getAttribute('rel').split(' ')).toEqual(['noopener', 'noreferrer'])
    expect(links[0].getAttribute('aria-label')).toBe('Continue on GitHub (opens GitHub in a new tab)')
    // And under it the one line about the account.
    expect(text(el.querySelector('.account'))).toBe(ACCOUNT)
    expect(el.querySelector('.go').nextElementSibling).toBe(el.querySelector('.account'))
  })

  it('names the card in the form\'s address by its English name and its id, whatever the name is on the visitor\'s cards', () => {
    const el = show({ ...OF_THE_DATA, 'Common name': 'Prüfvogel' })

    expect(el.querySelector('a').getAttribute('href')).toBe(submitArtUrl(OF_THE_DATA['Common name'], OF_THE_DATA.id))
    expect(el.querySelector('a').getAttribute('href')).not.toContain(encodeURIComponent('Prüfvogel'))
    expect(text(el.querySelector('h2 .bird'))).toBe('Prüfvogel')
  })

  it('has one button, "Close", which asks to leave with its press and closes nothing itself', () => {
    const el = show()
    const buttons = el.querySelectorAll('button')

    expect(buttons.length).toBe(1)
    expect(text(buttons[0])).toBe('Close')
    expect(buttons[0].getAttribute('type')).toBe('button')
    const press = new MouseEvent('click', { bubbles: true })
    buttons[0].dispatchEvent(press)

    expect(leave).toHaveBeenCalledOnceWith(press)
    // Nothing else takes a press or a key: no field, no second link, no picture.
    expect(el.querySelector('input, select, textarea, img, picture, [tabindex]')).toBeNull()
  })

  it('cancels the repeats of an Enter that is held on "Close": the keyboard is on the sign again by then', () => {
    const button = show().querySelector('button')
    const key = (repeat: boolean) => {
      const event = new KeyboardEvent('keydown', { key: 'Enter', repeat, bubbles: true, cancelable: true })
      button.dispatchEvent(event)
      return event.defaultPrevented
    }

    expect(key(false)).toBe(false)
    expect(key(true)).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }))
  })

  it('tells the count without cookies the link\'s own name when the link is pressed, and nothing for "Close"', () => {
    const el = show()
    const link = el.querySelector('a')
    link.addEventListener('click', event => event.preventDefault())

    expect(used).not.toHaveBeenCalled()
    el.querySelector('button').click()
    expect(used).not.toHaveBeenCalled()

    link.click()

    expect(used.calls.allArgs()).toEqual([['art-wanted-form']])
    expect(link.getAttribute('appcount')).toBe('art-wanted-form')
    expect(el.querySelectorAll('[appcount]').length).toBe(1)
    expect(CONTROL_NAMES).toContain('art-wanted-form')
    expect(CONTROL_NAMES).toContain('art-wanted-sign')
  })

  it('follows the page to its next card', () => {
    const el = show(ASKED)

    card.set(UNLISTED)
    fixture.detectChanges()

    expect(text(el.querySelector('h2'))).toBe(`Draw this bird? ${UNLISTED['Common name']}`)
    expect(el.querySelector('a').getAttribute('href')).toBe(submitArtUrl(UNLISTED['Common name'], UNLISTED.id))
    expect(texts(el)).not.toContain(NO_PICTURE)
  })

  // A made-up German that has two of the place's rows and the bird's name.
  const GERMAN = { [STAYS_YOURS]: { Translated: 'Es bleibt deins, unter jeder der beiden Lizenzen.' }, Close: { Translated: 'Schließen' } }

  it('says in another language the rows the language has, and says of every other text that it is English', () => {
    const german: BirdCard = { ...ASKED, 'Common name': 'Prüfvogel', translated: ['Common name'] }
    const el = show(german)
    store.setState(state({ translatedContent: GERMAN, language: 'de' }))
    fixture.detectChanges()
    const marked = (part: Element) => [part.getAttribute('lang'), part.getAttribute('dir')]

    // The rows the language has are said in it and say nothing of a language.
    expect(text(el.querySelector('.yours'))).toBe('Es bleibt deins, unter jeder der beiden Lizenzen.')
    expect(marked(el.querySelector('.yours'))).toEqual([null, null])
    expect(text(el.querySelector('button'))).toBe('Schließen')
    expect(marked(el.querySelector('button'))).toEqual([null, null])
    // The bird's name is the visitor's cards' and says nothing either.
    expect(text(el.querySelector('h2 .bird'))).toBe('Prüfvogel')
    expect(marked(el.querySelector('h2 .bird'))).toEqual([null, null])
    // Every other text is English and says so on its own element.
    const english = [el.querySelector('h2 .kicker'), el.querySelector('.none'), el.querySelector('.what-for'), ...el.querySelectorAll('li'),
      el.querySelector('.statements'), el.querySelector('.next'), el.querySelector('.continue span'), el.querySelector('.account')]
    expect(english.length).toBe(11)
    for (const part of english) expect(marked(part)).withContext(text(part)).toEqual(['en', 'ltr'])
    expect(english.map(text)).toEqual([SIGN_WORDS, NO_PICTURE, WHAT_FOR, ...PICTURE, ...LICENCES, STATEMENTS, NEXT, CONTINUE, ACCOUNT])
    // The form's address holds nothing of the language: for a card of the data it is the card's
    // English name and its id, whatever the card is called on the visitor's cards.
    card.set({ ...OF_THE_DATA, 'Common name': 'Prüfvogel', translated: ['Common name'] })
    fixture.detectChanges()
    expect(text(el.querySelector('h2 .bird'))).toBe('Prüfvogel')
    expect(el.querySelector('a').getAttribute('href')).toBe(submitArtUrl(OF_THE_DATA['Common name'], OF_THE_DATA.id))
  })

  it('marks the bird\'s name as English where the language has no name for the bird', () => {
    const el = show(ASKED)
    store.setState(state({ translatedContent: GERMAN, language: 'de' }))
    fixture.detectChanges()

    expect(el.querySelector('h2 .bird').getAttribute('lang')).toBe('en')
  })

  it('has an address of its own under the card\'s: a word after the card\'s address, and nothing of the visitor', () => {
    expect(PLACE_FRAGMENT).toBe('draw-this-bird')
    expect(PLACE_FRAGMENT).toMatch(/^[a-z]+(-[a-z]+)*$/)
  })
})
