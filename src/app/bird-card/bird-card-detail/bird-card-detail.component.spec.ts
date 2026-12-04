import { TestBed, ComponentFixture } from '@angular/core/testing'
import { ChangeDetectorRef, NO_ERRORS_SCHEMA } from '@angular/core'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { BirdCardDetailComponent } from './bird-card-detail.component'
import { IconizePipe } from '../../iconize.pipe'
import { RulingSourcePipe } from '../../ruling-source.pipe'
import { SafePipe } from '../../safe.pipe'
import { TranslatePipe } from '../../translate.pipe'
import { birdCards } from '../../store/card-data'
import { BirdCard } from '../../store/app.interfaces'

const birds = birdCards as unknown as BirdCard[]
const byName = (name: string) => birds.find(card => card['Common name'] === name)

// Only the Fan Art section is under test, so the bird card itself, the carousel and the Material parts
// are left unrendered; the pipes are real, because the section is built out of them.
describe('BirdCardDetailComponent', () => {
  let fixture: ComponentFixture<BirdCardDetailComponent>
  let store: MockStore
  // What MAT_DIALOG_DATA hands the component; `open` fills it in before creating one.
  const data: { card: BirdCard } = { card: null }

  const open = (card: BirdCard): HTMLElement => {
    data.card = card
    fixture = TestBed.createComponent(BirdCardDetailComponent)
    fixture.detectChanges()
    return fixture.nativeElement
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [BirdCardDetailComponent, IconizePipe, RulingSourcePipe, SafePipe, TranslatePipe],
      providers: [
        provideMockStore({ initialState: { app: { bonusCards: [], birdCards: [], expansion: {}, translatedContent: {} } } }),
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
  })

  it('shows the Fan Art card\'s flavour text for a bird that has one', () => {
    const booby = byName('Abbott\'s Booby')
    const el = open(booby)

    expect(el.querySelector('.fan-art h2').textContent.trim()).toBe('Fan Art Pack')
    expect(el.querySelector('.fan-art-flavor').textContent.trim()).toBe(booby['Fan Art flavor text'])
    expect(el.querySelector('.fan-art-flavor').textContent.trim())
      .toBe('Kasey cut this Abbott\'s Booby from construction paper and toilet paper.')
  })

  it('shows nothing about the Fan Art Pack for a bird without a Fan Art card', () => {
    const el = open(byName('American Redstart'))

    expect(byName('American Redstart')['Fan Art Pack?']).toBeFalsy()
    expect(el.querySelector('.fan-art')).toBeNull()
  })

  it('shows both beak directions when the Fan Art card faces another way', () => {
    const el = open(byName('Abbott\'s Booby'))
    const directions = el.querySelectorAll('.fan-art-beak .direction')

    expect(directions.length).toBe(2)
    expect(directions[0].textContent).toContain('Fan Art card')
    expect(directions[0].querySelector('img').getAttribute('alt')).toBe('beak_pointing_right')
    expect(directions[1].textContent).toContain('Regular card')
    expect(directions[1].querySelector('img').getAttribute('alt')).toBe('beak_pointing_left')
    expect(el.querySelector('.fan-art-beak-note').textContent).toContain('regular card')
  })

  it('writes out a beak that faces neither way', () => {
    const el = open(byName('Emu'))
    const fanArt = el.querySelectorAll('.fan-art-beak .direction')[0]

    expect(fanArt.querySelector('img')).toBeNull()
    expect(fanArt.textContent).toContain('Neither')
  })

  it('leaves the beak out when both cards face the same way', () => {
    const grebe = byName('Great Crested Grebe')
    const el = open(grebe)

    expect(el.querySelector('.fan-art-flavor')).not.toBeNull()
    expect(el.querySelector('.fan-art-beak')).toBeNull()
  })

  it('follows the dialog to the next bird when it is reused', () => {
    open(byName('American Redstart'))
    // What DisplayComponent does when an applink in the open dialog leads to another bird. The component
    // is OnPush (Angular 22's default), and in the app it is the click on that link that marks it dirty.
    fixture.componentInstance.data = { card: byName('Abbott\'s Booby') }
    fixture.componentInstance.initBonuses()
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck()
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('.fan-art-flavor')).not.toBeNull()
  })

  it('translates its labels through the Other sheet', () => {
    store.setState({ app: {
      bonusCards: [], birdCards: [], expansion: {},
      translatedContent: { 'Fan Art Pack': { Translated: 'translated heading' } },
    } })
    const el = open(byName('Abbott\'s Booby'))

    expect(el.querySelector('.fan-art h2').textContent.trim()).toBe('translated heading')
  })
})
