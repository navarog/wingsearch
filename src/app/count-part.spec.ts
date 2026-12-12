import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { of } from 'rxjs'
import { BirdSideComponent } from './bird-side/bird-side.component'
import { BirdSide, PART_SHEET_LOADER } from './bird-side/bird-side.service'
import { mapsOf, siteOf } from './count-part'
import { CountService } from './count.service'
import { TranslatePipe } from './translate.pipe'

// What the count without cookies is told of a press in the part about the bird. The part's markup is
// a file's, so its frame tells the count itself, from the one click listener it has. The page can put
// a line of its own after the part, inside the frame's element: the way to the form that corrects the
// part. That link is no control of the part and says its own name by its own element, so a press on
// it tells nothing from here: left to the frame's listener it was a link that leaves the site, a source.
const PART = '<main class="bird sx" id="the-bird" data-top="bird">'
  + '<p class="kicker" data-label>The bird</p>'
  + '<nav class="sx-jump" aria-label="On this page"><a href="#lead" data-label>A bird nobody has seen</a>'
  + '<a href="#range" data-label>Range</a></nav>'
  + '<section class="part sx-part sx-lead first" id="lead" data-top="lead"><h2 data-label>A bird nobody has seen</h2>'
  + '<p class="sx-line"><span class="st" data-fact="one">It is made up.</span><span class="tie"> <button type="button" class="i" '
  + 'popovertarget="p-made-up-one" aria-label="Where this is from: It is made up."><span aria-hidden="true" data-label>i</span>'
  + '</button></span></p></section>'
  + '<section class="part sx-part sx-range" id="range" data-top="range"><h2 data-label>Range</h2><p>Nowhere.</p></section>'
  + '<nav class="sx-links" aria-label="This bird on other sites"><a href="https://ebird.org/species/made-up">eBird</a></nav>'
  + '<section class="part sx-part sx-sources" id="sources" data-top="sources"><h2 data-label>Sources</h2>'
  + '<p class="src"><a href="https://archive.org/details/made-up" data-label>The scan</a></p></section></main>'
const BOXES = '<div popover id="p-made-up-one" class="pop" aria-label="Where this is from: It is made up.">'
  + '<button type="button" class="shut" popovertarget="p-made-up-one" popovertargetaction="hide" data-label>Close</button>'
  + '<p class="kicker" data-label>The book’s words</p><blockquote data-passage="one">made up</blockquote></div>'
const MADE_UP: BirdSide = {
  bird: 'Avis ficta', slug: 'made-up', sheets: [],
  labels: ['The bird', 'On this page', 'Range', 'Sources', 'i', 'The scan', 'Close', 'The book’s words'], part: PART, boxes: BOXES,
}
/** A word no list of the site holds. */
const WORD = 'zzyzxq'
const STATE = { app: { bonusCards: [], birdCards: [], expansion: {}, translatedContent: {}, language: 'en' } }

// A page that hands the part a line of its own, as a card's page hands it the way to the form.
@Component({
  standalone: false,
  template: `<app-bird-side [side]="side" [card]="2" [after]="line"></app-bird-side>
    <ng-template #line>
      <p class="line">Something wrong? <a href="https://example.invalid/form" target="_blank">A form</a></p>
    </ng-template>`,
})
class PageWithALine {
  side: BirdSide | null = MADE_UP
}

describe('a press in the part about the bird, to the count without cookies', () => {
  let fixture: ComponentFixture<PageWithALine>
  let el: HTMLElement
  let used: jasmine.Spy

  beforeEach(() => {
    used = jasmine.createSpy('used')
    spyOn(console, 'error')
    TestBed.configureTestingModule({
      declarations: [PageWithALine, BirdSideComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideMockStore({ initialState: STATE }), TranslatePipe,
        { provide: PART_SHEET_LOADER, useValue: () => of(true) },
        { provide: CountService, useValue: { used } },
      ],
    })
    fixture = TestBed.createComponent(PageWithALine)
    el = fixture.nativeElement
    document.body.appendChild(el)
    fixture.detectChanges()
    // No press may take the spec's page anywhere or open a tab: the frame has heard it by then.
    el.addEventListener('click', event => event.preventDefault())
  })

  afterEach(() => {
    fixture.destroy()
    el.remove()
  })

  const press = (selector: string) => {
    const on = el.querySelector<HTMLElement>(selector)
    expect(on).withContext(selector).not.toBeNull()
    on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))
  }

  it('is drawn with the part and, after it and inside its element, the page\'s line', () => {
    expect(console.error).not.toHaveBeenCalled()
    expect(Array.from(el.querySelector('app-bird-side').children).map(part => part.localName)).toEqual(['main', 'div', 'p'])
    expect(el.querySelector('app-bird-side > p.line a').getAttribute('href')).toBe('https://example.invalid/form')
  })

  it('tells which kind of control of the part it was, with the section it leads to or stands in', () => {
    press('.sx-jump a:nth-child(2)')
    press('button.i span')
    press('.sx-links a')
    press('.src a')
    // A box's "Close" and a text are nothing.
    press('.shut')
    press('.st')

    // A link that leaves the site says which of the three sites it leads to, by the word the
    // part writes on it, or that it is a source of the part: never its address.
    expect(used.calls.allArgs()).toEqual([
      ['bird-part-jump', 'range'], ['bird-part-box', 'lead'], ['link-species', 'ebird'], ['link-source', 'bird-part'],
    ])
  })

  it('tells nothing of a press on the line the page puts after the part: not on its link, and not beside it', () => {
    press('p.line a')
    press('p.line')

    expect(used).not.toHaveBeenCalled()
    // The part's own links are still told, with the line there.
    press('.src a')
    expect(used.calls.allArgs()).toEqual([['link-source', 'bird-part']])
  })
})

// Which site a link of the part's row leads to, and which maps a bird's page has: both read from
// the part as the bird's file has it, and neither from an address.
describe('what the count is told of the part about the bird beyond a press', () => {
  const link = (text: string, href = `https://${WORD}.invalid/${WORD}`) => {
    const a = document.createElement('a')
    a.href = href
    a.textContent = text
    return a
  }

  it('knows the three sites of the part\'s row by the word each link carries, and no site by any other word', () => {
    expect(siteOf(link('eBird'))).toBe('ebird')
    expect(siteOf(link('All About Birds'))).toBe('all-about-birds')
    expect(siteOf(link('Wikipedia'))).toBe('wikipedia')
    expect(siteOf(link('Wikipedia (English)'))).toBe('wikipedia')
    for (const other of ['', WORD, 'Bird', 'About', 'The scan', 'xeno-canto', 'https://ebird.org/species/osprey'])
      expect(siteOf(link(other))).withContext(other).toBeUndefined()
    expect(siteOf(null)).toBeUndefined()
    expect(siteOf(undefined)).toBeUndefined()
  })

  it('goes by the word and never by the address: a link to eBird that says something else is no site, and the other way round', () => {
    expect(siteOf(link(WORD, 'https://ebird.org/species/osprey'))).toBeUndefined()
    expect(siteOf(link('eBird', `https://${WORD}.invalid/wikipedia`))).toBe('ebird')
  })

  it('reads a word the page shows in another language from the part\'s own words, as the bird\'s file wrote it', () => {
    const shown = link('Alles über Vögel')
    expect(siteOf(shown)).toBeUndefined()
    expect(siteOf(shown, [[link('eBird'), 'eBird'], [shown, 'All About Birds']])).toBe('all-about-birds')
  })

  it('says which maps a bird\'s page has from the two answers the page draws the part with', () => {
    const withMap = {
      part: '<main><section class="part sx-part sx-range" id="range"><div class="sx-map"><svg></svg></div></section></main>',
    }
    const without = { part: '<main><section class="part sx-part sx-range" id="range"><p>Nowhere.</p></section></main>' }

    expect(mapsOf(withMap, { piece: '<div class="seen"></div>' })).toBe('both')
    expect(mapsOf(withMap, null)).toBe('range')
    expect(mapsOf(without, { piece: '' })).toBe('sightings')
    expect(mapsOf(null, { piece: '' })).toBe('sightings')
    expect(mapsOf(without, null)).toBe('none')
    expect(mapsOf(null, null)).toBe('none')
    expect(mapsOf(undefined, undefined)).toBe('none')
  })
})
