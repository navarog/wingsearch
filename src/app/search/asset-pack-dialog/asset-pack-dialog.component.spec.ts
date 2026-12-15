import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog'
import { provideMockStore } from '@ngrx/store/testing'
import { AssetPackDialogComponent, DialogData, PLATE_COVERAGE } from './asset-pack-dialog.component'
import { PlateCreditsDialogComponent } from '../../plates/plate-credits-dialog.component'
import { initialState } from '../../store/app.reducer'
import { AppState, BirdCard } from '../../store/app.interfaces'
import { addLocalPack } from '../../store/local-packs'
import { TranslatePipe } from '../../translate.pipe'
import { WORDS } from '../../words.directive'
import ExtraAssets from '../../../assets/data/extra-assets.json'
import PlatesFile from '../../../assets/data/plates.json'

// The dialog that opens when a pack is chosen in the "Bird display" select that is neither the
// silhouettes nor the display every visitor starts with. The other packs keep their texts; the
// historical plates have theirs, which no visitor is shown while the plates are that display: it is
// drawn here as it would be with another one, so that the default stays one constant.
describe('AssetPackDialogComponent', () => {
  let fixture: ComponentFixture<AssetPackDialogComponent>
  let dialog: jasmine.SpyObj<MatDialog>

  const OFFICIAL = 'Note that this asset pack is not an official art that comes with Wingspan.'
  // The cards with a plate are the first the card data holds. The card without one is the spec's
  // own: a card of the data that has no plate today can get one tomorrow. It is a whole row of the
  // card data under an id and a name that no card has, so the pack does not list it.
  const plated: BirdCard[] = initialState.birdCards.filter(bird => ExtraAssets.plates[bird.id])
  const BARE: BirdCard = { ...initialState.birdCards[0], id: 900001, 'Common name': 'A bird that no pack has' }
  const text = () => (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ').trim()
  const paragraphs = () => Array.from(fixture.nativeElement.querySelectorAll('p') as NodeListOf<HTMLElement>)
    .map(p => p.textContent.replace(/\s+/g, ' ').trim())

  // The name the "Bird display" select has for each pack, which the form hands over with the pack.
  const NAMES: { [pack: string]: string } = { plates: 'Historical plates', robbie: 'Robbie\'s birds', sketches: 'Sketches (local)' }
  const title = () => fixture.nativeElement.querySelector('h2') as HTMLElement

  const open = (assetPack: DialogData['assetPack'], app: Partial<AppState> = {}) => {
    dialog = jasmine.createSpyObj('MatDialog', ['open'])
    TestBed.configureTestingModule({
      declarations: [AssetPackDialogComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: { app: { ...initialState, ...app } } }),
        { provide: MatDialog, useValue: dialog },
        { provide: MAT_DIALOG_DATA, useValue: { assetPack, name: NAMES[assetPack] } },
        // The lookup the dialog's texts go through.
        TranslatePipe,
      ],
      // The dialog's Material parts are not what is under test here.
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(AssetPackDialogComponent)
    fixture.detectChanges()
  }

  describe('for the historical plates', () => {
    it('says what the pictures are, on what each may be shown, and where to find the credit of each', () => {
      open('plates')

      expect(paragraphs()[0]).toBe('These pictures are plates from old bird books and, where a credit says so, '
        + 'newer pictures by their makers, each in the public domain or under a free licence that its credit names. '
        + 'Open a bird to see its picture whole, with its credit under it.')
    })

    it('says how many birds have a plate, counted from the pack and the cards, and what the others show', () => {
      open('plates')
      const plates = Object.keys(ExtraAssets.plates).length
      const birds = initialState.birdCards.length

      // The index the cards read, the credits file and the sentence all give the same number.
      expect(plates).toBe(Object.keys(PlatesFile.plates).length)
      expect(plates).toBeGreaterThan(300)
      expect(plates).toBeLessThan(birds)
      expect(paragraphs()[1]).toBe(`${plates} of the ${birds} birds have a plate. The others keep their silhouette.`)
    })

    it('counts again for other cards: the numbers are not written into the sentence', () => {
      const withPlate = plated.slice(0, 2)
      const without = BARE
      expect(withPlate.map(bird => ExtraAssets.plates[bird.id])).toEqual([true, true])
      expect(ExtraAssets.plates[without.id]).toBeUndefined()
      expect(initialState.birdCards.some(bird => bird.id === without.id)).toBe(false)
      open('plates', { birdCards: [...withPlate, without] })

      expect(paragraphs()[1]).toBe('2 of the 3 birds have a plate. The others keep their silhouette.')
    })

    it('puts the numbers where a translation wants them', () => {
      open('plates', {
        birdCards: [plated[0], BARE],
        translatedContent: { [PLATE_COVERAGE]: { Translated: 'Von {birds} Vögeln haben {plates} eine Tafel.' } },
      })

      expect(paragraphs()[1]).toBe('Von 2 Vögeln haben 1 eine Tafel.')
    })

    it('leads to the full credits list', () => {
      open('plates')
      const credits: HTMLButtonElement = fixture.nativeElement.querySelector('button.credits')

      expect(credits.textContent.trim()).toBe('Plate credits')
      expect(credits.type).toBe('button')
      credits.click()
      expect(dialog.open).toHaveBeenCalledTimes(1)
      expect(dialog.open.calls.mostRecent().args[0]).toBe(PlateCreditsDialogComponent)
    })

    it('ends, like every pack, with the line that this is not the game\'s art', () => {
      open('plates')

      expect(fixture.nativeElement.querySelector('h3').textContent.trim()).toBe(OFFICIAL)
    })
  })

  // The note was headed "You just selected a hidden asset pack!" for every pack. The list of packs
  // is in plain sight in the filter panel now, so the note is headed by the pack that was chosen.
  describe('its heading', () => {
    it('is the name of the chosen pack, and says nothing of a hidden pack', () => {
      for (const pack of ['robbie', 'plates']) {
        open(pack)

        expect(title().textContent.trim()).withContext(pack).toBe(NAMES[pack])
        expect(text().startsWith(NAMES[pack])).withContext(pack).toBe(true)
        expect(text()).withContext(pack).not.toMatch(/hidden|just selected|🥚/)
        TestBed.resetTestingModule()
      }
    })

    it('is the name in the visitor\'s language where the language has one, and says that it is English where not', () => {
      open('plates', { language: 'de', translatedContent: { 'Historical plates': { Translated: 'Historische Bildtafeln' } } })
      expect(title().textContent.trim()).toBe('Historische Bildtafeln')
      expect(title().hasAttribute('lang')).toBe(false)
      TestBed.resetTestingModule()

      open('robbie', { language: 'de', translatedContent: { 'Historical plates': { Translated: 'Historische Bildtafeln' } } })
      expect(title().textContent.trim()).toBe('Robbie\'s birds')
      expect([title().getAttribute('lang'), title().getAttribute('dir')]).toEqual(['en', 'ltr'])
    })
  })

  // The other packs read exactly as they did without the plates: Robbie's, and one that only a
  // local build has, which brings its own note and links (store/local-packs.ts).
  describe('for the other packs', () => {
    it('keeps Robbie\'s text, without a word about plates', () => {
      open('robbie')

      expect(paragraphs()).toEqual(['This fan art is drawn by Robbie with the help from nightpool 👏'])
      expect(fixture.nativeElement.querySelector('h3').textContent.trim()).toBe(OFFICIAL)
      expect(fixture.nativeElement.querySelector('button.credits')).toBeNull()
    })

    it('keeps the text of a pack that only a local build has, without a word about plates', () => {
      const remove = addLocalPack({
        value: 'sketches',
        display: 'Sketches (local)',
        pictures: {},
        note: 'These sketches are in this build only.',
        links: [{ text: 'How they were made', href: 'https://example.org/sketches' }],
      })
      try {
        open('sketches')

        expect(title().textContent.trim()).toBe('Sketches (local)')
        expect(paragraphs()).toEqual(['These sketches are in this build only. How they were made'])
        expect(fixture.nativeElement.querySelector('h3').textContent.trim()).toBe(OFFICIAL)
        expect(fixture.nativeElement.querySelector('button.credits')).toBeNull()
      } finally {
        remove()
      }
    })
  })
})
