import { ChangeDetectionStrategy, Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatDialogModule } from '@angular/material/dialog'
import { MatTooltip } from '@angular/material/tooltip'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { IconizePipe } from './iconize.pipe'
import { TranslatePipe } from './translate.pipe'
import { ENGLISH_TIP, WORDS } from './words.directive'

const closest = (count: number) => ({ words: 'The {count} closest rulings, best match first.', fill: { count } })

// A stand-in page that says a text in each of the ways a template can. It is OnPush, as every
// component of the app is, and nothing in it changes when the language file arrives: only the
// lookup does. That is the case the first cookie banner got wrong.
@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 class="words" appWords="Official rulings"></h2>
    <p class="filled" appWords="Toggle {pack}" [fill]="{ pack: 'British Birds' }"></p>
    <span class="around" appWords="Official rulings" before=" " after=":"></span>
    <img class="named" appAlt="brown power" appLabel="Toggle brown power">
    <img class="half" appAlt="brown power" appLabel="Close">
    <button class="closes" matDialogClose appLabel="All cards"></button>
    <button class="tip" appTip="Reset all filters (except expansions)"></button>
    <span class="rule" appEnglish>Rulings are English in every language.</span>
    <span class="name" [appEnglish]="false">A translated name</span>
    <p class="sentence" appSentence="Using {link|data} made by {name}" [fill]="{ name: 'TawnyFrogmouth' }">
      <ng-template appPart="link" let-words><a href="#data">{{words}}</a></ng-template>
    </p>
    <p class="picture" appSentence="{points} {point} on average" [fill]="{ points: 4.5 }">
      <ng-template appPart="point"><img src="" alt="point"></ng-template>
    </p>
    <p class="unknown" appSentence="{nobody} by {name}" [fill]="{ name: 'Owen Earl' }"></p>
    <span class="symbols" [innerHTML]="'[forest] or [wetland].' | iconize"></span>
    <p class="status" role="status" [appWords]="outcome().words" [fill]="outcome().fill"></p>
    <img class="counted" [appAlt]="outcome().words" [appLabel]="outcome().words" [fill]="outcome().fill">
  `,
})
class PageComponent {
  // A line that is handed its text and its numbers anew whenever the page works them out, as the
  // line above the results of the rules question page is each time the typing rests.
  readonly outcome = signal(closest(4))
}

const GERMAN = {
  'Official rulings': { Translated: 'Offizielle Regelklärungen' },
  'Toggle {pack}': { Translated: '{pack} umschalten' },
  'brown power': { Translated: 'braune Fähigkeit' },
  'Toggle brown power': { Translated: 'Braune Fähigkeit umschalten' },
  'All cards': { Translated: 'Alle Karten' },
  'Reset all filters (except expansions)': { Translated: 'Alle Filter zurücksetzen (außer Erweiterungen)' },
  // The link comes after the name here: a translation puts the parts where its grammar wants them.
  'Using {link|data} made by {name}': { Translated: 'Von {name} erstellte {link|Daten} werden verwendet' },
  '{points} {point} on average': { Translated: 'im Schnitt {points} {point}' },
  forest: { Translated: 'Wald' },
  '{name} icon': { Translated: 'Symbol: {name}' },
}

describe('the words of the interface', () => {
  let fixture: ComponentFixture<PageComponent>
  let store: MockStore
  let page: HTMLElement

  const show = async (language: string, translatedContent: object) => {
    store.setState({ app: { language, translatedContent } })
    await fixture.whenStable()
  }
  const one = (selector: string) => page.querySelector<HTMLElement>(selector)
  const mark = (selector: string) => [one(selector).getAttribute('lang'), one(selector).getAttribute('dir')]
  const ENGLISH = ['en', 'ltr']
  const NONE = [null, null]

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [MatDialogModule],
      declarations: [PageComponent, IconizePipe, ...WORDS],
      providers: [provideMockStore({ initialState: { app: { language: 'en', translatedContent: {} } } }), TranslatePipe],
    })
    store = TestBed.inject(MockStore)
    fixture = TestBed.createComponent(PageComponent)
    page = fixture.nativeElement
    fixture.autoDetectChanges()
    await fixture.whenStable()
  })

  describe('on the English site', () => {
    it('are the texts the templates name', () => {
      expect(one('.words').textContent).toBe('Official rulings')
      expect(one('.filled').textContent).toBe('Toggle British Birds')
      // With what stands round it in the same run of text: one text node, as a text written out is.
      expect(one('.around').textContent).toBe(' Official rulings:')
      expect(one('.around').childNodes.length).toBe(1)
      expect(one('.named').getAttribute('alt')).toBe('brown power')
      expect(one('.named').getAttribute('aria-label')).toBe('Toggle brown power')
      expect(one('.sentence').textContent).toBe('Using data made by TawnyFrogmouth')
      expect(one('.sentence a').textContent).toBe('data')
      expect(one('.picture').textContent).toBe('4.5  on average')
      expect(one('.picture img')).not.toBeNull()
    })

    it('name a button that closes a dialog, whose `aria-label` Material writes itself', () => {
      expect(one('.closes').getAttribute('aria-label')).toBe('All cards')
    })

    it('say nothing about their language, whatever they are', () => {
      for (const selector of ['.words', '.filled', '.named', '.half', '.tip', '.rule', '.name', '.sentence', '.picture', '.symbols img'])
        expect(mark(selector)).withContext(selector).toEqual(NONE)
      expect(fixture.debugElement.query(by => by.nativeElement === one('.tip')).injector.get(MatTooltip).tooltipClass).toBe('')
    })

    it('name a symbol as they always did', () => {
      const [forest, wetland] = Array.from(page.querySelectorAll('.symbols img'))
      expect([forest.getAttribute('alt'), forest.getAttribute('aria-label')]).toEqual(['forest', 'forest icon'])
      expect([wetland.getAttribute('alt'), wetland.getAttribute('aria-label')]).toEqual(['wetland', 'wetland icon'])
    })
  })

  describe('when the language file arrives after the page was drawn', () => {
    beforeEach(() => show('de', GERMAN))

    it('are the language\'s texts, with the places filled', () => {
      expect(one('.words').textContent).toBe('Offizielle Regelklärungen')
      expect(one('.filled').textContent).toBe('British Birds umschalten')
      expect(one('.around').textContent).toBe(' Offizielle Regelklärungen:')
      expect(one('.named').getAttribute('alt')).toBe('braune Fähigkeit')
      expect(one('.named').getAttribute('aria-label')).toBe('Braune Fähigkeit umschalten')
    })

    it('name a button that closes a dialog in the language, and still do when the page is drawn again', () => {
      expect(one('.closes').getAttribute('aria-label')).toBe('Alle Karten')

      fixture.componentRef.changeDetectorRef.markForCheck()
      fixture.detectChanges()

      expect(one('.closes').getAttribute('aria-label')).toBe('Alle Karten')
    })

    it('leave a translated text unmarked', () => {
      for (const selector of ['.words', '.filled', '.named', '.sentence', '.picture', '.name'])
        expect(mark(selector)).withContext(selector).toEqual(NONE)
    })

    it('draw a sentence\'s parts in the order the translation has them', () => {
      expect(one('.sentence').textContent).toBe('Von TawnyFrogmouth erstellte Daten werden verwendet')
      expect(one('.sentence a').textContent).toBe('Daten')
      expect(one('.sentence a').getAttribute('href')).toBe('#data')
      expect(one('.picture').textContent).toBe('im Schnitt 4.5 ')
      expect(one('.picture').lastElementChild.tagName).toBe('IMG')
    })

    it('put the tooltip in the language, with no class', () => {
      const tooltip = fixture.debugElement.query(by => by.nativeElement === one('.tip')).injector.get(MatTooltip)
      expect(tooltip.message).toBe('Alle Filter zurücksetzen (außer Erweiterungen)')
      expect(tooltip.tooltipClass).toBe('')
    })

    it('name a symbol in the language, and mark the one it has no name for', () => {
      const [forest, wetland] = Array.from(page.querySelectorAll('.symbols img'))
      expect([forest.getAttribute('alt'), forest.getAttribute('aria-label')]).toEqual(['Wald', 'Symbol: Wald'])
      expect([forest.getAttribute('lang'), forest.getAttribute('dir')]).toEqual(NONE)
      // The name is English and the words around it are not: the name is what is read out, so no mark.
      expect([wetland.getAttribute('alt'), wetland.getAttribute('aria-label')]).toEqual(['wetland', 'Symbol: wetland'])
      expect([wetland.getAttribute('lang'), wetland.getAttribute('dir')]).toEqual(NONE)
    })

    it('mark what the site has in English only', () => {
      expect(mark('.rule')).toEqual(ENGLISH)
    })
  })

  describe('in a language that has none of them', () => {
    beforeEach(() => show('tr', {}))

    it('are English, and say so', () => {
      expect(one('.words').textContent).toBe('Official rulings')
      for (const selector of ['.words', '.filled', '.named', '.half', '.sentence', '.picture', '.unknown', '.rule', '.symbols img'])
        expect(mark(selector)).withContext(selector).toEqual(ENGLISH)
    })

    it('hold an English tooltip left to right by its class', () => {
      const tooltip = fixture.debugElement.query(by => by.nativeElement === one('.tip')).injector.get(MatTooltip)
      expect(tooltip.message).toBe('Reset all filters (except expansions)')
      expect(tooltip.tooltipClass).toBe(ENGLISH_TIP)
    })

    it('leave a text the cards have in the language unmarked', () => {
      expect(mark('.name')).toEqual(NONE)
    })

    it('take the mark off again in English', async () => {
      await show('en', {})

      for (const selector of ['.words', '.named', '.sentence', '.rule', '.symbols img'])
        expect(mark(selector)).withContext(selector).toEqual(NONE)
    })
  })

  it('mark an element only when everything it says is English', async () => {
    // Its `alt` is translated and its label is not: the mark would speak for both.
    await show('de', GERMAN)

    expect(one('.half').getAttribute('alt')).toBe('braune Fähigkeit')
    expect(one('.half').getAttribute('aria-label')).toBe('Close')
    expect(mark('.half')).toEqual(NONE)
  })

  it('leave a place that names nothing as it is written', () => {
    expect(one('.unknown').textContent).toBe('{nobody} by Owen Earl')
  })

  // A line with `role="status"` is told to a screen reader when it changes, and a text node put in
  // place of another is a change, also when both hold the same words. So are an attribute set
  // again to what it was and a mark put on a second time.
  describe('handed the same words again', () => {
    const changes = (selector: string) => {
      const seen = new MutationObserver(() => {})
      seen.observe(one(selector), { childList: true, characterData: true, attributes: true, subtree: true })
      return seen
    }
    const hand = async (count: number) => {
      fixture.componentInstance.outcome.set(closest(count))
      await fixture.whenStable()
    }

    for (const [site, language] of [['on the English site', 'en'], ['in a language that has none of them', 'de']])
      it(`leave the text, the names and the mark untouched ${site}`, async () => {
        await show(language, {})
        const [line, picture] = [changes('.status'), changes('.counted')]

        await hand(4)

        expect(one('.status').textContent).toBe('The 4 closest rulings, best match first.')
        expect(line.takeRecords()).toEqual([])
        expect(picture.takeRecords()).toEqual([])
      })

    it('write other words when they are handed over', async () => {
      const [line, picture] = [changes('.status'), changes('.counted')]

      await hand(5)

      expect(one('.status').textContent).toBe('The 5 closest rulings, best match first.')
      expect(one('.counted').getAttribute('alt')).toBe('The 5 closest rulings, best match first.')
      expect(line.takeRecords().length).toBeGreaterThan(0)
      expect(picture.takeRecords().map(record => record.attributeName).sort()).toEqual(['alt', 'aria-label'])
    })
  })
})

describe('the lookup', () => {
  let lookup: TranslatePipe
  let store: MockStore

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideMockStore({ initialState: { app: { language: 'en', translatedContent: {} } } }), TranslatePipe],
    })
    store = TestBed.inject(MockStore)
    lookup = TestBed.inject(TranslatePipe)
  })

  it('answers in English, and calls nothing English, on the English site', () => {
    expect(lookup.transform('Close')).toBe('Close')
    expect(lookup.inEnglish('Close')).toBe(false)
    expect(lookup.language()).toBe('en')
  })

  it('answers with the language\'s text, and in English where it has none or an empty one', () => {
    store.setState({ app: { language: 'de', translatedContent: { Close: { Translated: 'Schließen' }, Reset: { Translated: '' } } } })

    expect(lookup.transform('Close')).toBe('Schließen')
    expect(lookup.inEnglish('Close')).toBe(false)
    expect(lookup.transform('Reset')).toBe('Reset')
    expect(lookup.inEnglish('Reset')).toBe(true)
    expect(lookup.transform('Accept')).toBe('Accept')
    expect(lookup.inEnglish('Accept')).toBe(true)
    expect(lookup.language()).toBe('de')
  })

  it('fills the places of a text, in the translation\'s order, and leaves the others as written', () => {
    store.setState({ app: { language: 'de', translatedContent: { '{font} by {name},': { Translated: '{font} von {name},' } } } })

    expect(lookup.transform('{font} by {name},', { font: 'Jost*', name: 'Owen Earl' })).toBe('Jost* von Owen Earl,')
    expect(lookup.transform('{pack} promo pack', { pack: 'British Birds' })).toBe('British Birds promo pack')
    expect(lookup.transform('{pack} promo pack', {})).toBe('{pack} promo pack')
    expect(lookup.transform('{pack} promo pack')).toBe('{pack} promo pack')
  })

  it('hands out another table once the language has changed, and the same one until then', () => {
    const before = lookup.texts()
    expect(lookup.texts()).toBe(before)

    store.setState({ app: { language: 'de', translatedContent: {} } })

    expect(lookup.texts()).not.toBe(before)
  })
})
