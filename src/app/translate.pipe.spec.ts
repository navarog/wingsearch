import { ChangeDetectionStrategy, Component, inject } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { TranslatePipe } from './translate.pipe'

// The pipe that says a text of the site in the visitor's language, held to four things: every
// pipe answers from one table, which is built once for a language file; a key that the file
// writes with another kind of space is found by the text with a plain one; a text without a
// translation comes back in English; and what is on screen before the language file arrives is
// drawn again when it does, if it reads its words through a method.

type LanguageFile = { [key: string]: { Translated: string } }

// A list that hands a text of every row to the pipe, as the list of plate credits does. A
// template makes a pipe for every `| translate` it holds, so this one makes a pipe a row.
@Component({
  standalone: false,
  selector: 'app-list-of-words',
  template: '<ul>@for (text of texts; track text) {<li>{{ text | translate }}</li>}</ul>',
})
class ListOfWordsComponent {
  texts: string[] = []
}

// What is on screen before the language file arrives, as the cookie banner is. It is checked
// again only when something tells it to, and it has its words twice: read through a method,
// and handed to the pipe in the template.
@Component({
  standalone: false,
  selector: 'app-early-words',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<b>{{ words(\'Decline\') }}</b><i>{{ \'Decline\' | translate }}</i>',
})
class EarlyWordsComponent {
  private translate = inject(TranslatePipe)

  words(text: string): string {
    return this.translate.transform(text)
  }
}

describe('TranslatePipe', () => {
  let store: MockStore

  /** The pipe as components inject it. */
  const pipe = () => TestBed.inject(TranslatePipe)
  /** A language file arrives: the store has its rows from then on. An empty one is English. */
  const arrive = (file: LanguageFile) => store.setState({ app: { translatedContent: file } })

  /** A list of `rows` texts, drawn: what its rows show, and a way to close it. */
  const list = (rows: number) => {
    const fixture = TestBed.createComponent(ListOfWordsComponent)
    fixture.componentInstance.texts = Array.from({ length: rows }, (_, row) => `Text ${row}`)
    fixture.detectChanges()
    const shown = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('li')).map(li => li.textContent)
    return { shown, close: () => fixture.destroy() }
  }

  /**
   * A language file with a translation for each text of such a list, which counts how often
   * each of its rows is read. Whoever builds a table from the file reads every row once.
   */
  const counted = (rows: number, language: string) => {
    const reads = Array.from({ length: rows }, () => 0)
    const file: LanguageFile = {}
    reads.forEach((_, row) => {
      file[`Text ${row}`] = { get Translated() { reads[row]++; return `${language} ${row}` } }
    })
    // How often its rows were read: the row that was read least, and the one that was read most.
    const read = () => ({ least: Math.min(...reads), most: Math.max(...reads) })
    return { file, read, translated: reads.map((_, row) => `${language} ${row}`) }
  }
  const ONCE = { least: 1, most: 1 }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ListOfWordsComponent, EarlyWordsComponent, TranslatePipe],
      providers: [provideMockStore({ initialState: { app: { translatedContent: {} } } }), TranslatePipe],
    })
    store = TestBed.inject(MockStore)
  })

  describe('answers from one table, built once for a language file', () => {
    it('reads a language file once, however many pipes are there when it arrives', () => {
      list(40)
      pipe()
      const german = counted(40, 'Deutsch')

      arrive(german.file)

      expect(german.read()).toEqual(ONCE)
      // Every pipe answers from it: the one a component injects, and a new list's.
      expect(pipe().transform('Text 7')).toBe('Deutsch 7')
      expect(list(40).shown()).toEqual(german.translated)
    })

    it('reads it no more for the pipes that are made after it arrived', () => {
      const german = counted(40, 'Deutsch')
      arrive(german.file)
      pipe()
      expect(german.read()).toEqual(ONCE)

      expect(list(40).shown()).toEqual(german.translated)
      expect(list(40).shown()).toEqual(german.translated)

      expect(german.read()).toEqual(ONCE)
    })

    it('reads it no more when something else in the store changes', () => {
      const german = counted(40, 'Deutsch')
      list(40)
      arrive(german.file)
      expect(german.read()).toEqual(ONCE)

      // A search, a scroll: the store has a new state, and the language file in it is the one it had.
      store.setState({ app: { translatedContent: german.file, scrollDisabled: true } })
      store.setState({ app: { translatedContent: german.file, scrollDisabled: false } })

      expect(german.read()).toEqual(ONCE)
      expect(pipe().transform('Text 7')).toBe('Deutsch 7')
    })

    it('reads the next language file once too, and not for a list that was closed', () => {
      const german = counted(40, 'Deutsch')
      arrive(german.file)
      list(40).close()
      list(40)

      const polish = counted(40, 'Polski')
      arrive(polish.file)

      expect(polish.read()).toEqual(ONCE)
      expect(german.read()).toEqual(ONCE)
      expect(pipe().transform('Text 39')).toBe('Polski 39')
      expect(list(40).shown()).toEqual(polish.translated)
    })

    it('has the table of a long language file ready in well under a second', () => {
      // Some twenty times the rows a language file has today. One pass over them takes a few
      // hundredths of a second. The table used to be copied once for every row, which for this
      // file takes several seconds, and the list of plate credits did that once for every row
      // it has.
      const rows = 6000
      const file: LanguageFile = {}
      for (let row = 0; row < rows; row++) file[`A sentence of the site, the one in row ${row}`] = { Translated: `Satz ${row}` }
      const asked = pipe()

      const start = performance.now()
      arrive(file)
      const answer = asked.transform(`A sentence of the site, the one in row ${rows - 1}`)
      const took = performance.now() - start

      expect(answer).toBe(`Satz ${rows - 1}`)
      expect(took).toBeLessThan(1000)
    })
  })

  describe('finds a key that the language file writes with another kind of space', () => {
    // The spaces that are made plain in a key: the no-break space, the Ogham space mark, the
    // Mongolian vowel separator, the spaces from the en quad to the hair space, the zero width
    // space, the narrow no-break space, the medium mathematical space and the ideographic space.
    const SPACES = [
      0x00A0, 0x1680, 0x180E,
      0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200A,
      0x200B, 0x202F, 0x205F, 0x3000,
    ].map(code => String.fromCharCode(code))
    const named = (space: string) => `U+${space.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`

    it('by the text with a plain space, for each kind', () => {
      const file: LanguageFile = {}
      SPACES.forEach((space, kind) => file[`of${space}cards, kind ${kind}`] = { Translated: `der Karten, Art ${kind}` })
      arrive(file)

      SPACES.forEach((space, kind) =>
        expect(pipe().transform(`of cards, kind ${kind}`)).withContext(named(space)).toBe(`der Karten, Art ${kind}`))
    })

    it('wherever in the key they stand, and however many', () => {
      const [noBreak, thin] = [0x00A0, 0x2009].map(code => String.fromCharCode(code))
      arrive({ [`${noBreak}of${noBreak}${thin}cards${thin}`]: { Translated: 'der Karten' } })

      expect(pipe().transform(' of  cards ')).toBe('der Karten')
    })

    it('and changes nothing else: not another character of a key, and not the text it is asked for', () => {
      const [noBreak] = SPACES
      const tab = String.fromCharCode(9)
      arrive({ [`left${tab}right`]: { Translated: 'links und rechts' }, 'of cards': { Translated: 'der Karten' } })

      expect(pipe().transform(`left${tab}right`)).toBe('links und rechts')
      expect(pipe().transform('left right')).toBe('left right')
      // Only the keys are made plain. A text that is itself written with such a space finds no row.
      expect(pipe().transform(`of${noBreak}cards`)).toBe(`of${noBreak}cards`)
    })
  })

  describe('says a text in English where it has no translation', () => {
    it('before any language file has arrived', () => {
      expect(pipe().transform('Plate credits')).toBe('Plate credits')
      expect(list(3).shown()).toEqual(['Text 0', 'Text 1', 'Text 2'])
    })

    it('for a text that is no row of the language file', () => {
      arrive({ Decline: { Translated: 'Ablehnen' } })

      expect(pipe().transform('Decline')).toBe('Ablehnen')
      expect(pipe().transform('Accept')).toBe('Accept')
    })

    it('for a row that nobody has translated yet', () => {
      arrive({ 'Text 0': { Translated: '' }, 'Text 1': { Translated: null }, 'Text 2': { Translated: 'Zwei' } })

      expect(list(3).shown()).toEqual(['Text 0', 'Text 1', 'Zwei'])
    })

    // The table is made with the first pipe and kept for as long as the page is open, so in the
    // next two the pipe is there before the first file: a table that has held the rows of one
    // language must not keep them when the next file arrives.
    it('and for every text once the site is back in English', () => {
      const asked = pipe()
      arrive({ Decline: { Translated: 'Ablehnen' }, Accept: { Translated: 'Annehmen' } })
      expect(asked.transform('Decline')).toBe('Ablehnen')

      arrive({})

      expect(asked.transform('Decline')).toBe('Decline')
      expect(pipe().transform('Accept')).toBe('Accept')
    })

    it('and for a text that the language before had a row for and the next one has not', () => {
      const asked = pipe()
      arrive({ Decline: { Translated: 'Ablehnen' }, Accept: { Translated: 'Annehmen' } })
      expect(asked.transform('Accept')).toBe('Annehmen')

      arrive({ Decline: { Translated: 'Odrzuć' } })

      expect(asked.transform('Decline')).toBe('Odrzuć')
      expect(asked.transform('Accept')).toBe('Accept')
    })
  })

  describe('when the language file arrives after its words are on screen', () => {
    it('has what reads its words through a method drawn again, in the language', () => {
      const fixture = TestBed.createComponent(EarlyWordsComponent)
      fixture.detectChanges()
      const shown = (selector: string) => (fixture.nativeElement as HTMLElement).querySelector(selector).textContent
      expect(shown('b')).toBe('Decline')

      arrive({ Decline: { Translated: 'Ablehnen' } })
      fixture.detectChanges()

      expect(shown('b')).toBe('Ablehnen')
      // The pipe in a template is pure: it does not run again for a text it has already said.
      // That is why the banner reads its words through a method.
      expect(shown('i')).toBe('Decline')

      arrive({ Decline: { Translated: 'Odrzuć' } })
      fixture.detectChanges()

      expect(shown('b')).toBe('Odrzuć')
    })
  })
})
