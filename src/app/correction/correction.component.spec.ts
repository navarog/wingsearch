import { Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { Correction } from './correction-address'
import { CorrectionComponent, NEW_TAB } from './correction.component'

// "Suggest a better translation": a button that opens the form in a tab of its own, with what the
// reader was looking at. The spec never opens a tab: NEW_TAB is a spy.
@Component({
  standalone: false,
  template: `<p id="row">Name: machine translation</p>
    <app-correction [form]="form()" about="row"></app-correction>`,
})
class HostComponent {
  readonly form = signal<Correction>({
    language: 'de', title: 'Blue-and-Yellow Macaw', card: 614, field: 'Common name', current: 'Gelbbrustara',
  })
}

describe('CorrectionComponent', () => {
  let fixture: ComponentFixture<HostComponent>
  let el: HTMLElement
  let opened: jasmine.Spy

  const show = (translated: { [key: string]: string } = {}, language = 'de') => {
    opened = jasmine.createSpy('new tab')
    TestBed.configureTestingModule({
      declarations: [HostComponent, CorrectionComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: { app: {
          language,
          translatedContent: Object.fromEntries(Object.entries(translated).map(([key, to]) => [key, { Translated: to }])),
        } } }),
        TranslatePipe,
        { provide: NEW_TAB, useValue: opened },
      ],
    })
    fixture = TestBed.createComponent(HostComponent)
    fixture.detectChanges()
    el = fixture.nativeElement
  }

  const button = () => el.querySelector<HTMLButtonElement>('app-correction button')

  it('is a button and no link, and nothing in it holds an address', () => {
    show()
    expect(button().getAttribute('type')).toBe('button')
    expect(el.querySelectorAll('a, [href]').length).toBe(0)
    expect(el.querySelector('app-correction').innerHTML).not.toContain('github')
    for (const attribute of Array.from(button().attributes))
      expect(attribute.value).withContext(attribute.name).not.toMatch(/https?:|issues/)
  })

  it('opens the form in a new tab when it is pressed, filled with what it was handed, and not before', () => {
    show()
    expect(opened).not.toHaveBeenCalled()
    button().click()
    expect(opened).toHaveBeenCalledTimes(1)
    expect(opened.calls.mostRecent().args).toEqual([
      'https://github.com/navarog/wingsearch/issues/new?template=translation.yml&title=%5Bde%5D%20Blue-and-Yellow%20Macaw' +
      '&language=de&card=614&field=Common%20name&current=Gelbbrustara',
    ])
    // The press leaves the page as it was: still no element with the address.
    expect(el.innerHTML).not.toContain('issues/new')
  })

  it('goes by what it holds when it is pressed, not by what it held when it was drawn', () => {
    show()
    fixture.componentInstance.form.set({ language: 'ja', title: 'Osprey', card: 182, field: 'Power text', current: 'ミサゴ' })
    fixture.detectChanges()
    button().click()
    expect(opened.calls.mostRecent().args[0]).toBe(
      'https://github.com/navarog/wingsearch/issues/new?template=translation.yml&title=%5Bja%5D%20Osprey' +
      '&language=ja&card=182&field=Power%20text&current=%E3%83%9F%E3%82%B5%E3%82%B4')
  })

  it('says which text it is about to a screen reader, by the row it is handed', () => {
    show()
    expect(button().getAttribute('aria-describedby')).toBe('row')
  })

  it('says its words in the visitor\'s language, and says that they are English where the language has none', () => {
    show()
    expect(button().textContent.trim()).toBe('Suggest a better translation')
    expect(button().getAttribute('lang')).toBe('en')
    expect(button().getAttribute('dir')).toBe('ltr')
    TestBed.resetTestingModule()
    show({ 'Suggest a better translation': 'Bessere Übersetzung vorschlagen' })
    expect(button().textContent.trim()).toBe('Bessere Übersetzung vorschlagen')
    expect(button().getAttribute('lang')).toBeNull()
    TestBed.resetTestingModule()
    show({}, 'en')
    expect(button().getAttribute('lang')).toBeNull()
  })

  it('opens a tab that is told nothing of the page, where no spy stands in its place', () => {
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({})
    const open = spyOn(window, 'open')
    TestBed.inject(NEW_TAB)('https://example.org/')
    expect(open).toHaveBeenCalledOnceWith('https://example.org/', '_blank', 'noopener,noreferrer')
  })
})
