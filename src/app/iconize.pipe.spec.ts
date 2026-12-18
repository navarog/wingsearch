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
