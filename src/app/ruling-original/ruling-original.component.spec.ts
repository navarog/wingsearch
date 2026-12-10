import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { IconizePipe } from '../iconize.pipe'
import { SafePipe } from '../safe.pipe'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { RulingOriginalComponent } from './ruling-original.component'

// "English original": the button under a ruling that is shown in translation, and the English text
// it opens. Two rulings, as a place that lists rulings has them, and something around them that
// listens for presses, as a card's page and the list's panel do.
@Component({
  standalone: false,
  template: `<div class="around" (click)="pressed = pressed + 1">
      <app-ruling-original class="first" [text]="first()"></app-ruling-original>
      <app-ruling-original class="second" [text]="second"></app-ruling-original>
    </div>`,
})
class PlaceComponent {
  readonly first = signal('Tuck a [card] behind this bird. See <a applink="/card/182">Osprey</a>.')
  second = 'A second ruling.'
  pressed = 0
}

describe('RulingOriginalComponent', () => {
  let fixture: ComponentFixture<PlaceComponent>
  let el: HTMLElement

  const show = (translated: { [key: string]: string } = {}, language = 'zz') => {
    TestBed.configureTestingModule({
      declarations: [PlaceComponent, RulingOriginalComponent, IconizePipe, SafePipe, ...WORDS],
      providers: [
        provideMockStore({ initialState: { app: {
          language,
          translatedContent: Object.fromEntries(Object.entries(translated).map(([key, to]) => [key, { Translated: to }])),
        } } }),
        TranslatePipe,
      ],
      // appLinkWatcher is the page's own way to follow a ruling's link to a card: not drawn here.
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(PlaceComponent)
    fixture.detectChanges()
    el = fixture.nativeElement
    document.body.appendChild(el)
  }

  afterEach(() => {
    fixture.destroy()
    el.remove()
  })

  const button = (which = 'first') => el.querySelector<HTMLButtonElement>(`.${which} button.toggle`)
  const english = (which = 'first') => el.querySelector<HTMLElement>(`.${which} .english`)
  const press = (which = 'first') => { button(which).click(); fixture.detectChanges() }

  it('is a button that is always there, closed at first, and names what it opens', () => {
    show()
    expect(button().textContent.trim()).toBe('English original')
    expect(button().getAttribute('type')).toBe('button')
    expect(button().getAttribute('aria-expanded')).toBe('false')
    expect(button().getAttribute('aria-controls')).toBe(english().id)
    // Closed: the English text is not in the page at all.
    expect(english().hidden).toBeTrue()
    expect(english().textContent.trim()).toBe('')
    // No picture and no link: a line of text that can be pressed.
    expect(button().querySelector('img, svg, mat-icon')).toBeNull()
    expect(el.querySelector('.first a, .first [href]')).toBeNull()
  })

  it('opens the English text beneath it on a press, marked as English, under the line that says which text counts', () => {
    show()
    press()
    expect(button().getAttribute('aria-expanded')).toBe('true')
    expect(english().hidden).toBeFalse()
    expect(english().querySelector('.official').textContent)
      .toBe('Translated from the English ruling. The English text is the official one.')
    const text = english().querySelector('.text')
    expect(text.getAttribute('lang')).toBe('en')
    expect(text.getAttribute('dir')).toBe('ltr')
    // The ruling as the card data has it: its symbol a picture, its link to a card a link of the site.
    expect(text.textContent.replace(/\s+/g, ' ').trim()).toBe('Tuck a behind this bird. See Osprey.')
    expect(text.querySelector('img').getAttribute('src')).toBe('assets/icons/png/card.webp')
    expect(text.querySelector('a').getAttribute('applink')).toBe('/card/182')
    // Beneath the button, in the page's flow.
    expect(english().getBoundingClientRect().top).toBeGreaterThanOrEqual(button().getBoundingClientRect().bottom - 1)
  })

  it('closes again on the next press', () => {
    show()
    press()
    press()
    expect(button().getAttribute('aria-expanded')).toBe('false')
    expect(english().hidden).toBeTrue()
    expect(english().textContent.trim()).toBe('')
  })

  it('opens for its own ruling: the next ruling\'s stays closed', () => {
    show()
    press()
    expect(button('second').getAttribute('aria-expanded')).toBe('false')
    expect(english('second').hidden).toBeTrue()
    expect(english().id).not.toBe(english('second').id)
    press('second')
    expect(english('second').querySelector('.text').textContent).toBe('A second ruling.')
    expect(button().getAttribute('aria-expanded')).toBe('true')
  })

  it('keeps its press from what is around it', () => {
    show()
    press()
    press()
    expect(fixture.componentInstance.pressed).toBe(0)
  })

  it('works from the keyboard as any button does, and keeps the focus', () => {
    show()
    button().focus()
    // Enter and Space on a button are its click, by the browser; the click is what the part listens for.
    button().click()
    fixture.detectChanges()
    expect(button().getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(button())
  })

  it('begins closed for another ruling in its place', () => {
    show()
    press()
    fixture.componentInstance.first.set('Another ruling in this place.')
    fixture.detectChanges()
    expect(button().getAttribute('aria-expanded')).toBe('false')
    expect(english().hidden).toBeTrue()
    press()
    expect(english().querySelector('.text').textContent).toBe('Another ruling in this place.')
  })

  it('says its words in the visitor\'s language where the language has them, and marks the others as English', () => {
    show({ 'English original': 'Zzz Original' })
    expect(button().textContent.trim()).toBe('Zzz Original')
    expect(button().getAttribute('lang')).toBeNull()
    press()
    const official = english().querySelector('.official')
    expect(official.getAttribute('lang')).toBe('en')
    expect(official.getAttribute('dir')).toBe('ltr')
  })
})
