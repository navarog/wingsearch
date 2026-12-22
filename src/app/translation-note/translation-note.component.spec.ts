import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { CorrectionComponent, NEW_TAB } from '../correction/correction.component'
import { LanguageSheetComponent, SAVE_FILE } from '../language-sheet/language-sheet.component'
import { LEAVE_DELAY } from '../note-box'
import { BirdCard, BonusCard } from '../store/app.interfaces'
import { initialState } from '../store/app.reducer'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { NAME_LISTS, TranslationNoteComponent } from './translation-note.component'

// The note on a card's texts that are not a printed edition's: what its box names and says for each
// kind of card, what its buttons do, and how the box opens and closes. The cards are the site's own,
// with texts and marks of a made-up German laid over them, as `setLanguage` leaves a card.
const birds = initialState.birdCards as BirdCard[]
const bird = (name: string) => birds.find(card => card['Common name'] === name)
const bonus = (name: string) => (initialState.bonusCards as BonusCard[]).find(card => card['Bonus card'] === name)

// No printed German text: a name from Wikidata, a power and a flavor text by a machine.
const MACAW = {
  ...bird('Blue-and-Yellow Macaw'),
  'Common name': 'Gelbbrustara',
  'Power text': 'Schiebe 1 [card] aus deiner Hand unter diese Karte.',
  'Flavor text': 'Das Federmuster ist einzigartig.',
  translated: ['Common name', 'Power text', 'Flavor text'],
  m: ['Power text', 'Flavor text'],
  c: { 'Common name': 'Wikidata' },
} as BirdCard
// A name from a published list of bird names, credited to the list's publisher, and a machine's texts.
// The name is made up for the spec and is no bird's name: no name of a list stands in a test.
const OWL = {
  ...bird('Giant Fish Owl'),
  'Common name': 'Listeneule',
  'Power text': 'Fange 1 [fish] aus dem Vorrat auf dieser Karte.',
  'Flavor text': 'Die größte Eule der Welt.',
  translated: ['Common name', 'Power text', 'Flavor text'],
  m: ['Power text', 'Flavor text'],
  c: { 'Common name': NAME_LISTS[0] },
} as BirdCard
// The usual card: printed name, power and flavor text, and an appendix entry by a machine.
const CUCKOO = {
  ...bird('Common Cuckoo'),
  'Common name': 'Kuckuck',
  'Power text': 'Nutzt ein Mitspieler die Aktion „Eier legen“ …',
  'Flavor text': 'Die Eier dieser Brutparasiten …',
  Note: '[star]-Nester zählen für diesen Vogel als [bowl] und [ground].',
  translated: ['Common name', 'Power text', 'Flavor text', 'Note'],
  m: ['Note'],
} as BirdCard
// Players' wording, and nothing by a machine.
const WEAVER = {
  ...bird('Baya Weaver'),
  'Common name': 'Bayaweber',
  'Flavor text': 'Dieser gesellige Vogel webt viele Nester.',
  translated: ['Common name', 'Flavor text'],
  c: { 'Flavor text': 'Vogelfreunde Köln' },
} as BirdCard
// A bonus card: the condition by a machine, the name by players.
const BEHAVIORIST = {
  ...bonus('Behaviorist'),
  'Bonus card': 'Verhaltensforscher',
  Condition: 'Für jede Spalte mit 3 verschiedenen Fähigkeitsfarben:',
  VP: '3[point] pro Spalte',
  translated: ['Bonus card', 'Condition', 'VP'],
  m: ['Condition'],
  c: { 'Bonus card': 'Spielerunde' },
} as BonusCard

@Component({
  standalone: false,
  template: `<div class="page">
      <button class="before">before</button>
      <app-translation-note [card]="card()" [english]="english()" (englishChange)="english.set($event)" (names)="named.push($event)">
      </app-translation-note>
      <button class="after">after</button>
    </div>`,
})
class PageComponent {
  readonly card = signal<BirdCard | BonusCard>(MACAW)
  readonly english = signal(false)
  named: string[] = []
}

describe('TranslationNoteComponent', () => {
  let fixture: ComponentFixture<PageComponent>
  let el: HTMLElement
  let opened: jasmine.Spy
  let saved: jasmine.Spy

  const show = (card: BirdCard | BonusCard = MACAW, translated: { [key: string]: string } = {}, language = 'de') => {
    opened = jasmine.createSpy('new tab')
    saved = jasmine.createSpy('save file')
    TestBed.configureTestingModule({
      declarations: [PageComponent, TranslationNoteComponent, CorrectionComponent, LanguageSheetComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: { app: {
          language,
          translatedContent: Object.fromEntries(Object.entries(translated).map(([key, to]) => [key, { Translated: to }])),
        } } }),
        TranslatePipe,
        { provide: NEW_TAB, useValue: opened },
        // The button to the language's spreadsheet asks no server and saves no file here.
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SAVE_FILE, useValue: saved },
      ],
      // mat-icon is left unrendered: the font's own test holds the icons' names to the font.
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(PageComponent)
    fixture.componentInstance.card.set(card)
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

  const note = () => el.querySelector<HTMLElement>('app-translation-note')
  const mark = () => el.querySelector<HTMLButtonElement>('app-translation-note .mark')
  const box = () => el.querySelector<HTMLElement>('app-translation-note .box')
  const isOpen = () => { fixture.detectChanges(); return box().classList.contains('shown') }
  const press = () => { mark().click(); fixture.detectChanges() }
  const rows = () => Array.from(box().querySelectorAll<HTMLElement>('.rows li'))
  const said = () => rows().map(row => row.querySelector('.row').textContent)
  const corrections = () => Array.from(box().querySelectorAll<HTMLButtonElement>('app-correction button'))
  const form = (address: string) => Object.fromEntries(new URL(address).searchParams.entries())
  /**
   * Leaves the button that begins the note's line out: for a note that a test shrinks to its mark,
   * which a line of a page never is, so that the mark stands where the test puts the note.
   */
  const markAlone = () => { note().querySelector<HTMLElement>('app-language-sheet').style.display = 'none' }
  const mouse = (type: string, on: Element = note()) => {
    on.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', bubbles: type !== 'pointerenter' && type !== 'pointerleave' }))
    fixture.detectChanges()
  }

  describe('what the box names', () => {
    it('has a row for each text that is not a printed edition\'s, with what it is: a name from Wikidata, a machine\'s texts', () => {
      show(MACAW)
      expect(said()).toEqual([
        'Name: the bird\'s usual name in this language, from Wikidata',
        'Power text: machine translation',
        'Flavor text: machine translation',
      ])
      expect(rows().map(row => row.dataset.text)).toEqual(['Common name', 'Power text', 'Flavor text'])
      // A machine translated one of them: the sentence says so. The card has no printed text.
      expect(box().querySelector('.may').textContent)
        .toBe('A machine translated the texts named here, not the publisher. They may be wrong. When in doubt, the English text counts.')
      expect(box().querySelector('.others')).toBeNull()
    })

    it('says of a name from a published list of names that it is the bird\'s name in the language, from the list\'s publisher', () => {
      expect(NAME_LISTS).toEqual(['Dansk Ornitologisk Forening, Navnegruppen'])
      show(OWL)
      expect(said()).toEqual([
        'Name: the bird\'s name in this language, from Dansk Ornitologisk Forening, Navnegruppen',
        'Power text: machine translation',
        'Flavor text: machine translation',
      ])
      // The row is the name's, and the form is handed the name as the site shows it.
      expect(rows().map(row => row.dataset.text)).toEqual(['Common name', 'Power text', 'Flavor text'])
    })

    it('says so only of a bird\'s name, and only of a publisher it knows: any other credit is a translation by players', () => {
      const put = (card: BirdCard) => {
        fixture.componentInstance.card.set(card)
        fixture.detectChanges()
      }
      // A name that somebody else is credited with is no list's name.
      show({ ...OWL, c: { 'Common name': 'Vogelfreunde Köln' } })
      expect(said()[0]).toBe('Name: translated by players (Vogelfreunde Köln)')
      // Wikidata's name keeps Wikidata's row.
      put({ ...OWL, c: { 'Common name': 'Wikidata' } })
      expect(said()[0]).toBe('Name: the bird\'s usual name in this language, from Wikidata')
      // And another text with the publisher's credit is a text by people, as before.
      put({ ...WEAVER, c: { 'Flavor text': NAME_LISTS[0] } })
      expect(said()).toEqual(['Flavor text: translated by players (Dansk Ornitologisk Forening, Navnegruppen)'])
    })

    it('says a list\'s row in the visitor\'s language where it has the row, with the publisher as it is written', () => {
      show(OWL, { 'the bird\'s name in this language, from {name}': 'der Name des Vogels in dieser Sprache, von {name}' })
      expect(said()[0]).toBe('Name: der Name des Vogels in dieser Sprache, von Dansk Ornitologisk Forening, Navnegruppen')
    })

    it('names only the text that is not printed on the usual card, and says that the others are printed', () => {
      show(CUCKOO)
      expect(said()).toEqual(['Appendix entry: machine translation'])
      expect(box().querySelector('.may').textContent).toContain('A machine translated the texts named here')
      expect(box().querySelector('.others').textContent).toBe('The other texts on this card are from the printed edition.')
    })

    it('names the players who translated a text, and says nothing of a machine where no named text is one\'s', () => {
      show(WEAVER)
      expect(said()).toEqual(['Flavor text: translated by players (Vogelfreunde Köln)'])
      expect(box().querySelector('.may').textContent)
        .toBe('The texts named here are not the publisher\'s. They may be wrong. When in doubt, the English text counts.')
      expect(box().textContent).not.toContain('machine')
      expect(box().querySelector('.others')).not.toBeNull()
    })

    it('names a bonus card\'s texts by what they are on a bonus card', () => {
      show(BEHAVIORIST)
      expect(said()).toEqual(['Name: translated by players (Spielerunde)', 'Condition: machine translation'])
      expect(box().querySelector('.others')).not.toBeNull()
    })

    it('is shown as text: a credit is a stranger\'s words', () => {
      show({ ...WEAVER, c: { 'Flavor text': '<img src=x onerror=alert(1)> & Co' } })
      expect(said()).toEqual(['Flavor text: translated by players (<img src=x onerror=alert(1)> & Co)'])
      expect(box().querySelector('img')).toBeNull()
    })

    it('says its words in the visitor\'s language where it has them, and marks the others as English', () => {
      show(CUCKOO, { 'machine translation': 'maschinelle Übersetzung', 'About this translation': 'Über diese Übersetzung' })
      expect(mark().getAttribute('aria-label')).toBe('Über diese Übersetzung')
      expect(mark().getAttribute('lang')).toBeNull()
      expect(box().querySelector('.title').textContent).toBe('Über diese Übersetzung')
      const [label, what] = Array.from(rows()[0].querySelectorAll<HTMLElement>('.row > span'))
      expect(label.textContent).toBe('Appendix entry: ')
      expect(label.getAttribute('lang')).toBe('en')
      expect(what.textContent).toBe('maschinelle Übersetzung')
      expect(what.getAttribute('lang')).toBeNull()
      expect(box().querySelector('.may').getAttribute('lang')).toBe('en')
      expect(box().querySelector('.may').getAttribute('dir')).toBe('ltr')
    })
  })

  describe('the buttons', () => {
    it('has a button to the form for each row, filled with that row\'s text', () => {
      show(MACAW)
      expect(corrections().length).toBe(3)
      corrections().forEach(button => button.click())
      expect(opened.calls.allArgs().map(([address]) => form(address))).toEqual([
        { template: 'translation.yml', title: '[de] Blue-and-Yellow Macaw', language: 'de', card: String(MACAW.id), field: 'Common name',
          current: 'Gelbbrustara' },
        { template: 'translation.yml', title: '[de] Blue-and-Yellow Macaw', language: 'de', card: String(MACAW.id), field: 'Power text',
          current: MACAW['Power text'] },
        { template: 'translation.yml', title: '[de] Blue-and-Yellow Macaw', language: 'de', card: String(MACAW.id), field: 'Flavor text',
          current: MACAW['Flavor text'] },
      ])
      // Each says which row it is about, and nothing in the box holds an address.
      corrections().forEach((button, row) => expect(button.getAttribute('aria-describedby')).toBe(rows()[row].querySelector('.row').id))
      expect(box().querySelectorAll('a, [href]').length).toBe(0)
      expect(box().innerHTML).not.toContain('github')
    })

    it('names a bonus card\'s name as the language\'s file does, and the card by its English name', () => {
      show(BEHAVIORIST)
      corrections()[0].click()
      expect(form(opened.calls.mostRecent().args[0])).toEqual({
        template: 'translation.yml', title: '[de] Behaviorist', language: 'de', card: String(BEHAVIORIST.id), field: 'Name',
        current: 'Verhaltensforscher',
      })
    })

    it('asks for the English texts, and then for the language\'s again, with one button that says which', () => {
      show(CUCKOO)
      const swap = () => box().querySelector<HTMLButtonElement>('.swap')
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

    it('keeps its rows while the page shows the English texts: the card it is handed is the language\'s', () => {
      show(CUCKOO)
      fixture.componentInstance.english.set(true)
      fixture.detectChanges()
      expect(said()).toEqual(['Appendix entry: machine translation'])
      corrections()[0].click()
      expect(form(opened.calls.mostRecent().args[0]).current).toBe(CUCKOO.Note)
    })
  })

  describe('the mark and its box', () => {
    it('is a button named after what it is about, described by the box\'s sentences, with the box closed at first', () => {
      show(CUCKOO)
      expect(mark().getAttribute('type')).toBe('button')
      expect(mark().getAttribute('aria-label')).toBe('About this translation')
      expect(mark().getAttribute('aria-expanded')).toBe('false')
      expect(mark().getAttribute('aria-controls')).toBe(box().id)
      const says = document.getElementById(mark().getAttribute('aria-describedby'))
      expect(says.textContent).toContain('When in doubt, the English text counts.')
      expect(isOpen()).toBeFalse()
      expect(box().getAttribute('role')).toBe('group')
      expect(document.getElementById(box().getAttribute('aria-labelledby')).textContent).toBe('About this translation')
    })

    it('opens on a press and stays until the next press, and tells the page which texts it names meanwhile', () => {
      show(MACAW)
      press()
      expect(isOpen()).toBeTrue()
      expect(mark().getAttribute('aria-expanded')).toBe('true')
      expect(fixture.componentInstance.named).toEqual(['name power flavor'])
      press()
      expect(isOpen()).toBeFalse()
      expect(fixture.componentInstance.named).toEqual(['name power flavor', ''])
    })

    it('names a bonus card\'s texts to the page by their own words', () => {
      show(BEHAVIORIST)
      press()
      expect(fixture.componentInstance.named).toEqual(['name condition'])
    })

    it('opens under the mouse and closes a moment after the mouse has left it', fakeAsync(() => {
      show(CUCKOO)
      mouse('pointerenter')
      expect(isOpen()).toBeTrue()
      mouse('pointerleave')
      tick(LEAVE_DELAY - 1)
      expect(isOpen()).toBeTrue()
      tick(1)
      expect(isOpen()).toBeFalse()
    }))

    it('opens on the keyboard\'s focus and closes when the focus leaves the note, and not while it moves inside it', () => {
      show(CUCKOO)
      mark().focus()
      expect(isOpen()).toBeTrue()
      corrections()[0].focus()
      expect(isOpen()).toBeTrue()
      el.querySelector<HTMLElement>('.after').focus()
      expect(isOpen()).toBeFalse()
    })

    it('closes on Escape, keeps the key from the page behind and gives the focus back to the mark', () => {
      show(CUCKOO)
      const heard = jasmine.createSpy('keydown')
      document.body.addEventListener('keydown', heard)
      mark().focus()
      box().querySelector<HTMLElement>('.swap').focus()
      const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      document.activeElement.dispatchEvent(event)
      document.body.removeEventListener('keydown', heard)
      expect(isOpen()).toBeFalse()
      expect(document.activeElement).toBe(mark())
      expect(heard).not.toHaveBeenCalled()
      expect(event.defaultPrevented).toBeFalse()
    })

    it('closes on a press elsewhere on the page, and not on one in the box', () => {
      show(CUCKOO)
      press()
      box().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      expect(isOpen()).toBeTrue()
      el.querySelector('.before').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      expect(isOpen()).toBeFalse()
    })

    it('opens downward only: a box over its mark would lie on the texts it is about', () => {
      show(MACAW)
      // The note at the foot of the window, where a box that may stand on either side would go up,
      // and at the window's far edge, where it has no room beside its mark either.
      note().style.cssText = 'position: fixed; right: 20px; bottom: 30px'
      press()
      const at = box().getBoundingClientRect()
      expect(at.top).toBeGreaterThanOrEqual(mark().getBoundingClientRect().bottom)
      expect(at.bottom).toBeLessThanOrEqual(window.innerHeight)
    })

    it('begins no further back than what holds it, where that is narrower than the box: a drawn card can stand beside it', () => {
      show(MACAW)
      press()
      const width = box().offsetWidth
      press()
      const wide = document.documentElement.clientWidth
      expect(wide).withContext('the specs\' window has room for a column beside what holds the note').toBeGreaterThan(width + 108)
      // What holds the note is 60px narrower than the box and begins 100px into the window, as the
      // column beside a card does; the mark stands at its far end, where the box's own far edge is.
      el.style.cssText = `position: fixed; top: 0; left: 100px; width: ${width - 60}px; height: 40px`
      note().style.cssText = 'position: absolute; right: 0; top: 0'
      press()
      const at = box().getBoundingClientRect()
      const holder = el.querySelector('.page').getBoundingClientRect()
      expect(holder.left).toBe(100)
      expect(mark().getBoundingClientRect().right).toBeLessThanOrEqual(holder.right)
      // Not hung back from the mark by its whole width, which would reach 60px over what stands before the holder.
      expect(at.left).toBe(holder.left)
      expect(at.right).toBeLessThanOrEqual(wide - 8)
      expect(at.top).toBeGreaterThanOrEqual(mark().getBoundingClientRect().bottom)
    })

    it('is no wider than the window has room from where its holder begins, and has its own width again elsewhere', async () => {
      show(MACAW)
      press()
      const width = box().offsetWidth
      press()
      const wide = document.documentElement.clientWidth
      expect(wide).withContext('the specs\' window has room for a column beside what holds the note').toBeGreaterThan(width + 108)
      // What holds the note begins where the window has 40px less than the box's width left.
      const from = wide - 8 - width + 40
      el.style.cssText = `position: fixed; top: 0; left: ${from}px; width: ${width - 100}px; height: 40px`
      note().style.cssText = 'position: absolute; right: 0; top: 0'
      press()
      const at = box().getBoundingClientRect()
      expect(at.left).toBe(from)
      expect(at.width).toBe(width - 40)
      expect(at.right).toBeLessThanOrEqual(wide - 8)
      // Put in its place again, as when the page scrolls: it is the same box.
      window.dispatchEvent(new Event('resize'))
      await new Promise(done => requestAnimationFrame(() => done(undefined)))
      expect(box().getBoundingClientRect().width).toBe(width - 40)
      // Closed and opened where its holder is wide, it has its own width again.
      press()
      el.style.cssText = `position: fixed; top: 0; left: 20px; width: ${width + 80}px; height: 40px`
      press()
      expect(box().getBoundingClientRect().width).toBe(width)
    })

    it('hangs back from its mark, its far edge at the mark\'s, where what holds it is wider than the box', () => {
      show(MACAW)
      press()
      const width = box().offsetWidth
      press()
      el.style.cssText = `position: fixed; top: 0; left: 20px; width: ${width + 80}px; height: 40px`
      note().style.cssText = 'position: absolute; right: 0; top: 0'
      press()
      const at = box().getBoundingClientRect()
      const icon = (mark().querySelector('mat-icon') ?? mark()).getBoundingClientRect()
      expect(Math.abs(at.right - icon.right)).toBeLessThanOrEqual(1)
      expect(at.left).toBeGreaterThan(el.querySelector('.page').getBoundingClientRect().left)
    })

    it('stands beside its mark, with nothing moved, where the window has no room under it and has room at its far side', () => {
      show(MACAW)
      markAlone()
      // What holds the note ends 80px into the window, and the mark stands inside its edge.
      el.style.width = '80px'
      note().style.cssText = 'position: fixed; left: 20px; bottom: 30px'
      const before = mark().getBoundingClientRect()
      mouse('pointerenter')
      expect(isOpen()).toBeTrue()
      const at = box().getBoundingClientRect()
      const by = mark().getBoundingClientRect()
      expect([by.left, by.top]).toEqual([before.left, before.top])
      // Where what holds the note ends, clear of everything in it, and never over the mark.
      expect(at.left).toBe(80)
      expect(at.left).toBeGreaterThanOrEqual(by.right)
      expect(at.top).toBeLessThan(by.bottom)
      expect(at.bottom).toBeGreaterThan(by.top)
      // Whole, and inside the window.
      expect(box().scrollHeight).toBeLessThanOrEqual(box().clientHeight)
      expect(at.top).toBeGreaterThanOrEqual(0)
      expect(Math.round(at.bottom)).toBe(window.innerHeight - 8)
      expect(at.right).toBeLessThanOrEqual(document.documentElement.clientWidth - 8)
      // A press pins it where it is.
      press()
      expect(box().getBoundingClientRect().left).toBe(at.left)
      expect(box().getBoundingClientRect().top).toBe(at.top)
    })

    it('does not stand beside its mark where another part of the page stands there, as the column of a bird\'s plate does', () => {
      show(MACAW)
      markAlone()
      // As above: what holds the note ends 80px into the window and the mark stands at the window's
      // foot. But the holder is not alone: a second part stands with it, in a column of its own
      // beside it, and a third under it, which ends where the holder ends.
      el.style.width = '80px'
      const column = document.createElement('div')
      column.style.cssText = 'position: fixed; left: 120px; top: 0; width: 200px; height: 40px'
      const under = document.createElement('div')
      under.style.cssText = 'position: fixed; left: 0; top: 50px; width: 80px; height: 20px'
      el.append(column, under)
      note().style.cssText = 'position: fixed; left: 20px; bottom: 30px'
      // The room beside the mark is the column's, at whatever height the column stands: under the
      // mouse alone, with no room under the mark, nothing is shown.
      mouse('pointerenter')
      expect(isOpen()).toBeFalse()
      // A press shows the box under its mark, and not where the holder ends.
      press()
      expect(isOpen()).toBeTrue()
      const at = box().getBoundingClientRect()
      expect(at.top).toBeGreaterThanOrEqual(mark().getBoundingClientRect().bottom)
      expect(at.left).toBeLessThan(80)
      expect(at.bottom).toBeLessThanOrEqual(window.innerHeight)
      press()
      expect(isOpen()).toBeFalse()
      // Without the column the room is free, and the box stands beside its mark again: the part
      // that ends where the holder ends is not in that room.
      column.style.display = 'none'
      mouse('pointerenter')
      expect(isOpen()).toBeTrue()
      expect(box().getBoundingClientRect().left).toBe(80)
      expect(Math.round(box().getBoundingClientRect().bottom)).toBe(window.innerHeight - 8)
    })

    it('is not shown under the mouse where the window has room neither under its mark nor beside it, and a press shows it', () => {
      show(MACAW)
      note().style.cssText = 'position: fixed; right: 20px; bottom: 30px'
      mouse('pointerenter')
      expect(isOpen()).toBeFalse()
      expect(fixture.componentInstance.named).toEqual([])
      press()
      expect(isOpen()).toBeTrue()
    })

    it('moves the page up for a box that was asked for and lacks room, lends the page what it lacks, and gives it back', () => {
      show(MACAW)
      // A page that scrolls and ends right under the note: the box has no room, and the page none to give.
      const page = el.querySelector<HTMLElement>('.page')
      page.style.cssText = `height: ${window.innerHeight}px; overflow-y: auto`
      // The line as wide as the window, so that its mark is at the window's far edge, with no room beside it.
      el.style.width = `${document.documentElement.clientWidth}px`
      note().style.cssText = `display: flex; max-width: none; margin-top: ${window.innerHeight - 60}px`
      expect(page.scrollHeight - page.clientHeight).toBeLessThan(60)
      press()
      const at = box().getBoundingClientRect()
      expect(at.bottom).toBeLessThanOrEqual(window.innerHeight)
      expect(at.top).toBeGreaterThanOrEqual(mark().getBoundingClientRect().bottom)
      // The whole box, not one cut to what was there. In a window too low for the whole box, the mark
      // is as far up as it goes (72px are kept over its symbol) and the box ends where the window does.
      if (box().scrollHeight > box().clientHeight) {
        expect(Math.round((mark().querySelector('mat-icon') ?? mark()).getBoundingClientRect().top)).toBe(72)
        expect(Math.round(at.bottom)).toBe(window.innerHeight - 8)
      }
      expect(page.scrollTop).toBeGreaterThan(100)
      // What it lacked is an empty element at the page's end, which a screen reader is not told of.
      const lent = page.lastElementChild as HTMLElement
      expect(lent.getAttribute('aria-hidden')).toBe('true')
      expect(lent.textContent).toBe('')
      expect(lent.offsetHeight).toBeGreaterThan(100)
      const held = page.children.length
      press()
      expect(page.children.length).toBe(held - 1)
      expect(page.contains(lent)).toBeFalse()
    })

    it('goes with its mark while the page is scrolled, and closes when the mark goes under a bar that stays over the page', async () => {
      show(MACAW)
      // A card's page: what scrolls, with a bar that stays at its top. The box is drawn over
      // everything, so over the bar it would take the presses meant for the bar's cross.
      const page = el.querySelector<HTMLElement>('.page')
      page.style.cssText = `height: ${window.innerHeight}px; overflow-y: auto`
      const bar = Object.assign(document.createElement('div'), { style: 'position: sticky; top: 0; height: 52px' })
      page.prepend(bar)
      note().style.cssText = 'display: flex; margin: 60px 0 2000px'
      const scrolled = async (by: number) => {
        page.scrollTop += by
        page.dispatchEvent(new Event('scroll'))
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
      }
      const foot = () => bar.getBoundingClientRect().bottom
      press()
      expect(isOpen()).toBe(true)
      expect(box().getBoundingClientRect().top).toBeGreaterThanOrEqual(foot())
      await scrolled(12)
      expect(isOpen()).toBe(true)
      expect(box().getBoundingClientRect().top).toBeGreaterThanOrEqual(foot())
      await scrolled(140)
      expect(mark().getBoundingClientRect().bottom).toBeLessThan(foot())
      expect(isOpen()).toBe(false)
      expect(mark().getAttribute('aria-expanded')).toBe('false')
    })
  })

  describe('another card in its place', () => {
    it('closes the box, and the focus the page hands back to the mark opens nothing', () => {
      show(MACAW)
      press()
      fixture.componentInstance.card.set(CUCKOO)
      fixture.detectChanges()
      expect(isOpen()).toBeFalse()
      expect(fixture.componentInstance.named).toEqual(['name power flavor', ''])
      mark().dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
      expect(isOpen()).toBeFalse()
      // Once the visitor has pressed a key, the keyboard's focus opens it again.
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
      mark().dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
      expect(isOpen()).toBeTrue()
      expect(said()).toEqual(['Appendix entry: machine translation'])
    })

    it('stays open for the same card as a new object, as when a language file arrives again', () => {
      show(MACAW)
      press()
      fixture.componentInstance.card.set({ ...MACAW })
      fixture.detectChanges()
      expect(isOpen()).toBeTrue()
    })

    it('closes for the same card with another wording of a named text', () => {
      show(MACAW)
      press()
      fixture.componentInstance.card.set({ ...MACAW, 'Common name': 'Blaugelber Ara' })
      fixture.detectChanges()
      expect(isOpen()).toBeFalse()
    })
  })

  describe('the way to every text of the language', () => {
    const sheet = () => note().querySelector<HTMLButtonElement>('app-language-sheet button')
    const workbook = () => new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1]).buffer

    it('begins the note\'s line on every kind of card: a button outside the box, which is as it was, and written after it', () => {
      for (const card of [MACAW, CUCKOO, WEAVER, BEHAVIORIST]) {
        show(card)
        expect(sheet().textContent).withContext(`card ${card.id}`).toBe('All texts in this language as a spreadsheet')
        expect(sheet().getAttribute('type')).toBe('button')
        expect(box().contains(sheet())).withContext(`card ${card.id}`).toBeFalse()
        // The keyboard comes to the mark first, then to the box's buttons, then to this one.
        expect(mark().compareDocumentPosition(sheet()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(box().compareDocumentPosition(sheet()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        // The line begins with it and ends with the mark, which keeps its size.
        expect(sheet().getBoundingClientRect().right).toBeLessThanOrEqual(mark().getBoundingClientRect().left - 12)
        expect(mark().getBoundingClientRect().width).toBe(28)
        expect(note().querySelectorAll('a, [href]').length).toBe(0)
        // The box has a button for each of its rows and the one that shows the English text, and no other.
        press()
        expect(box().querySelectorAll('button').length).withContext(`card ${card.id}`).toBe(rows().length + 1)
        TestBed.inject(HttpTestingController).expectNone(() => true)
        fixture.destroy()
        el.remove()
        TestBed.resetTestingModule()
      }
    })

    it('fetches the workbook of the page\'s language when it is pressed, and opens no box', () => {
      show(MACAW)
      sheet().click()
      fixture.detectChanges()
      const bytes = workbook()
      TestBed.inject(HttpTestingController).expectOne('translations/de.xlsx').flush(bytes)
      expect(saved).toHaveBeenCalledOnceWith(bytes, 'wingsearch-de.xlsx')
      expect(opened).not.toHaveBeenCalled()
      expect(isOpen()).toBeFalse()
      // The sentences that describe the mark are the note's own: the button's words are not among them.
      expect(el.querySelector(`#${mark().getAttribute('aria-describedby')}`).textContent).not.toContain('spreadsheet')
    })

    it('says on the line when the file could not be had', () => {
      show(CUCKOO)
      sheet().click()
      TestBed.inject(HttpTestingController).expectOne('translations/de.xlsx')
        .flush(new ArrayBuffer(0), { status: 504, statusText: 'Gateway Timeout' })
      fixture.detectChanges()
      expect(note().querySelector('app-language-sheet [role="status"]').textContent).toBe('The spreadsheet could not be fetched.')
      expect(saved).not.toHaveBeenCalled()
    })

    it('is no part of the note: the keyboard on it opens no box, and the keyboard that goes to it from the mark closes the box', () => {
      show(MACAW)
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
      sheet().dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
      expect(isOpen()).toBeFalse()
      mark().dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
      expect(isOpen()).toBeTrue()
      // Into the box the focus is still the note's, as before.
      mark().dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: corrections()[0] }))
      expect(isOpen()).toBeTrue()
      // To the button on the line it has left the note.
      corrections()[0].dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: sheet() }))
      expect(isOpen()).toBeFalse()
    })

    it('a press on it is a press elsewhere on the page: it closes a box that a press on the mark opened', () => {
      show(MACAW)
      press()
      expect(isOpen()).toBeTrue()
      sheet().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      expect(isOpen()).toBeFalse()
      // And a press inside the box keeps it, as before.
      press()
      box().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      expect(isOpen()).toBeTrue()
    })
  })
})
