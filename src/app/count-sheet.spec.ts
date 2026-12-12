import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { CountDirective } from './count.directive'
import { isFamily } from './count-families'
import { CONTROL_NAMES, COUNT_ADDRESSES, COUNT_WINDOW, CountService, LIVE_HOST } from './count.service'
import { sheetAddress, sheetFileName } from './language-sheet/language-sheet-address'
import { LanguageSheetComponent, SAVE_FILE } from './language-sheet/language-sheet.component'
import { TranslatePipe } from './translate.pipe'
import { WORDS } from './words.directive'

// "All texts in this language as a spreadsheet": the button that fetches the workbook of the
// language the page is shown in (src/app/language-sheet/). The count is told that it was pressed,
// by one fixed name, once for a page load. The name has no family: which language it was is what
// the language the site is shown in says, in the same page load (`language-shown-<code>`), and
// nothing of the file is told: not its name, not its address, and not whether it could be had.
//
// The button is the component's own, drawn as the site draws it; the count is the real service
// with a stand-in browser that writes down every request, and the server is the testing
// controller. The spec saves nothing: SAVE_FILE is a spy. The language is one the site does not
// have, so that its code cannot be in a request by chance.
const NAME = 'language-spreadsheet'
const LANGUAGE = 'zz'
const VISITS = 'https://visits.count.invalid/count'
const VIEWS = 'https://views.count.invalid/count'

@Component({
  standalone: false,
  template: `
    <p class="about"><app-language-sheet></app-language-sheet></p>
    <p class="all-texts"><app-language-sheet></app-language-sheet></p>
  `,
})
class HostComponent {}

/** The first bytes of a workbook, and a few more. */
const workbook = () => new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5]).buffer

describe('The count, of the button that fetches a language\'s texts as a spreadsheet', () => {
  let fixture: ComponentFixture<HostComponent>
  let el: HTMLElement
  let http: HttpTestingController
  let saved: jasmine.Spy
  let sent: { url: string, options: RequestInit }[]

  const show = (language = LANGUAGE) => {
    sent = []
    saved = jasmine.createSpy('save file')
    const window = {
      location: { hostname: LIVE_HOST, origin: `https://${LIVE_HOST}` },
      document: { referrer: '', visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {} },
      navigator: { webdriver: false },
      performance: { now: () => 1000 },
      setTimeout: () => 0,
      fetch: (url: string, options: RequestInit) => {
        sent.push({ url, options })
        return Promise.resolve(new Response(null))
      },
    } as unknown as Window
    Object.defineProperty(window, 'parent', { value: window })
    TestBed.configureTestingModule({
      imports: [CountDirective],
      declarations: [HostComponent, LanguageSheetComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: { app: { language, translatedContent: {} } } }),
        TranslatePipe,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SAVE_FILE, useValue: saved },
        { provide: COUNT_WINDOW, useValue: window },
        { provide: COUNT_ADDRESSES, useValue: { visits: VISITS, views: VIEWS } },
      ],
    })
    http = TestBed.inject(HttpTestingController)
    fixture = TestBed.createComponent(HostComponent)
    fixture.detectChanges()
    el = fixture.nativeElement
    document.body.appendChild(el)
    // The page load's own two requests: the visit, and with a views address the view of the list.
    TestBed.inject(CountService).visit('list')
    expect(sent.map(({ url }) => url)).toEqual([`${VISITS}?p=%2F`, `${VIEWS}?p=wingsearch-view-list&e=true`])
    sent.length = 0
  }

  afterEach(() => {
    http?.verify()
    fixture?.destroy()
    el?.remove()
  })

  const buttons = () => Array.from(el.querySelectorAll<HTMLButtonElement>('app-language-sheet button'))
  const press = (at = 0) => { buttons()[at].click(); fixture.detectChanges() }
  /** The server's answer to the one request for the workbook that is out. */
  const answer = (language = LANGUAGE) => http.expectOne(sheetAddress(language))

  it('is a name of the service\'s list, with no family: small letters and hyphens, and no code of a language', () => {
    expect(CONTROL_NAMES).toContain(NAME)
    // The picker's own names beside it: that it was opened, a language picked in it, something typed
    // into its field that found a language, and the way to the page about helping with a language.
    expect(CONTROL_NAMES.filter(name => name.startsWith('language-'))).toEqual([
      'language-opened', NAME, 'language-picked', 'language-searched', 'language-help',
    ])
    // Of those, the pick alone has a family: the button to the spreadsheet says its one name.
    expect(isFamily(NAME)).toBeFalse()
  })

  it('says its name when it is pressed: one request to the visits address, a POST without a body, with the name and nothing else', () => {
    show()

    press()

    expect(sent.map(({ url }) => url)).toEqual([`${VISITS}?p=${NAME}&e=true`])
    const [{ url, options }] = sent
    expect(options.method).toBe('POST')
    expect(options.body).toBeUndefined()
    expect(options.credentials).toBe('omit')
    expect(options.referrerPolicy).toBe('no-referrer')
    expect([...new URL(url).searchParams.keys()]).toEqual(['p', 'e'])
    // Nothing of the file: not the language's code, not the file's name, not its address.
    for (const part of [LANGUAGE, sheetFileName(LANGUAGE), sheetAddress(LANGUAGE), 'xlsx', 'translations'])
      expect(url).withContext(part).not.toContain(part)
    answer().flush(workbook())
  })

  it('says nothing while it is drawn, and nothing more when the file arrives and is saved', () => {
    show()
    expect(buttons().length).toBe(2)
    expect(sent).toEqual([])

    press()
    answer().flush(workbook())
    fixture.detectChanges()

    expect(saved).toHaveBeenCalledTimes(1)
    expect(sent.map(({ url }) => url)).toEqual([`${VISITS}?p=${NAME}&e=true`])
  })

  it('says nothing more when the file cannot be had: whether it could is not told', () => {
    show()

    press()
    answer().flush(new ArrayBuffer(0), { status: 404, statusText: 'Not Found' })
    fixture.detectChanges()

    expect(saved).not.toHaveBeenCalled()
    expect(el.querySelector('app-language-sheet [role="status"]').textContent).toBe('The spreadsheet could not be fetched.')
    expect(sent.map(({ url }) => url)).toEqual([`${VISITS}?p=${NAME}&e=true`])
  })

  it('is counted once for a page load, however often it is pressed and in whichever place it stands', () => {
    show()

    // The button at one place, pressed while its file is on the way and again when it is here.
    press(0)
    press(0)
    answer().flush(workbook())
    press(0)
    answer().flush(workbook())
    // The same button at another place of the page: the same name, which has left.
    press(1)
    answer().flush(workbook())

    expect(saved).toHaveBeenCalledTimes(3)
    expect(sent.map(({ url }) => url)).toEqual([`${VISITS}?p=${NAME}&e=true`])
  })

  it('has the same name in another language, and is not there to be pressed on an English page', () => {
    show('yy')
    press()
    expect(sent.map(({ url }) => url)).toEqual([`${VISITS}?p=${NAME}&e=true`])
    answer('yy').flush(workbook())
    fixture.destroy()
    el.remove()
    TestBed.resetTestingModule()

    show('en')
    expect(buttons()).toEqual([])
    expect(sent).toEqual([])
  })
})
