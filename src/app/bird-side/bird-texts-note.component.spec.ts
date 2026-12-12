import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { Correction } from '../correction/correction-address'
import { CorrectionComponent, NEW_TAB } from '../correction/correction.component'
import { LEAVE_DELAY } from '../note-box'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { BirdTextsNoteComponent } from './bird-texts-note.component'
import { BIRD_TEXTS_WORDS, PART_NAME } from './bird-texts-words'

// The mark at the head of a part about the bird that is shown in a machine's translation, and its
// box: what the box says, what its two buttons do, and how it opens and closes. The part around it
// is `BirdSideComponent`'s, whose spec holds when the mark is there; here it stands on a page of the
// spec's own, between two buttons.

@Component({
  standalone: false,
  template: `<div class="page" lang="en">
      <button class="before">before</button>
      <app-bird-texts-note [language]="language()" [rest]="rest()" [english]="english()" [form]="form"
        (englishChange)="english.set($event)"></app-bird-texts-note>
      <button class="after">after</button>
    </div>`,
})
class PageComponent {
  readonly language = signal('de')
  readonly rest = signal(false)
  readonly english = signal(false)
  form: Correction = { language: 'de', title: 'Trumpeter Swan', card: 208, field: PART_NAME }
}

describe('BirdTextsNoteComponent', () => {
  let fixture: ComponentFixture<PageComponent>
  let el: HTMLElement
  let opened: jasmine.Spy

  const show = (translated: { [key: string]: string } = {}, rest = false) => {
    opened = jasmine.createSpy('new tab')
    TestBed.configureTestingModule({
      declarations: [PageComponent, BirdTextsNoteComponent, CorrectionComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: { app: {
          language: 'de',
          translatedContent: Object.fromEntries(Object.entries(translated).map(([key, to]) => [key, { Translated: to }])),
        } } }),
        TranslatePipe,
        { provide: NEW_TAB, useValue: opened },
      ],
      // mat-icon is left unrendered: the font's own test holds the icons' names to the font.
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(PageComponent)
    fixture.componentInstance.rest.set(rest)
    fixture.detectChanges()
    el = fixture.nativeElement
    // At the top of the window, whatever the specs before this one left on the page: a box has to
    // have room under its mark to be shown under the mouse.
    el.style.cssText = 'position: fixed; top: 0; left: 0; width: 600px'
    document.body.appendChild(el)
  }

  afterEach(() => {
    fixture?.destroy()
    el?.remove()
  })

  const note = () => el.querySelector<HTMLElement>('app-bird-texts-note')
  const mark = () => el.querySelector<HTMLButtonElement>('app-bird-texts-note .texts-mark')
  const box = () => el.querySelector<HTMLElement>('app-bird-texts-note .texts-box')
  const isOpen = () => { fixture.detectChanges(); return box().classList.contains('shown') }
  const press = () => { mark().click(); fixture.detectChanges() }
  const sentences = () => Array.from(box().querySelectorAll<HTMLElement>('.texts-says p'))
  const swap = () => box().querySelector<HTMLButtonElement>('.texts-swap')
  const correction = () => box().querySelector<HTMLButtonElement>('app-correction button')
  const mouse = (type: string, on: Element = note()) => {
    on.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', bubbles: type !== 'pointerenter' && type !== 'pointerleave' }))
    fixture.detectChanges()
  }

  describe('what the box says', () => {
    it('says that a machine translated the texts and what in them is the sources\', and what was checked against what', () => {
      show()
      expect(sentences().map(sentence => sentence.textContent)).toEqual([
        'A machine translated these texts about the bird. They may be wrong. Names, quoted words and figures are the sources\' own.',
        'The English texts were checked against their sources; the translation was checked against the English only, by machines.',
      ])
      expect(sentences().map(sentence => sentence.textContent)).toEqual([BIRD_TEXTS_WORDS.machine, BIRD_TEXTS_WORDS.checked])
      expect(box().querySelector('.texts-title').textContent).toBe('About this translation')
    })

    it('says that texts without a translation are shown in English where the part has such, and only there', () => {
      show({}, true)
      expect(sentences().map(sentence => sentence.textContent))
        .toEqual([BIRD_TEXTS_WORDS.machine, 'Texts not yet translated are shown in English.', BIRD_TEXTS_WORDS.checked])
      fixture.componentInstance.rest.set(false)
      fixture.detectChanges()
      expect(box().querySelector('.texts-rest')).toBeNull()
    })

    it('says the site\'s language inside a part that says it is English, and marks each of its words the language lacks as English', () => {
      show({ 'About this translation': 'Über diese Übersetzung', [BIRD_TEXTS_WORDS.checked]: 'Die englischen Texte wurden geprüft.' }, true)
      expect([note().getAttribute('lang'), note().getAttribute('dir')]).toEqual(['de', 'ltr'])
      expect(mark().getAttribute('aria-label')).toBe('Über diese Übersetzung')
      expect(mark().getAttribute('lang')).toBeNull()
      expect(box().querySelector('.texts-title').textContent).toBe('Über diese Übersetzung')
      const [machine, rest, checked] = sentences()
      expect([machine.getAttribute('lang'), machine.getAttribute('dir')]).toEqual(['en', 'ltr'])
      expect(rest.getAttribute('lang')).toBe('en')
      expect(checked.textContent).toBe('Die englischen Texte wurden geprüft.')
      expect(checked.getAttribute('lang')).toBeNull()
      expect(swap().getAttribute('lang')).toBe('en')
    })

    it('says a name that is English as English', () => {
      show()
      expect(mark().getAttribute('aria-label')).toBe('About this translation')
      expect([mark().getAttribute('lang'), mark().getAttribute('dir')]).toEqual(['en', 'ltr'])
    })
  })

  describe('the buttons', () => {
    it('asks for the English texts, and then for the language\'s again, with one button that says which', () => {
      show()
      expect(swap().textContent).toBe('Show the English text')
      expect(swap().getAttribute('aria-pressed')).toBe('false')
      swap().click()
      fixture.detectChanges()
      expect(fixture.componentInstance.english()).toBeTrue()
      expect(swap().textContent).toBe('Hide the English text')
      expect(swap().getAttribute('aria-pressed')).toBe('true')
      swap().click()
      fixture.detectChanges()
      expect(fixture.componentInstance.english()).toBeFalse()
      expect(swap().textContent).toBe('Show the English text')
    })

    it('has the button to the form for a better translation, filled with the language, the card and the part\'s name', () => {
      show()
      expect(correction().textContent.trim()).toBe('Suggest a better translation')
      correction().click()
      expect(opened).toHaveBeenCalledTimes(1)
      const address = new URL(opened.calls.mostRecent().args[0])
      expect(address.origin + address.pathname).toBe('https://github.com/navarog/wingsearch/issues/new')
      expect(Object.fromEntries(address.searchParams.entries())).toEqual({
        template: 'translation.yml', title: '[de] Trumpeter Swan', language: 'de', card: '208', field: 'The bird',
      })
      // It says which sentences it is about, and nothing in the note holds an address: a button, never a link.
      expect(correction().getAttribute('aria-describedby')).toBe(box().querySelector('.texts-says').id)
      expect(note().querySelectorAll('a, [href]').length).toBe(0)
      expect(note().innerHTML).not.toContain('github')
    })
  })

  describe('the mark and its box', () => {
    it('is a button named after what it is about, described by the box\'s sentences, with the box closed at first', () => {
      show()
      expect(mark().getAttribute('type')).toBe('button')
      expect(mark().getAttribute('aria-label')).toBe('About this translation')
      expect(mark().getAttribute('aria-expanded')).toBe('false')
      expect(mark().getAttribute('aria-controls')).toBe(box().id)
      const says = document.getElementById(mark().getAttribute('aria-describedby'))
      expect(says.textContent).toContain('A machine translated these texts about the bird.')
      expect(isOpen()).toBeFalse()
      expect(box().getAttribute('role')).toBe('group')
      expect(document.getElementById(box().getAttribute('aria-labelledby')).textContent).toBe('About this translation')
      // The mark is the site's own icon, and not the letter a part writes for its small "i".
      expect(mark().querySelector('mat-icon').textContent).toBe('info_outline')
    })

    it('opens on a press and stays until the next press', () => {
      show()
      press()
      expect(isOpen()).toBeTrue()
      expect(mark().getAttribute('aria-expanded')).toBe('true')
      press()
      expect(isOpen()).toBeFalse()
      expect(mark().getAttribute('aria-expanded')).toBe('false')
    })

    it('opens under the mouse and closes a moment after the mouse has left it', fakeAsync(() => {
      show()
      mouse('pointerenter')
      expect(isOpen()).toBeTrue()
      mouse('pointerleave')
      tick(LEAVE_DELAY - 1)
      expect(isOpen()).toBeTrue()
      tick(1)
      expect(isOpen()).toBeFalse()
    }))

    it('opens on the keyboard\'s focus and closes when the focus leaves the note, and not while it moves inside it', () => {
      show()
      mark().focus()
      expect(isOpen()).toBeTrue()
      swap().focus()
      expect(isOpen()).toBeTrue()
      correction().focus()
      expect(isOpen()).toBeTrue()
      el.querySelector<HTMLElement>('.after').focus()
      expect(isOpen()).toBeFalse()
    })

    it('takes Enter on the mark as the press it is, and keeps the box open while the button in it is pressed', () => {
      show()
      // A browser makes a click of Enter on a button: the mark opens with the focus, and the click pins it.
      mark().focus()
      mark().click()
      fixture.detectChanges()
      expect(isOpen()).toBeTrue()
      swap().focus()
      swap().click()
      fixture.detectChanges()
      expect(isOpen()).toBeTrue()
      expect(document.activeElement).toBe(swap())
      expect(swap().textContent).toBe('Hide the English text')
    })

    it('closes on Escape, keeps the key from the page behind and gives the focus back to the mark', () => {
      show()
      const heard = jasmine.createSpy('keydown')
      document.body.addEventListener('keydown', heard)
      mark().focus()
      swap().focus()
      const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      document.activeElement.dispatchEvent(event)
      document.body.removeEventListener('keydown', heard)
      expect(isOpen()).toBeFalse()
      expect(document.activeElement).toBe(mark())
      expect(heard).not.toHaveBeenCalled()
      expect(event.defaultPrevented).toBeFalse()
    })

    it('closes on a press elsewhere on the page, and not on one in the box', () => {
      show()
      press()
      box().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      expect(isOpen()).toBeTrue()
      el.querySelector('.before').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      expect(isOpen()).toBeFalse()
    })

    it('closes when another language\'s texts stand in the part', () => {
      show()
      press()
      expect(isOpen()).toBeTrue()
      fixture.componentInstance.language.set('pl')
      fixture.detectChanges()
      expect(isOpen()).toBeFalse()
      expect(note().getAttribute('lang')).toBe('pl')
    })

    it('stands inside the window, under its mark, where the window has the room', () => {
      show()
      press()
      const at = box().getBoundingClientRect()
      expect(at.top).toBeGreaterThanOrEqual(mark().getBoundingClientRect().bottom)
      expect(at.left).toBeGreaterThanOrEqual(0)
      expect(at.right).toBeLessThanOrEqual(document.documentElement.clientWidth)
    })
  })
})
