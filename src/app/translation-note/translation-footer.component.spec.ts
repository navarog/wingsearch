import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CorrectionComponent, NEW_TAB } from '../correction/correction.component'
import { LanguageSheetComponent, SAVE_FILE } from '../language-sheet/language-sheet.component'
import { AppState } from '../store/app.interfaces'
import { hasMachineText } from '../store/machine-texts'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { TranslationFooterComponent } from './translation-footer.component'

// The footer's sentence about where a language's texts come from. It is there only in a language
// whose file has a text that a machine translated. Its first button opens the form with the language
// alone, and its second fetches the language's texts as a spreadsheet.
const state = (more: object = {}) => ({ app: { language: 'de', birdCards: [], bonusCards: [], translatedContent: {}, ...more } })

describe('whether a language has a machine\'s text', () => {
  const has = (more: object) => hasMachineText(state(more) as unknown as { app: AppState })

  it('is no for English, and for a language whose texts are all printed or people\'s', () => {
    expect(has({})).toBeFalse()
    expect(has({
      birdCards: [{ id: 2, translated: ['Common name'] }, { id: 3, translated: ['Common name'], c: { 'Common name': 'Wikidata' } }],
      bonusCards: [{ id: 1000, translated: ['Bonus card'] }],
      translatedContent: { Close: { Translated: 'Schließen' } },
    })).toBeFalse()
  })

  it('is yes for a machine\'s text on a bird, on a bonus card or among the site\'s own words', () => {
    expect(has({ birdCards: [{ id: 2 }, { id: 3, translated: ['Flavor text'], m: ['Flavor text'] }] })).toBeTrue()
    expect(has({ bonusCards: [{ id: 1000, translated: ['Condition'], m: ['Condition'] }] })).toBeTrue()
    expect(has({ translatedContent: { Close: { Translated: 'Schließen', m: true } } })).toBeTrue()
    // A list of no texts says nothing.
    expect(has({ birdCards: [{ id: 3, m: [] }] })).toBeFalse()
  })
})

describe('TranslationFooterComponent', () => {
  let fixture: ComponentFixture<TranslationFooterComponent>
  let el: HTMLElement
  let store: MockStore
  let opened: jasmine.Spy
  let saved: jasmine.Spy

  const show = (more: object = {}) => {
    opened = jasmine.createSpy('new tab')
    saved = jasmine.createSpy('save file')
    TestBed.configureTestingModule({
      declarations: [TranslationFooterComponent, CorrectionComponent, LanguageSheetComponent, ...WORDS],
      providers: [provideMockStore({ initialState: state(more) }), TranslatePipe, { provide: NEW_TAB, useValue: opened },
        provideHttpClient(), provideHttpClientTesting(), { provide: SAVE_FILE, useValue: saved }],
      // mat-icon is left unrendered: the font's own test holds the icons' names to the font.
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
    fixture = TestBed.createComponent(TranslationFooterComponent)
    fixture.detectChanges()
    el = fixture.nativeElement
  }
  const MACHINE = { birdCards: [{ id: 3, translated: ['Flavor text'], m: ['Flavor text'] }] }

  it('draws nothing in a language without a machine\'s text, and nothing in English', () => {
    show()
    expect(el.textContent.trim()).toBe('')
    expect(el.children.length).toBe(0)
    store.setState(state({ language: 'en' }))
    fixture.detectChanges()
    expect(el.children.length).toBe(0)
  })

  it('says where the texts come from in a language that has a machine\'s text, with the note\'s mark drawn as its icon', () => {
    show(MACHINE)
    const sentence = el.querySelector('.translated > span')
    const mark = sentence.querySelector('mat-icon')
    expect(mark.textContent).toBe('info_outline')
    // The mark is named as the note on a card is, for a reader who does not see it.
    expect(mark.getAttribute('role')).toBe('img')
    expect(mark.getAttribute('aria-label')).toBe('About this translation')
    // Material hides an icon from a screen reader unless its element says otherwise.
    expect(mark.getAttribute('aria-hidden')).toBe('false')
    mark.remove()
    expect(sentence.textContent.replace(/\s+/g, ' ').trim()).toBe(
      'Card names and texts come from the printed edition where one exists. Everything else is machine translation. '
      + 'Open a card: its says which texts.')
    // English inside another language says so.
    expect(sentence.getAttribute('lang')).toBe('en')
  })

  it('comes and goes with the language\'s file', () => {
    show()
    store.setState(state(MACHINE))
    fixture.detectChanges()
    expect(el.querySelector('.translated')).not.toBeNull()
    store.setState(state({ language: 'en' }))
    fixture.detectChanges()
    expect(el.querySelector('.translated')).toBeNull()
  })

  it('has two buttons and no link: the first opens the form with the language alone', () => {
    show(MACHINE)
    const buttons = el.querySelectorAll<HTMLButtonElement>('button')
    expect(buttons.length).toBe(2)
    expect(el.querySelectorAll('a, [href]').length).toBe(0)
    buttons[0].click()
    expect(opened).toHaveBeenCalledOnceWith(
      'https://github.com/navarog/wingsearch/issues/new?template=translation.yml&title=%5Bde%5D&language=de')
    TestBed.inject(HttpTestingController).expectNone(() => true)
  })

  it('and the second, on a line of its own under the sentence, fetches every text of the language as a spreadsheet', () => {
    show(MACHINE)
    // The sentence's paragraph holds the button to the form and no other; the line after it holds this one.
    expect(el.querySelectorAll('.translated button').length).toBe(1)
    const line = el.querySelector('.translated').nextElementSibling
    expect(line.classList.contains('all-texts')).toBeTrue()
    const sheet = line.querySelector<HTMLButtonElement>('app-language-sheet button')
    expect(sheet.textContent).toBe('All texts in this language as a spreadsheet')
    TestBed.inject(HttpTestingController).expectNone(() => true)
    sheet.click()
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1]).buffer
    TestBed.inject(HttpTestingController).expectOne('translations/de.xlsx').flush(bytes)
    expect(saved).toHaveBeenCalledOnceWith(bytes, 'wingsearch-de.xlsx')
    expect(opened).not.toHaveBeenCalled()
  })

  it('has neither line in a language without a machine\'s text', () => {
    show()
    expect(el.querySelector('.all-texts')).toBeNull()
    expect(el.querySelectorAll('button').length).toBe(0)
  })
})
