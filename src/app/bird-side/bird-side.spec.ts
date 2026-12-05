import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { BirdSideComponent } from './bird-side.component'
import { BIRD_SIDES, BirdSide, BirdSideService, Statement } from './bird-side.service'
import { TranslatePipe } from '../translate.pipe'
import Index from '../../assets/data/bird-side/index.json'
import Wrybill from '../../assets/data/bird-side/anarhynchus-frontalis.json'
import Peregrine from '../../assets/data/bird-side/falco-peregrinus.json'
import Acorn from '../../assets/data/bird-side/melanerpes-formicivorus.json'
import { birdCards } from '../store/card-data'

// The three pages as the site ships them. The template is drawn from the real files, so every branch
// of it that a page of the site takes is taken here.
const PAGES = [Wrybill, Peregrine, Acorn] as unknown as BirdSide[]
const STATE = { app: { bonusCards: [], birdCards: [], expansion: {}, translatedContent: {}, language: 'en' } }

// What a made text and a statement stand under on the page; what is outside all of them may only be
// the marks of a quotation and punctuation. e2e/bird-side.spec.ts holds the built site to the same.
const MARKS = '[data-fact], [data-passage], [data-source], [data-credit], [data-whose], [data-conv], [data-numlabel], '
  + '[data-looked], [data-axis], [data-card], [data-label]'
const LOOSE = /^[\s“”…·(),.;:—–-]*$/u
const outsideEveryMark = (root: Element): string[] => {
  const out: string[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode())
    if (!node.parentElement.closest(MARKS) && !LOOSE.test(node.textContent))
      out.push(node.textContent.trim())
  return out
}

describe('BirdSideService', () => {
  let http: HttpTestingController
  let sides: BirdSideService

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: BIRD_SIDES, useValue: { 'Anarhynchus frontalis': 'anarhynchus-frontalis' } },
      ],
    })
    http = TestBed.inject(HttpTestingController)
    sides = TestBed.inject(BirdSideService)
  })

  it('answers at once, and asks for nothing, for a bird without a bird side', () => {
    let answer: BirdSide | null | undefined
    sides.sideOf('Turdus migratorius').subscribe(side => answer = side)

    expect(answer).toBeNull()
    http.expectNone(() => true)
  })

  it('fetches a bird\'s file when its page asks, once for the session', () => {
    const answers: (BirdSide | null)[] = []
    sides.sideOf('Anarhynchus frontalis').subscribe(side => answers.push(side))
    http.expectOne('assets/data/bird-side/anarhynchus-frontalis.json').flush(Wrybill)
    sides.sideOf('Anarhynchus frontalis').subscribe(side => answers.push(side))

    http.expectNone(() => true)
    expect(answers.map(side => side?.bird)).toEqual(['Anarhynchus frontalis', 'Anarhynchus frontalis'])
  })

  it('answers with nothing when the file cannot be fetched, and asks again for the next page', () => {
    let answer: BirdSide | null | undefined
    sides.sideOf('Anarhynchus frontalis').subscribe(side => answer = side)
    http.expectOne('assets/data/bird-side/anarhynchus-frontalis.json').error(new ProgressEvent('error'))
    expect(answer).toBeNull()

    sides.sideOf('Anarhynchus frontalis').subscribe(side => answer = side)
    http.expectOne('assets/data/bird-side/anarhynchus-frontalis.json').flush(Wrybill)
    expect(answer.bird).toBe('Anarhynchus frontalis')
  })

  it('knows its birds by scientific names that cards have', () => {
    const names = new Set(birdCards.map(card => card['Scientific name']))
    for (const bird of Object.keys(Index.birds))
      expect(names.has(bird)).withContext(bird).toBe(true)
  })
})

describe('BirdSideComponent', () => {
  let fixture: ComponentFixture<BirdSideComponent>
  let store: MockStore

  const draw = (side: BirdSide, name = 'the card’s name'): HTMLElement => {
    fixture = TestBed.createComponent(BirdSideComponent)
    fixture.componentRef.setInput('side', side)
    fixture.componentRef.setInput('name', name)
    fixture.detectChanges()
    // In the document, so that the box can be opened and the focus can move.
    document.body.appendChild(fixture.nativeElement)
    return fixture.nativeElement
  }
  const box = (el: HTMLElement) => el.querySelector<HTMLDialogElement>('dialog.pop')
  const buttons = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('button.i'))
  // The browser tells of a closing in a task of its own.
  const closed = (dialog: HTMLDialogElement) =>
    new Promise<void>(resolve => dialog.addEventListener('close', () => resolve(), { once: true }))
  // What a press of the mouse or of a finger is made of: the button down, the button up, the click.
  const pressOn = (target: Element) => {
    for (const type of ['mousedown', 'mouseup', 'click'])
      target.dispatchEvent(new MouseEvent(type, { bubbles: true }))
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [BirdSideComponent, TranslatePipe],
      providers: [provideMockStore({ initialState: STATE }), TranslatePipe],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
  })

  afterEach(() => fixture?.nativeElement.remove())

  it('has its parts in one order, under one heading, on every page', () => {
    for (const side of PAGES) {
      const el = draw(side)
      const headings = Array.from(el.querySelectorAll('h1, h2, h3, h4')).map(h => `${h.tagName} ${h.textContent.trim()}`)
      expect(headings).withContext(side.bird).toEqual([
        'H2 The bird', 'H3 Fun facts', 'H3 What it eats', 'H3 How it’s built', 'H3 Where it lives', 'H3 The name', 'H3 Sources',
      ])
      expect(Array.from(el.querySelectorAll('section')).map(part => part.className.split(' ').pop())).withContext(side.bird)
        .toEqual(['p-fun', 'p-eats', 'p-built', 'p-lives', 'p-names', 'p-sources'])
      fixture.nativeElement.remove()
    }
  })

  it('draws no text outside a statement, a made text or a label', () => {
    for (const side of PAGES) {
      const el = draw(side)
      for (const button of buttons(el)) {
        // every box, too
        fixture.componentInstance.open(statementOf(side, button), { currentTarget: button } as unknown as Event)
        fixture.detectChanges()
        expect(outsideEveryMark(el)).withContext(`${side.bird}: ${button.getAttribute('aria-label')}`).toEqual([])
        box(el).close()
      }
      expect(outsideEveryMark(el)).withContext(side.bird).toEqual([])
      fixture.nativeElement.remove()
    }
  })

  it('finds a text outside every mark when there is one', () => {
    const el = draw(Wrybill as unknown as BirdSide)
    el.querySelector('.facts li').appendChild(document.createTextNode('It is the only bird of its kind.'))

    expect(outsideEveryMark(el)).toEqual(['It is the only bird of its kind.'])
  })

  it('names the bird\'s own bar with the name on its card', () => {
    const el = draw(Wrybill as unknown as BirdSide, 'Schiefschnabel')

    expect(el.querySelector('.p-built .ruler .r-row .r-name [data-card]').textContent).toBe('Schiefschnabel')
  })

  it('draws a bar as wide as the page\'s file says', () => {
    const el = draw(Wrybill as unknown as BirdSide)
    const bars = Array.from(el.querySelectorAll<HTMLElement>('.p-built .ruler [data-bar]'))

    expect(bars.map(bar => [bar.dataset.bar, bar.style.width])).toEqual(
      Wrybill.built.ruler.rows.map(row => [row.bar.entry, `${row.bar.width}%`]))
  })

  it('sends its labels through the translation, also when it arrives after the page was drawn', () => {
    const el = draw(Wrybill as unknown as BirdSide)
    expect(el.querySelector('.p-fun h3').textContent).toBe('Fun facts')

    store.setState({ app: { ...STATE.app, language: 'de', translatedContent: {
      'Fun facts': { Translated: 'Wissenswertes' }, 'Where this is from': { Translated: 'Woher das stammt' },
    } } })
    fixture.detectChanges()

    expect(el.querySelector('.p-fun h3').textContent).toBe('Wissenswertes')
    // The books' words are not translated, and a statement is not a label.
    expect(el.querySelector('.facts [data-fact]').textContent).toBe('Its bill curves to the right.')
    expect(buttons(el)[1].getAttribute('aria-label')).toBe('Woher das stammt: Its bill curves to the right.')
  })

  it('gives every "i" a name of its own, and hides what is only drawn', () => {
    for (const side of PAGES) {
      const el = draw(side)
      const names = buttons(el).map(button => button.getAttribute('aria-label'))

      expect(names.length).withContext(side.bird).toBeGreaterThan(20)
      expect(new Set(names).size).withContext(side.bird).toBe(names.length)
      expect(names.every(name => name.startsWith('Where this is from: ') && name.length > 22)).withContext(side.bird).toBe(true)
      expect(buttons(el).every(button => button.type === 'button' && button.getAttribute('aria-haspopup') === 'dialog')).toBe(true)
      // The icons and the ruler's numbers are for the eye; the words beside them say the same.
      expect(Array.from(el.querySelectorAll('svg, .r-axis')).every(drawn => drawn.getAttribute('aria-hidden') === 'true')).toBe(true)
      fixture.nativeElement.remove()
    }
  })

  it('holds a picture\'s place at its shape, says what it shows, and puts the picture in once the place is near', async () => {
    const el = draw(Acorn as unknown as BirdSide)
    const places = Array.from(el.querySelectorAll<HTMLElement>('.mat [data-place]'))
    const pictures = [Acorn.fun.picture, Acorn.built.picture]

    // Drawn, and not yet seen: no picture is asked for, and the place carries the description.
    expect(el.querySelectorAll('img').length).toBe(0)
    const held = (place: HTMLElement) =>
      [place.dataset.place, place.getAttribute('role'), place.getAttribute('aria-label'), place.style.aspectRatio]
    expect(places.map(held)).toEqual(pictures.map(picture => [picture.figure, 'img', picture.alt, `${picture.width} / ${picture.height}`]))

    // One place at a time: a picture whose place only passes by is not asked for.
    for (const place of places) {
      place.scrollIntoView()
      for (let i = 0; i < 100 && !place.querySelector('img'); i++) {
        await new Promise(resolve => setTimeout(resolve, 25))
        fixture.detectChanges()
      }
    }

    const drawn = Array.from(el.querySelectorAll<HTMLImageElement>('.mat [data-place] > img'))
    expect(drawn.map(picture => [picture.getAttribute('src'), picture.alt, picture.getAttribute('width'), picture.getAttribute('height')]))
      .toEqual(pictures.map(picture => [`assets/bird-side/${picture.figure}.webp`, picture.alt, `${picture.width}`, `${picture.height}`]))
    // The description is the picture's own now, and is not said twice.
    expect(places.map(place => [place.getAttribute('role'), place.getAttribute('aria-label')])).toEqual([[null, null], [null, null]])
    expect(pictures.every(picture => picture.alt.length > 30)).toBe(true)
  })

  it('asks for every picture when the page is about to be printed', () => {
    const el = draw(Acorn as unknown as BirdSide)
    expect(el.querySelectorAll('img').length).toBe(0)

    window.dispatchEvent(new Event('beforeprint'))
    fixture.detectChanges()

    expect(Array.from(el.querySelectorAll('.mat [data-place] > img')).map(picture => picture.getAttribute('src')))
      .toEqual([Acorn.fun.picture, Acorn.built.picture].map(picture => `assets/bird-side/${picture.figure}.webp`))
  })

  it('opens a statement\'s passage in a box named after the statement, with "Close" first, and gives the focus back', async () => {
    const el = draw(Wrybill as unknown as BirdSide)
    const button = buttons(el).find(b => b.getAttribute('aria-label') === 'Where this is from: Its bill curves to the right.')
    button.focus()
    button.click()
    fixture.detectChanges()

    const dialog = box(el)
    expect(dialog.open).toBe(true)
    expect(dialog.matches(':modal')).toBe(true)
    expect(dialog.getAttribute('aria-label')).toBe('Where this is from: Its bill curves to the right.')
    expect(document.activeElement).toBe(dialog.querySelector('button.shut'))
    expect(dialog.querySelector('button.shut').textContent).toBe('Close')
    // "Close" stands above the text and outside what scrolls.
    expect(dialog.querySelector('.pop-head button.shut')).not.toBeNull()
    expect(dialog.querySelector('.pop-body button.shut')).toBeNull()
    expect(Array.from(dialog.querySelectorAll('blockquote [data-passage]')).map(words => words.textContent)).toEqual(
      Wrybill.fun.facts[0].head.info.refs.map(ref => Wrybill.passages[ref].words.text))
    // The link to the scan leaves the site as the site's other outward links do.
    const scan = dialog.querySelector<HTMLAnchorElement>('.src a')
    expect([scan.target, scan.rel, scan.href]).toEqual(['_blank', 'noopener noreferrer', Wrybill.passages.right.scan])

    const done = closed(dialog)
    dialog.querySelector<HTMLButtonElement>('button.shut').click()
    await done
    fixture.detectChanges()

    expect(dialog.open).toBe(false)
    expect(dialog.querySelector('.pop-body')).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  it('keeps Escape in the box to itself, and a click beside the box closes it and nothing else', async () => {
    const el = draw(Wrybill as unknown as BirdSide)
    const heard = { keys: 0, clicks: 0 }
    const onKey = () => heard.keys++
    const onClick = () => heard.clicks++
    document.body.addEventListener('keydown', onKey)
    document.body.addEventListener('click', onClick)
    buttons(el)[1].click()
    heard.clicks = 0
    fixture.detectChanges()
    const dialog = box(el)

    dialog.querySelector('button.shut').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(heard.keys).toBe(0)
    // Any other key is the page's to hear.
    dialog.querySelector('button.shut').dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))
    expect(heard.keys).toBe(1)

    // A press on the box's own ground is a press beside it: the backdrop is the dialog itself.
    pressOn(dialog.querySelector('.pop-body'))
    expect(dialog.open).toBe(true)
    const done = closed(dialog)
    pressOn(dialog)
    await done
    expect(dialog.open).toBe(false)
    expect(heard.clicks).toBe(0)

    document.body.removeEventListener('keydown', onKey)
    document.body.removeEventListener('click', onClick)
  })

  it('leaves the box open when a press only began or only ended beside it', async () => {
    const el = draw(Wrybill as unknown as BirdSide)
    buttons(el)[1].click()
    fixture.detectChanges()
    const dialog = box(el)
    const text = dialog.querySelector('.pop-body')
    const fire = (target: Element, type: string) => target.dispatchEvent(new MouseEvent(type, { bubbles: true }))

    // A selection dragged out of the text and let go beside the box. A browser reports such a click
    // on the nearest element that holds both ends of the drag, and that is the dialog.
    fire(text, 'mousedown')
    fire(dialog, 'mouseup')
    fire(dialog, 'click')
    expect(dialog.open).toBe(true)
    // One begun beside the box and let go on its text.
    fire(dialog, 'mousedown')
    fire(text, 'mouseup')
    fire(dialog, 'click')
    expect(dialog.open).toBe(true)
    // A drag is forgotten with its click: the next whole press beside the box closes it.
    const done = closed(dialog)
    pressOn(dialog)
    await done
    expect(dialog.open).toBe(false)
  })

  it('hands the keys that scroll from "Close" to the text of the box, and no other key', () => {
    const el = draw(Wrybill as unknown as BirdSide)
    buttons(el)[1].click()
    fixture.detectChanges()
    const dialog = box(el)
    const shut = dialog.querySelector('button.shut')
    const text = dialog.querySelector<HTMLElement>('.pop-body')
    const scrolled = spyOn(text, 'scrollTo')
    // True when the key was taken from the browser.
    const press = (target: Element, key: KeyboardEventInit) => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...key })
      target.dispatchEvent(event)
      return event.defaultPrevented
    }

    expect(['End', 'Home', 'PageDown', 'ArrowUp'].map(key => press(shut, { key }))).toEqual([true, true, true, true])
    expect(scrolled).toHaveBeenCalledTimes(4)
    // A key that does not scroll, one that is another command with Ctrl held, and one pressed in the
    // text itself, which the browser scrolls, are left alone.
    expect([press(shut, { key: 'a' }), press(shut, { key: 'End', ctrlKey: true }), press(text, { key: 'End' })])
      .toEqual([false, false, false])
    expect(scrolled).toHaveBeenCalledTimes(4)
    dialog.close()
  })

  it('keeps the text of a box that is opened again before the browser has told of its closing', async () => {
    const el = draw(Wrybill as unknown as BirdSide)
    const [, first, second] = buttons(el)
    first.click()
    fixture.detectChanges()
    const dialog = box(el)
    const done = closed(dialog)
    dialog.close()
    second.click()
    await done
    fixture.detectChanges()

    expect(dialog.open).toBe(true)
    expect(dialog.querySelector('.pop-body [data-passage]')).not.toBeNull()
    expect(dialog.getAttribute('aria-label')).toBe(second.getAttribute('aria-label'))
  })

  it('shows what was read for, where nothing was found, and the book\'s own figure behind a number and not behind a sentence', () => {
    const open = (el: HTMLElement, name: string) => {
      buttons(el).find(b => b.getAttribute('aria-label') === `Where this is from: ${name}`).click()
      fixture.detectChanges()
      return box(el)
    }
    const el = draw(Wrybill as unknown as BirdSide)

    const none = open(el, 'No book we have read gives its weight.')
    expect(none.querySelector('.kicker').textContent).toBe('Read for it, and not found')
    expect(none.querySelector('[data-looked]').textContent).toBe(Wrybill.built.cells[2].statement.info.looked.text)
    expect(none.querySelector('blockquote')).toBeNull()
    none.close()

    const figure = open(el, '20.3 cm')
    expect(figure.querySelector('[data-conv]').textContent)
      .toBe('The book’s own figure: 8 inches. 1 inch = 2.54 cm, so 8 × 2.54 = 20.3 cm.')
    expect(figure.querySelector('.conv [data-numlabel]').textContent).toBe('Total length')
    figure.close()
    fixture.nativeElement.remove()

    // A plain sentence that rests on the passage of a number shows the passage and no figure: the
    // sentence is not a number. The falcon's page has such a sentence.
    const falcon = draw(Peregrine as unknown as BirdSide)
    expect(Peregrine.passages.len.figure.text).toContain('19.00 inches')
    const sentence = open(falcon, 'Its size varies a great deal. Males…')
    expect(sentence.querySelector('[data-passage]').textContent).toBe(Peregrine.passages.len.words.text)
    expect(sentence.querySelector('[data-conv]')).toBeNull()
    expect(sentence.querySelector('.conv')).toBeNull()
  })

  it('closes a box that belongs to the bird before when the page moves to the next bird', () => {
    const el = draw(Wrybill as unknown as BirdSide)
    buttons(el)[1].click()
    fixture.detectChanges()
    expect(box(el).open).toBe(true)

    fixture.componentRef.setInput('side', Peregrine as unknown as BirdSide)
    fixture.detectChanges()

    expect(box(el).open).toBe(false)
  })

  // The statement an "i" belongs to: the one whose name the button carries.
  function statementOf(side: BirdSide, button: HTMLButtonElement): Statement {
    const name = button.getAttribute('aria-label').replace('Where this is from: ', '')
    let hit: Statement
    const walk = (o: unknown) => {
      if (!o || typeof o !== 'object' || hit)
        return
      const s = o as Statement
      if (s.fact && s.info?.of === name)
        hit = s
      else
        Object.values(o).forEach(walk)
    }
    walk(side)
    return hit
  }
})
