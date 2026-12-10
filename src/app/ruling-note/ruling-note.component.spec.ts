import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { ChangeDetectorRef, Component, NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { AnalyticsService } from '../analytics.service'
import { CorrectionComponent, NEW_TAB } from '../correction/correction.component'
import { GAP } from '../note-box'
import { RulingsFile } from '../ruling-texts.service'
import { Ruling } from '../store/app.interfaces'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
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

  let tabs: jasmine.Spy

  // `rulings`: the rulings file of a language of the specs' own, `zz`, whose language file says
  // that it has one. Without it the site is as it is today: no language has a translated ruling.
  const show = (ruling: Ruling, counted = false, more = '', translated: { [key: string]: string } = {}, rulings?: RulingsFile) => {
    sent = jasmine.createSpy('sendEvent')
    tabs = jasmine.createSpy('new tab')
    TestBed.configureTestingModule({
      declarations: [PlaceComponent, RulingNoteComponent, CorrectionComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: { app: {
          translatedContent: Object.fromEntries(Object.entries(translated).map(([key, to]) => [key, { Translated: to }])),
          ...(rulings ? { language: 'zz', parameters: { 'Translated rulings': { Value: true } } } : {}),
        } } }),
        provideHttpClient(),
        provideHttpClientTesting(),
        TranslatePipe,
        { provide: AnalyticsService, useValue: { sendEvent: sent } },
        { provide: NEW_TAB, useValue: tabs },
      ],
      // mat-icon is left unrendered: the font's own test holds the icon's name to the font.
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(PlaceComponent)
    Object.assign(fixture.componentInstance, { ruling, counted, more })
    fixture.detectChanges()
    if (rulings) {
      // The note asks whether its ruling is translated, which is what asks for the file.
      TestBed.inject(HttpTestingController).expectOne('assets/data/rulings/zz.json').flush(rulings)
      fixture.detectChanges()
    }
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

  describe('of a ruling that is shown in translation', () => {
    // A translation may have the markup of its English text and no other.
    const MARKED: Ruling = { ...LINKED, text: 'A <b>bold</b> text.' }
    const file = (row: object): RulingsFile => ({
      rulings: { [LINKED.text]: { t: 'Zzz: ein Text.', ...row }, [MARKED.text]: { t: 'Zzz: ein <b>fetter</b> Text.', ...row } },
      headings: {},
    })

    it('says nothing of a translation, and has no button to the form, where the ruling is shown in English', () => {
      show(LINKED)
      expect(box().querySelector('.translation')).toBeNull()
      expect(box().querySelector('app-correction')).toBeNull()
      TestBed.inject(HttpTestingController).expectNone(() => true)
      // Also in a language with a rulings file that has no line for this ruling.
      fixture.destroy()
      el.remove()
      TestBed.resetTestingModule()
      show(LINKED, false, '', {}, { rulings: { 'Another text.': { t: 'Zzz', m: true } }, headings: {} })
      expect(box().querySelector('.translation')).toBeNull()
      expect(box().querySelector('app-correction')).toBeNull()
    })

    it('says that a machine translated it, after what the text is and who drafted it', () => {
      show(DRAFTED, false, '', {}, file({ m: true }))
      expect(text('.says')).toBe('This text is the site\'s summary of the ruling. It was drafted with a language model. '
        + 'It is shown here in a machine translation, which may be wrong.')
      // English inside another language says so.
      expect(box().querySelector('.translation').getAttribute('lang')).toBe('en')
    })

    it('names the players who translated it, as text', () => {
      show(LINKED, false, '', {}, file({ c: 'Vogelfreunde <b>Köln</b>' }))
      expect(text('.translation')).toBe('It is shown here in a translation by players (Vogelfreunde <b>Köln</b>).')
      expect(box().querySelector('.translation b')).toBeNull()
    })

    it('says only that it is a translation where the file names nobody for it', () => {
      show(LINKED, false, '', {}, file({}))
      expect(text('.translation')).toBe('It is shown here in translation.')
    })

    it('says the sentence in the visitor\'s language where the language has it', () => {
      show(LINKED, false, '', { 'It is shown here in a machine translation, which may be wrong.': 'Zzz maschinell.' }, file({ m: true }))
      expect(text('.translation')).toBe('Zzz maschinell.')
      expect(box().querySelector('.translation').getAttribute('lang')).toBeNull()
    })

    it('has the button to the form, filled with the ruling, the first words of its English text and the translation as it is read', () => {
      show(MARKED, false, '', {}, file({ m: true }))
      const button = box().querySelector<HTMLButtonElement>('app-correction button')
      expect(button.textContent.trim()).toBe('Suggest a better translation')
      // It is about the text the note's sentences are about.
      expect(button.getAttribute('aria-describedby')).toBe(box().querySelector('.says').id)
      button.click()
      expect(tabs).toHaveBeenCalledTimes(1)
      const address = new URL(tabs.calls.mostRecent().args[0])
      expect(Object.fromEntries(address.searchParams)).toEqual({
        template: 'translation.yml', title: '[zz] Ruling 20210105', language: 'zz', card: 'ruling 20210105', field: 'A bold text.',
        current: 'Zzz: ein fetter Text.',
      })
      // The box holds the source's link and no other: nothing in it holds the form's address.
      expect(Array.from(box().querySelectorAll('[href]')).map(link => link.getAttribute('href'))).toEqual([LINKED.source])
    })

    it('is still described by its sentences, the translation\'s among them', () => {
      show(LINKED, false, '', {}, file({ m: true }))
      const says = document.getElementById(mark().getAttribute('aria-describedby'))
      expect(says.textContent).toContain('It is shown here in a machine translation, which may be wrong.')
    })

    // A place draws "English original" under the text of a ruling that is shown in translation.
    // The ruling as a place holds it, `top` pixels down the window: `before` pixels of it before
    // the note, `after` pixels of its text after the note, and under those an "English original"
    // of `original` pixels, which begins with its button where `button` says how tall that is.
    // After it, what a place lists under a ruling.
    const held = (top: number, before: number, after: number, original: number, button = 0) => {
      const ruling = el.querySelector<HTMLElement>('.around')
      ruling.style.cssText = `position: fixed; left: 60px; top: ${top}px; width: 320px`
      const tall = (pixels: number) => Object.assign(document.createElement('div'), { style: `height: ${pixels}px` })
      ruling.prepend(tall(before))
      const under = document.createElement('app-ruling-original')
      under.style.cssText = `display: block; height: ${original}px`
      if (button) {
        const press = document.createElement('button')
        press.style.cssText = `display: block; box-sizing: border-box; height: ${button}px; margin: 0`
        under.append(press)
      }
      ruling.append(tall(after), under, Object.assign(tall(200), { className: 'applies-to' }))
      return ruling
    }
    const places = (ruling: HTMLElement) => {
      mark().click()
      expect(open()).toBe(true)
      const original = ruling.querySelector('app-ruling-original').getBoundingClientRect()
      return {
        box: box().getBoundingClientRect(), mark: mark().getBoundingClientRect(), original,
        button: ruling.querySelector('app-ruling-original button')?.getBoundingClientRect(),
        // The ruling: from where its holder begins to the end of its "English original".
        ruling: { top: ruling.getBoundingClientRect().top, bottom: original.bottom },
      }
    }
    // The window of the specs is a low one: each case is laid out for the room it has.
    const tall = () => window.innerHeight
    const roomy = () => {
      mark().click()
      const height = box().offsetHeight
      mark().click()
      expect(open()).toBe(false)
      expect(tall()).withContext('the specs\' window has room for the box beside a ruling').toBeGreaterThan(height + 150)
    }

    it('stands under the ruling, and so under its "English original", where the mark is at the end of the ruling\'s text', () => {
      show(LINKED, false, '', {}, file({ m: true }))
      roomy()
      const at = places(held(10, 60, 0, 20))
      // Under the "English original", over what the place lists after the ruling.
      expect(at.box.top).toBeGreaterThanOrEqual(at.ruling.bottom)
      expect(at.box.top - at.ruling.bottom).toBeLessThan(8)
      expect(at.box.bottom).toBeLessThanOrEqual(tall())
    })

    it('stands over what is above the ruling where the mark is in the ruling\'s first line', () => {
      show(LINKED, false, '', {}, file({ m: true }))
      roomy()
      const at = places(held(tall() - 130, 0, 0, 100))
      expect(at.box.bottom).toBeLessThanOrEqual(at.ruling.top)
      expect(at.ruling.top - at.box.bottom).toBeLessThan(8)
      expect(at.box.top).toBeGreaterThanOrEqual(0)
    })

    it('stands on the other side of the ruling where the window has no room on the side of its mark', () => {
      show(LINKED, false, '', {}, file({ m: true }))
      roomy()
      // The mark in the first line of a ruling at the top of the window: nothing is above it.
      const at = places(held(10, 0, 0, 60))
      expect(at.box.top).toBeGreaterThanOrEqual(at.ruling.bottom)
      expect(at.box.bottom).toBeLessThanOrEqual(tall())
    })

    it('stands over the mark, clear of the "English original", where a ruling with its mark at its end is as tall as the window', () => {
      show(LINKED, false, '', {}, file({ m: true }))
      roomy()
      const at = places(held(10, tall() - 100, 0, 60))
      expect(at.box.top).toBeGreaterThan(at.ruling.top)
      expect(at.box.bottom).toBeLessThanOrEqual(at.mark.top + 1)
      expect(at.box.bottom).toBeLessThanOrEqual(at.original.top)
    })

    it('stands over the ruling\'s text, clear of the "English original", where a ruling with its mark in its first line is as tall', () => {
      show(LINKED, false, '', {}, file({ m: true }))
      roomy()
      const at = places(held(10, 0, tall() - 150, 100))
      expect(at.box.top).toBeGreaterThan(at.ruling.top)
      expect(at.box.bottom).toBeLessThanOrEqual(at.original.top)
      expect(at.original.top - at.box.bottom).toBeLessThan(8)
    })

    it('stands under the button "English original", over the open English text, where the window has no room clear of that text', () => {
      show(LINKED, false, '', {}, file({ m: true }))
      roomy()
      // The ruling begins at the window's top, and its open English text goes on past the window's foot.
      const at = places(held(10, 30, 0, tall(), 30))
      expect(at.box.top).toBeGreaterThanOrEqual(at.button.bottom)
      expect(at.box.top - at.button.bottom).toBeLessThan(8)
      expect(at.box.bottom).toBeLessThanOrEqual(tall())
      // The mark and the ruling's text before the button are free as well.
      expect(at.mark.bottom).toBeLessThanOrEqual(at.box.top)
    })

    it('stands at its mark where the window has no room under that button either', () => {
      show(LINKED, false, '', {}, file({ m: true }))
      roomy()
      // A button as tall as the window, which no page has: nothing but the mark is left to go by.
      const at = places(held(10, 30, 0, tall(), tall() - 60))
      expect(at.box.top).toBeGreaterThanOrEqual(at.mark.bottom - 6)
      expect(at.box.top).toBeLessThan(at.button.bottom)
    })

    it('stands under its mark, as it always did, on a ruling that is shown in English', () => {
      show(LINKED)
      roomy()
      // Another ruling's "English original" in the same place does not make it this ruling's.
      const at = places(held(10, 60, 0, 30))
      expect(at.box.top).toBeGreaterThanOrEqual(at.mark.bottom - 6)
      expect(at.box.top).toBeLessThan(at.ruling.bottom)
    })

    // A card's page: what scrolls, with a bar that stays at its top and the place under it. The
    // box is drawn over everything, so it has to keep off the bar, whose cross leaves the card.
    describe('on a page with a bar that stays at its top', () => {
      const BAR = 52
      let page: HTMLElement
      let bar: HTMLElement
      const inPage = () => {
        page = document.createElement('div')
        page.style.cssText = 'position: fixed; inset: 0; overflow-y: auto'
        bar = document.createElement('div')
        bar.style.cssText = `position: sticky; top: 0; height: ${BAR}px`
        page.append(bar, el)
        document.body.appendChild(page)
      }
      // The ruling in the page's flow, `down` pixels under the bar, with a page's length after it.
      const flowing = (down: number) => {
        const ruling = held(0, 0, 0, 20)
        ruling.style.cssText = `margin: ${down}px 0 2000px 60px; width: 320px`
        return ruling
      }
      const height = () => {
        mark().click()
        const tall = box().offsetHeight
        mark().click()
        return tall
      }
      // The page scrolled on by `by` pixels, and the frame after it, in which the box follows.
      const scrolled = async (by: number) => {
        page.scrollTop += by
        page.dispatchEvent(new Event('scroll'))
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
      }
      const foot = () => bar.getBoundingClientRect().bottom

      afterEach(() => page?.remove())

      it('stands under the bar where the only room clear of the ruling would be over the bar', () => {
        show(LINKED, false, '', {}, file({ m: true }))
        inPage()
        // Over the ruling the window has the box's room, and the bar is in it; under the ruling it has none.
        const at = places(held(height() + GAP + 10, 0, 0, tall()))
        expect(at.ruling.top - GAP - at.box.height).withContext('the box would fit over the ruling, under the window\'s top')
          .toBeGreaterThanOrEqual(8)
        expect(at.box.top).toBeGreaterThanOrEqual(foot())
        expect(at.box.top).toBeGreaterThanOrEqual(at.mark.bottom - 6)
      })

      it('stands under the ruling where the room over the ruling is the bar\'s', () => {
        show(LINKED, false, '', {}, file({ m: true }))
        inPage()
        // A wider box is a lower one: the specs' low window then has the box's room on both sides of a ruling.
        box().style.minWidth = `${Math.min(520, document.documentElement.clientWidth - 16)}px`
        const lone = height()
        const top = lone + GAP + 10
        // The mark in the first line of a short ruling: it is nearer to the ruling's beginning.
        const ruling = held(top, 0, 0, 20)
        const room = tall() - 8 - (ruling.querySelector('app-ruling-original').getBoundingClientRect().bottom + GAP + lone)
        expect(room).withContext('the specs\' window has the box\'s room under the ruling').toBeGreaterThanOrEqual(0)
        const at = places(ruling)
        expect(at.box.top).toBeGreaterThanOrEqual(at.ruling.bottom)
        expect(at.box.top - at.ruling.bottom).toBeLessThan(8)
      })

      it('stands under the button "English original" where the only room clear of the open English text would be over the bar', () => {
        show(LINKED, false, '', {}, file({ m: true }))
        inPage()
        // A wider box is a lower one, for the specs' low window.
        box().style.minWidth = `${Math.min(520, document.documentElement.clientWidth - 16)}px`
        const lone = height()
        // The ruling begins under the bar, its mark stands nearly a box's height further down, and
        // its open English text goes on past the window's foot.
        const ruling = held(BAR + GAP, lone - 60, 0, tall(), 24)
        const original = ruling.querySelector('app-ruling-original').getBoundingClientRect()
        const over = original.top - GAP - lone
        expect(over).withContext('over the ruling\'s beginning the box would be inside the window').toBeGreaterThanOrEqual(8)
        expect(over).withContext('and it would begin over the bar').toBeLessThan(BAR)
        const at = places(ruling)
        expect(tall() - 8 - (at.button.bottom + GAP + lone)).withContext('the specs\' window has the box\'s room under the button')
          .toBeGreaterThanOrEqual(0)
        expect(at.box.top).toBeGreaterThanOrEqual(at.button.bottom)
        expect(at.box.top - at.button.bottom).toBeLessThan(8)
        expect(at.box.top).toBeGreaterThanOrEqual(foot())
        expect(at.box.bottom).toBeLessThanOrEqual(tall())
      })

      it('still stands over what is above the ruling where that is under the bar', () => {
        show(LINKED, false, '', {}, file({ m: true }))
        inPage()
        const at = places(held(BAR + GAP + height() + GAP + 2, 0, 0, tall()))
        expect(at.box.bottom).toBeLessThanOrEqual(at.ruling.top)
        expect(at.box.top).toBeGreaterThanOrEqual(foot())
      })

      it('follows its mark while the page is scrolled, and closes when the mark goes under the bar', async () => {
        show(LINKED, false, '', {}, file({ m: true }))
        inPage()
        flowing(60)
        mark().click()
        expect(open()).toBe(true)
        const before = box().getBoundingClientRect().top
        await scrolled(20)
        expect(open()).toBe(true)
        expect(Math.abs(box().getBoundingClientRect().top - (before - 20))).toBeLessThanOrEqual(1)
        expect(box().getBoundingClientRect().top).toBeGreaterThanOrEqual(foot())
        // The whole ruling is under the bar now, and its mark with it.
        await scrolled(100)
        expect(mark().getBoundingClientRect().bottom).toBeLessThan(foot())
        expect(open()).toBe(false)
        expect(mark().getAttribute('aria-expanded')).toBe('false')
      })

      it('closes a ruling\'s note that is shown in English in the same way', async () => {
        show(LINKED)
        inPage()
        flowing(60)
        mark().click()
        expect(open()).toBe(true)
        await scrolled(20)
        expect(open()).toBe(true)
        expect(box().getBoundingClientRect().top).toBeGreaterThanOrEqual(foot())
        await scrolled(100)
        expect(open()).toBe(false)
      })

      it('shows nothing for a mark that the bar hides, and shows the box again for a press once the mark is back', async () => {
        show(LINKED)
        inPage()
        flowing(60)
        await scrolled(120)
        // The keyboard's focus can come to a mark that the bar hides.
        mark().dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
        expect(open()).toBe(false)
        await scrolled(-120)
        mark().click()
        expect(open()).toBe(true)
        expect(box().getBoundingClientRect().top).toBeGreaterThanOrEqual(foot())
      })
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

    // The mouse at a place of the window: where it leaves the note, and where it is seen on its way.
    const mouse = (type: string, x: number, y: number, on: EventTarget = host()) =>
      on.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', clientX: x, clientY: y, bubbles: type === 'pointermove' }))

    it('gives the mouse its moment again for as long as it comes nearer to the box, and no longer', fakeAsync(() => {
      show(LINKED)
      pointer('pointerenter', 'mouse')
      expect(open()).toBe(true)
      // A box that stands away from where the mouse leaves the note: 400px under the box's foot.
      const at = box().getBoundingClientRect()
      const x = at.left + 10
      const from = at.bottom + 400
      mouse('pointerleave', x, from)
      // On its way to the box, seen each time before the moment is over.
      for (let step = 1; step <= 4; step++) {
        tick(LEAVE_DELAY - 20)
        mouse('pointermove', x, from - 80 * step, document.body)
        expect(open()).withContext(`after ${step} steps towards the box`).toBe(true)
      }
      // It turns away: the moment that was running runs out.
      tick(LEAVE_DELAY - 20)
      mouse('pointermove', x, from - 80 * 4 + 40, document.body)
      expect(open()).toBe(true)
      tick(20)
      expect(open()).toBe(false)
    }))

    it('does not wait for a mouse that rests on its way, or for a finger that moves', fakeAsync(() => {
      show(LINKED)
      pointer('pointerenter', 'mouse')
      const at = box().getBoundingClientRect()
      const x = at.left + 10
      const from = at.bottom + 400
      mouse('pointerleave', x, from)
      tick(LEAVE_DELAY - 20)
      mouse('pointermove', x, from - 80, document.body)
      // The same place again, and a finger that comes nearer: neither is the mouse on its way.
      tick(LEAVE_DELAY - 20)
      mouse('pointermove', x, from - 80, document.body)
      document.body.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch', clientX: x, clientY: from - 200, bubbles: true }))
      expect(open()).toBe(true)
      tick(20)
      expect(open()).toBe(false)
    }))

    it('stays for a mouse that arrives in the box after such a way', fakeAsync(() => {
      show(LINKED)
      pointer('pointerenter', 'mouse')
      const at = box().getBoundingClientRect()
      const x = at.left + 10
      const from = at.bottom + 400
      mouse('pointerleave', x, from)
      for (let step = 1; step <= 5; step++) {
        tick(LEAVE_DELAY - 20)
        mouse('pointermove', x, from - 80 * step, document.body)
      }
      expect(open()).withContext('the box is still there for the mouse to arrive in').toBe(true)
      // In the box, which is a part of the note: the note hears the mouse come in.
      pointer('pointerenter', 'mouse')
      tick(LEAVE_DELAY * 3)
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
