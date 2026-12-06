import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { AnalyticsService } from '../analytics.service'
import { Ruling } from '../store/app.interfaces'
import { TranslatePipe } from '../translate.pipe'
import { LEAVE_DELAY, RulingNoteComponent } from './ruling-note.component'
import { NOTE_WORDS } from './ruling-note-words'

// A place that shows a ruling: the note beside it, and a line of the place's own as the note's content.
@Component({
  standalone: false,
  template: `<div class="around"><app-ruling-note [ruling]="ruling" [counted]="counted">@if (more) {
    <span class="line more">{{ more }}</span>
  }</app-ruling-note><button class="elsewhere">elsewhere</button></div>`,
})
class PlaceComponent {
  ruling: Ruling
  counted = false
  more = ''
}

const LINKED: Ruling = { id: '20210105', text: 'A text.', source: 'https://boardgamegeek.com/thread/2581347/article/36851409' }
const DRAFTED: Ruling = { ...LINKED, modelDrafted: true }
const EDITED: Ruling = { ...LINKED, modelEdited: true }
const FROM_A_BOOK: Ruling = { id: '20201009', text: 'A text.', source: 'Oceania Expansion rulebook' }

describe('RulingNoteComponent', () => {
  let fixture: ComponentFixture<PlaceComponent>
  let sent: jasmine.Spy
  let el: HTMLElement

  const show = (ruling: Ruling, counted = false, more = '', translated: { [key: string]: string } = {}) => {
    sent = jasmine.createSpy('sendEvent')
    TestBed.configureTestingModule({
      declarations: [PlaceComponent, RulingNoteComponent],
      providers: [
        provideMockStore({ initialState: { app: {
          translatedContent: Object.fromEntries(Object.entries(translated).map(([key, to]) => [key, { Translated: to }])),
        } } }),
        TranslatePipe,
        { provide: AnalyticsService, useValue: { sendEvent: sent } },
      ],
      // mat-icon is left unrendered: the font's own test holds the icon's name to the font.
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(PlaceComponent)
    Object.assign(fixture.componentInstance, { ruling, counted, more })
    fixture.detectChanges()
    el = fixture.nativeElement
    document.body.appendChild(el)
  }

  const host = () => el.querySelector<HTMLElement>('app-ruling-note')
  const mark = () => el.querySelector<HTMLButtonElement>('app-ruling-note .mark')
  const box = () => el.querySelector<HTMLElement>('app-ruling-note .box')
  const open = () => { fixture.detectChanges(); return box().classList.contains('shown') }
  const text = (selector: string) => box().querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim()
  const pointer = (type: string, pointerType: string, on: Element = host()) =>
    on.dispatchEvent(new PointerEvent(type, { pointerType, bubbles: type === 'pointerdown' }))
  const key = (name: string, on: Element) => {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
    on.dispatchEvent(event)
    return event
  }

  afterEach(() => {
    fixture.destroy()
    el.remove()
  })

  describe('what it says', () => {
    it('says of every ruling that its text is a summary, and no more where no record shows a model', () => {
      show(LINKED)

      expect(text('.title')).toBe('Summary')
      expect(text('.says')).toBe('This text is the site\'s summary of the ruling.')
      expect(box().querySelector('.model')).toBeNull()
      expect(box().querySelector('.edited')).toBeNull()
    })

    it('adds that a language model drafted it for a ruling whose records show that', () => {
      show(DRAFTED)

      expect(text('.says')).toBe('This text is the site\'s summary of the ruling. It was drafted with a language model.')
      expect(box().querySelector('.edited')).toBeNull()
    })

    // A ruling that stood before the rulings pipeline, with its words changed since: a model did
    // not draft it, and the note does not say so.
    it('says that a language model edited it, and not that one drafted it, of a ruling whose records show that', () => {
      show(EDITED)

      expect(text('.says')).toBe('This text is the site\'s summary of the ruling. It was edited with a language model.')
      expect(box().querySelector('.model')).toBeNull()
    })

    it('links the original where the source is an address, by the name of its site', () => {
      show(LINKED)
      const link = box().querySelector<HTMLAnchorElement>('a.original')

      expect(text('.origin')).toBe('The original: BoardGameGeek')
      expect(link.getAttribute('href')).toBe(LINKED.source)
      expect(link.target).toBe('_blank')
      expect(link.rel).toBe('noopener noreferrer')
      expect(link.textContent.trim()).toBe('BoardGameGeek')
    })

    it('names the document where the source is one, and links nothing', () => {
      show(FROM_A_BOOK)

      expect(text('.origin')).toBe('Source: Oceania Expansion rulebook')
      expect(box().querySelector('a')).toBeNull()
    })

    it('has room for a sentence of the place it stands in, after its own', () => {
      show(DRAFTED, false, 'A line of the place.')

      expect(text('.says'))
        .toBe('This text is the site\'s summary of the ruling. It was drafted with a language model. A line of the place.')
    })

    it('reads every word through the translation', () => {
      show(DRAFTED, false, '', {
        [NOTE_WORDS.name]: 'Zu diesem Text',
        [NOTE_WORDS.title]: 'Zusammenfassung',
        [NOTE_WORDS.summary]: 'Zusammengefasst.',
        [NOTE_WORDS.model]: 'Mit einem Sprachmodell.',
        [NOTE_WORDS.original]: 'Das Original',
      })

      expect(mark().getAttribute('aria-label')).toBe('Zu diesem Text')
      expect(text('.title')).toBe('Zusammenfassung')
      expect(text('.says')).toBe('Zusammengefasst. Mit einem Sprachmodell.')
      expect(text('.origin')).toBe('Das Original: BoardGameGeek')
    })

    it('reads the sentence about an edit through the translation too', () => {
      show(EDITED, false, '', { [NOTE_WORDS.edited]: 'Mit einem Sprachmodell bearbeitet.' })

      expect(text('.says')).toBe('This text is the site\'s summary of the ruling. Mit einem Sprachmodell bearbeitet.')
    })

    it('reads the word before a document\'s name through the translation too', () => {
      show(FROM_A_BOOK, false, '', { [NOTE_WORDS.source]: 'Quelle' })

      expect(text('.origin')).toBe('Quelle: Oceania Expansion rulebook')
    })
  })

  describe('for a screen reader', () => {
    it('is a button with a name, described by the note\'s sentences whether the box is drawn or not', () => {
      show(DRAFTED)
      const button = mark()

      expect(button.tagName).toBe('BUTTON')
      expect(button.type).toBe('button')
      expect(button.getAttribute('aria-label')).toBe('About this text')
      expect(button.getAttribute('aria-expanded')).toBe('false')
      expect(button.getAttribute('aria-controls')).toBe(box().id)
      expect(el.querySelector('#' + button.getAttribute('aria-describedby'))).toBe(box().querySelector('.says'))
      expect(box().getAttribute('role')).toBe('note')
      expect(el.querySelector('#' + box().getAttribute('aria-labelledby')).textContent).toBe('Summary')
    })

    it('says when the box is open', () => {
      show(LINKED)
      mark().click()
      fixture.detectChanges()

      expect(mark().getAttribute('aria-expanded')).toBe('true')
    })

    it('gives two notes on one page ids of their own', () => {
      show(LINKED)
      const first = box().id
      fixture.destroy()
      el.remove()
      TestBed.resetTestingModule()
      show(LINKED)

      expect(box().id).not.toBe(first)
    })
  })

  describe('when it shows', () => {
    it('is closed until something opens it', () => {
      show(LINKED)

      expect(open()).toBe(false)
      expect(getComputedStyle(box()).display).toBe('none')
    })

    it('opens while the mouse is over it and closes a moment after the mouse has left', fakeAsync(() => {
      show(LINKED)
      pointer('pointerenter', 'mouse')
      expect(open()).toBe(true)
      expect(getComputedStyle(box()).display).toBe('block')

      pointer('pointerleave', 'mouse')
      tick(LEAVE_DELAY - 1)
      expect(open()).toBe(true)
      tick(1)
      expect(open()).toBe(false)
    }))

    it('stays when the mouse comes back before that moment is over, as on its way to the link', fakeAsync(() => {
      show(LINKED)
      pointer('pointerenter', 'mouse')
      pointer('pointerleave', 'mouse')
      tick(LEAVE_DELAY - 1)
      pointer('pointerenter', 'mouse')
      tick(LEAVE_DELAY)

      expect(open()).toBe(true)
    }))

    it('is not opened by a finger that only touches down: the press that follows opens it', () => {
      show(LINKED)
      pointer('pointerenter', 'touch')
      expect(open()).toBe(false)

      mark().click()
      expect(open()).toBe(true)
    })

    it('stays after a press when the mouse leaves, until the next press', fakeAsync(() => {
      show(LINKED)
      pointer('pointerenter', 'mouse')
      mark().click()
      pointer('pointerleave', 'mouse')
      tick(LEAVE_DELAY * 2)
      expect(open()).toBe(true)

      mark().click()
      expect(open()).toBe(false)
    }))

    it('opens on the keyboard\'s focus and closes when the focus leaves the note', () => {
      show(LINKED)
      mark().focus()
      expect(open()).toBe(true)

      el.querySelector<HTMLElement>('.elsewhere').focus()
      expect(open()).toBe(false)
    })

    it('stays while the focus goes from the mark to the link in the box', () => {
      show(LINKED)
      mark().focus()
      box().querySelector<HTMLElement>('a.original').focus()

      expect(open()).toBe(true)
    })

    it('closes on a press anywhere else', () => {
      show(LINKED)
      mark().click()
      pointer('pointerdown', 'touch', el.querySelector('.elsewhere'))

      expect(open()).toBe(false)
    })

    it('stays on a press on its own words', () => {
      show(LINKED)
      mark().click()
      pointer('pointerdown', 'touch', box().querySelector('.says'))

      expect(open()).toBe(true)
    })

    it('is drawn inside the window', () => {
      show(DRAFTED)
      mark().click()
      const at = box().getBoundingClientRect()

      expect(at.width).toBeGreaterThan(0)
      expect(at.left).toBeGreaterThanOrEqual(0)
      expect(at.right).toBeLessThanOrEqual(document.documentElement.clientWidth)
    })
  })

  // A page is used again for the next card, and the note at one place then stands on another ruling.
  describe('when another ruling takes the place of its own', () => {
    const OTHER: Ruling = { id: '20220213', text: 'Another text.', source: 'https://stonemaiergames.com/games/wingspan/rules/' }
    const replace = (ruling: Ruling) => {
      fixture.componentInstance.ruling = ruling
      // The place's own view has to be marked: a field set from outside marks nothing.
      fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck()
      fixture.detectChanges()
    }

    it('closes the box that was open on the ruling before', () => {
      show(DRAFTED)
      mark().click()
      replace(OTHER)

      expect(open()).toBe(false)
      expect(text('.origin')).toBe('The original: Stonemaier Games')
    })

    // The page gives the focus back to what had it, and the mark at this place had it for another ruling.
    it('is not opened by the focus that the page hands back to its mark', () => {
      show(DRAFTED)
      mark().focus()
      el.querySelector<HTMLElement>('.elsewhere').focus()
      replace(OTHER)
      mark().focus()

      expect(open()).toBe(false)
    })

    it('opens on the focus again once the visitor has pressed a key', () => {
      show(DRAFTED)
      replace(OTHER)
      key('Tab', document.body)
      mark().focus()

      expect(open()).toBe(true)
    })

    it('opens on the focus again once the visitor has pressed somewhere', () => {
      show(DRAFTED)
      replace(OTHER)
      pointer('pointerdown', 'mouse', el.querySelector('.elsewhere'))
      mark().focus()

      expect(open()).toBe(true)
    })

    it('still opens under the mouse and on a press', () => {
      show(DRAFTED)
      replace(OTHER)
      pointer('pointerenter', 'mouse')
      expect(open()).toBe(true)

      replace(DRAFTED)
      mark().click()
      expect(open()).toBe(true)
    })

    // A card comes a second time when its language file arrives: the same rulings, as new objects.
    it('stays open when the same ruling comes again', () => {
      show(DRAFTED)
      mark().click()
      replace({ ...DRAFTED })

      expect(open()).toBe(true)
    })
  })

  describe('Escape', () => {
    let heard: jasmine.Spy

    beforeEach(() => {
      // Where a dialog listens for the key that closes it.
      heard = jasmine.createSpy('keydown')
      document.body.addEventListener('keydown', heard)
    })

    afterEach(() => document.body.removeEventListener('keydown', heard))

    // The key is stopped on its way and never cancelled: where the note hears it, the browser
    // lets no listener cancel a key (see the component), and says so in the console.
    it('closes the open box and goes no further, so that the page behind stays', () => {
      show(LINKED)
      mark().focus()
      const event = key('Escape', mark())

      expect(open()).toBe(false)
      expect(heard).not.toHaveBeenCalled()
      expect(event.defaultPrevented).toBe(false)
      expect(document.activeElement).toBe(mark())
    })

    // The focus going back to the mark used to open the box again.
    it('gives the focus back to the mark when it was on the link in the box, and the box stays closed', () => {
      show(LINKED)
      mark().focus()
      const link = box().querySelector<HTMLElement>('a.original')
      link.focus()
      key('Escape', link)

      expect(open()).toBe(false)
      expect(heard).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(mark())
    })

    // The page behind used to close here: the key was heard only on the note itself, and the
    // mouse over the mark leaves the focus where it was.
    it('closes a box that the mouse opened while the focus is elsewhere on the page, and goes no further', () => {
      show(LINKED)
      const elsewhere = el.querySelector<HTMLElement>('.elsewhere')
      elsewhere.focus()
      pointer('pointerenter', 'mouse')
      expect(open()).toBe(true)
      const event = key('Escape', elsewhere)

      expect(open()).toBe(false)
      expect(heard).not.toHaveBeenCalled()
      expect(event.defaultPrevented).toBe(false)
      expect(document.activeElement).toBe(elsewhere)
    })

    // A press on a button does not give it the focus in every browser.
    it('closes a box that a press opened without the focus coming to the mark, and goes no further', () => {
      show(LINKED)
      mark().click()
      expect(open()).toBe(true)
      expect(document.activeElement).not.toBe(mark())
      const event = key('Escape', document.body)

      expect(open()).toBe(false)
      expect(heard).not.toHaveBeenCalled()
      expect(event.defaultPrevented).toBe(false)
    })

    it('is the page\'s own key again once the box has closed', () => {
      show(LINKED)
      pointer('pointerenter', 'mouse')
      key('Escape', document.body)
      const event = key('Escape', document.body)

      expect(heard).toHaveBeenCalledTimes(1)
      expect(event.defaultPrevented).toBe(false)
    })

    it('is left alone while the box is closed', () => {
      show(LINKED)
      const event = key('Escape', mark())

      expect(heard).toHaveBeenCalledTimes(1)
      expect(event.defaultPrevented).toBe(false)
    })

    it('is left alone once the note is gone from the page with its box open', () => {
      show(LINKED)
      mark().click()
      fixture.destroy()
      const event = key('Escape', document.body)

      expect(heard).toHaveBeenCalledTimes(1)
      expect(event.defaultPrevented).toBe(false)
    })

    it('leaves every other key alone', () => {
      show(LINKED)
      mark().focus()
      const event = key('Tab', mark())

      expect(heard).toHaveBeenCalledTimes(1)
      expect(event.defaultPrevented).toBe(false)
      expect(open()).toBe(true)
    })

    it('is followed by a press that opens the box again', () => {
      show(LINKED)
      mark().focus()
      key('Escape', mark())
      mark().click()

      expect(open()).toBe(true)
    })
  })

  describe('what Analytics hears', () => {
    // The link is not followed: the test browser would leave the page.
    const follow = () => {
      const link = box().querySelector<HTMLAnchorElement>('a.original')
      link.addEventListener('click', event => event.preventDefault())
      link.click()
    }

    it('nothing when the note is opened and closed', fakeAsync(() => {
      show(DRAFTED, true)
      pointer('pointerenter', 'mouse')
      pointer('pointerleave', 'mouse')
      tick(LEAVE_DELAY)
      mark().click()
      mark().click()
      mark().focus()
      key('Escape', mark())

      expect(sent).not.toHaveBeenCalled()
    }))

    it('the source that was followed, where the source\'s own link beside the note is counted', () => {
      show(LINKED, true)
      mark().click()
      follow()

      expect(sent.calls.allArgs()).toEqual([['Ruling source', { event_category: 'engagement', event_label: '20210105' }]])
    })

    it('nothing of a source that was followed where the link beside the note is not counted', () => {
      show(LINKED)
      mark().click()
      follow()

      expect(sent).not.toHaveBeenCalled()
    })
  })
})
