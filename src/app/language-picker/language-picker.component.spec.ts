import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { provideMockStore } from '@ngrx/store/testing'
import { LanguageSheetComponent, SAVE_FILE } from '../language-sheet/language-sheet.component'
import { LanguageDialogComponent } from '../search/language-dialog/language-dialog.component'
import { Language } from '../store/languages'
import { TranslatePipe } from '../translate.pipe'
import { BROWSER_LANGUAGES, SITE_LANGUAGES } from '../view-address.service'
import { WORDS } from '../words.directive'
import { EDGE, GAP, LEAST, LanguagePickerComponent, TALL, WIDE, place } from './language-picker.component'

// The language picker: where its panel stands, what it lists, what the keyboard does in it and what a
// pick hands on. The list is made up: the site's own has twelve languages, and the picker is for
// sixty and more.
const language = (code: string, name: string, english: string, more: Partial<Language> = {}): Language =>
  ({ code, name, english, dir: 'ltr', state: 'shipped', ...more })

const LIST: Language[] = [
  language('en', 'English', 'English'),
  language('de', 'Deutsch', 'German', { edition: 'Feuerland' }),
  language('ar', 'العربية', 'Arabic', { dir: 'rtl' }),
  language('pl', 'Polski', 'Polish', { state: 'listed' }),
  language('pt', 'Português', 'Portuguese', { state: 'listed' }),
  language('ko', '한국어', 'Korean'),
  language('fi', 'suomi', 'Finnish'),
  language('el', 'Ελληνικά', 'Greek'),
]

describe('where the language panel stands', () => {
  const button = (left: number, top: number, wide = 90, tall = 36) => ({ left, top, right: left + wide, bottom: top + tall })

  it('hangs under its button, its far edge at the button\'s, as tall as the window has room', () => {
    // A button high in a window of 1280x800: it ends 950px across and 272px down.
    expect(place(button(860, 236), 1280, 800)).toEqual(
      { kind: 'panel', side: 'below', left: 950 - WIDE, width: WIDE, top: 272 + GAP, bottom: null, room: 800 - 272 - GAP - EDGE })
    // A tall window: the panel is no taller than it is made to be.
    expect(place(button(860, 236), 1280, 1400)).toEqual(jasmine.objectContaining({ side: 'below', room: TALL }))
  })

  it('stands above its button where less than it needs is free under it and more is free above', () => {
    // The open filters at 1280x800: the button stands low in the window.
    const where = place(button(860, 600), 1280, 800)
    expect(800 - 636 - GAP - EDGE).toBeLessThan(LEAST)
    expect(where).toEqual(
      { kind: 'panel', side: 'above', left: 950 - WIDE, width: WIDE, top: null, bottom: 800 - 600 + GAP, room: 600 - GAP - EDGE })
    // Exactly what it needs under the button: it stays there.
    expect(place(button(860, 800 - EDGE - GAP - LEAST - 36), 1280, 800)).toEqual(jasmine.objectContaining({ side: 'below', room: LEAST }))
    // Short of it under the button, and more above, where it has what it needs.
    expect(place(button(860, 400), 1280, 400 + 36 + GAP + EDGE + LEAST - 1))
      .toEqual(jasmine.objectContaining({ side: 'above', room: 400 - GAP - EDGE }))
  })

  it('keeps 8px from both edges of the window', () => {
    // A button near the left edge: the panel would begin outside the window.
    expect(place(button(100, 20), 900, 800)).toEqual(jasmine.objectContaining({ kind: 'panel', left: EDGE, width: WIDE }))
    // A button past the right edge of a narrow window.
    expect(place(button(640, 20, 60), 700, 800)).toEqual(jasmine.objectContaining({ kind: 'panel', left: 700 - EDGE - WIDE, width: WIDE }))
    // The narrowest window that has a panel: the panel is as wide as its two margins leave the window.
    expect(place(button(500, 20, 60), 600, 800)).toEqual(jasmine.objectContaining({ kind: 'panel', left: EDGE, width: 600 - 2 * EDGE }))
    for (let wide = 600; wide <= 900; wide += 20) {
      const where = place(button(wide - 150, 20), wide, 800)
      if (where.kind !== 'panel')
        return fail(`a sheet at ${wide}px`)
      expect(where.left).withContext(`${wide}px`).toBeGreaterThanOrEqual(EDGE)
      expect(where.left + where.width).withContext(`${wide}px`).toBeLessThanOrEqual(wide - EDGE)
    }
  })

  it('is a sheet in a narrow window, and in one too low for a panel on either side of its button', () => {
    expect(place(button(294, 20, 56, 44), 390, 844)).toEqual({ kind: 'sheet' })
    expect(place(button(500, 20), 599, 800)).toEqual({ kind: 'sheet' })
    expect(place(button(500, 20), 600, 800).kind).toBe('panel')
    // A phone held sideways: 290px under the button and nothing above it.
    expect(place(button(700, 20), 844, 360)).toEqual({ kind: 'sheet' })
    // Short of what it needs by a pixel under the button, and less above.
    expect(place(button(860, 300), 1280, 300 + 36 + GAP + EDGE + LEAST - 1)).toEqual({ kind: 'sheet' })
  })
})

@Component({
  standalone: false,
  template: `<app-language-picker [language]="language()" (pick)="picked.push($event)"></app-language-picker>
    <button class="elsewhere">elsewhere</button>`,
})
class RowComponent {
  readonly language = signal('de')
  picked: string[] = []
}

describe('LanguagePickerComponent', () => {
  let fixture: ComponentFixture<RowComponent>
  let el: HTMLElement
  let opened: jasmine.Spy
  let saved: jasmine.Spy

  const show = (browser: string[] = ['en-US'], translated: { [key: string]: string } = {}, inUse = 'de') => {
    opened = jasmine.createSpy('open')
    saved = jasmine.createSpy('save file')
    TestBed.configureTestingModule({
      declarations: [RowComponent, LanguagePickerComponent, LanguageSheetComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: { app: {
          language: inUse,
          translatedContent: Object.fromEntries(Object.entries(translated).map(([key, to]) => [key, { Translated: to }])),
        } } }),
        TranslatePipe,
        { provide: SITE_LANGUAGES, useValue: LIST },
        { provide: BROWSER_LANGUAGES, useValue: browser },
        { provide: MatDialog, useValue: { open: opened } },
        // The button to the language's spreadsheet asks no server and saves no file here.
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SAVE_FILE, useValue: saved },
      ],
      // mat-icon is left unrendered: the font's own test holds the icons' names to the font.
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(RowComponent)
    fixture.componentInstance.language.set(inUse)
    fixture.detectChanges()
    el = fixture.nativeElement
    document.body.appendChild(el)
  }

  afterEach(() => {
    fixture?.destroy()
    el?.remove()
  })

  const button = () => el.querySelector<HTMLButtonElement>('.language-button')
  const panel = () => el.querySelector<HTMLElement>('.panel')
  const find = () => el.querySelector<HTMLInputElement>('.find input')
  const isOpen = () => { fixture.detectChanges(); return panel().classList.contains('shown') }
  const rows = (group: 'yours' | 'all') => Array.from(el.querySelectorAll<HTMLElement>(`.rows.${group} .row`))
  const names = (group: 'yours' | 'all') => rows(group).map(row => row.querySelector('.own').textContent)
  const type = (text: string) => {
    find().value = text
    find().dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }
  const key = (name: string, on: Element = document.activeElement) => {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
    on.dispatchEvent(event)
    fixture.detectChanges()
    return event
  }
  const press = () => { button().click(); fixture.detectChanges() }

  describe('the button', () => {
    it('shows the language in use by its flag and its own name, whole, and says it to a screen reader in one name', () => {
      show()
      expect(button().querySelector('.name').textContent).toBe('Deutsch')
      // The page is in German: the name says nothing of its language.
      expect(button().querySelector('.name').getAttribute('lang')).toBeNull()
      // The name is the language's own at every width: the button has no code and no globe.
      expect(button().querySelector('.code')).toBeNull()
      expect(button().querySelector('mat-icon')).toBeNull()
      expect(button().querySelector('.label').textContent).toBe('Language')
      expect(button().getAttribute('aria-label')).toBe('Language: Deutsch')
      // The spans are for the eye: the name says it once.
      expect(Array.from(button().querySelectorAll('span')).every(span => span.getAttribute('aria-hidden') === 'true')).toBeTrue()
      expect(button().getAttribute('aria-expanded')).toBe('false')
      expect(button().getAttribute('aria-controls')).toBe(panel().id)
    })

    // The flag is named by the language's code, has no name of its own (the button's name says the
    // language) and has its size before its picture is here.
    it('draws the flag of the language in use before its name, and no other picture', () => {
      show()
      const flags = Array.from(button().querySelectorAll('img'))
      expect(flags.map(flag => flag.getAttribute('src'))).toEqual(['assets/icons/i18n/de.webp'])
      expect(flags[0].getAttribute('alt')).toBe('')
      expect([flags[0].getAttribute('width'), flags[0].getAttribute('height')]).toEqual(['32', '16'])
      expect(flags[0].compareDocumentPosition(button().querySelector('.name')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // A closed picker draws that one flag.
      expect(el.querySelectorAll('img, picture, svg').length).toBe(1)
    })

    it('follows the language it is handed, and a language the list does not have is English', () => {
      show()
      fixture.componentInstance.language.set('ar')
      fixture.detectChanges()
      expect(button().querySelector('.name').textContent).toBe('العربية')
      expect(button().querySelector('img').getAttribute('src')).toBe('assets/icons/i18n/ar.webp')
      // Picked, and its file not here yet: the page is still in German, and the name says what it is in.
      expect(button().querySelector('.name').getAttribute('lang')).toBe('ar')
      expect(button().querySelector('.name').getAttribute('dir')).toBe('rtl')
      fixture.componentInstance.language.set('xx')
      fixture.detectChanges()
      expect(button().querySelector('.name').textContent).toBe('English')
      expect(button().querySelector('img').getAttribute('src')).toBe('assets/icons/i18n/en.webp')
    })

    it('says its name in the visitor\'s language where the language has it', () => {
      show(['en-US'], { 'Language: {name}': 'Sprache: {name}' })
      expect(button().getAttribute('aria-label')).toBe('Sprache: Deutsch')
    })

    it('keeps its clicks from whatever it stands in', () => {
      show()
      const heard = jasmine.createSpy('click')
      el.addEventListener('click', heard)
      press()
      expect(isOpen()).toBeTrue()
      rows('all')[0].click()
      expect(heard).not.toHaveBeenCalled()
    })
  })

  describe('the panel', () => {
    it('is closed at first, opens on a press with the keyboard in its search field, and closes on the next', () => {
      show()
      expect(isOpen()).toBeFalse()
      press()
      expect(isOpen()).toBeTrue()
      expect(button().getAttribute('aria-expanded')).toBe('true')
      expect(document.activeElement).toBe(find())
      expect(panel().getAttribute('role')).toBe('dialog')
      expect(panel().getAttribute('aria-label')).toBe('Language')
      press()
      expect(isOpen()).toBeFalse()
      expect(button().getAttribute('aria-expanded')).toBe('false')
    })

    it('lists the visitor\'s own languages first: the one in use, the browser\'s that the site has, and English always', () => {
      show(['fi-FI', 'sv', 'ko-KR'])
      press()
      expect(names('yours')).toEqual(['Deutsch', 'suomi', '한국어', 'English'])
      // A browser set to English and the site in English: English once.
      fixture.destroy()
      el.remove()
      TestBed.resetTestingModule()
      show(['en-GB'], {}, 'en')
      press()
      expect(names('yours')).toEqual(['English'])
    })

    it('lists every language by its own name, each script together, with the English name beside it', () => {
      show()
      press()
      expect(names('all')).toEqual(['Deutsch', 'English', 'Polski', 'Português', 'suomi', 'Ελληνικά', 'العربية', '한국어'])
      expect(el.querySelector('.count').textContent).toBe('8')
      const row = (code: string) => rows('all').find(found => found.dataset.code === code)
      expect(row('ko').querySelector('.english').textContent).toBe('Korean')
      expect(row('ko').querySelector('.english').getAttribute('lang')).toBe('en')
      expect(row('ko').querySelector('.own').getAttribute('lang')).toBe('ko')
      expect(row('ar').querySelector('.own').getAttribute('dir')).toBe('rtl')
      // English's two names are one word: it is written once.
      expect(row('en').querySelector('.english')).toBeNull()
    })

    it('draws its rows only while it is open, so that a closed picker says nothing of a language', () => {
      show(['en-GB'], {}, 'en')
      expect(el.querySelectorAll('[lang]').length).toBe(0)
      expect(el.querySelectorAll('.row').length).toBe(0)
      press()
      expect(el.querySelectorAll('.row').length).toBe(9)
      press()
      expect(el.querySelectorAll('[lang]').length).toBe(0)
    })

    it('begins every row with the flag of the row\'s language, in "Your languages" and among all', () => {
      show(['fi-FI', 'ko-KR'])
      press()
      const all = [...rows('yours'), ...rows('all')]
      expect(all.length).toBe(4 + 8)
      for (const row of all) {
        const code = row.dataset.code
        const flags = Array.from(row.querySelectorAll('img'))
        expect(flags.map(flag => flag.getAttribute('src'))).withContext(code).toEqual([`assets/icons/i18n/${code}.webp`])
        // The name stands beside it, so the flag has none; and it has its size, so that no row moves when it arrives.
        expect(flags[0].getAttribute('alt')).withContext(code).toBe('')
        expect([flags[0].getAttribute('width'), flags[0].getAttribute('height')]).withContext(code).toEqual(['32', '16'])
        expect(row.firstElementChild).withContext(code).toBe(flags[0])
      }
      // The flags are the panel's only pictures.
      expect(panel().querySelectorAll('img, picture, svg').length).toBe(all.length)
    })

    it('keeps a row\'s box for a flag that has not arrived: the flag has its size from the stylesheet', () => {
      show()
      press()
      const flag = rows('all')[0].querySelector('img')
      // Whatever the picture's own shape and whether it is here or not, its box is 32 by 16.
      expect([flag.getBoundingClientRect().width, flag.getBoundingClientRect().height]).toEqual([32, 16])
      expect(getComputedStyle(flag).objectFit).toBe('contain')
    })

    it('tags a language that is only partly there, and no other', () => {
      show()
      press()
      const tagged = rows('all').filter(row => row.querySelector('.partly')).map(row => row.dataset.code)
      expect(tagged).toEqual(['pl', 'pt'])
      expect(rows('all').find(row => row.dataset.code === 'pl').querySelector('.partly').textContent).toBe('partly translated')
    })

    it('marks the language in use, wherever it is listed', () => {
      show()
      press()
      const current = Array.from(el.querySelectorAll('.row[aria-current="true"]')).map((row: HTMLElement) => row.dataset.code)
      expect(current).toEqual(['de', 'de'])
    })

    it('has rows that are buttons and hold no address', () => {
      show()
      press()
      expect(rows('all').every(row => row.tagName === 'BUTTON' && row.getAttribute('type') === 'button')).toBeTrue()
      expect(panel().querySelectorAll('a, [href]').length).toBe(0)
    })
  })

  describe('the search field', () => {
    it('finds a language by its own name, its English name and its code, whatever the case and the accents', () => {
      show()
      press()
      type('po')
      expect(names('all')).toEqual(['Polski', 'Português'])
      // While a search narrows the list, "Your languages" is not shown beside it.
      expect(rows('yours').length).toBe(0)
      expect(el.querySelector('.count').textContent).toBe('2')
      type('GREEK')
      expect(names('all')).toEqual(['Ελληνικά'])
      type('portugues')
      expect(names('all')).toEqual(['Português'])
      type('ko')
      expect(names('all')).toEqual(['한국어'])
      type('  ')
      expect(names('all').length).toBe(8)
      expect(rows('yours').length).toBeGreaterThan(0)
    })

    it('says so where nothing is found', () => {
      show()
      press()
      type('qqq')
      expect(rows('all').length).toBe(0)
      expect(el.querySelector('.none').textContent).toBe('No language found.')
      expect(el.querySelector('.none').getAttribute('role')).toBe('status')
    })

    it('is empty again when the panel is opened the next time', () => {
      show()
      press()
      type('po')
      press()
      press()
      expect(find().value).toBe('')
      expect(names('all').length).toBe(8)
    })
  })

  describe('the keyboard', () => {
    it('goes through the rows with the arrow keys, from the search field and back to it', () => {
      show(['fi'])
      press()
      const all = [...rows('yours'), ...rows('all')]
      expect(key('ArrowDown').defaultPrevented).toBeTrue()
      expect(document.activeElement).toBe(all[0])
      key('ArrowDown')
      expect(document.activeElement).toBe(all[1])
      key('ArrowUp')
      key('ArrowUp')
      expect(document.activeElement).toBe(find())
      // Past the last row there is nothing: the keyboard stays on it.
      all[all.length - 1].focus()
      key('ArrowDown')
      expect(document.activeElement).toBe(all[all.length - 1])
    })

    it('closes on Escape, gives the keyboard back to the button, and keeps the key from the page behind', () => {
      show()
      const heard = jasmine.createSpy('keydown')
      document.body.addEventListener('keydown', heard)
      press()
      key('ArrowDown')
      const event = key('Escape')
      document.body.removeEventListener('keydown', heard)
      expect(isOpen()).toBeFalse()
      expect(document.activeElement).toBe(button())
      // Stopped, so that a dialog behind does not close on the same key, and not cancelled.
      expect(heard.calls.all().some(call => call.args[0].key === 'Escape')).toBeFalse()
      expect(event.defaultPrevented).toBeFalse()
      // With the panel closed the picker listens for no key.
      document.body.addEventListener('keydown', heard)
      key('Escape', button())
      document.body.removeEventListener('keydown', heard)
      expect(heard.calls.all().some(call => call.args[0].key === 'Escape')).toBeTrue()
    })

    it('closes when the keyboard leaves the picker, and not while it moves inside it', () => {
      show()
      press()
      const row = rows('all')[0]
      find().dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: row }))
      expect(isOpen()).toBeTrue()
      row.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: el.querySelector('.elsewhere') }))
      expect(isOpen()).toBeFalse()
    })
  })

  describe('a pick', () => {
    it('hands on the language\'s code, closes the panel and gives the keyboard back to the button', () => {
      show()
      press()
      rows('all').find(row => row.dataset.code === 'ko').click()
      expect(fixture.componentInstance.picked).toEqual(['ko'])
      expect(isOpen()).toBeFalse()
      expect(document.activeElement).toBe(button())
    })

    it('of the language in use is a pick too: it is how a visitor says "keep it"', () => {
      show()
      press()
      rows('yours')[0].click()
      expect(fixture.componentInstance.picked).toEqual(['de'])
    })

    it('by the keyboard is the row\'s own click', () => {
      show()
      press()
      type('suomi')
      key('ArrowDown')
      expect((document.activeElement as HTMLElement).dataset.code).toBe('fi');
      (document.activeElement as HTMLElement).click()
      expect(fixture.componentInstance.picked).toEqual(['fi'])
    })
  })

  it('closes on a press elsewhere on the page, and not on one inside it', () => {
    show()
    press()
    panel().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(isOpen()).toBeTrue()
    el.querySelector('.elsewhere').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(isOpen()).toBeFalse()
  })

  it('leads to the page about helping with a language, which the mark beside the old select opened', () => {
    show()
    press()
    // The foot's own button: the one before it, to the language's spreadsheet, is inside its own element.
    const about = el.querySelector<HTMLButtonElement>('.about > button')
    expect(about.querySelector('span').textContent).toBe('More about language support')
    expect(about.getAttribute('appAnalyticsEvent')).toBe('Show language support')
    about.click()
    expect(opened).toHaveBeenCalledWith(LanguageDialogComponent, jasmine.objectContaining({ closeOnNavigation: true }))
    expect(isOpen()).toBeFalse()
  })

  describe('the way to every text of the language in use', () => {
    const sheet = () => el.querySelector<HTMLButtonElement>('.about app-language-sheet button')

    it('is a button under the rows, before the way to the page about helping, and no row of the list', () => {
      show()
      press()
      expect(sheet().textContent).toBe('All texts in this language as a spreadsheet')
      expect(sheet().getAttribute('type')).toBe('button')
      expect(sheet().classList.contains('row')).toBeFalse()
      const foot = Array.from(el.querySelectorAll<HTMLElement>('.about button'))
      expect(foot.map(button => button.textContent.trim()))
        .toEqual(['All texts in this language as a spreadsheet', 'help_outlineMore about language support'])
      // The foot comes after every row of the list.
      const last = rows('all').at(-1)
      expect(last.compareDocumentPosition(sheet()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // No element of the open picker holds an address, with the button there as without it.
      expect(el.querySelectorAll('a, [href], [download]').length).toBe(0)
      TestBed.inject(HttpTestingController).expectNone(() => true)
    })

    it('fetches the workbook of the language in use when it is pressed, hands no language on, and the panel stays open', () => {
      show()
      press()
      sheet().click()
      fixture.detectChanges()
      const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1]).buffer
      TestBed.inject(HttpTestingController).expectOne('translations/de.xlsx').flush(bytes)
      expect(saved).toHaveBeenCalledOnceWith(bytes, 'wingsearch-de.xlsx')
      expect(fixture.componentInstance.picked).toEqual([])
      expect(opened).not.toHaveBeenCalled()
      expect(isOpen()).toBeTrue()
    })

    it('is not there on an English page, which has no workbook, and the foot is as it was', () => {
      show(['en-US'], {}, 'en')
      press()
      expect(sheet()).toBeNull()
      const foot = Array.from(el.querySelectorAll<HTMLElement>('.about button'))
      expect(foot.map(button => button.textContent.trim())).toEqual(['help_outlineMore about language support'])
      expect(el.querySelector<HTMLElement>('.about app-language-sheet').getBoundingClientRect().height).toBe(0)
    })

    it('is no stop of the arrow keys, which go through the rows, and takes the keyboard by Tab like the button after it', () => {
      show()
      press()
      const all = rows('all')
      all.at(-1).focus()
      key('ArrowDown')
      expect(document.activeElement).toBe(all.at(-1))
      expect(sheet().tabIndex).toBe(0)
      sheet().focus()
      expect(document.activeElement).toBe(sheet())
      // The keyboard is still in the picker: the panel does not close for it.
      expect(isOpen()).toBeTrue()
    })
  })

  it('says its words in the visitor\'s language where it has them, and marks the others as English', () => {
    show(['en-US'], { 'Your languages': 'Deine Sprachen', 'partly translated': 'teilweise übersetzt' })
    press()
    const heads = Array.from(el.querySelectorAll('h3'))
    expect(heads[0].textContent).toBe('Deine Sprachen')
    expect(heads[0].getAttribute('lang')).toBeNull()
    const all = heads[1].querySelector('span')
    expect(all.textContent).toBe('All languages')
    expect(all.getAttribute('lang')).toBe('en')
    expect(all.getAttribute('dir')).toBe('ltr')
    expect(el.querySelector('.partly').textContent).toBe('teilweise übersetzt')
  })
})
