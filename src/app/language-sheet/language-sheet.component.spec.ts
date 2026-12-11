import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { SHEET_TYPE, isWorkbook, sheetAddress, sheetFileName } from './language-sheet-address'
import { LanguageSheetComponent, SAVE_FILE } from './language-sheet.component'

// "All texts in this language as a spreadsheet": a button that fetches the workbook of the language
// the page is shown in and hands it to the browser to save. The spec saves nothing: SAVE_FILE is a
// spy, and the server is the testing controller. The language is one the site does not have.
@Component({
  standalone: false,
  template: '<p class="line">before <app-language-sheet></app-language-sheet></p>',
})
class HostComponent {}

/** The first bytes of a workbook, and a few more. */
const workbook = () => new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5]).buffer
/** What a server that has no such file can answer with: a page. */
const page = () => new TextEncoder().encode('<!doctype html><title>Wingsearch</title>').buffer

describe('LanguageSheetComponent', () => {
  let fixture: ComponentFixture<HostComponent>
  let el: HTMLElement
  let http: HttpTestingController
  let store: MockStore
  let saved: jasmine.Spy

  const state = (language: string, translated: { [key: string]: string } = {}) => ({ app: {
    language,
    translatedContent: Object.fromEntries(Object.entries(translated).map(([key, to]) => [key, { Translated: to }])),
  } })

  const show = (language = 'zz', translated: { [key: string]: string } = {}) => {
    saved = jasmine.createSpy('save file')
    TestBed.configureTestingModule({
      declarations: [HostComponent, LanguageSheetComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: state(language, translated) }),
        TranslatePipe,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SAVE_FILE, useValue: saved },
      ],
    })
    http = TestBed.inject(HttpTestingController)
    store = TestBed.inject(MockStore)
    fixture = TestBed.createComponent(HostComponent)
    fixture.detectChanges()
    el = fixture.nativeElement
    document.body.appendChild(el)
  }

  afterEach(() => {
    http?.verify()
    fixture?.destroy()
    el?.remove()
  })

  const host = () => el.querySelector<HTMLElement>('app-language-sheet')
  const button = () => el.querySelector<HTMLButtonElement>('app-language-sheet button')
  const line = () => el.querySelector<HTMLElement>('app-language-sheet .failed')
  const press = () => { button().click(); fixture.detectChanges() }

  it('is a button and no link, and nothing in it holds an address or names a file', () => {
    show()
    expect(button().getAttribute('type')).toBe('button')
    expect(button().textContent).toBe('All texts in this language as a spreadsheet')
    expect(el.querySelectorAll('a, [href], [download]').length).toBe(0)
    expect(host().innerHTML).not.toMatch(/xlsx|translations|https?:/)
    for (const attribute of Array.from(button().attributes))
      expect(attribute.value).withContext(attribute.name).not.toMatch(/xlsx|translations|zz/)
  })

  it('asks for nothing until it is pressed, and then for the one file of the language the page is shown in', () => {
    show('zz')
    http.expectNone(() => true)
    press()
    const request = http.expectOne('translations/zz.xlsx')
    expect(request.request.method).toBe('GET')
    expect(request.request.responseType).toBe('arraybuffer')
    expect(saved).not.toHaveBeenCalled()
    const bytes = workbook()
    request.flush(bytes)
    fixture.detectChanges()
    expect(saved).toHaveBeenCalledOnceWith(bytes, 'wingsearch-zz.xlsx')
    expect(line().textContent).toBe('')
  })

  it('does not ask a second time while the file is on its way, and says that it is busy', () => {
    show()
    expect(button().getAttribute('aria-busy')).toBeNull()
    press()
    expect(button().getAttribute('aria-busy')).toBe('true')
    press()
    press()
    const request = http.expectOne('translations/zz.xlsx')
    request.flush(workbook())
    fixture.detectChanges()
    expect(button().getAttribute('aria-busy')).toBeNull()
    expect(saved).toHaveBeenCalledTimes(1)
    // Once it is here, a press asks again: the browser may have been told not to keep the first.
    press()
    http.expectOne('translations/zz.xlsx').flush(workbook())
    expect(saved).toHaveBeenCalledTimes(2)
  })

  it('draws nothing and takes no room on an English page, which has no workbook', () => {
    show('en')
    expect(host().children.length).toBe(0)
    expect(host().textContent).toBe('')
    expect(host().getBoundingClientRect().width).toBe(0)
    // And it follows the language: the button is there once the page is in another, for that language's file.
    store.setState(state('yy'))
    fixture.detectChanges()
    press()
    http.expectOne('translations/yy.xlsx').flush(workbook())
    expect(saved).toHaveBeenCalledOnceWith(jasmine.anything(), 'wingsearch-yy.xlsx')
    store.setState(state('en'))
    fixture.detectChanges()
    expect(host().children.length).toBe(0)
  })

  it('says so under the button when the file cannot be had, and saves nothing', () => {
    show()
    expect(line().getAttribute('role')).toBe('status')
    expect(line().textContent).toBe('')
    press()
    http.expectOne('translations/zz.xlsx').flush(new ArrayBuffer(0), { status: 504, statusText: 'Gateway Timeout' })
    fixture.detectChanges()
    expect(saved).not.toHaveBeenCalled()
    expect(line().textContent).toBe('The spreadsheet could not be fetched.')
    expect(button().getAttribute('aria-busy')).toBeNull()
    // The next press asks again, and the line is gone while it does.
    press()
    expect(line().textContent).toBe('')
    http.expectOne('translations/zz.xlsx').error(new ProgressEvent('error'))
    fixture.detectChanges()
    expect(line().textContent).toBe('The spreadsheet could not be fetched.')
    press()
    http.expectOne('translations/zz.xlsx').flush(workbook())
    fixture.detectChanges()
    expect(saved).toHaveBeenCalledTimes(1)
    expect(line().textContent).toBe('')
  })

  it('does not save a page that a server answers in the file\'s place', () => {
    show()
    press()
    http.expectOne('translations/zz.xlsx').flush(page())
    fixture.detectChanges()
    expect(saved).not.toHaveBeenCalled()
    expect(line().textContent).toBe('The spreadsheet could not be fetched.')
  })

  it('forgets a file that could not be had when the page goes on to another language', () => {
    show('zz')
    press()
    http.expectOne('translations/zz.xlsx').flush(page())
    fixture.detectChanges()
    expect(line().textContent).not.toBe('')
    store.setState(state('yy'))
    fixture.detectChanges()
    expect(line().textContent).toBe('')
  })

  it('says its words in the language where the language has them, and says that they are English where not', () => {
    show('zz')
    expect(button().getAttribute('lang')).toBe('en')
    expect(button().getAttribute('dir')).toBe('ltr')
    press()
    http.expectOne('translations/zz.xlsx').flush(page())
    fixture.detectChanges()
    expect(line().getAttribute('lang')).toBe('en')
    // The language's file arrives after the button is drawn, with a row for each.
    store.setState(state('zz', {
      'All texts in this language as a spreadsheet': 'Zzz alle Texte',
      'The spreadsheet could not be fetched.': 'Zzz nicht geholt',
    }))
    fixture.detectChanges()
    expect(button().textContent).toBe('Zzz alle Texte')
    expect(button().hasAttribute('lang')).toBeFalse()
    expect(line().textContent).toBe('Zzz nicht geholt')
    expect(line().hasAttribute('lang')).toBeFalse()
  })

  it('takes the keyboard: Tab stops on it, and Enter and Space press it as they press any button', () => {
    show()
    expect(button().tabIndex).toBe(0)
    button().focus()
    expect(document.activeElement).toBe(button())
    // A browser turns Enter and Space on a button into a click; the button listens for nothing else.
    button().click()
    http.expectOne('translations/zz.xlsx').flush(workbook())
    expect(saved).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(button())
  })
})

describe('the workbook\'s address and name', () => {
  it('names the folder of the built site and the language\'s code, and a saved file says where it is from', () => {
    expect(sheetAddress('zz')).toBe('translations/zz.xlsx')
    expect(sheetAddress('zz-Zzzz')).toBe('translations/zz-Zzzz.xlsx')
    expect(sheetFileName('zz')).toBe('wingsearch-zz.xlsx')
    expect(SHEET_TYPE).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  })

  it('takes for a workbook what begins as a zip begins, and nothing else', () => {
    expect(isWorkbook(workbook())).toBeTrue()
    expect(isWorkbook(page())).toBeFalse()
    expect(isWorkbook(new ArrayBuffer(0))).toBeFalse()
    expect(isWorkbook(new Uint8Array([0x50, 0x4b]).buffer)).toBeFalse()
    // The end of an empty zip begins "PK" as well and is no file of a workbook.
    expect(isWorkbook(new Uint8Array([0x50, 0x4b, 0x05, 0x06]).buffer)).toBeFalse()
  })
})

describe('SAVE_FILE', () => {
  it('saves through a link that is in no document, under the file\'s name, and puts nothing into the page', () => {
    TestBed.configureTestingModule({})
    const pressed: HTMLAnchorElement[] = []
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function(this: HTMLAnchorElement) { pressed.push(this) })
    const made = spyOn(URL, 'createObjectURL').and.returnValue('blob:made-up')
    const before = document.documentElement.outerHTML
    TestBed.inject(SAVE_FILE)(workbook(), 'wingsearch-zz.xlsx')
    expect(pressed.length).toBe(1)
    const [link] = pressed
    expect(link.isConnected).toBeFalse()
    expect(link.parentNode).toBeNull()
    expect(link.download).toBe('wingsearch-zz.xlsx')
    expect(link.getAttribute('href')).toBe('blob:made-up')
    const blob = made.calls.mostRecent().args[0] as Blob
    expect(blob.type).toBe(SHEET_TYPE)
    expect(blob.size).toBe(9)
    expect(document.documentElement.outerHTML).toBe(before)
  })
})
