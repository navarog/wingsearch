import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { Observable, Subject, of } from 'rxjs'
import { BirdSideComponent } from './bird-side.component'
import { ATTRIBUTES, ELEMENTS, MAP_PROPERTIES, readBase, readPart } from './bird-side-markup'
import { BIRD_SIDES, BirdSide, BirdSideService, MAP_BASE, PART_SHEET_LOADER } from './bird-side.service'
import { BirdTextsFile, INLINE, NEVER_MARKS, TEXT_MARKS, fitsText, readTexts, textsIn } from './bird-texts'
import { BirdTextsNoteComponent } from './bird-texts-note.component'
import { WHOLE_WITHIN } from '../bird-card/bird-card-detail/bird-card-detail.component'
import { BirdTexts, HAS_PAGES, TEXTS_WITHIN } from './bird-texts.service'
import { BIRD_TEXTS_WORDS } from './bird-texts-words'
import Fixture from './bird-texts.fixture.json'
import { BirdSightings } from '../bird-sightings/bird-sightings.service'
import { CorrectionComponent, NEW_TAB } from '../correction/correction.component'
import { CountService } from '../count.service'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import Index from '../../assets/data/bird-side/index.json'
import Swan from '../../assets/data/bird-side/trumpeter-swan.json'
import Junglefowl from '../../assets/data/bird-side/red-junglefowl.json'
import Frogmouth from '../../assets/data/bird-side/sri-lanka-frogmouth.json'
import { initialState } from '../store/app.reducer'

// Three parts as the site ships them, and a made-up one that is small enough to read: the shape of a
// part (the row of part names, a statement with its "i", a picture, a map, a link to a scan, a box).
const SHIPPED = [Swan, Junglefowl, Frogmouth] as BirdSide[]
const PART = '<main class="bird sx" id="the-bird" data-top="bird">'
  + '<p class="kicker" data-label>The bird</p>'
  + '<nav class="sx-jump" aria-label="On this page"><a href="#lead" data-label>A bird nobody has seen</a>'
  + '<a href="#range" data-label>Range</a></nav>'
  + '<section class="part sx-part sx-lead first" id="lead" data-top="lead"><h2 data-label>A bird nobody has seen</h2>'
  + '<p class="sx-line"><span class="st" data-fact="one">It is made up.</span><span class="tie"> <button type="button" class="i" '
  + 'popovertarget="p-made-up-one" aria-label="Where this is from: It is made up."><span aria-hidden="true" data-label>i</span>'
  + '</button></span></p><figure class="hero"><div class="mat">'
  + '<img width="640" height="464" data-figure="made-up-fig1" alt="A made-up picture."></div></figure></section>'
  + '<section class="part sx-part sx-range" id="range" data-top="range"><h2 data-label>Range</h2>'
  + '<svg id="map-made-up" class="rangemap" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" role="img" '
  + 'aria-labelledby="map-made-up-t">'
  + '<title id="map-made-up-t">Map. Lives: nowhere.</title><style>#map-made-up-b :is(#a-AAA){fill:var(--map-lives)}</style>'
  + '<g id="map-made-up-b" class="rm-b">\n<!--base--><!--/base-->\n</g><use href="#map-made-up-b" x="-3600"/></svg>'
  + '<p class="src"><a href="https://archive.org/details/made-up" data-label>The scan</a></p></section></main>'
const BOXES = '<div popover id="p-made-up-one" class="pop" aria-label="Where this is from: It is made up.">'
  + '<button type="button" class="shut" popovertarget="p-made-up-one" popovertargetaction="hide" data-label>Close</button>'
  + '<p class="kicker" data-label>The book’s words</p><blockquote data-passage="one">made up</blockquote></div>'
const MADE_UP: BirdSide = {
  bird: 'Avis ficta', slug: 'made-up', sheets: ['sheet-page-lines'],
  labels: ['The bird', 'On this page', 'Range', 'i', 'The scan', 'Close', 'The book’s words'], part: PART, boxes: BOXES,
}
const BASE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">\n<!-- lands -->\n<style>.coast path{fill:#eee}</style>\n'
  + '<!--base-->\n<g class="coast" transform="scale(.1)">\n<path id="a-coast" d="M0 0l9 9z"/>\n</g>\n'
  + '<g class="land"><path id="a-AAA" d="M0 0l5 5z"/></g>\n<!--/base-->\n</svg>\n'
const STATE = { app: { bonusCards: [], birdCards: [], expansion: {}, translatedContent: {}, language: 'en' } }

// The made-up bird's texts in a language, as the builder of the pages files writes a bird's file
// (scripts/i18n/pages.mjs): a title and a statement by a machine. And the same bird with a statement
// that holds what makes a part of it small, as a figure's unit is.
const TEXTS: BirdTextsFile = {
  bird: 'Avis ficta', rest: 0,
  texts: {
    fact: { 'It is made up.': { t: 'Er ist erfunden.', m: true } },
    label: { 'A bird nobody has seen': { t: 'Ein Vogel, den niemand sah', m: true } },
  },
}
const FIGURE = '<small class="q">about </small>12<small> cm</small>'
const FIGURE_DE = '<small class="q">etwa </small>12<small> cm</small>'
const WITH_FIGURE: BirdSide = { ...MADE_UP, part: PART.replace('<figure class="hero">',
  `<p class="sx-line"><span class="st" data-fact="two">${FIGURE}</span></p><figure class="hero">`) }
/** The site in a language whose file names the birds `named` as the ones it has texts of. */
const inLanguage = (language: string, named: string[] | null = ['made-up'], translated: Record<string, string> = {}) => ({ app: {
  ...STATE.app, language,
  translatedContent: Object.fromEntries(Object.entries(translated).map(([k, v]) => [k, { Translated: v }])),
  parameters: named ? { [HAS_PAGES]: { Value: named } } : {},
} })
const TEXTS_FILE = 'assets/data/bird-texts/de/made-up.json'

describe('BirdSideService', () => {
  let http: HttpTestingController
  let sides: BirdSideService
  let sheet: Subject<boolean>
  let sheetsAsked: number
  let store: MockStore
  const FILE = 'assets/data/bird-side/made-up.json'

  beforeEach(() => {
    sheetsAsked = 0
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideMockStore({ initialState: STATE }),
        { provide: BIRD_SIDES, useValue: { 'Avis ficta': 'made-up', 'Avis altera': 'another' } },
        { provide: PART_SHEET_LOADER, useValue: (): Observable<boolean> => {
          sheetsAsked++
          sheet = new Subject<boolean>()
          return sheet
        } },
      ],
    })
    http = TestBed.inject(HttpTestingController)
    store = TestBed.inject(MockStore)
    sides = TestBed.inject(BirdSideService)
  })

  const arrives = (there = true) => { sheet.next(there); sheet.complete() }

  it('answers at once, and asks for nothing, for a bird without the part', () => {
    let answer: BirdSide | null | undefined
    sides.sideOf('Turdus migratorius').subscribe(side => answer = side)

    expect(answer).toBeNull()
    http.expectNone(() => true)
    expect(sheetsAsked).toBe(0)
  })

  it('fetches a bird’s file and the part’s style sheet when its page asks, each once for the session', () => {
    const answers: (BirdSide | null)[] = []
    sides.sideOf('Avis ficta').subscribe(side => answers.push(side))
    http.expectOne(FILE).flush(MADE_UP)
    // Not without the sheet: a part drawn before it would be bare text, laid out anew when it came.
    expect(answers).toEqual([])
    arrives()
    sides.sideOf('Avis ficta').subscribe(side => answers.push(side))
    sides.sideOf('Avis altera').subscribe(side => answers.push(side))
    http.expectOne('assets/data/bird-side/another.json').flush({ ...MADE_UP, bird: 'Avis altera' })

    http.expectNone(() => true)
    expect(sheetsAsked).toBe(1)
    expect(answers.map(side => side?.bird)).toEqual(['Avis ficta', 'Avis ficta', 'Avis altera'])
  })

  it('answers with nothing when the file cannot be fetched, and asks again for the next page', () => {
    let answer: BirdSide | null | undefined
    sides.sideOf('Avis ficta').subscribe(side => answer = side)
    http.expectOne(FILE).error(new ProgressEvent('error'))
    arrives()
    expect(answer).toBeNull()

    sides.sideOf('Avis ficta').subscribe(side => answer = side)
    http.expectOne(FILE).flush(MADE_UP)
    expect(answer.bird).toBe('Avis ficta')
    expect(sheetsAsked).toBe(1)
  })

  it('answers with nothing when the style sheet cannot be had, and asks for it again for the next page', () => {
    let answer: BirdSide | null | undefined
    sides.sideOf('Avis ficta').subscribe(side => answer = side)
    http.expectOne(FILE).flush(MADE_UP)
    arrives(false)
    expect(answer).toBeNull()

    sides.sideOf('Avis ficta').subscribe(side => answer = side)
    http.expectOne(FILE).flush(MADE_UP)
    arrives()
    expect(answer.bird).toBe('Avis ficta')
    expect(sheetsAsked).toBe(2)
  })

  describe('in a language of the site', () => {
    it('asks for the bird’s file alone where the language has no texts of the part, or none of this bird', () => {
      const answers: (BirdSide | null)[] = []
      for (const state of [inLanguage('de', null), inLanguage('de', []), inLanguage('de', ['another']), inLanguage('en')]) {
        store.setState(state)
        sides.sideOf('Avis ficta').subscribe(side => answers.push(side))
      }
      http.expectOne(FILE).flush(MADE_UP)
      arrives()

      http.expectNone(() => true)
      expect(answers.map(side => side?.bird)).toEqual(['Avis ficta', 'Avis ficta', 'Avis ficta', 'Avis ficta'])
    })

    it('asks for the bird’s texts with its file where the language names the bird, once, and hands the part out when both are here', () => {
      store.setState(inLanguage('de'))
      const answers: (BirdSide | null)[] = []
      sides.sideOf('Avis ficta').subscribe(side => answers.push(side))
      http.expectOne(FILE).flush(MADE_UP)
      arrives()
      // Not without its texts: the part would be drawn in English and then again.
      expect(answers).toEqual([])
      http.expectOne(TEXTS_FILE).flush(TEXTS)
      expect(answers.map(side => side?.bird)).toEqual(['Avis ficta'])

      sides.sideOf('Avis ficta').subscribe(side => answers.push(side))
      http.expectNone(() => true)
      expect(answers.length).toBe(2)
      expect(TestBed.inject(BirdTexts).of('made-up').texts.get('fact').get('It is made up.')).toEqual({ t: 'Er ist erfunden.', m: true })
    })

    it('hands the part out without its texts when their file cannot be had, and asks for it again for the next page', () => {
      store.setState(inLanguage('de'))
      const answers: (BirdSide | null)[] = []
      sides.sideOf('Avis ficta').subscribe(side => answers.push(side))
      http.expectOne(FILE).flush(MADE_UP)
      arrives()
      http.expectOne(TEXTS_FILE).error(new ProgressEvent('error'))
      expect(answers.map(side => side?.bird)).toEqual(['Avis ficta'])
      // The part that is drawn does not ask again by itself.
      expect(TestBed.inject(BirdTexts).of('made-up')).toBeNull()
      http.expectNone(() => true)

      sides.sideOf('Avis ficta').subscribe(side => answers.push(side))
      http.expectOne(TEXTS_FILE).flush(TEXTS)
      expect(answers.length).toBe(2)
      expect(TestBed.inject(BirdTexts).of('made-up')).not.toBeNull()
    })

    it('does not wait for the texts longer than a page waits for anything, and has them when they come', fakeAsync(() => {
      // One length: a page shows what it has after its three seconds, and the part is not kept from it longer.
      expect(TEXTS_WITHIN).toBe(WHOLE_WITHIN)
      store.setState(inLanguage('de'))
      const answers: (BirdSide | null)[] = []
      sides.sideOf('Avis ficta').subscribe(side => answers.push(side))
      http.expectOne(FILE).flush(MADE_UP)
      arrives()
      tick(TEXTS_WITHIN - 1)
      expect(answers).toEqual([])
      tick(1)
      expect(answers.map(side => side?.bird)).toEqual(['Avis ficta'])
      // The request goes on: the part shows the texts where they stand when it answers.
      expect(TestBed.inject(BirdTexts).of('made-up')).toBeNull()
      http.expectOne(TEXTS_FILE).flush(TEXTS)
      expect(TestBed.inject(BirdTexts).of('made-up')).not.toBeNull()
    }))

    it('asks for a bird’s texts by the name of the bird’s files, in the folder of the language', () => {
      store.setState(inLanguage('pl', ['made-up', 'another']))
      sides.sideOf('Avis altera').subscribe()
      http.expectOne('assets/data/bird-side/another.json').flush({ ...MADE_UP, bird: 'Avis altera', slug: 'another' })
      http.expectOne('assets/data/bird-texts/pl/another.json').flush({ ...TEXTS, bird: 'Avis altera' })
      http.expectNone(() => true)
      expect(TestBed.inject(BirdTexts).of('another').language).toBe('pl')
      expect(TestBed.inject(BirdTexts).of('made-up')).toBeNull()
      http.expectOne('assets/data/bird-texts/pl/made-up.json')
    })
  })

  it('fetches the map base when a map asks, once, and again after it could not be fetched', () => {
    const answers: (string | null)[] = []
    sides.mapBase().subscribe(base => answers.push(base))
    http.expectOne(MAP_BASE).error(new ProgressEvent('error'))
    sides.mapBase().subscribe(base => answers.push(base))
    http.expectOne(MAP_BASE).flush(BASE)
    sides.mapBase().subscribe(base => answers.push(base))

    http.expectNone(() => true)
    expect(answers).toEqual([null, BASE, BASE])
  })

  it('knows the birds by their scientific names, each a bird of the card list', () => {
    const real = TestBed.inject(BIRD_SIDES)
    expect(real).toBeDefined()
    // The cards a page opens for: the birds and the hummingbird cards, which are birds too and can have the part.
    const names = new Set(initialState.birdCards.map(card => card['Scientific name']))
    expect(Object.keys(Index.birds).filter(name => !names.has(name))).toEqual([])
    for (const side of SHIPPED)
      expect((Index.birds as Record<string, string>)[side.bird]).toBe(side.slug)
  })
})

// How the markup of a part reaches the page: read in a document of its own, held to the lists, and
// refused whole for one thing out of them.
describe('the markup of a part', () => {
  const refused = (markup: string) => readPart(markup).refused
  const inPart = (more: string) => PART.replace('</main>', more + '</main>') + BOXES

  it('is let in as the site ships it, whole', () => {
    for (const side of [...SHIPPED, MADE_UP]) {
      const { nodes, refused: why } = readPart(side.part + side.boxes)
      expect(why).withContext(side.slug).toBeNull()
      const read = new DOMParser().parseFromString(`<!doctype html><body>${side.part}${side.boxes}`, 'text/html').body
      expect(nodes.querySelectorAll('*').length).withContext(side.slug).toBe(read.querySelectorAll('*').length)
      expect(nodes.textContent).withContext(side.slug).toBe(read.textContent)
      expect(nodes.querySelectorAll('[data-fact]').length).withContext(side.slug).toBeGreaterThan(0)
    }
  })

  // What a file could carry that runs something, fetches something or leaves the part's own ground.
  const PLANTED: [string, string, RegExp][] = [
    ['a script', '<script>window.birdSideRan = true</script>', /<script>/],
    ['a script inside the map', '<svg><script>window.birdSideRan = true</script></svg>', /<script>/],
    ['a handler on a button', '<button type="button" onclick="window.birdSideRan = true">i</button>', /a handler: onclick/],
    ['a handler on a picture that cannot load', '<img alt="" data-figure="x" onerror="window.birdSideRan = true">', /a handler: onerror/],
    ['a link that runs a script', '<a href="javascript:window.birdSideRan = true">The scan</a>', /neither a place of the page nor an https address/],
    ['a link that runs a script, its letters written as numbers', '<a href="&#106;avascript:window.birdSideRan = true">The scan</a>', /neither a place/],
    ['a link over plain http', '<a href="http://archive.org/details/x">The scan</a>', /neither a place/],
    ['a link to a file of the device', '<a href="file:///etc/passwd">The scan</a>', /neither a place/],
    ['a picture with an address of its own', '<img alt="" src="https://example.org/x.png">', /a picture with an address of its own/],
    ['a frame', '<iframe srcdoc="<p>x</p>"></iframe>', /<iframe>/],
    ['a form', '<form action="https://example.org/"><input name="q"></form>', /<form>/],
    ['an object', '<object data="https://example.org/x"></object>', /<object>/],
    ['a link to a style sheet', '<link rel="stylesheet" href="x.css">', /<link>/],
    ['a base for every address', '<base href="https://example.org/">', /<base>/],
    ['a refresh', '<meta http-equiv="refresh" content="0;url=https://example.org/">', /<meta>/],
    ['a style sheet outside the map', '<style>body{display:none}</style>', /a <style> that is not the map’s own/],
    ['a map’s style that fetches a file', '<svg><style>.x{fill:url(https://example.org/x.svg#a)}</style></svg>', /the map’s style holds more/],
    ['a map’s style that brings in another sheet', '<svg><style>@import "x.css";</style></svg>', /the map’s style holds more/],
    // A map's own id holds its bird's name and may hold such a word ("url" in "curlew"); nothing else of the style may.
    ['a map’s style that fetches a file in a rule of a map whose bird has “url” in its name',
      '<svg><style>#map-eurasian-curlew-b .wp{fill:url(https://example.org/x.svg#a)}</style></svg>', /the map’s style holds more/],
    ['a map’s style with such a word after a map’s id', '<svg><style>#map-made-up-burl{fill:none}</style></svg>', /the map’s style holds more/],
    ['a map’s style with such a word in a class', '<svg><style>.rangemap .curlew{fill:none}</style></svg>', /the map’s style holds more/],
    // A style in a drawing holds for the whole page: it is read for what it may hold.
    ['a map’s style with a rule for the page around the part', '<svg><style>body{display:none}</style></svg>', /does not begin at a map: body/],
    ['a map’s style with a rule for the page’s bar beside one for the map', '<svg><style>.rangemap .mk,.page-bar{fill:none}</style></svg>',
      /does not begin at a map/],
    ['a map’s style that reaches what stands after the map', '<svg><style>.rangemap ~ *{display:none}</style></svg>', /does not begin at a map/],
    ['a map’s style that lays the map over the page', '<svg><style>.rangemap{position:fixed}</style></svg>', /sets more than a fill/],
    ['a map’s style that sets a colour of the page', '<svg><style>.rangemap{--paper:#000}</style></svg>', /sets more than a fill/],
    ['a map’s style with words outside its rules', '<svg><style>.rangemap{fill:none} body</style></svg>', /something outside its rules/],
    ['a style that lays an element over the page', '<p style="position:fixed;inset:0">x</p>', /a style on an element/],
    ['a style that fetches a file', '<p style="background:url(https://example.org/x.png)">x</p>', /a style on an element/],
    ['a drawing that fetches a file', '<svg><use href="https://example.org/x.svg#a"/></svg>', /neither a place/],
    ['a link by the old attribute of a drawing', '<svg><use xlink:href="#map-made-up-b"/></svg>', /an attribute the pages are not made of: xlink:href/],
    ['an attribute that sends a form elsewhere', '<button type="button" formaction="https://example.org/">i</button>', /formaction/],
    ['a link that opens in the page’s own frame', '<a href="https://archive.org/x/" target="_top">The scan</a>', /a link that opens in _top/],
    ['a template', '<template><script>window.birdSideRan = true</script></template>', /<template>/],
    ['mathematics', '<math><mtext><script>window.birdSideRan = true</script></mtext></math>', /<math>/],
    ['a comment', '<!-- a note -->', /a comment/],
    ['an attribute for the document’s own frame', '<body onload="window.birdSideRan = true">', /a document’s own frame/],
  ]

  for (const [what, planted, says] of PLANTED) {
    it(`is refused whole for ${what}`, () => {
      const read = readPart(inPart(planted))
      expect(read.nodes).toBeNull()
      expect(read.refused).toMatch(says)
    })
  }

  it('runs nothing while it is read, whatever it holds', async () => {
    const all = PLANTED.map(([, planted]) => planted).join('')
    delete (window as { birdSideRan?: boolean }).birdSideRan
    expect(refused(inPart(all))).not.toBeNull()
    await new Promise(done => setTimeout(done, 50))
    expect((window as { birdSideRan?: boolean }).birdSideRan).toBeUndefined()
  })

  it('lets a map’s style in when every rule begins at a map and sets a fill, a stroke or the map’s place', () => {
    const rules = '.rangemap{display:block;width:100%;height:auto;background:var(--map-sea,#f5f6f1)}'
      + '.rm-b .coast path{fill:var(--map-land,#e4dfd2);stroke:var(--map-line,#c7c1b3);stroke-width:.7px;vector-effect:non-scaling-stroke}'
      + '.rm-b :is(.land,.over) path{fill:none;shape-rendering:crispEdges}.rangemap .mk.all-year{stroke:var(--map-allyear)}'
      + '#map-made-up-b :is(#a-AAA,#a-US-CA,#a-su-NLY){fill:var(--map-lives)}'
    expect(refused(inPart(`<svg><style>${rules}</style></svg>`))).toBeNull()
    // A map's own id is its bird's name, whatever letters the name has: the Eurasian Curlew's has "url" in it.
    const curlews = '#map-eurasian-curlew-b :is(#a-GBR,#a-IRL){fill:var(--map-lives)}#map-eurasian-curlew-b #a-FRA{fill:var(--map-winters)}'
    expect(refused(inPart(`<svg><style>${rules}${curlews}</style></svg>`))).toBeNull()
    // And the rule is not an empty one: what a map may set is a short list that holds nothing of a page's layout.
    expect([...MAP_PROPERTIES].filter(name => /position|inset|top|left|content|font|visibility|opacity|transform|z-index|^--/.test(name))).toEqual([])
  })

  it('is held to lists that name no handler and nothing that runs or fetches', () => {
    const addresses = ['src', 'srcset', 'action', 'formaction', 'srcdoc', 'ping', 'xlink:href']
    expect([...ATTRIBUTES].filter(name => name.startsWith('on') || addresses.includes(name))).toEqual([])
    const runOrFetch = ['script', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'form', 'input', 'template', 'foreignobject',
      'image', 'animate', 'set', 'audio', 'video', 'source', 'frame', 'math']
    expect([...ELEMENTS].filter(name => runOrFetch.includes(name))).toEqual([])
  })

  describe('the map base', () => {
    it('gives the lands that stand between its two marks, and a copy for every map', () => {
      const first = readBase(BASE)
      expect(first.refused).toBeNull()
      expect(Array.from(first.nodes.children).map(group => group.getAttribute('class'))).toEqual(['coast', 'land'])
      expect(first.nodes.querySelector('#a-AAA').namespaceURI).toBe('http://www.w3.org/2000/svg')
      // The base's own style and its note stay behind: the page's map has the rules.
      expect(first.nodes.querySelector('style')).toBeNull()
      expect(readBase(BASE).nodes).not.toBe(first.nodes)
    })

    const BAD: [string, string][] = [
      ['a script', BASE.replace('</g>\n<!--/base-->', '</g><script>window.birdSideRan = true</script>\n<!--/base-->')],
      ['a picture from elsewhere', BASE.replace('<path id="a-AAA"', '<image href="https://example.org/x.png"/><path id="a-AAA"')],
      ['a handler', BASE.replace('<path id="a-AAA"', '<path onclick="window.birdSideRan = true" id="a-AAA"')],
      ['a style of its own on a land', BASE.replace('<path id="a-AAA"', '<path style="stroke:#000" id="a-AAA"')],
      ['a stroke on a land', BASE.replace('<path id="a-AAA"', '<path stroke="#000" id="a-AAA"')],
      ['one mark alone', BASE.replace('<!--/base-->', '')],
      ['something that is no picture', '<html><body><p>Not found</p></body></html>'],
      ['a file that is cut short', BASE.slice(0, 200)],
    ]
    for (const [what, file] of BAD) {
      it(`is refused for ${what}`, () => {
        const read = readBase(file)
        expect(read.nodes).toBeNull()
        expect(read.refused).toBeTruthy()
      })
    }
  })
})

// The texts of a part and their translations: how a drawn part is read for the texts a translation is
// found by, and which translations may be shown. The builder of the pages files reads a part's markup
// by the same rule and takes a translation by the same rule, and test/i18n-files.test.mjs holds it to
// the same list of examples.
describe('the texts of a part', () => {
  it('are read as the builder reads them: each by its mark and what its element holds, written the one way', () => {
    const { nodes, refused } = readPart(Fixture.markup)
    expect(refused).toBeNull()
    expect(textsIn(nodes).map(({ mark, english }) => ({ mark, en: english }))).toEqual(Fixture.texts)
  })

  it('are read the same in every part the site ships: nothing is lost by drawing a part', () => {
    for (const side of SHIPPED) {
      const texts = textsIn(readPart(side.part + side.boxes).nodes)
      expect(texts.length).withContext(side.slug).toBeGreaterThan(100)
      // No text holds another, and each stands on the page as it is read.
      for (const text of texts)
        expect(texts.some(other => other !== text && text.element.contains(other.element))).withContext(text.english).toBeFalse()
      expect(new Set(texts.map(text => text.mark)).has('fact')).toBeTrue()
      expect(texts.filter(text => !TEXT_MARKS.includes(text.mark) && !NEVER_MARKS.includes(text.mark))).toEqual([])
      expect(texts.every(text => Array.from(text.element.querySelectorAll('*')).every(inner => INLINE.includes(inner.localName))))
        .toBeTrue()
    }
  })

  it('take a translation by the builder’s rule: the examples the two share', () => {
    expect(Fixture.translations.filter(one => one.fits).length).toBeGreaterThan(2)
    expect(Fixture.translations.filter(one => !one.fits).length).toBeGreaterThan(5)
    for (const one of Fixture.translations)
      expect(fitsText(Fixture.english, one.text)).withContext(one.what).toBe(one.fits)
  })

  it('are read from a bird’s file as data: what is no translated text is left out', () => {
    const read = readTexts('de', {
      bird: 'Avis ficta', rest: 3,
      texts: {
        fact: { one: { t: 'eins', m: true }, empty: { t: ' ' }, none: {}, wrong: { t: 4 } },
        passage: { quoted: { t: 'zitiert', m: true } },
        heading: { made: { t: 'erfunden' } },
        label: null,
      },
    } as unknown as BirdTextsFile)
    expect(read.language).toBe('de')
    expect(read.rest).toBe(3)
    expect(Array.from(read.texts.keys())).toEqual(['fact'])
    expect(Array.from(read.texts.get('fact').keys())).toEqual(['one'])
    for (const bad of [null, undefined, {}, { texts: 'no' }, { rest: -2, texts: [] }] as unknown as BirdTextsFile[])
      expect([readTexts('de', bad).rest, readTexts('de', bad).texts.size]).toEqual([0, 0])
  })
})

// The observer the component watches the places of its pictures and of its map with, in the spec's hands.
class Watcher {
  static made: Watcher[] = []
  watched: Element[] = []
  constructor(private told: (entries: Partial<IntersectionObserverEntry>[]) => void, public options: IntersectionObserverInit) {
    Watcher.made.push(this)
  }
  observe(element: Element) { this.watched.push(element) }
  unobserve(element: Element) { this.watched = this.watched.filter(e => e !== element) }
  disconnect() { this.watched = [] }
  near(element: Element) { this.told([{ target: element, isIntersecting: true }]) }
}

describe('BirdSideComponent', () => {
  let fixture: ComponentFixture<BirdSideComponent>
  let host: HTMLElement
  let http: HttpTestingController
  let store: MockStore
  let said: jasmine.Spy
  let opened: jasmine.Spy
  const observer = window.IntersectionObserver

  beforeEach(() => {
    Watcher.made = []
    window.IntersectionObserver = Watcher as unknown as typeof IntersectionObserver
    opened = jasmine.createSpy('new tab')
    TestBed.configureTestingModule({
      // The mark of a part that is shown in a machine's translation is made by the part when it is needed.
      declarations: [BirdSideComponent, BirdTextsNoteComponent, CorrectionComponent, ...WORDS],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideMockStore({ initialState: STATE }), TranslatePipe,
        { provide: PART_SHEET_LOADER, useValue: () => of(true) },
        { provide: NEW_TAB, useValue: opened },
      ],
      // mat-icon is left unrendered: the font's own test holds the icons' names to the font.
      schemas: [NO_ERRORS_SCHEMA],
    })
    http = TestBed.inject(HttpTestingController)
    store = TestBed.inject(MockStore)
    said = spyOn(console, 'error')
    fixture = TestBed.createComponent(BirdSideComponent)
    host = fixture.nativeElement
    document.body.appendChild(host)
  })

  afterEach(() => {
    fixture.destroy()
    host.remove()
    window.IntersectionObserver = observer
  })

  const draw = (side: BirdSide | null) => {
    fixture.componentRef.setInput('side', side)
    fixture.detectChanges()
  }
  const watcher = () => Watcher.made[Watcher.made.length - 1]
  const speak = (translated: Record<string, string>) => {
    const translatedContent = Object.fromEntries(Object.entries(translated).map(([k, v]) => [k, { Translated: v }]))
    store.setState({ app: { ...STATE.app, translatedContent } })
    fixture.detectChanges()
    TestBed.tick()
  }

  it('draws the part and its boxes as the file has them, and writes no word of its own', () => {
    for (const side of [...SHIPPED, MADE_UP]) {
      draw(side)
      const read = new DOMParser().parseFromString(`<!doctype html><body>${side.part}${side.boxes}`, 'text/html').body
      expect(host.textContent).withContext(side.slug).toBe(read.textContent)
      expect(Array.from(host.querySelectorAll('*')).map(e => e.localName)).withContext(side.slug)
        .toEqual(Array.from(read.querySelectorAll('*')).map(e => e.localName))
      expect(Array.from(host.children).map(e => e.localName)[0]).toBe('main')
    }
    expect(said).not.toHaveBeenCalled()
    http.expectNone(() => true)
  })

  it('says that its texts are English, whatever the language of the site', () => {
    draw(MADE_UP)
    expect(host.getAttribute('lang')).toBe('en')
  })

  it('carries the classes of the style sheets that only some pages have, and drops them for the next bird', () => {
    draw(MADE_UP)
    expect(host.classList).toContain('sheet-page-lines')
    draw({ ...MADE_UP, sheets: [] })
    expect(host.classList).not.toContain('sheet-page-lines')
  })

  it('draws nothing of a part that holds something out of the lists, and says why', () => {
    draw({ ...MADE_UP, part: PART.replace('<p class="kicker"', '<p onclick="window.birdSideRan = true" class="kicker"') })

    expect(host.childNodes.length).toBe(0)
    expect(said).toHaveBeenCalledTimes(1)
    expect(said.calls.mostRecent().args[0]).toMatch(/was not drawn \(made-up\): a handler: onclick/)
  })

  it('follows the page to the next bird, and to a bird without the part', () => {
    draw(MADE_UP)
    draw(SHIPPED[2])
    expect(host.querySelector('[data-fact="one"]')).toBeNull()
    expect(host.querySelector('[data-fact]')).not.toBeNull()

    draw(null)
    expect(host.childNodes.length).toBe(0)
  })

  describe('the site’s own words', () => {
    it('go through the translation, and the page’s own texts do not', () => {
      // A title carries the mark of the site's words and is none of them: the file does not name it.
      speak({
        Close: 'Schließen', Range: 'Verbreitung', 'On this page': 'Auf dieser Seite',
        'It is made up.': 'NOT THIS', 'A bird nobody has seen': 'NOR THIS', 'Where this is from: It is made up.': 'NOR THIS',
      })
      draw(MADE_UP)

      expect(host.querySelector('.shut').textContent).toBe('Schließen')
      expect(Array.from(host.querySelectorAll('.sx-jump a')).map(a => a.textContent)).toEqual(['A bird nobody has seen', 'Verbreitung'])
      expect(host.querySelector('h2').textContent).toBe('A bird nobody has seen')
      expect(host.querySelector('.sx-jump').getAttribute('aria-label')).toBe('Auf dieser Seite')
      expect(host.querySelector('.i').getAttribute('aria-label')).toBe('Where this is from: It is made up.')
      expect(host.querySelector('[data-fact="one"]').textContent).toBe('It is made up.')
    })

    it('are the ones the file names, each of them on the page', () => {
      for (const side of SHIPPED) {
        draw(side)
        const marked = Array.from(host.querySelectorAll('[data-label]')).map(element => element.textContent)
        const named = Array.from(host.querySelectorAll('[aria-label]')).map(element => element.getAttribute('aria-label'))
        expect(side.labels.length).toBeGreaterThan(40)
        expect(side.labels.filter(label => !marked.includes(label) && !named.includes(label))).toEqual([])
        // What carries the mark and is not named is a title or a name of the page, or a ruler's number.
        expect(marked.filter(text => !side.labels.includes(text)).length).toBeGreaterThan(5)
      }
    })

    it('follow the language when its file arrives after the part is drawn, and when it is changed', () => {
      draw(MADE_UP)
      expect(host.querySelector('.shut').textContent).toBe('Close')

      speak({ Close: 'Schließen' })
      expect(host.querySelector('.shut').textContent).toBe('Schließen')
      speak({ Close: 'Zamknij' })
      expect(host.querySelector('.shut').textContent).toBe('Zamknij')
      speak({})
      expect(host.querySelector('.shut').textContent).toBe('Close')
    })
  })

  describe('the bird’s texts in the site’s language', () => {
    const TITLE = 'A bird nobody has seen'
    const title = () => host.querySelector('#lead h2')
    const statement = () => host.querySelector('[data-fact="one"]')
    const mark = () => host.querySelector<HTMLButtonElement>('app-bird-texts-note .texts-mark')
    const box = () => host.querySelector<HTMLElement>('app-bird-texts-note .texts-box')
    const swap = () => host.querySelector<HTMLButtonElement>('app-bird-texts-note .texts-swap')
    const says = (element: Element) => [element.getAttribute('lang'), element.getAttribute('dir')]
    const speaks = (state: object) => {
      store.setState(state)
      fixture.detectChanges()
      TestBed.tick()
    }
    /** The made-up bird's part in German, with its texts as `file` has them. */
    const inGerman = (file: BirdTextsFile = TEXTS, side = MADE_UP) => {
      speaks(inLanguage('de'))
      draw(side)
      http.expectOne(TEXTS_FILE).flush(file)
      TestBed.tick()
    }

    it('asks for nothing in English, and nothing in a language that has no texts of the bird', () => {
      for (const state of [STATE, inLanguage('de', null), inLanguage('de', ['another']), inLanguage('en')]) {
        speaks(state)
        draw(MADE_UP)
        draw(null)
      }
      http.expectNone(() => true)
      expect(host.querySelector('app-bird-texts-note')).toBeNull()
    })

    it('shows each text that has a translation in its place, in the language it says, and leaves every other text as it was', () => {
      draw(MADE_UP)
      const english = host.innerHTML
      draw(null)
      inGerman()

      expect(statement().textContent).toBe('Er ist erfunden.')
      expect(says(statement())).toEqual(['de', 'ltr'])
      // A title stands twice, over its part and in the row of the parts' names.
      const titles = [title(), host.querySelector('.sx-jump a')]
      expect(titles.map(one => one.textContent)).toEqual(['Ein Vogel, den niemand sah', 'Ein Vogel, den niemand sah'])
      expect(titles.map(says)).toEqual([['de', 'ltr'], ['de', 'ltr']])
      // The part goes on saying that it is English: every other text of it is.
      expect(host.getAttribute('lang')).toBe('en')
      const translated = Array.from(host.querySelectorAll('[lang]')).filter(element => !element.closest('app-bird-texts-note'))
      expect(translated.length).toBe(3)
      // The site's fixed words, the source's own words and what is no marked text are as they were.
      expect(host.querySelector('.kicker').textContent).toBe('The bird')
      expect(host.querySelector('blockquote').textContent).toBe('made up')
      expect(host.querySelector('button.i').getAttribute('aria-label')).toBe('Where this is from: It is made up.')
      // Without the mark and the three texts, the part is the English part, node for node.
      host.querySelector('app-bird-texts-note').remove()
      const back = (element: Element, text: string) => {
        element.textContent = text
        element.removeAttribute('lang')
        element.removeAttribute('dir')
      }
      back(statement(), 'It is made up.')
      titles.forEach(one => back(one, TITLE))
      expect(host.innerHTML).toBe(english)
    })

    it('puts a translation that holds tags through the part’s own reader: its tags are elements, as its English text’s are', () => {
      inGerman({ ...TEXTS, texts: { fact: { [FIGURE]: { t: FIGURE_DE, m: true } } } }, WITH_FIGURE)
      const figure = host.querySelector('[data-fact="two"]')
      expect(figure.textContent).toBe('etwa 12 cm')
      expect(Array.from(figure.children).map(child => [child.localName, child.className, child.textContent]))
        .toEqual([['small', 'q', 'etwa '], ['small', '', ' cm']])
      expect(says(figure)).toEqual(['de', 'ltr'])
    })

    it('shows a translation with a sign of markup as the text it is', () => {
      inGerman({ ...TEXTS, texts: { fact: { 'It is made up.': { t: 'Erfunden &amp; &lt;b&gt;nicht&lt;/b&gt; wahr, 3 > 2', m: true } } } })
      expect(statement().textContent).toBe('Erfunden & <b>nicht</b> wahr, 3 > 2')
      expect(statement().children.length).toBe(0)
    })

    it('does not show a translation that has other tags than its English text, and runs nothing of it', () => {
      const ran = jasmine.createSpy('ran')
      Object.assign(window, { ran })
      // A bird's texts are kept for the visit by their language, so each is tried in a language of its own.
      const tried: [string, string][] = [
        ['de', 'Er ist <b>erfunden</b>.'], ['pl', 'Er <img src=x onerror=ran()>'], ['fr', 'Er <img src=x onerror=ran() '],
        ['nl', '<script>ran()</script>Er'], ['es', FIGURE_DE],
      ]
      for (const [language, t] of tried) {
        speaks(inLanguage(language))
        draw(MADE_UP)
        http.expectOne(`assets/data/bird-texts/${language}/made-up.json`)
          .flush({ ...TEXTS, texts: { fact: { 'It is made up.': { t, m: true } }, label: TEXTS.texts.label } })
        TestBed.tick()
        expect(statement().textContent).withContext(t).toBe('It is made up.')
        expect(says(statement())).withContext(t).toEqual([null, null])
        expect(host.querySelector('img:not([data-figure]), script, b')).withContext(t).toBeNull()
        // The title beside it is shown, and the box says that not every text is.
        expect(title().textContent).toBe('Ein Vogel, den niemand sah')
        expect(says(title())).toEqual([language, 'ltr'])
        expect(box().querySelector('.texts-rest')).withContext(t).not.toBeNull()
        draw(null)
      }
      expect(ran).not.toHaveBeenCalled()
      delete (window as unknown as { ran?: unknown }).ran
    })

    it('does not show a tagged statement’s translation that lacks a tag, though its English text has it', () => {
      const fact = { [FIGURE]: { t: 'etwa 12 cm', m: true as const }, 'It is made up.': TEXTS.texts.fact['It is made up.'] }
      inGerman({ ...TEXTS, texts: { fact } }, WITH_FIGURE)
      expect(host.querySelector('[data-fact="two"]').innerHTML).toBe(FIGURE)
      expect(statement().textContent).toBe('Er ist erfunden.')
    })

    it('asks once for a bird, however often its part is drawn', () => {
      inGerman()
      draw(null)
      draw(MADE_UP)
      expect(statement().textContent).toBe('Er ist erfunden.')
      draw({ ...MADE_UP })
      expect(statement().textContent).toBe('Er ist erfunden.')
      http.expectNone(() => true)
    })

    it('is the English part when the file cannot be had, and does not ask again until a page does', () => {
      speaks(inLanguage('de'))
      draw(MADE_UP)
      http.expectOne(TEXTS_FILE).error(new ProgressEvent('error'))
      TestBed.tick()
      expect(statement().textContent).toBe('It is made up.')
      expect(host.querySelectorAll('[lang]').length).toBe(0)
      expect(host.querySelector('app-bird-texts-note')).toBeNull()
      draw(null)
      draw(MADE_UP)
      http.expectNone(() => true)
      expect(said).not.toHaveBeenCalled()
      // The next page asks, as the service that hands a part out does, and the part that is drawn shows what comes.
      TestBed.inject(BirdTexts).ask('made-up').subscribe()
      http.expectOne(TEXTS_FILE).flush(TEXTS)
      TestBed.tick()
      expect(statement().textContent).toBe('Er ist erfunden.')
    })

    it('follows a language file that arrives after the part is drawn, and a change of language', () => {
      draw(MADE_UP)
      http.expectNone(() => true)
      expect(statement().textContent).toBe('It is made up.')

      speaks(inLanguage('de'))
      http.expectOne(TEXTS_FILE).flush(TEXTS)
      TestBed.tick()
      expect(statement().textContent).toBe('Er ist erfunden.')
      expect(says(statement())).toEqual(['de', 'ltr'])
      expect(mark()).not.toBeNull()

      // Another language that has the bird's texts: its file, and its texts in the place of the first's.
      speaks(inLanguage('pl'))
      expect(statement().textContent).toBe('It is made up.')
      expect(mark()).toBeNull()
      http.expectOne('assets/data/bird-texts/pl/made-up.json')
        .flush({ ...TEXTS, texts: { fact: { 'It is made up.': { t: 'Jest zmyślony.', m: true } } } })
      TestBed.tick()
      expect(statement().textContent).toBe('Jest zmyślony.')
      expect(says(statement())).toEqual(['pl', 'ltr'])
      expect(title().textContent).toBe(TITLE)
      expect(says(title())).toEqual([null, null])

      // A language without them, and English: the part as it was, and no mark.
      for (const state of [inLanguage('tr', null), STATE]) {
        speaks(state)
        expect(statement().textContent).toBe('It is made up.')
        expect(host.querySelectorAll('[lang]').length).toBe(0)
        expect(mark()).toBeNull()
      }
      // Back to the first: its file is here, and nothing is asked for.
      speaks(inLanguage('de'))
      expect(statement().textContent).toBe('Er ist erfunden.')
      http.expectNone(() => true)
    })

    it('keeps the site’s own words apart: they follow the language’s words, and a title follows the bird’s texts', () => {
      speaks(inLanguage('de', ['made-up'], { Close: 'Schließen', 'The bird': 'Der Vogel' }))
      draw(MADE_UP)
      const label = { ...TEXTS.texts.label, Close: { t: 'Zu', m: true as const }, Range: { t: 'Gebiet', m: true as const } }
      http.expectOne(TEXTS_FILE).flush({ ...TEXTS, texts: { ...TEXTS.texts, label } })
      TestBed.tick()
      // A fixed word that the bird's file has a text for is still the site's word.
      expect(host.querySelector('.shut').textContent).toBe('Schließen')
      expect(host.querySelector('#range h2').textContent).toBe('Range')
      expect(host.querySelector('.kicker').textContent).toBe('Der Vogel')
      expect(title().textContent).toBe('Ein Vogel, den niemand sah')
    })

    describe('the mark at the part’s head', () => {
      it('is there while the part shows a machine’s text, before the part’s first line, and nowhere in a part that shows none', () => {
        draw(MADE_UP)
        expect(host.querySelector('app-bird-texts-note')).toBeNull()
        draw(null)
        inGerman()
        const notes = host.querySelectorAll('app-bird-texts-note')
        expect(notes.length).toBe(1)
        expect(host.querySelector('main.bird').firstElementChild).toBe(notes[0])
        expect(says(notes[0])).toEqual(['de', 'ltr'])
        expect(mark().getAttribute('aria-label')).toBe('About this translation')
        expect(box().querySelector('.texts-says').textContent).toContain(BIRD_TEXTS_WORDS.machine)
        expect(box().querySelector('.texts-rest')).toBeNull()
        draw(null)
        expect(document.querySelector('app-bird-texts-note')).toBeNull()
      })

      it('is not there for texts that people wrote: a place’s name from the map’s own data set is no machine’s', () => {
        const fact = { 'It is made up.': { t: 'Er ist erfunden.', c: 'Vogelfreunde Köln' } }
        inGerman({ ...TEXTS, texts: { fact, label: { [TITLE]: { t: 'Ein Titel' } } } })
        expect(statement().textContent).toBe('Er ist erfunden.')
        expect(title().textContent).toBe('Ein Titel')
        expect(host.querySelector('app-bird-texts-note')).toBeNull()
      })

      it('says that texts without a translation are shown in English where the bird’s file says the part has such', () => {
        inGerman({ ...TEXTS, rest: 2 })
        expect(box().querySelector('.texts-rest').textContent).toBe(BIRD_TEXTS_WORDS.rest)
      })

      it('puts the English texts back in place, and the translations again, and asks for nothing', () => {
        inGerman({ ...TEXTS, texts: { ...TEXTS.texts, fact: { ...TEXTS.texts.fact, [FIGURE]: { t: FIGURE_DE, m: true } } } }, WITH_FIGURE)
        const figure = host.querySelector('[data-fact="two"]')
        const small = figure.querySelector('small')
        mark().click()
        expect(swap().textContent).toBe('Show the English text')
        swap().click()
        TestBed.tick()

        expect(statement().textContent).toBe('It is made up.')
        expect(title().textContent).toBe(TITLE)
        expect(figure.innerHTML).toBe(FIGURE)
        expect(Array.from(host.querySelectorAll('[lang]')).filter(element => !element.closest('app-bird-texts-note'))).toEqual([])
        // The mark stays, with the way back, and its box stays open.
        expect(swap().textContent).toBe('Hide the English text')
        expect(swap().getAttribute('aria-pressed')).toBe('true')
        expect(box().classList.contains('shown')).toBeTrue()

        swap().click()
        TestBed.tick()
        expect(statement().textContent).toBe('Er ist erfunden.')
        expect(figure.textContent).toBe('etwa 12 cm')
        expect(says(figure)).toEqual(['de', 'ltr'])
        expect(swap().textContent).toBe('Show the English text')
        // The same element holds the text each time: nothing around it is drawn anew.
        expect(host.querySelector('[data-fact="two"]')).toBe(figure)
        expect(small.isConnected).toBeFalse()
        http.expectNone(() => true)
      })

      it('shows the language’s texts again for the next bird, whatever was asked of the one before', () => {
        inGerman()
        mark().click()
        swap().click()
        TestBed.tick()
        expect(statement().textContent).toBe('It is made up.')
        draw({ ...MADE_UP })
        expect(statement().textContent).toBe('Er ist erfunden.')
        expect(swap().textContent).toBe('Show the English text')
      })

      it('hands the form the language, the card by its English name and its number, and the part’s name', () => {
        const swan = initialState.birdCards.find(card => card['Common name'] === 'Trumpeter Swan')
        fixture.componentRef.setInput('card', swan.id)
        inGerman()
        host.querySelector<HTMLButtonElement>('app-bird-texts-note app-correction button').click()
        expect(opened).toHaveBeenCalledTimes(1)
        expect(Object.fromEntries(new URL(opened.calls.mostRecent().args[0]).searchParams.entries())).toEqual({
          template: 'translation.yml', title: '[de] Trumpeter Swan', language: 'de', card: String(swan.id), field: 'The bird',
        })
        expect(host.querySelector('app-bird-texts-note').querySelectorAll('a, [href]').length).toBe(0)
      })

      // The frame tells the count without cookies of a press on a control of the part, from its one
      // click listener. The mark stands inside the part and is the site's: that listener leaves it
      // alone, and the mark and the buttons of its box say their own names by their own elements.
      it('tells the count nothing of a press on it or in its box from that listener, and a control of the part is told beside it', () => {
        const used = spyOn(TestBed.inject(CountService), 'used')
        inGerman()
        mark().click()
        mark().querySelector<HTMLElement>('mat-icon').click()
        swap().click()
        TestBed.tick()
        box().querySelector<HTMLElement>('.texts-says p').click()
        host.querySelector<HTMLButtonElement>('app-bird-texts-note app-correction button').click()
        expect(opened).toHaveBeenCalledTimes(1)
        expect(used).not.toHaveBeenCalled()

        // A small "i" of the part is told as it is without the mark, by the section it stands in.
        host.querySelector<HTMLElement>('#lead button.i').click()
        expect(used.calls.allArgs()).toEqual([['bird-part-box', 'lead']])
      })

      it('would be told as a control of the part if the frame did not leave the mark alone: a link in its box', () => {
        // The box holds no link today (the way to the form is a button). One that it came to hold
        // would be a link that leaves the site to the frame's listener, a source, but for the mark's
        // own line in that listener: this plants one and holds the line.
        const used = spyOn(TestBed.inject(CountService), 'used')
        inGerman()
        const link = document.createElement('a')
        link.href = 'https://example.invalid/'
        link.addEventListener('click', event => event.preventDefault())
        box().append(link)
        link.click()
        expect(used).not.toHaveBeenCalled()
      })
    })

    describe('in the frame the bird’s two maps share', () => {
      // A piece of recorded sightings in the shape the sightings' tool writes one, made up and saying so.
      const seen = (side: BirdSide): BirdSightings => ({
        bird: side.bird, slug: side.slug, labels: [],
        piece: `<div class="sx-map seen" id="seen-${side.slug}"><p class="kicker seen-head">`
          + '<span data-seen="made-up">(made-up counts, not data)</span></p><div class="maprow"><figure class="mapfig">'
          + `<svg id="map-${side.slug}-seen" class="rangemap seenmap" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" role="img">`
          + `<g id="map-${side.slug}-seen-b" class="rm-b">\n<!--base--><!--/base-->\n</g></svg></figure></div></div>\n`,
      })
      // A text of the shipped part's range map, which the frame moves into itself, and a translation of it.
      const side = Swan as BirdSide
      const inMap = textsIn(readPart(side.part).nodes).find(text => text.element.closest('section.sx-range > div.sx-map')
        && TEXT_MARKS.includes(text.mark) && /\p{L}/u.test(text.english) && !side.labels.includes(text.element.textContent)
        && !text.english.includes('<'))
      // Made when a spec asks: without such a text the spec below says so, and the two after it have nothing to show.
      const file = (): BirdTextsFile => ({
        bird: side.bird, rest: 5, texts: { [inMap.mark]: { [inMap.english]: { t: 'Zzz im Rahmen', m: true } } },
      })
      const shown = () => Array.from(host.querySelectorAll('.map-frame .mf-range [lang="de"]')).map(element => element.textContent)
      const both = (to: BirdSightings | null) => {
        fixture.componentRef.setInput('side', side)
        fixture.componentRef.setInput('seen', to)
        fixture.detectChanges()
      }
      const FILE = `assets/data/bird-texts/de/${side.slug}.json`

      it('has a text of the range map to show', () => {
        expect(inMap).withContext('a text in the shipped part’s range map that a translation can be shown for').toBeDefined()
      })

      it('shows a translated text in the range map the frame has moved, when the language’s file comes last', () => {
        speaks(inLanguage('de', [side.slug]))
        both(seen(side))
        expect(host.querySelector('.map-frame')).not.toBeNull()
        expect(shown()).toEqual([])
        http.expectOne(FILE).flush(file())
        TestBed.tick()
        expect(shown()).toContain('Zzz im Rahmen')
        expect(mark()).not.toBeNull()
      })

      it('shows it when the frame’s list comes last, and the part is drawn again with the frame', () => {
        speaks(inLanguage('de', [side.slug]))
        both(null)
        http.expectOne(FILE).flush(file())
        TestBed.tick()
        expect(host.querySelector('.map-frame')).toBeNull()
        expect(Array.from(host.querySelectorAll('section.sx-range [lang="de"]')).map(element => element.textContent))
          .toContain('Zzz im Rahmen')

        both(seen(side))
        expect(host.querySelector('.map-frame')).not.toBeNull()
        expect(shown()).toContain('Zzz im Rahmen')
        expect(host.querySelectorAll('app-bird-texts-note').length).toBe(1)
        http.expectNone(() => true)
      })
    })
  })

  describe('a link', () => {
    it('that leaves the site opens a tab of its own and tells the other site nothing of this one', () => {
      draw(SHIPPED[0])
      const out = Array.from(host.querySelectorAll<HTMLAnchorElement>('a'))
        .filter(a => !a.getAttribute('href').startsWith(location.pathname))
      expect(out.length).toBeGreaterThan(20)
      for (const link of out) {
        expect(link.getAttribute('href')).toMatch(/^https:\/\//)
        expect(link.target).toBe('_blank')
        expect(link.rel).toBe('noopener noreferrer')
      }
    })

    it('to another place of the part scrolls there and gives the place the keyboard, without a step of the history', () => {
      draw(MADE_UP)
      const link = host.querySelector<HTMLAnchorElement>('.sx-jump a:nth-child(2)')
      // The site's addresses start from one base: the link carries the page's own address.
      expect(link.getAttribute('href')).toBe(location.pathname + location.search + '#range')
      const [entries, address] = [history.length, location.href]
      const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
      link.dispatchEvent(click)

      expect(click.defaultPrevented).toBeTrue()
      expect(document.activeElement).toBe(host.querySelector('#range'))
      expect([history.length, location.href]).toEqual([entries, address])
      // The place can take the keyboard only for as long as it has it: the markup is as it was afterwards.
      expect(host.querySelector('#range').getAttribute('tabindex')).toBe('-1')
      link.focus()
      expect(host.querySelector('#range').hasAttribute('tabindex')).toBeFalse()
    })

    // A guessed bird's card is open over the daily puzzle, at the puzzle's address. A place of the part
    // that carried the address bar's there opened the puzzle in a tab of its own, and not the bird.
    it('to another place carries the address of the card whose page it is on, which the address bar does not always hold', () => {
      fixture.componentRef.setInput('card', 182)
      draw(MADE_UP)
      const places = Array.from(host.querySelectorAll<HTMLAnchorElement>('.sx-jump a'))

      expect(places.map(link => link.getAttribute('href'))).toEqual([`card/182${location.search}#lead`, `card/182${location.search}#range`])
      // From the site's base, like every address of the site: a card's address is not a folder.
      expect(places.map(link => new URL(link.href).pathname)).toEqual(Array(2).fill(new URL('card/182', document.baseURI).pathname))
      // It is still a place of the part to a press.
      const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
      places[1].dispatchEvent(click)
      expect(click.defaultPrevented).toBeTrue()
      expect(document.activeElement).toBe(host.querySelector('#range'))
      // And a link that leaves the site is told from it by its address, as before.
      expect(host.querySelector<HTMLAnchorElement>('.src a').target).toBe('_blank')
    })

    it('to another place is left to the browser when the visitor asks for a tab of its own', () => {
      draw(MADE_UP)
      const link = host.querySelector<HTMLAnchorElement>('.sx-jump a')
      // The spec's page must not go anywhere either way.
      host.addEventListener('click', event => event.preventDefault(), { once: true })
      const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true })
      link.dispatchEvent(click)

      expect(document.activeElement).not.toBe(host.querySelector('#lead'))
    })
  })

  describe('a picture', () => {
    it('is asked for when its place comes near, and has its place and its description before', () => {
      draw(MADE_UP)
      const picture = host.querySelector<HTMLImageElement>('img')
      expect(picture.hasAttribute('src')).toBeFalse()
      expect([picture.getAttribute('width'), picture.getAttribute('height'), picture.alt]).toEqual(['640', '464', 'A made-up picture.'])
      // Near is measured from the page that scrolls, and some way ahead of it.
      expect(watcher().options.rootMargin).toBe('300px 0px')
      expect(watcher().watched).toContain(picture)

      watcher().near(picture)
      expect(picture.getAttribute('src')).toBe('assets/bird-side/made-up-fig1.webp')
      expect(watcher().watched).not.toContain(picture)
    })

    it('whose name is not a file’s name is never asked for', () => {
      draw({ ...MADE_UP, part: PART.replace('made-up-fig1', '../../x') })
      const picture = host.querySelector<HTMLImageElement>('img')
      expect(watcher().watched).not.toContain(picture)
      fixture.componentInstance.onPrint()
      expect(picture.hasAttribute('src')).toBeFalse()
    })

    it('is asked for with the map when the page is about to be printed', () => {
      draw(MADE_UP)
      fixture.componentInstance.onPrint()

      expect(host.querySelector('img').getAttribute('src')).toBe('assets/bird-side/made-up-fig1.webp')
      http.expectOne(MAP_BASE).flush(BASE)
      expect(host.querySelectorAll('svg.rangemap g.rm-b path').length).toBe(2)
    })
  })

  describe('the map', () => {
    const lands = () => Array.from(host.querySelectorAll('svg.rangemap g.rm-b > g')).map(group => group.getAttribute('class'))

    it('gets its lands when it comes near and not before, between the two marks of its place', () => {
      draw(MADE_UP)
      const map = host.querySelector('svg.rangemap')
      http.expectNone(MAP_BASE)
      expect(lands()).toEqual([])

      watcher().near(map)
      http.expectOne(MAP_BASE).flush(BASE)

      expect(lands()).toEqual(['coast', 'land'])
      const group = host.querySelector('g.rm-b')
      const marks = Array.from(group.childNodes).filter(node => node.nodeType === Node.COMMENT_NODE)
      expect(marks.map(mark => (mark as Comment).data)).toEqual(['base', '/base'])
      expect(marks[0].compareDocumentPosition(group.querySelector('g')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(marks[1].compareDocumentPosition(group.querySelector('g.land')) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
      // The base's own style is not brought along: what is filled and what is stroked is the page's map's to say.
      expect(host.querySelectorAll('style').length).toBe(1)
      expect(said).not.toHaveBeenCalled()
    })

    it('stays without lands, and says so, when the base holds more than lands', () => {
      draw(MADE_UP)
      watcher().near(host.querySelector('svg.rangemap'))
      http.expectOne(MAP_BASE).flush(BASE.replace('<path id="a-AAA"', '<path stroke="#000" id="a-AAA"'))

      expect(lands()).toEqual([])
      expect(said.calls.mostRecent().args[0]).toMatch(/left without its lands/)
    })

    it('stays without lands when the base cannot be fetched, and the next map asks again', () => {
      draw(MADE_UP)
      watcher().near(host.querySelector('svg.rangemap'))
      http.expectOne(MAP_BASE).error(new ProgressEvent('error'))
      expect(lands()).toEqual([])
      expect(said).not.toHaveBeenCalled()

      draw({ ...MADE_UP })
      watcher().near(host.querySelector('svg.rangemap'))
      http.expectOne(MAP_BASE).flush(BASE)
      expect(lands()).toEqual(['coast', 'land'])
    })

    it('of the bird before does not get the lands that arrive after the page has moved on', () => {
      draw(MADE_UP)
      watcher().near(host.querySelector('svg.rangemap'))
      const asked = http.expectOne(MAP_BASE)
      draw({ ...MADE_UP, slug: 'made-up-too' })
      asked.flush(BASE)

      expect(lands()).toEqual([])
    })
  })

  describe('a box behind a small "i"', () => {
    const knowsBoxes = typeof HTMLElement.prototype.showPopover === 'function'
    const escape = () => {
      const heard = jasmine.createSpy('the page’s own dialog')
      document.body.addEventListener('keydown', heard)
      const key = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      document.body.dispatchEvent(key)
      document.body.removeEventListener('keydown', heard)
      return { heard, key }
    }

    it('is named as its "i" is, by the first words of its statement', () => {
      draw(MADE_UP)
      const button = host.querySelector('button.i')
      const box = host.querySelector('#' + button.getAttribute('popovertarget'))
      expect(button.getAttribute('aria-label')).toBe('Where this is from: It is made up.')
      expect(box.getAttribute('aria-label')).toBe(button.getAttribute('aria-label'))
      expect(box.querySelector('button').textContent).toBe('Close')
    })

    it('keeps Escape to itself while it is open, so that the page stays, and does not cancel it', () => {
      if (!knowsBoxes)
        return pending('this browser does not know the boxes')
      draw(MADE_UP)
      host.querySelector<HTMLElement>('#p-made-up-one').showPopover()
      expect(fixture.componentInstance.openBox()).toBeTrue()

      const open = escape()
      expect(open.heard).not.toHaveBeenCalled()
      // The browser closes the box for a key that nothing cancelled.
      expect(open.key.defaultPrevented).toBeFalse()

      host.querySelector<HTMLElement>('#p-made-up-one').hidePopover()
      expect(escape().heard).toHaveBeenCalledTimes(1)
    })

    it('leaves Escape alone when no box is open, and after the part is gone', () => {
      draw(MADE_UP)
      expect(escape().heard).toHaveBeenCalledTimes(1)
      fixture.destroy()
      expect(escape().heard).toHaveBeenCalledTimes(1)
    })
  })
})
