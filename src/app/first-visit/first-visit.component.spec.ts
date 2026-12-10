import { NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { visitorOf } from '../store/language-choice'
import { Language } from '../store/languages'
import { TranslatePipe } from '../translate.pipe'
import { SITE_LANGUAGES, ViewAddressService } from '../view-address.service'
import { WORDS } from '../words.directive'
import { FirstVisitComponent } from './first-visit.component'

// The one line of a first visit about its language. The list is made up: of the site's own languages
// none but English has shipped, so the site's own list never shows the line.
const language = (code: string, name: string, english: string, more: Partial<Language> = {}): Language =>
  ({ code, name, english, dir: 'ltr', state: 'shipped', ...more })

const OFFER = 'هذا الموقع متاح أيضًا بالعربية، بترجمة آلية.'
const LIST: Language[] = [
  language('en', 'English', 'English'),
  // A printed edition stands behind it: shown by itself.
  language('de', 'Deutsch', 'German', { edition: 'Feuerland' }),
  // Shipped as a machine translation, with the sentence that offers it.
  language('ar', 'العربية', 'Arabic', { dir: 'rtl', offer: OFFER }),
  // Shipped as a machine translation, without that sentence.
  language('fi', 'suomi', 'Finnish'),
  // Only listed.
  language('pl', 'Polski', 'Polish', { state: 'listed', edition: 'Rebel' }),
]

const GERMAN = {
  'Shown in {language}, the language of your browser.': 'Angezeigt auf {language}, der Sprache deines Browsers.',
  'Keep {language}': '{language} behalten',
}

describe('FirstVisitComponent', () => {
  let fixture: ComponentFixture<FirstVisitComponent>
  let el: HTMLElement
  let store: MockStore
  let said: ReturnType<typeof signal<boolean>>
  let picked: string[]

  const state = (inUse: string, translated: { [key: string]: string }) => ({ app: {
    language: inUse,
    translatedContent: Object.fromEntries(Object.entries(translated).map(([key, to]) => [key, { Translated: to }])),
  } })

  const show = ({ browser, inUse = 'en', translated = {}, stored = null as string | null }:
    { browser: string[], inUse?: string, translated?: { [key: string]: string }, stored?: string | null }) => {
    said = signal(false)
    TestBed.configureTestingModule({
      declarations: [FirstVisitComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: state(inUse, translated) }),
        TranslatePipe,
        { provide: SITE_LANGUAGES, useValue: LIST },
        { provide: ViewAddressService, useValue: {
          visitor: visitorOf({ list: LIST, browser, answered: stored !== null, stored }),
          saidLanguage: said,
        } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
    fixture = TestBed.createComponent(FirstVisitComponent)
    picked = []
    fixture.componentInstance.pick.subscribe(code => picked.push(code))
    fixture.detectChanges()
    el = fixture.nativeElement
  }

  const line = () => el.querySelector<HTMLElement>('.first-visit')
  const sentence = () => el.querySelector<HTMLElement>('.first-visit p')
  const ways = () => Array.from(el.querySelectorAll<HTMLButtonElement>('.way'))

  describe('for a browser whose language the site shows by itself', () => {
    it('says so in that language once the page is in it, with the way to English and the way to keep it', () => {
      show({ browser: ['de-DE', 'en'], inUse: 'de', translated: GERMAN })
      expect(line().getAttribute('role')).toBe('status')
      expect(sentence().textContent).toBe('Angezeigt auf Deutsch, der Sprache deines Browsers.')
      // German on a German page: nothing says its language.
      expect(sentence().getAttribute('lang')).toBeNull()
      expect(line().getAttribute('lang')).toBeNull()
      expect(ways().map(way => way.textContent)).toEqual(['English', 'Deutsch behalten'])
      // "English" is that word in every language, and says that it is English.
      expect(ways()[0].getAttribute('lang')).toBe('en')
      expect(ways()[0].getAttribute('dir')).toBe('ltr')
      expect(ways()[1].getAttribute('lang')).toBeNull()
      expect(ways().every(way => way.tagName === 'BUTTON' && way.type === 'button')).toBeTrue()
    })

    it('says it in English, by the language\'s English name, where the language has no words for it, and marks that', () => {
      show({ browser: ['de'], inUse: 'de' })
      expect(sentence().textContent).toBe('Shown in German, the language of your browser.')
      expect(sentence().getAttribute('lang')).toBe('en')
      expect(sentence().getAttribute('dir')).toBe('ltr')
      expect(ways().map(way => way.textContent)).toEqual(['English', 'Keep German'])
      expect(ways()[1].getAttribute('lang')).toBe('en')
    })

    it('says nothing while the page is still English: the language\'s file is on its way, or could not be fetched', () => {
      show({ browser: ['de'], inUse: 'en' })
      expect(line()).toBeNull()
      store.setState(state('de', GERMAN))
      fixture.detectChanges()
      expect(sentence().textContent).toBe('Angezeigt auf Deutsch, der Sprache deines Browsers.')
    })

    it('hands on the choice: English, or the language that is kept', () => {
      show({ browser: ['de'], inUse: 'de', translated: GERMAN })
      ways()[0].click()
      ways()[1].click()
      expect(picked).toEqual(['en', 'de'])
    })
  })

  describe('for a browser whose language has shipped as a machine translation', () => {
    it('offers it in that language where the list has the sentence, marked with the language and its direction', () => {
      show({ browser: ['ar-EG', 'en-US'] })
      expect(line().getAttribute('role')).toBe('status')
      expect(line().getAttribute('lang')).toBe('ar')
      expect(line().getAttribute('dir')).toBe('rtl')
      expect(sentence().textContent).toBe(OFFER)
      expect(sentence().getAttribute('lang')).toBeNull()
      // One button, whose word is the language's own name.
      expect(ways().map(way => way.textContent)).toEqual(['العربية'])
      expect(ways()[0].getAttribute('lang')).toBe('ar')
      expect(ways()[0].getAttribute('dir')).toBe('rtl')
      ways()[0].click()
      expect(picked).toEqual(['ar'])
    })

    it('offers it in English where the list has no such sentence', () => {
      show({ browser: ['fi'] })
      expect(sentence().textContent).toBe('This site is also in Finnish, as a machine translation.')
      // An English sentence on the English page: nothing says its language.
      expect(line().getAttribute('lang')).toBeNull()
      expect(sentence().getAttribute('lang')).toBeNull()
      expect(ways().map(way => way.textContent)).toEqual(['suomi'])
      expect(ways()[0].getAttribute('lang')).toBe('fi')
    })

    it('offers nothing on a page that is not English: an address or a pick has named another language', () => {
      show({ browser: ['ar'], inUse: 'de', translated: GERMAN })
      expect(line()).toBeNull()
    })
  })

  describe('says nothing', () => {
    it('to a browser set to English', () => {
      show({ browser: ['en-GB', 'de'] })
      expect(line()).toBeNull()
      expect(el.textContent.trim()).toBe('')
    })

    it('to a browser whose language is only listed, whatever stands behind it', () => {
      show({ browser: ['pl-PL'] })
      expect(line()).toBeNull()
      // Polish is passed over, and the browser's next language is one the site has whole.
      TestBed.resetTestingModule()
      show({ browser: ['pl-PL', 'fi'] })
      expect(ways().map(way => way.textContent)).toEqual(['suomi'])
    })

    it('to a browser none of whose languages the site has', () => {
      show({ browser: ['tlh', 'xx'] })
      expect(line()).toBeNull()
    })

    it('to a visitor who keeps a choice, English like any other', () => {
      show({ browser: ['de'], inUse: 'en', stored: 'en' })
      expect(line()).toBeNull()
      TestBed.resetTestingModule()
      show({ browser: ['ar'], inUse: 'en', stored: 'en' })
      expect(line()).toBeNull()
    })

    it('once the visitor has said which language they want, in this page view or by the address', () => {
      show({ browser: ['de'], inUse: 'de', translated: GERMAN })
      expect(line()).not.toBeNull()
      said.set(true)
      fixture.detectChanges()
      expect(line()).toBeNull()
    })
  })
})
