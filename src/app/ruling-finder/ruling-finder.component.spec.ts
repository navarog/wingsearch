import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog'
import { provideLocationMocks } from '@angular/common/testing'
import { Router, RouterModule, provideRouter } from '@angular/router'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { EVERY_LINE, REST_DELAY, RulingFinderComponent, RulingFinderData, lineFor } from './ruling-finder.component'
import { ApplinkDirective } from '../applink.directive'
import { IconizePipe } from '../iconize.pipe'
import { RulingSourcePipe } from '../ruling-source.pipe'
import { SafePipe } from '../safe.pipe'
import { BirdCard } from '../store/app.interfaces'
import { initialState } from '../store/app.reducer'
import { cardName, rulingFinder } from '../store/ruling-finder'
import Fixture from '../store/ruling-finder.fixture.json'
import { TranslatePipe } from '../translate.pipe'
import { ViewAddressService } from '../view-address.service'
import { WORDS } from '../words.directive'

// The rules question page, rendered for real except for its Material parts: what it shows for a
// question, and that everything it shows is a ruling's own text, cards and source.
describe('RulingFinderComponent', () => {
  let fixture: ComponentFixture<RulingFinderComponent>
  // The address is ViewAddressService's to write (view-address.service.spec.ts): this page hands it the question.
  let address: jasmine.SpyObj<ViewAddressService>
  const data: RulingFinderData = { question: '' }
  const ref = jasmine.createSpyObj('DialogRef', ['close'])
  const finder = rulingFinder(initialState.birdCards, initialState.bonusCards)
  // The pipe asks the lookup for the symbols' names, so it is made where the lookup is provided.
  let iconize: IconizePipe

  // In the dialog the pane limits the height and the results scroll; `height` stands in for the pane.
  const open = (question: string, height = ''): HTMLElement => {
    data.question = question
    fixture = TestBed.createComponent(RulingFinderComponent)
    fixture.nativeElement.style.height = height
    fixture.detectChanges()
    return fixture.nativeElement
  }
  const status = (el: HTMLElement) => el.querySelector('.finder-status')
  const rulings = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>('.finder-results > .ruling'))
  // The page of a card the question names: its line, and the rulings under it.
  const cardPages = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>('.card-page'))
  const pageRulings = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>('.page-rulings > .ruling'))
  const words = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()

  beforeEach(() => {
    delete data.place
    address = jasmine.createSpyObj('ViewAddressService', ['ask'])
    TestBed.configureTestingModule({
      declarations: [RulingFinderComponent, IconizePipe, RulingSourcePipe, SafePipe, ApplinkDirective, ...WORDS],
      imports: [RouterModule],
      providers: [
        provideRouter([]),
        provideLocationMocks(),
        provideMockStore({ initialState: { app: initialState } }),
        { provide: DialogRef, useValue: ref },
        { provide: DIALOG_DATA, useValue: data },
        { provide: ViewAddressService, useValue: address },
        // The lookup the page's words go through.
        TranslatePipe,
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    iconize = TestBed.runInInjectionContext(() => new IconizePipe())
  })

  it('says its own words in the language of the site, and of the rulings that they are English', () => {
    const el = open('Can the Bronzed Cowbird hold any eggs?')
    const mark = (selector: string) => [el.querySelector(selector).getAttribute('lang'), el.querySelector(selector).getAttribute('dir')]
    // On the English site nothing says its language.
    expect(el.querySelectorAll('[lang]').length).toBe(0)
    const count = fixture.componentInstance.verdict().hits.length
    expect(count).toBeGreaterThan(1)

    const german = {
      'The {count} closest rulings, best match first.': { Translated: 'Die {count} nächsten Regelklärungen, die beste zuerst.' },
    }
    TestBed.inject(MockStore).setState({ app: { ...initialState, language: 'de', translatedContent: german } })
    fixture.detectChanges()

    // A sentence the language has, with its number in it, and unmarked.
    expect(words(el.querySelector('.finder-status strong'))).toBe(`Die ${count} nächsten Regelklärungen, die beste zuerst.`)
    expect(mark('.finder-status strong')).toEqual([null, null])
    // What it has not, and a ruling, which no language has: English, and said to be.
    expect(words(el.querySelector('h2'))).toBe('Rules questions')
    expect(mark('h2')).toEqual(['en', 'ltr'])
    expect(mark('.finder-results .ruling-text')).toEqual(['en', 'ltr'])
  })

  it('shows what the page is for, and no result, until there is a question', () => {
    const el = open('')

    expect(words(el.querySelector('.finder-intro'))).toContain('looks through the 468 rulings')
    expect(words(el.querySelector('.finder-intro'))).toContain('does not write an answer of its own')
    // What it shows is the site's summary of each ruling, and the page says so before the first result.
    expect(words(el.querySelector('.finder-intro')))
      .toContain('shows the closest ones, each in this site\'s summary, with its cards and its source')
    expect(el.querySelectorAll('.examples button').length).toBe(3)
    expect(words(status(el))).toBe('')
    expect(el.querySelector('.finder-results')).toBeNull()
  })

  it('warms the index as it opens, before anybody has typed', () => {
    const warm = spyOn(finder, 'warm')
    open('')
    expect(warm).toHaveBeenCalledTimes(1)
  })

  // The examples are the first questions anybody asks here, so each has to be settled by the first
  // ruling it shows. One of them used to be settled by its second, under a ruling that read like
  // the opposite ("You may use a pink power during another player's turn after your last turn").
  it('offers examples that the first ruling shown settles', () => {
    const settledBy = [
      'Bronzed Cowbird has an egg limit of 0 and cannot hold eggs.',
      'A bird with a [star] nest counts as any and all nest types at all times',
      'Players may look through the discard pile at any time.',
    ]
    fixture = TestBed.createComponent(RulingFinderComponent)
    const examples = fixture.componentInstance.examples

    expect(examples.length).toBe(settledBy.length)
    examples.forEach((example, index) => {
      const first = finder.search(example).hits[0]
      expect(first.close).withContext(example).toBeTrue()
      expect(first.entry.text.replace(/<[^>]*>/g, '')).withContext(example).toContain(settledBy[index])
    })
  })

  it('shows the closest rulings for a question, and says they are rulings and not an answer', () => {
    const el = open('Can the Bronzed Cowbird hold any eggs?')
    const page = finder.search('Can the Bronzed Cowbird hold any eggs?')

    expect(status(el).classList).toContain('close')
    expect(words(status(el))).toContain(`The ${page.hits.length} closest rulings, best match first.`)
    expect(words(status(el))).toContain('not an answer to your question')
    expect(words(status(el))).toContain('can be older than a newer reply from the publisher')
    expect(el.querySelector('.finder-results').getAttribute('aria-label')).toBe('Closest rulings')
    expect(el.querySelector('.finder-results').classList).not.toContain('nearest')
    expect(rulings(el).length).toBe(page.hits.length)
    expect(el.querySelector('.finder-intro')).toBeNull()
  })

  it('shows a ruling with its text, a link to its card, and its source as the card\'s dialog links it', () => {
    const el = open('Can the Bronzed Cowbird hold any eggs?')
    const entry = finder.search('Can the Bronzed Cowbird hold any eggs?').hits[0].entry
    const first = rulings(el)[0]

    expect(entry.id).toBe('20190718')
    expect(words(first.querySelector('.ruling-text'))).toBe('Bronzed Cowbird has an egg limit of 0 and cannot hold eggs.')
    const card = first.querySelector('h3 a.card-link')
    expect(words(card)).toBe('Bronzed Cowbird')
    expect(card.getAttribute('href')).toBe(`/card/${entry.cards[0].id}`)
    const source = first.querySelector('a.source')
    expect(source.getAttribute('href')).toBe(entry.source)
    expect(source.getAttribute('target')).toBe('_blank')
    expect(source.getAttribute('rel')).toBe('noopener noreferrer')
    expect(source.getAttribute('aria-label')).toBe('Ruling source: Stonemaier Games')
    expect(source.querySelector('mat-icon').getAttribute('svgIcon')).toBe('externalLink')
  })

  // The page generates, summarises and rewords nothing: what is on it is the ruling's stored markup,
  // put through the same pipe the card dialogs put it through. (The stored text is itself the
  // site's summary of an answer, which the note beside each ruling says.)
  it('shows every ruling exactly as it is stored', () => {
    const shown = document.createElement('div')
    Fixture.answered.slice(0, 25).forEach(item => {
      const el = open(item.question)
      const hits = finder.search(item.question).hits
      expect(rulings(el).length).withContext(item.question).toBe(hits.length)
      rulings(el).forEach((ruling, index) => {
        shown.innerHTML = iconize.transform(hits[index].entry.text)
        expect(ruling.querySelector('.ruling-text').innerHTML).withContext(item.question).toBe(shown.innerHTML)
      })
    })
  })

  it('heads a general ruling with its heading, and lists the cards it applies to behind a limit', () => {
    const el = open('Can I use a pink power on my own turn?')
    const entry = finder.search('Can I use a pink power on my own turn?').hits[0].entry
    const first = rulings(el)[0]
    const links = () => first.querySelectorAll('.ruling-cards a.card-link')

    expect(entry.general).toBeTrue()
    expect(entry.cards.length).toBeGreaterThan(8)
    expect(words(first.querySelector('h3'))).toBe('Once between turns')
    expect(first.querySelector('h3 a')).toBeNull()
    expect(words(first.querySelector('.ruling-cards .label'))).toBe('Applies to:')
    expect(links().length).toBe(8)
    expect(links()[0].getAttribute('href')).toBe(`/card/${entry.cards[0].id}`)

    const more = first.querySelector<HTMLButtonElement>('.ruling-cards .more')
    expect(words(more)).toBe(`+${entry.cards.length - 8} more cards`)
    more.click()
    fixture.detectChanges()
    expect(links().length).toBe(entry.cards.length)
    expect(words(first.querySelector('.ruling-cards .more'))).toBe('Show fewer cards')
  })

  it('gives a source that is not a link as a note, as the card\'s dialog does', () => {
    const entry = finder.entries.find(candidate => !candidate.general && !candidate.source.startsWith('http'))
    const text = entry.text.replace(/<[^>]*>/g, ' ').replace(/\[[^\]]*\]/g, ' ')
    const el = open(text)
    const shown = rulings(el).find(ruling => words(ruling.querySelector('.ruling-text')) === words(Object.assign(
      document.createElement('div'), { innerHTML: iconize.transform(entry.text) })))

    expect(shown).withContext(text).toBeDefined()
    expect(shown.querySelector('a.source')).toBeNull()
    expect(shown.querySelector('span.source').getAttribute('aria-label')).toBe(`Ruling source: ${entry.source}`)
    expect(shown.querySelector('span.source').getAttribute('tabindex')).toBe('0')
  })

  // A ruling's text is the site's summary of an answer, and the note beside it says so
  // (ruling-note.component.spec.ts has what it says, and of which ruling). Here: that no ruling
  // is shown without it, among the results and on the page of a named card alike, that each note
  // is handed the ruling it stands beside, and that its link is counted as the source's is.
  it('puts the note in the heading of every ruling it shows, after the source', () => {
    const questions = [...Fixture.answered, ...Fixture.unanswered, ...Fixture.limits].map(item => item.question)
    let shown = 0
    let onPages = 0
    for (const question of [...questions, 'Mallard', 'Acadian Flycatcher']) {
      const el = open(question)
      const page = finder.search(question)
      const entries = [...page.hits.map(hit => hit.entry), ...page.cardPages.flatMap(named => named.rulings)]
      const drawn = [...rulings(el), ...pageRulings(el)]

      expect(drawn.length).withContext(question).toBe(entries.length)
      expect(el.querySelectorAll('.ruling').length).withContext(question).toBe(entries.length)
      drawn.forEach((ruling, index) => {
        const row = Array.from(ruling.querySelectorAll('.ruling-header > *'))
        const note = row[2] as unknown as HTMLElement & { ruling: unknown, counted: unknown }

        expect(row.map(part => part.tagName === 'H3' ? 'H3' : part.className)).withContext(question)
          .toEqual(['H3', 'source', 'in-row'])
        expect(note.tagName).withContext(question).toBe('APP-RULING-NOTE')
        expect(ruling.querySelectorAll('app-ruling-note').length).withContext(question).toBe(1)
        expect(note.ruling).withContext(question).toBe(entries[index])
        expect(note.counted).withContext(question).toBe(true)
      })
      shown += rulings(el).length
      onPages += pageRulings(el).length
      fixture.destroy()
    }
    expect(shown).toBeGreaterThan(200)
    expect(onPages).toBeGreaterThan(2)
  })

  // The two kinds of result must not look alike: a question no ruling settles gets the plain
  // statement, a different bar, a differently named list, and three rulings at most.
  it('says so plainly when no ruling is close, and offers the rest only as the nearest by wording', () => {
    Fixture.unanswered.forEach(item => {
      const el = open(item.question)

      expect(status(el).classList).withContext(item.question).toContain('none')
      expect(status(el).classList).withContext(item.question).not.toContain('close')
      expect(words(status(el))).withContext(item.question).toContain('No ruling on this site is close to this question.')
      expect(words(status(el))).withContext(item.question).not.toContain('closest rulings')
      expect(rulings(el).length).withContext(item.question).toBeLessThanOrEqual(3)
      if (rulings(el).length) {
        expect(words(status(el))).withContext(item.question).toContain('only the nearest by wording')
        expect(el.querySelector('.finder-results').classList).toContain('nearest')
        expect(el.querySelector('.finder-results').getAttribute('aria-label')).toBe('Nearest rulings by wording')
      }
    })
  })

  it('shows no ruling at all when none shares more than a common word with the question', () => {
    const el = open('Which sleeves fit the bird cards?')

    expect(status(el).classList).toContain('none')
    expect(words(status(el))).toBe('No ruling on this site is close to this question. Try the words printed on the card, or name the card.')
    expect(el.querySelector('.finder-results')).toBeNull()
    expect(el.querySelector('.finder-intro')).toBeNull()
  })

  // The region is told to a screen reader whenever it changes: it is there from the start, and
  // holds the outcome only, not the sentences after it.
  it('announces the outcome, and only the outcome, through one status region that is always there', fakeAsync(() => {
    const el = open('')
    const region = el.querySelector('[role="status"]')
    expect(words(region)).toBe('')

    fixture.componentInstance.onInput('Can the Bronzed Cowbird hold any eggs?')
    tick(REST_DELAY)
    fixture.detectChanges()
    expect(el.querySelector('[role="status"]')).toBe(region)
    expect(words(region)).toMatch(/^The \d+ closest rulings, best match first\.$/)

    fixture.componentInstance.onInput('Which sleeves fit the bird cards?')
    tick(REST_DELAY)
    fixture.detectChanges()
    expect(words(region)).toBe('No ruling on this site is close to this question.')
    expect(el.querySelectorAll('[role="status"]').length).toBe(1)
  }))

  // A half-typed word is a word no ruling holds. Judged at every letter, this question went from
  // "the closest rulings" to "no ruling is close" and back eight times on its way, each time with
  // the other bar and each time told to a screen reader.
  describe('while a question is being typed', () => {
    const typed = ['C', 'Can the Bronzed', 'Can the Bronzed C', 'Can the Bronzed Cowbird', 'Can the Bronzed Cowbird h',
      'Can the Bronzed Cowbird hold ', 'Can the Bronzed Cowbird hold any egg', 'Can the Bronzed Cowbird hold any eggs?']

    it('would have a different thing to say at nearly every word', () => {
      const said = typed.map(question => { const page = finder.search(question); return `${page.close} ${page.hits.length}` })
      expect(said.filter((outcome, index) => index && outcome !== said[index - 1]).length).toBeGreaterThanOrEqual(6)
    })

    it('lets the rulings follow the letters, and says what the question found only once the typing rests', fakeAsync(() => {
      const el = open('')
      const region = el.querySelector('[role="status"]')
      const shown: number[] = []

      typed.forEach(question => {
        fixture.componentInstance.onInput(question)
        tick(REST_DELAY - 1)
        fixture.detectChanges()
        shown.push(rulings(el).length)
        expect(rulings(el).length).withContext(question).toBe(finder.search(question).hits.length)
        // Nothing said, no bar of either colour, and no ruling drawn as "only the nearest".
        expect(words(region)).withContext(question).toBe('')
        expect(status(el).classList).withContext(question).toContain('waiting')
        expect(status(el).classList).withContext(question).not.toContain('close')
        expect(status(el).classList).withContext(question).not.toContain('none')
        expect(el.querySelector('.finder-results.nearest')).withContext(question).toBeNull()
      })
      expect(new Set(shown).size).toBeGreaterThan(2)

      tick(1)
      fixture.detectChanges()
      expect(words(region)).toBe(`The ${shown[shown.length - 1]} closest rulings, best match first.`)
      expect(status(el).classList).not.toContain('waiting')
      expect(status(el).classList).toContain('close')
    }))

    it('keeps the line it last said, out of sight, until the typing rests again', fakeAsync(() => {
      const el = open('Can the Bronzed Cowbird')
      const said = words(status(el))
      expect(said).toContain('closest rulings')
      expect(status(el).classList).not.toContain('waiting')

      // The next letter makes a question no ruling is close to; only the rest says so.
      fixture.componentInstance.onInput('Can the Bronzed Cowbird h')
      fixture.detectChanges()
      expect(finder.search('Can the Bronzed Cowbird h').close).toBeFalse()
      expect(status(el).classList).toContain('waiting')
      expect(getComputedStyle(status(el)).opacity).toBe('0')
      expect(words(status(el))).toBe(said)

      tick(REST_DELAY)
      fixture.detectChanges()
      expect(status(el).classList).not.toContain('waiting')
      expect(status(el).classList).toContain('none')
      expect(words(status(el))).toContain('No ruling on this site is close to this question.')
      expect(el.querySelector('.finder-results').classList).toContain('nearest')
    }))

    it('says it at once when the box is left, an example is chosen or the address brings a question', () => {
      const el = open('')
      const component = fixture.componentInstance
      const said = () => {
        fixture.detectChanges()
        return status(el).classList.contains('waiting') ? null : words(el.querySelector('[role="status"]'))
      }

      component.onInput('Can the Bronzed Cowbird hold any eggs?')
      expect(said()).toBeNull()
      el.querySelector('input').dispatchEvent(new Event('blur'))
      expect(said()).toMatch(/closest rulings/)

      component.onInput('Which sleeves fit the bird cards?')
      expect(said()).toBeNull()
      el.querySelector('.finder-body').dispatchEvent(new Event('pointerdown'))
      expect(said()).toBe('No ruling on this site is close to this question.')

      component.ask(component.examples[0], document.createElement('input'))
      expect(said()).toMatch(/closest rulings/)

      component.showQuestion('Which sleeves fit the bird cards?')
      expect(said()).toBe('No ruling on this site is close to this question.')
      component.ngOnDestroy()
    })
  })

  // What the line says changes when the typing rests, and a press on a result is such a rest. A
  // line that took the room of its words moved every ruling under it at that moment, from under
  // the press: by its whole height at a question's first rest, by a line of text when it said a
  // longer or a shorter sentence than before. Its place has one height now, whatever it says.
  describe('the place of the line above the results', () => {
    const place = (el: HTMLElement) => el.querySelector<HTMLElement>('.finder-line')
    const room = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>('.finder-room'))
    const height = (el: HTMLElement) => place(el).getBoundingClientRect().height
    const top = (el: Element) => el.getBoundingClientRect().top
    // Narrow enough that the page's lines differ in how many lines of text they take.
    const openNarrow = (question: string) => {
      const el = open(question)
      el.style.width = '300px'
      return el
    }
    // A question for each kind of line: close rulings, only the nearest, nothing at all, a card's page.
    const questions = ['Can the Bronzed Cowbird hold any eggs?', 'eggs', 'How many players can play with the Asia expansion in Flock mode?',
      'Which sleeves fit the bird cards?', 'Mallard']

    it('lays every line the page can say in the place, as the page would say it', () => {
      const lines = EVERY_LINE.map(line => `${line.outcome} ${line.caveat}`)
      expect(new Set(lines).size).toBe(lines.length)

      // Whatever a question finds, at any word of it, the line for it is one of them.
      const asked = [...Fixture.answered, ...Fixture.unanswered, ...Fixture.limits].map(item => item.question).concat(questions)
      const said = new Set<string>()
      asked.forEach(question => question.split(' ').forEach((_, index, all) => {
        const page = finder.search(all.slice(0, index + 1).join(' '))
        const line = lineFor(page.close, page.hits.length, page.namedCards.length > 0)
        said.add(`${line.outcome} ${line.caveat}`)
      }))
      expect(said.size).toBeGreaterThan(8)
      said.forEach(line => expect(lines).withContext(line).toContain(line))

      // And the place holds each of them in the words and the letters of the line itself.
      questions.forEach(question => {
        const el = open(question)
        expect(room(el).map(words)).withContext(question).toEqual(lines)
        expect(room(el).map(words)).withContext(question).toContain(words(status(el)))
        const strong = getComputedStyle(status(el).querySelector('strong')).fontWeight
        room(el).forEach((line, index) => {
          expect(words(line.querySelector('strong'))).toBe(EVERY_LINE[index].outcome)
          expect(getComputedStyle(line.querySelector('strong')).fontWeight).toBe(strong)
          for (const property of ['fontFamily', 'fontSize', 'lineHeight', 'paddingTop', 'paddingBottom', 'paddingLeft',
            'paddingRight', 'borderLeftWidth'] as const)
            expect(getComputedStyle(line)[property]).withContext(property).toBe(getComputedStyle(status(el))[property])
        })
      })
    })

    it('is as tall for one line as for another: as tall as the tallest of them', () => {
      const heights = questions.map(question => {
        const el = openNarrow(question)
        const natural = room(el).map(line => line.getBoundingClientRect().height)
        // The lines themselves are not of one height at this width, or this would show nothing.
        expect(new Set(natural).size).withContext(question).toBeGreaterThan(1)
        expect(height(el)).withContext(question).toBe(Math.max(...natural))
        // The line fills its place, bar and ground, and its words are not cut.
        expect(status(el).getBoundingClientRect().height).withContext(question).toBe(height(el))
        expect(status(el).scrollHeight).withContext(question).toBeLessThanOrEqual(status(el).clientHeight)
        return height(el)
      })
      expect(new Set(heights).size).toBe(1)
      expect(heights[0]).toBeGreaterThan(0)
    })

    it('is there from the first letter, so that the first thing the page says moves nothing', fakeAsync(() => {
      const el = openNarrow('')
      fixture.componentInstance.onInput('Can the Bronzed Cowbird hold any eggs?')
      fixture.detectChanges()
      expect(words(status(el))).toBe('')
      const before = { height: height(el), first: top(rulings(el)[0]) }
      expect(before.height).toBeGreaterThan(0)

      tick(REST_DELAY)
      fixture.detectChanges()
      expect(words(status(el))).toContain('closest rulings')
      expect({ height: height(el), first: top(rulings(el)[0]) }).toEqual(before)

      // Nor does the next thing it says, of a question that it says a shorter line of.
      fixture.componentInstance.onInput('How many players can play with the Asia expansion in Flock mode?')
      fixture.detectChanges()
      const typed = top(rulings(el)[0])
      tick(REST_DELAY)
      fixture.detectChanges()
      expect(words(status(el))).toContain('only the nearest by wording')
      expect(top(rulings(el)[0])).toBe(typed)
      expect(height(el)).toBe(before.height)
    }))

    // The other way round it was the examples that moved: the line kept the room of what it had
    // said until the empty box rested, and a press on an example is a rest too.
    it('takes no room without a question, and gives its room up as soon as the box is emptied', fakeAsync(() => {
      const el = openNarrow('')
      const examples = () => top(el.querySelector('.examples'))
      const opened = examples()
      expect(height(el)).toBe(0)

      fixture.componentInstance.onInput('Can the Bronzed Cowbird hold any eggs?')
      tick(REST_DELAY)
      fixture.detectChanges()
      expect(height(el)).toBeGreaterThan(0)

      fixture.componentInstance.onInput('')
      fixture.detectChanges()
      expect(height(el)).toBe(0)
      expect(examples()).toBe(opened)
      // What the line said is still in the page until the empty box has rested, out of sight, as before.
      expect(words(status(el))).toContain('closest rulings')
      expect(status(el).classList).toContain('waiting')
      expect(getComputedStyle(place(el)).overflow).toBe('hidden')

      tick(REST_DELAY)
      fixture.detectChanges()
      expect(words(status(el))).toBe('')
      expect(height(el)).toBe(0)
      expect(examples()).toBe(opened)
    }))

    it('keeps the lines that give it its height out of sight and from a screen reader', () => {
      const el = open('Can the Bronzed Cowbird hold any eggs?')

      expect(room(el).length).toBe(EVERY_LINE.length)
      room(el).forEach(line => {
        expect(getComputedStyle(line).visibility).toBe('hidden')
        expect(line.getAttribute('aria-hidden')).toBe('true')
        expect(line.querySelector('[role]')).toBeNull()
      })
      expect(el.querySelectorAll('[role="status"]').length).toBe(1)
      expect(getComputedStyle(status(el)).visibility).toBe('visible')
    })
  })

  // Half the cards have no ruling written about them, only general ones, and a general ruling does
  // not hold the names of the cards it reaches. Naming such a card used to show none of its page,
  // under a line that told the reader to name the card.
  describe('for a card the question names', () => {
    const card = (name: string) => initialState.birdCards.find(bird => bird['Common name'] === name)
    const onPage = (bird: BirdCard) => [...bird.rulings, ...bird.additionalRulings].map(ruling =>
      Object.assign(document.createElement('div'), { innerHTML: iconize.transform(ruling.text) }).innerHTML)
    const texts = (shown: HTMLElement[]) => shown.map(ruling => ruling.querySelector('.ruling-text').innerHTML)

    it('shows what its page holds, under a line of its own, when the words found none of it', () => {
      const mallard = card('Mallard')
      const el = open('Mallard')

      expect(mallard.rulings.length).toBe(0)
      expect(mallard.additionalRulings.length).toBe(1)
      expect(rulings(el).length).toBe(0)
      expect(words(status(el))).toBe('No ruling on this site is close to this question. Try the words printed on the card.')
      expect(cardPages(el).map(words)).toEqual(['Your question names Mallard. Its page has one ruling:'])
      expect(cardPages(el)[0].querySelector('a.card-link').getAttribute('href')).toBe(`/card/${mallard.id}`)
      expect(el.querySelector('.page-rulings').getAttribute('aria-label')).toBe('Rulings on the page of Mallard')
      expect(texts(pageRulings(el))).toEqual(onPage(mallard))
      // A ruling there is shown as any other: its heading, its source, the cards it applies to.
      expect(words(pageRulings(el)[0].querySelector('h3'))).toBe('Drawing cards')
      expect(pageRulings(el)[0].querySelector('a.source').getAttribute('aria-label')).toMatch(/^Ruling source: /)
      expect(pageRulings(el)[0].querySelectorAll('.ruling-cards a.card-link').length).toBe(8)
      expect(el.querySelector('.page-rulings').classList).not.toContain('nearest')
    })

    it('shows it after the rulings the words did find, which stay what they were', () => {
      const flycatcher = card('Acadian Flycatcher')
      const el = open('Acadian Flycatcher')
      const page = finder.search('Acadian Flycatcher')

      expect(page.hits.length).toBe(1)
      expect(page.hits[0].entry.cards.map(cardName)).not.toContain('Acadian Flycatcher')
      expect(rulings(el).length).toBe(1)
      expect(words(status(el))).toContain('This one is only the nearest by wording')
      expect(cardPages(el).map(words)).toEqual(['Your question names Acadian Flycatcher. Its page has 2 rulings:'])
      expect(texts(pageRulings(el))).toEqual(onPage(flycatcher))
      // In the page's order: the results by wording, the line, the card's page.
      const order = Array.from(el.querySelectorAll('.finder-status, .finder-results, .card-page, .page-rulings'))
      expect(order.map(part => part.className.split(' ')[0])).toEqual(['finder-status', 'finder-results', 'card-page', 'page-rulings'])
    })

    it('says so when its page has no rulings', () => {
      const bare = initialState.birdCards.find(bird => !bird.rulings.length && !bird.additionalRulings.length)
      const el = open(`How does the ${bare['Common name']} work?`)

      expect(cardPages(el).map(words)).toEqual([`Your question names ${bare['Common name']}. Its page has no rulings.`])
      expect(el.querySelector('.page-rulings')).toBeNull()
      expect(words(status(el))).not.toContain('name the card')
    })

    it('shows no page when a ruling of that card is among the results already', () => {
      const el = open('Can the Bronzed Cowbird hold any eggs?')

      expect(rulings(el).length).toBeGreaterThan(0)
      expect(cardPages(el)).toEqual([])
      expect(pageRulings(el)).toEqual([])
    })

    it('still tells a question that names no card to name it', () => {
      const el = open('Which sleeves fit the bird cards?')
      expect(words(status(el))).toContain('Try the words printed on the card, or name the card.')
      expect(cardPages(el)).toEqual([])
    })
  })

  it('searches at every letter, and writes the question into the address once the typing rests', fakeAsync(() => {
    const el = open('')
    const component = fixture.componentInstance

    component.onInput('Can the Bronzed Cow')
    component.onInput('Can the Bronzed Cowbird hold any eggs? ')
    fixture.detectChanges()
    expect(rulings(el).length).toBeGreaterThan(0)
    expect(address.ask).not.toHaveBeenCalled()

    tick(REST_DELAY)
    expect(address.ask).toHaveBeenCalledOnceWith('Can the Bronzed Cowbird hold any eggs?')
  }))

  // A link followed straight after the last letter must leave the whole question in the address
  // behind it: that entry is where Back, and closing the card, return to.
  it('brings the address up to date at once when the box is left', fakeAsync(() => {
    const el = open('')

    fixture.componentInstance.onInput('Can the Bronzed Cowbird hold any eggs?')
    el.querySelector('input').dispatchEvent(new Event('blur'))
    expect(address.ask).toHaveBeenCalledOnceWith('Can the Bronzed Cowbird hold any eggs?')

    tick(REST_DELAY)
    el.querySelector('input').dispatchEvent(new Event('blur'))
    expect(address.ask).toHaveBeenCalledTimes(1)
  }))

  it('and when the results are touched, where a phone may leave the cursor in the box', fakeAsync(() => {
    const el = open('')

    fixture.componentInstance.onInput('pink power')
    fixture.detectChanges()
    el.querySelector('.finder-results a.card-link').dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(address.ask).toHaveBeenCalledOnceWith('pink power')

    tick(REST_DELAY)
    expect(address.ask).toHaveBeenCalledTimes(1)
  }))

  it('takes the question out of the address when the box is emptied', fakeAsync(() => {
    open('Can the Bronzed Cowbird hold any eggs?')

    fixture.componentInstance.onInput('')
    tick(REST_DELAY)
    expect(address.ask).toHaveBeenCalledOnceWith('')
  }))

  it('takes a question from the address, but not the echo of the one it wrote there', fakeAsync(() => {
    const el = open('')
    const component = fixture.componentInstance

    // Typing "pink", the address catches up, and the typing has gone on meanwhile.
    component.onInput('pink')
    tick(REST_DELAY)
    component.onInput('pink power')
    component.showQuestion('pink')
    expect(component.question()).toBe('pink power')

    // Back to an entry with another question.
    component.showQuestion('Can the Bronzed Cowbird hold any eggs?')
    fixture.detectChanges()
    expect(component.question()).toBe('Can the Bronzed Cowbird hold any eggs?')
    expect(words(rulings(el)[0].querySelector('h3'))).toBe('Bronzed Cowbird')
    tick(REST_DELAY)
    expect(address.ask).toHaveBeenCalledOnceWith('pink')
  }))

  // The router knows the page and nothing of the question, and a tag can follow what the router is
  // asked to write. So the page never navigates for a question: not one letter goes through the router.
  it('never asks the router to go anywhere for a question', fakeAsync(() => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate')
    const navigateByUrl = spyOn(TestBed.inject(Router), 'navigateByUrl')
    const el = open('')

    fixture.componentInstance.onInput('pink power')
    tick(REST_DELAY)
    fixture.componentInstance.ask('Can I look through the discard pile?', el.querySelector('input'))
    fixture.componentInstance.onInput('')
    el.querySelector('input').dispatchEvent(new Event('blur'))

    expect(address.ask.calls.allArgs()).toEqual([['pink power'], ['Can I look through the discard pile?'], ['']])
    expect(navigate).not.toHaveBeenCalled()
    expect(navigateByUrl).not.toHaveBeenCalled()
  }))

  it('asks an example when it is chosen, and puts it into the address at once', () => {
    const el = open('')
    const input = document.createElement('input')

    fixture.componentInstance.ask('Can I look through the discard pile?', input)
    fixture.detectChanges()
    expect(fixture.componentInstance.examples).toContain('Can I look through the discard pile?')
    expect(words(rulings(el)[0].querySelector('h3'))).toBe('Discard pile')
    expect(words(el.querySelector('[role="status"]'))).toMatch(/closest rulings/)
    expect(address.ask).toHaveBeenCalledOnceWith('Can I look through the discard pile?')
  })

  describe('on the way to a card and back', () => {
    const question = 'Can I use a pink power on my own turn?'
    const links = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>('a.card-link'))

    it('says where the reader is: how far down, on which card link, and which card lists are open', () => {
      const el = open(question, '360px')
      const entry = finder.search(question).hits[0].entry

      expect(fixture.componentInstance.place()).toEqual({ question, top: 0, link: -1, expanded: [] })

      el.querySelector<HTMLButtonElement>('.ruling-cards .more').click()
      fixture.detectChanges()
      links(el)[11].focus()
      el.querySelector('.finder-body').scrollTop = 150
      expect(fixture.componentInstance.place()).toEqual({ question, top: 150, link: 11, expanded: [entry.key] })
    })

    it('opens where the reader was: the same lists open, as far down, with the focus on the link that was followed', () => {
      const entry = finder.search(question).hits[0].entry
      data.place = { question, top: 150, link: 11, expanded: [entry.key] }
      const el = open(question, '360px')

      expect(links(el).length).toBeGreaterThan(entry.cards.length)
      expect(el.querySelector('.finder-body').scrollTop).toBe(150)
      expect(document.activeElement).toBe(links(el)[11])
      expect(links(el)[11].getAttribute('href')).toBe(`/card/${entry.cards[11].id}`)
    })

    it('opens at the top, and takes the focus from nobody, without a place', () => {
      const before = document.activeElement
      const el = open(question, '360px')

      expect(el.querySelector('.finder-body').scrollTop).toBe(0)
      expect(document.activeElement).toBe(before)
    })
  })

  it('closes through the dialog, so that leaving is one thing whoever asks for it', () => {
    open('')
    fixture.componentInstance.close()
    expect(ref.close).toHaveBeenCalled()
  })
})
