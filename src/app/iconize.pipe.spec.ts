import { TestBed } from '@angular/core/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { IconizePipe } from './iconize.pipe'
import { TranslatePipe } from './translate.pipe'

// A symbol in a card's text is a picture, and a browser may end a line after a picture. A mark
// that follows a symbol must not begin the next line, so the pipe ties the two together. These
// are the marks it ties: the ones of a text in Latin letters, the ones of a text in Japanese or
// Chinese, and the danda and the double danda that end a sentence in Hindi.
describe('IconizePipe', () => {
  let pipe: IconizePipe

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideMockStore({ initialState: { app: { translatedContent: {} } } }), TranslatePipe, IconizePipe],
    })
    pipe = TestBed.inject(IconizePipe)
  })

  const drawn = (text: string) => {
    const host = document.createElement('div')
    host.innerHTML = pipe.transform(text)
    return host
  }
  const read = (host: HTMLElement) => host.textContent.replace(/\s+/g, '')

  for (const mark of ['.', ',', ';', '-', '_', ')', '、', '。', '，', '：', '；', '！', '？', '）', '」', '』', '”', '।', '॥']) {
    it(`keeps ${mark} on the line of the symbol before it`, () => {
      const host = drawn(`を得る[egg]${mark}次に`)
      const tied = host.querySelectorAll('span.nobr')
      expect(tied.length).toBe(1)
      expect(tied[0].querySelector('img').getAttribute('src')).toBe('assets/icons/png/egg.webp')
      expect(read(tied[0] as HTMLElement)).toBe(mark)
      // The text around the two is as it was written.
      expect(read(host)).toBe(`を得る${mark}次に`)
    })
  }

  const NO_MARKS = [['a letter', 'を'], ['a space', ' '], ['a bracket that opens', '「'], ['a parenthesis that opens', '（'], ['a digit', '１'],
    ['a quotation mark that opens', '“']]
  for (const [what, next] of NO_MARKS) {
    it(`ties a symbol to nothing before ${what}`, () => {
      const host = drawn(`[egg]${next}２個`)
      expect(host.querySelectorAll('span.nobr').length).toBe(0)
      expect(host.querySelectorAll('img').length).toBe(1)
      expect(read(host)).toBe(`${next}２個`.replace(/\s+/g, ''))
    })
  }

  it('ties each symbol of a text to its own mark', () => {
    const host = drawn('[fish]、[rodent]。[seed]')
    const tied = Array.from(host.querySelectorAll('span.nobr'))
    expect(tied.map(pair => [pair.querySelector('img').getAttribute('alt'), read(pair as HTMLElement)]))
      .toEqual([['fish', '、'], ['rodent', '。']])
    expect(host.querySelectorAll('img').length).toBe(3)
  })
})

// In the text of a power a card prints some symbols another way than elsewhere: the seed and the
// rodent darker, and on a coloured band every symbol that has one on a soft glow. The card asks
// the pipe for both; nothing else does.
describe('IconizePipe, the symbols of a power\'s text as a card prints them', () => {
  let pipe: IconizePipe

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideMockStore({ initialState: { app: { translatedContent: {} } } }), TranslatePipe, IconizePipe],
    })
    pipe = TestBed.inject(IconizePipe)
  })

  const drawn = (text: string, dark = false, glow = false) => {
    const host = document.createElement('div')
    host.innerHTML = pipe.transform(text, dark, glow)
    return host
  }
  const sources = (host: HTMLElement, selector = 'img') =>
    Array.from(host.querySelectorAll(selector)).map(img => img.getAttribute('src'))
  const PNG = 'assets/icons/png/'

  // The symbols that are drawn as a pair, with the picture that stands over the glow.
  const PAIRS = [['forest', 'forest'], ['grassland', 'grassland'], ['wetland', 'wetland'], ['invertebrate', 'invertebrate'],
    ['seed', 'seed-dark'], ['fruit', 'fruit'], ['fish', 'fish'], ['rodent', 'rodent-dark'], ['nectar', 'nectar'], ['wild', 'wild'],
    ['egg', 'egg'], ['flocking', 'flocking'], ['bonus_cards', 'bonus_cards']]
  const IN_A_SQUARE = ['invertebrate', 'fruit']
  // The three whose picture is narrower than it is high: their glow says which symbol it is under.
  const NARROW = ['nectar', 'egg', 'flocking']
  // The two whose glow and sign are one picture.
  const ONE_PICTURE = [['card', 'card-glow@2x'], ['predator', 'predator-glow@2x']]
  // Symbols that have no glow: the die, the five nests, a hummingbird's sign and a card sign of another kind.
  const PLAIN = ['die', 'bowl', 'cavity', 'ground', 'platform', 'star', 'bee', 'point']

  for (const [name, file] of PAIRS) {
    it(`draws [${name}] on a glow as its picture over the glow's own picture`, () => {
      const host = drawn(`Gain 1 [${name}] from the supply.`, true, true)
      const slot = host.querySelector('span.icon-slot')
      expect(slot).not.toBeNull()
      // The invertebrate and the fruit stand in a square box: their pictures are no squares.
      expect(slot.className).toBe(IN_A_SQUARE.includes(name) ? 'icon-slot icon-slot-square' : 'icon-slot')
      // The glow first, so that the symbol is drawn after it, and both inside the slot. The glow of a
      // narrow symbol says whose it is, for the stylesheet, which lays its middle on the symbol's.
      expect(Array.from(slot.children).map(el => `${el.tagName.toLowerCase()}.${el.className}`))
        .toEqual([NARROW.includes(name) ? `img.icon-glow icon-glow-${name}` : 'img.icon-glow', 'picture.icon-picture'])
      expect(sources(host)).toEqual([`${PNG}glow-layer/${file}.webp`, `${PNG}${file}.webp`])
      // Nothing but the two pictures is in the slot: a space in it would take room in the line.
      expect(slot.textContent).toBe('')
      // The glow says nothing to a screen reader; the symbol says what the marker's name is.
      const glow = slot.querySelector('img.icon-glow')
      expect(glow.getAttribute('alt')).toBe('')
      expect(glow.getAttribute('aria-hidden')).toBe('true')
      expect(glow.hasAttribute('aria-label')).toBe(false)
      const symbol = slot.querySelector('img.icon-image')
      expect(symbol.getAttribute('alt')).toBe(name)
      expect(symbol.getAttribute('aria-label')).toBe(`${name} icon`)
      expect(symbol.getAttribute('aria-hidden')).toBe('false')
      expect(symbol.className).toBe('icon-image')
    })
  }

  for (const [name, file] of ONE_PICTURE) {
    it(`draws [${name}] on a glow as one picture, named as the symbol`, () => {
      const host = drawn(`Tuck 1 [${name}] behind this bird.`, true, true)
      expect(host.querySelector('.icon-slot, .icon-glow')).toBeNull()
      const pictures = Array.from(host.querySelectorAll('img'))
      expect(pictures.length).toBe(1)
      expect(pictures[0].getAttribute('src')).toBe(`${PNG}${file}.webp`)
      expect(pictures[0].className).toBe(`icon-image icon-on-glow icon-on-glow-${name}`)
      expect(pictures[0].parentElement.className).toBe('icon-picture')
      expect(pictures[0].getAttribute('alt')).toBe(name)
      expect(pictures[0].getAttribute('aria-label')).toBe(`${name} icon`)
      expect(pictures[0].getAttribute('aria-hidden')).toBe('false')
    })
  }

  for (const name of PLAIN) {
    it(`draws [${name}] as it is, with a glow asked: it has none`, () => {
      const host = drawn(`Roll any [${name}] here.`, true, true)
      expect(host.querySelector('.icon-slot, .icon-glow, .icon-on-glow')).toBeNull()
      expect(host.innerHTML).toBe(drawn(`Roll any [${name}] here.`).innerHTML)
      expect(sources(host)).toEqual([`${PNG}${name}.webp`])
    })
  }

  it('draws no glow where none is asked, whatever the symbol', () => {
    const text = [...PAIRS, ...ONE_PICTURE].map(([name]) => `[${name}]`).join(' and ') + '.'
    for (const dark of [false, true]) {
      const host = drawn(text, dark)
      expect(host.querySelector('.icon-slot, .icon-glow, .icon-on-glow')).toBeNull()
      expect(sources(host).filter(src => /glow/.test(src))).toEqual([])
      expect(host.querySelectorAll('img').length).toBe(PAIRS.length + ONE_PICTURE.length)
    }
  })

  it('draws the seed and the rodent dark where that is asked, and light where it is not', () => {
    const text = 'Cache 1 [seed] or 1 [rodent], not a [fish].'
    expect(sources(drawn(text))).toEqual([`${PNG}seed.webp`, `${PNG}rodent.webp`, `${PNG}fish.webp`])
    expect(sources(drawn(text, true))).toEqual([`${PNG}seed-dark.webp`, `${PNG}rodent-dark.webp`, `${PNG}fish.webp`])
    // Dark, the two are named as before, and nothing else of what is written changes.
    expect(Array.from(drawn(text, true).querySelectorAll('img')).map(img => img.getAttribute('alt'))).toEqual(['seed', 'rodent', 'fish'])
    expect(drawn(text, true).innerHTML.replace(/-dark\.webp/g, '.webp')).toBe(drawn(text).innerHTML)
  })

  it('draws the dark seed and the dark rodent on a glow, asked for dark or not: a card has no light one there', () => {
    for (const dark of [false, true]) {
      expect(sources(drawn('[seed] [rodent]', dark, true)))
        .toEqual([`${PNG}glow-layer/seed-dark.webp`, `${PNG}seed-dark.webp`, `${PNG}glow-layer/rodent-dark.webp`, `${PNG}rodent-dark.webp`])
    }
  })

  it('leaves the words and the spaces around a symbol as they are without a glow', () => {
    const text = 'Gain 1 [seed] from the birdfeeder, if available. Tuck 1 [card]. Lay 1 [egg]; then roll a [die].'
    const words = (host: HTMLElement) => host.textContent.replace(/\s+/g, ' ')
    expect(words(drawn(text, true, true))).toBe(words(drawn(text)))
    // A symbol's picture follows the same words in both.
    const whole = (img: Element) => img.closest('.icon-slot') ?? img.closest('picture')
    const before = (host: HTMLElement) => Array.from(host.querySelectorAll('img.icon-image'))
      .map(img => [img.getAttribute('alt'), whole(img).previousSibling.textContent.replace(/\s+/g, ' ')])
    expect(before(drawn(text, true, true))).toEqual(before(drawn(text)))
  })

  for (const mark of ['.', ',', ';', ')', '。', '、']) {
    it(`keeps ${mark} on the line of a symbol on a glow`, () => {
      for (const name of ['egg', 'card', 'seed']) {
        const host = drawn(`を得る[${name}]${mark}次に`, true, true)
        const tied = host.querySelectorAll('span.nobr')
        expect(tied.length).toBe(1)
        // The whole symbol is tied, its glow with it, and the mark follows it inside the same span.
        expect(tied[0].querySelectorAll('img.icon-image').length).toBe(1)
        expect(tied[0].querySelectorAll('.icon-glow, .icon-on-glow').length).toBe(1)
        expect(tied[0].textContent.replace(/\s+/g, '')).toBe(mark)
        expect(tied[0].lastChild.textContent.trim()).toBe(mark)
        expect(host.textContent.replace(/\s+/g, '')).toBe(`を得る${mark}次に`)
      }
    })
  }

  it('says a symbol on a glow in the site\'s language as it says a plain one', () => {
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({
      providers: [provideMockStore({ initialState: { app: { language: 'de', translatedContent: { seed: { Translated: 'Samen' } } } } }),
        TranslatePipe, IconizePipe],
    })
    const german = TestBed.inject(IconizePipe)
    const host = document.createElement('div')
    host.innerHTML = german.transform('[seed] [card]', true, true)
    const symbols = Array.from(host.querySelectorAll('img.icon-image'))
    expect(symbols.map(img => img.getAttribute('alt'))).toEqual(['Samen', 'card'])
    expect(symbols[0].getAttribute('aria-label')).toBe('Samen icon')
    expect(symbols[0].hasAttribute('lang')).toBe(false)
    // A name the language lacks is said in English and says so, on a glow too.
    expect(symbols[1].getAttribute('lang')).toBe('en')
    expect(host.querySelector('img.icon-glow').getAttribute('alt')).toBe('')
  })
})
