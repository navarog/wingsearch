import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { of } from 'rxjs'
import { CORRECT_TEMPLATE, correctPageUrl } from '../bird-page-forms/bird-page-forms'
import { PAGE_FORMS, PART_SOURCE } from '../count-families'
import { CountService } from '../count.service'
import { englishText } from '../store/english-card'
import { TranslatePipe } from '../translate.pipe'
import { BirdSideComponent } from './bird-side.component'
import { readPart } from './bird-side-markup'
import { BirdSide, PART_SHEET_LOADER } from './bird-side.service'
import { PART_WORDS, PROPOSE_FORM, PROPOSE_LINK } from './part-words'

// A part that is not written. Where nothing was found for a part of a bird's page, the page shows the
// part's heading and one fixed line in the part's place, and no address: the section says which part
// it is (`data-unwritten`) and names the form's file (`data-propose`). The frame adds the way to the
// form after the line. These specs hold that link on made-up parts with one, two and no such section:
// where it stands, where it leads, what a screen reader is told, that its words follow the language,
// and that a press on it is told to the count as a press on a way to the correcting form, which the
// line after the part is too, and not as a press on a source of the part.
const LINE = 'Not written yet: no free source was found for this part.'
const unwritten = (key: string, title: string, form = CORRECT_TEMPLATE, more = '') =>
  `<section class="part sx-part sx-${key} sx-unwritten${more}" id="${key}" data-unwritten="${key}" data-propose="${form}">`
  + `<h2 data-label>${title}</h2><p class="sx-unwritten-line"><span data-label>${LINE}</span></p></section>`
const standing = (key: string, title: string, fact: string) =>
  `<section class="part sx-part sx-${key}" id="${key}" data-top="${key}"><h2 data-label>${title}</h2>`
  + `<p class="sx-line"><span class="st" data-fact="${fact}">It is made up.</span></p></section>`
const SOURCES = '<section class="part p-sources sx-sources" id="sources" data-top="sources"><h2 data-label>Sources</h2>'
  + '<p class="src"><a href="https://archive.org/details/made-up" data-label>The scan</a></p></section>'
const part = (...sections: string[]) => '<main class="bird sx" id="the-bird" data-top="bird"><p class="kicker" data-label>The bird</p>'
  + '<nav class="sx-jump" aria-label="On this page"><a href="#lead" data-label>A bird nobody has seen</a></nav>'
  + standing('lead', 'A bird nobody has seen', 'one') + sections.join('') + SOURCES + '</main>'
const side = (...sections: string[]): BirdSide => ({
  bird: 'Avis ficta', slug: 'made-up', sheets: ['sheet-sections-unwritten'], boxes: '', part: part(...sections),
  labels: ['The bird', 'On this page', 'Habitat', 'Nesting', 'Sources', 'The scan', LINE],
})
const ONE = side(unwritten('habitat', 'Habitat', CORRECT_TEMPLATE, ' sx-wide'), standing('food', 'Food', 'two'))
const TWO = side(unwritten('habitat', 'Habitat'), standing('food', 'Food', 'two'), unwritten('nesting', 'Nesting'))
const NONE = side(standing('habitat', 'Habitat', 'two'))
const STATE = { app: { bonusCards: [], birdCards: [], expansion: {}, translatedContent: {}, language: 'en' } }
// A card of the site: the form is told its English name and its number.
const CARD = 2
const NAME = englishText(CARD, 'Common name')

describe('a part of a bird’s page that is not written', () => {
  let fixture: ComponentFixture<BirdSideComponent>
  let host: HTMLElement
  let store: MockStore
  let used: jasmine.Spy
  let said: jasmine.Spy

  beforeEach(() => {
    used = jasmine.createSpy('used')
    said = spyOn(console, 'error')
    TestBed.configureTestingModule({
      declarations: [BirdSideComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideMockStore({ initialState: STATE }), TranslatePipe,
        { provide: PART_SHEET_LOADER, useValue: () => of(true) },
        { provide: CountService, useValue: { used } },
      ],
    })
    store = TestBed.inject(MockStore)
    fixture = TestBed.createComponent(BirdSideComponent)
    host = fixture.nativeElement
    document.body.appendChild(host)
    // No press may take the spec's page anywhere or open a tab: the frame has heard it by then.
    host.addEventListener('click', event => event.preventDefault())
  })

  afterEach(() => {
    fixture.destroy()
    host.remove()
  })

  const draw = (drawn: BirdSide | null, card: number | null = CARD) => {
    fixture.componentRef.setInput('card', card)
    fixture.componentRef.setInput('side', drawn)
    fixture.detectChanges()
  }
  const speak = (translated: Record<string, string>, language = 'de') => {
    const translatedContent = Object.fromEntries(Object.entries(translated).map(([k, v]) => [k, { Translated: v }]))
    store.setState({ app: { ...STATE.app, translatedContent, language } })
    fixture.detectChanges()
    TestBed.tick()
  }
  const links = () => Array.from(host.querySelectorAll<HTMLAnchorElement>(`a.${PROPOSE_LINK}`))
  const press = (on: Element) => on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))

  it('has a card of the site to name on the form', () => {
    expect(NAME).toBe('Acorn Woodpecker')
  })

  it('gets one link, after the page’s fixed line and inside the part’s section, which leads to the form with the card filled in', () => {
    draw(ONE)

    expect(said).not.toHaveBeenCalled()
    expect(links().length).toBe(1)
    const [link] = links()
    // The section holds its heading, the page's line and then the frame's line with the link: nothing else, in that order.
    const section = host.querySelector('section[data-unwritten="habitat"]')
    expect(Array.from(section.children).map(child => `${child.localName}.${child.className}`))
      .toEqual(['h2.', 'p.sx-unwritten-line', 'p.part-proposal'])
    expect(link.parentElement as Element).toBe(section.lastElementChild)
    expect(section.querySelector('.sx-unwritten-line').textContent).toBe(LINE)
    // Where it leads: the form that corrects or adds to a bird's page, told the card's English name and its number.
    expect(link.getAttribute('href')).toBe(correctPageUrl(NAME, CARD))
    expect(link.getAttribute('href')).toBe('https://github.com/navarog/wingsearch/issues/new?template=bird-page-correction.yml'
      + '&title=Bird%20page%20correction%3A%20Acorn%20Woodpecker&bird=Acorn%20Woodpecker&card=2')
    // It leaves the site as the page's other link to a form does: in a tab of its own, told nothing of this page.
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    // Its words are the site's, and a screen reader is told the part with them.
    expect(link.textContent).toBe('Propose this part')
    expect(link.textContent).toBe(PART_WORDS.propose)
    expect(link.getAttribute('aria-label')).toBe('Propose this part: Habitat (opens GitHub in a new tab)')
    expect(link.hasAttribute('lang')).toBe(false)
  })

  it('takes the keyboard: it is a link with an address, in the order of the page', () => {
    draw(TWO)

    const stops = Array.from(host.querySelectorAll<HTMLElement>('a[href], button')).filter(control => control.tabIndex === 0)
    expect(stops.map(control => control.className || control.getAttribute('href').split('#')[1] || 'a source'))
      .toEqual(['lead', PROPOSE_LINK, PROPOSE_LINK, 'a source'])
    links()[1].focus()
    expect(document.activeElement).toBe(links()[1])
  })

  it('gets a link for each such part, each after its own line and named after its own part', () => {
    draw(TWO)

    expect(links().map(link => link.getAttribute('aria-label')))
      .toEqual(['Propose this part: Habitat (opens GitHub in a new tab)', 'Propose this part: Nesting (opens GitHub in a new tab)'])
    expect(links().map(link => link.closest('section').id)).toEqual(['habitat', 'nesting'])
    expect(links().map(link => link.parentElement.previousElementSibling.className)).toEqual(['sx-unwritten-line', 'sx-unwritten-line'])
    // One address for both: the form asks which part.
    expect(new Set(links().map(link => link.getAttribute('href')))).toEqual(new Set([correctPageUrl(NAME, CARD)]))
    // A part that stands has none.
    expect(host.querySelector('#food a, #lead a')).toBeNull()
  })

  it('adds nothing to a page whose parts all stand: the part is the part as its file has it', () => {
    draw(NONE)

    expect(links()).toEqual([])
    expect(host.querySelector('.part-proposal')).toBeNull()
    const read = new DOMParser().parseFromString(`<!doctype html><body>${NONE.part}`, 'text/html').body
    const tags = (root: Element) => Array.from(root.querySelectorAll('*')).map(e => e.localName)
    expect(tags(host)).toEqual(tags(read))
    expect(host.textContent).toBe(read.textContent)
  })

  it('adds one element and one link to the part’s own markup, and changes nothing else of it', () => {
    draw(TWO)

    const read = new DOMParser().parseFromString(`<!doctype html><body>${TWO.part}`, 'text/html').body
    const own = (root: Element) => Array.from(root.querySelectorAll('*')).filter(e => !e.closest('.part-proposal'))
      .map(e => `${e.localName}|${e.getAttribute('class')}|${e.children.length ? '' : e.textContent}`)
    const withoutTheFrames = (root: Element) => own(root).map(line => line.replace(/\|\d*$/, ''))
    expect(withoutTheFrames(host)).toEqual(withoutTheFrames(read))
    expect(host.querySelectorAll('.part-proposal, .part-proposal *').length).toBe(4)
    // The markup that came in holds no address of the form, and what was read of it is let in as it is.
    expect(TWO.part).not.toContain('github.com')
    expect(readPart(TWO.part).refused).toBeNull()
  })

  it('is not drawn where the section names another form than the one this site has, or where the part is drawn for no card', () => {
    draw(side(unwritten('habitat', 'Habitat', 'another-form.yml')))
    expect(links()).toEqual([])
    expect(host.querySelector('.sx-unwritten-line').textContent).toBe(LINE)

    draw(ONE, null)
    expect(links()).toEqual([])
    expect(host.querySelector('.sx-unwritten-line').textContent).toBe(LINE)
    // (The frame draws when it is handed a part, and a page hands it the card with the part.)
    draw({ ...ONE })
    expect(links().length).toBe(1)
  })

  it('is taken away with the part, and made anew for the next bird with that bird’s card', () => {
    draw(TWO)
    draw(ONE, 182)
    expect(links().map(link => link.getAttribute('href'))).toEqual([correctPageUrl(englishText(182, 'Common name'), 182)])

    draw(null)
    expect(host.childNodes.length).toBe(0)
  })

  it('says its words in the site’s language once the language has them, and names the part as the heading reads then', () => {
    draw(ONE)
    const [link] = links()

    speak({ [PART_WORDS.propose]: 'Diesen Teil vorschlagen', Habitat: 'Lebensraum' })
    expect(link.textContent).toBe('Diesen Teil vorschlagen')
    expect(link.getAttribute('lang')).toBe('de')
    // The words about the tab are English until the language has them too.
    expect(link.getAttribute('aria-label')).toBe('Diesen Teil vorschlagen: Lebensraum (opens GitHub in a new tab)')

    speak({
      [PART_WORDS.propose]: 'Diesen Teil vorschlagen', Habitat: 'Lebensraum', [PART_WORDS.opens]: 'öffnet GitHub in einem neuen Tab',
    })
    expect(link.getAttribute('aria-label')).toBe('Diesen Teil vorschlagen: Lebensraum (öffnet GitHub in einem neuen Tab)')
    // The address holds the card and nothing of the visitor: it is the same in every language.
    expect(link.getAttribute('href')).toBe(correctPageUrl(NAME, CARD))

    // A language that lacks the words shows them in English, inside the part that says English: no mark of its own.
    speak({})
    expect(link.textContent).toBe('Propose this part')
    expect(link.hasAttribute('lang')).toBe(false)
    expect(link.getAttribute('aria-label')).toBe('Propose this part: Habitat (opens GitHub in a new tab)')
  })

  it('tells the count the forms’ name and the form it leads to when it is pressed, and never a source of the part', () => {
    draw(TWO)

    // The word is the count's own for the form that corrects a page, which is the form the link opens.
    expect(PROPOSE_FORM).toBe('correct')
    expect(PAGE_FORMS).toContain(PROPOSE_FORM)
    expect(links()[0].getAttribute('href')).toContain(`template=${CORRECT_TEMPLATE}`)

    press(links()[0])
    expect(used.calls.allArgs()).toEqual([['bird-page-form', PROPOSE_FORM]])
    // Each link says the same: the service is what sends a name once for a page load.
    press(links()[1])
    expect(used.calls.allArgs()).toEqual([['bird-page-form', PROPOSE_FORM], ['bird-page-form', PROPOSE_FORM]])
    // The row that holds a link is no link: a press beside the link says nothing.
    press(host.querySelector('.part-proposal'))
    expect(used).toHaveBeenCalledTimes(2)

    // A source of the same part is still told as a source, and so is a name of the row.
    press(host.querySelector('.src a'))
    press(host.querySelector('.sx-jump a'))
    expect(used.calls.allArgs().slice(2)).toEqual([['link-source', PART_SOURCE], ['bird-part-jump', 'lead']])
  })
})
