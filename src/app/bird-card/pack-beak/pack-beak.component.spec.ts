import { TestBed, ComponentFixture } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { IconizePipe } from '../../iconize.pipe'
import { TranslatePipe } from '../../translate.pipe'
import { initialState } from '../../store/app.reducer'
import { BirdCard } from '../../store/app.interfaces'
import { PackBeakComponent } from './pack-beak.component'

// The line of a bird's page about the beak of its Fan Art Pack card: on the birds whose pack card
// counts another way than the regular card, and on no other. It stood in the "Fan art" part once.

const birds = initialState.birdCards as BirdCard[]
const byName = (name: string) => birds.find(card => card['Common name'] === name)

// Which way a beak's code counts, read here from the codes themselves.
const counts = (code: string | null) => ({ left: ['L', 'LL', 'LR'].includes(code), right: ['R', 'LR'].includes(code) })
const differs = (card: BirdCard) => {
  const [regular, pack] = [counts(card['Beak direction']), counts(card['Fan art beak direction'])]
  return !!card['Fan Art Pack?'] && !!card['Fan art beak direction'] && (regular.left !== pack.left || regular.right !== pack.right)
}

describe('PackBeakComponent', () => {
  let fixture: ComponentFixture<PackBeakComponent>
  let store: MockStore

  const state = (translatedContent: object = {}) => ({ app: { translatedContent, language: 'en' } })

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [PackBeakComponent, IconizePipe, TranslatePipe],
      providers: [provideMockStore({ initialState: state() }), TranslatePipe],
    })
    store = TestBed.inject(MockStore)
  })

  const show = (card: BirdCard): HTMLElement => {
    fixture = TestBed.createComponent(PackBeakComponent)
    fixture.componentRef.setInput('card', card)
    fixture.detectChanges()
    return fixture.nativeElement
  }
  const next = (card: BirdCard): HTMLElement => {
    fixture.componentRef.setInput('card', card)
    fixture.detectChanges()
    return fixture.nativeElement
  }
  const text = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()
  const symbols = (el: Element) => Array.from(el.querySelectorAll('img')).map(symbol => symbol.getAttribute('alt'))

  it('says which way each card faces and which of them the beak filter reads, in the words the page always had for it', () => {
    const el = show(byName('Abbott\'s Booby'))

    expect(Array.from(el.querySelector('.pack-beak').children).map(part => part.className))
      .toEqual(['beak-label', 'beak-directions', 'beak-note'])
    expect(el.querySelector('.beak-label').textContent).toBe('Beak direction')
    const [pack, regular] = Array.from(el.querySelectorAll('.direction'))
    expect(text(pack)).toBe('Fan Art card')
    expect(symbols(pack)).toEqual(['beak_pointing_right'])
    expect(text(regular)).toBe('Regular card')
    expect(symbols(regular)).toEqual(['beak_pointing_left'])
    expect(el.querySelector('.beak-note').textContent).toBe('The beak filter uses the regular card.')
  })

  it('writes out a beak that faces neither way, on either card', () => {
    const emu = show(byName('Emu'))
    expect(emu.querySelectorAll('.direction')[0].querySelector('img')).toBeNull()
    expect(text(emu.querySelectorAll('.direction')[0])).toBe('Fan Art card Neither')
    expect(symbols(emu.querySelectorAll('.direction')[1])).toEqual(['beak_pointing_right'])

    const kakapo = show(byName('Kākāpō'))
    expect(symbols(kakapo.querySelectorAll('.direction')[0])).toEqual(['beak_pointing_left'])
    expect(text(kakapo.querySelectorAll('.direction')[1])).toBe('Regular card Neither')
  })

  it('draws both symbols for a beak that counts both ways', () => {
    const coot = byName('American Coot')
    expect([coot['Beak direction'], coot['Fan art beak direction']].join()).toBe('R,LR')
    const el = show(coot)

    expect(symbols(el.querySelectorAll('.direction')[0])).toEqual(['beak_pointing_left', 'beak_pointing_right'])
    expect(symbols(el.querySelectorAll('.direction')[1])).toEqual(['beak_pointing_right'])
  })

  it('draws nothing for a bird whose two cards count the same way, or that has no card in the pack', () => {
    // `LL` on the regular card and `L` on the pack's: both face left and only left.
    const grebe = byName('Great Crested Grebe')
    expect([grebe['Beak direction'], grebe['Fan art beak direction']].join()).toBe('LL,L')
    const redstart = byName('American Redstart')
    expect(redstart['Fan Art Pack?']).toBeFalsy()

    for (const card of [grebe, redstart, byName('White-Crested Laughingthrush'), byName('Amethyst Woodstar')]) {
      const el = show(card)
      expect(el.querySelector('.pack-beak')).withContext(card['Common name']).toBeNull()
      expect(el.textContent.trim()).withContext(card['Common name']).toBe('')
    }
  })

  it('is on the page of every bird whose pack card counts another way, and of no other card', () => {
    const drawn = birds.filter(card => !!show(card).querySelector('.pack-beak'))

    expect(drawn.map(card => card['Common name'])).toEqual(birds.filter(differs).map(card => card['Common name']))
    expect(drawn.length).toBeGreaterThan(0)
    expect(drawn.every(card => card.CardType === 'Bird')).toBe(true)
    // Each says two directions that are not the same.
    for (const card of drawn) {
      const [pack, regular] = Array.from(show(card).querySelectorAll('.direction')).map(direction => symbols(direction).join())
      expect(pack).withContext(card['Common name']).not.toBe(regular)
    }
  })

  it('follows the page to the next card', () => {
    const el = show(byName('American Redstart'))
    expect(el.querySelector('.pack-beak')).toBeNull()

    next(byName('Abbott\'s Booby'))
    expect(symbols(el.querySelector('.direction'))).toEqual(['beak_pointing_right'])
    next(byName('American Crow'))
    expect(symbols(el.querySelector('.direction'))).toEqual(['beak_pointing_left'])
    next(byName('Great Crested Grebe'))
    expect(el.querySelector('.pack-beak')).toBeNull()
  })

  it('takes its words from the Other sheet, also when it arrives after the line was drawn', () => {
    const el = show(byName('Emu'))
    expect(el.querySelector('.beak-label').textContent).toBe('Beak direction')

    store.setState(state({
      'Beak direction': { Translated: 'Schnabelrichtung' },
      'Fan Art card': { Translated: 'Fan-Art-Karte' },
      'Regular card': { Translated: 'Normale Karte' },
      Neither: { Translated: 'Keine' },
      'The beak filter uses the regular card.': { Translated: 'Der Schnabelfilter nutzt die normale Karte.' },
    }))
    fixture.detectChanges()
    expect(el.querySelector('.beak-label').textContent).toBe('Schnabelrichtung')
    expect(Array.from(el.querySelectorAll('.direction')).map(text)).toEqual(['Fan-Art-Karte Keine', 'Normale Karte'])
    expect(el.querySelector('.beak-note').textContent).toBe('Der Schnabelfilter nutzt die normale Karte.')
  })
})
