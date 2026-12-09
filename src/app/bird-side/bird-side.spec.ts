import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { Observable, Subject, of } from 'rxjs'
import { BirdSideComponent } from './bird-side.component'
import { ATTRIBUTES, ELEMENTS, MAP_PROPERTIES, readBase, readPart } from './bird-side-markup'
import { BIRD_SIDES, BirdSide, BirdSideService, MAP_BASE, PART_SHEET_LOADER } from './bird-side.service'
import { TranslatePipe } from '../translate.pipe'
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

describe('BirdSideService', () => {
  let http: HttpTestingController
  let sides: BirdSideService
  let sheet: Subject<boolean>
  let sheetsAsked: number
  const FILE = 'assets/data/bird-side/made-up.json'

  beforeEach(() => {
    sheetsAsked = 0
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: BIRD_SIDES, useValue: { 'Avis ficta': 'made-up', 'Avis altera': 'another' } },
        { provide: PART_SHEET_LOADER, useValue: (): Observable<boolean> => {
          sheetsAsked++
          sheet = new Subject<boolean>()
          return sheet
        } },
      ],
    })
    http = TestBed.inject(HttpTestingController)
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
  const observer = window.IntersectionObserver

  beforeEach(() => {
    Watcher.made = []
    window.IntersectionObserver = Watcher as unknown as typeof IntersectionObserver
    TestBed.configureTestingModule({
      declarations: [BirdSideComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideMockStore({ initialState: STATE }), TranslatePipe,
        { provide: PART_SHEET_LOADER, useValue: () => of(true) },
      ],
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
