import { ChangeDetectorRef, NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { Observable } from 'rxjs'
import { BirdCardComponent } from '../bird-card/bird-card.component'
import { HummingbirdCardComponent } from '../hummingbird-card/hummingbird-card.component'
import { IconizePipe } from '../iconize.pipe'
import { RulingSourcePipe } from '../ruling-source.pipe'
import { SafePipe } from '../safe.pipe'
import { initialState } from '../store/app.reducer'
import { AppState, BirdCard, isBirdCard } from '../store/app.interfaces'
import { DEFAULT_ASSET_PACK, PLATES, SILHOUETTES, hasPlate } from '../store/asset-packs'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { PagePlateComponent } from '../page-plate/page-plate.component'
import { PagePlates, Plate } from '../page-plate/page-plates.service'
import { ABOUT_A_SCENE, ABOUT_THE_PICTURES, PlateCreditsDialogComponent } from './plate-credits-dialog.component'
import {
  ARTIST_DIED, CUT_TO_THE_CARD, EDITED_LINE, EDITED_WORDS, GROUND_TEXT, LICENCE_LINES, NAME_OF_ANOTHER, OFFERED_UNDER, PRINTED_NAME,
  GROUND_TEXT_PAINTING,
  SHOWS_FEMALE,
  NOTE_ANOTHER_BIRD, NOTE_MAKER_UNSURE, NOTE_SCAN_CUTS_FIGURE, NOTE_SEX_FROM_PLUMAGE, PlateNote,
  NOTE_MAKER_LINE_UNREAD, NOTE_MAKER_LINE_UNREAD_BESIDE, NOTE_NAME_TIE_OLDER, NOTE_NAME_TIE_OLDER_ALSO, NOTE_SEX_NOT_TOLD,
  NOTE_MAKER_NOT_LETTERED, NOTE_MAKER_NOT_LETTERED_UNSAID, NOTE_PICTURE_OF_A_PAINTING,
  NOTE_TWO_YEARS_ON_PAGE, NOTE_YEAR_OF_THE_WORK, NOTE_YEAR_OF_THE_WORK_GROUND, NOTE_YEAR_OF_THE_WORK_LETTERED,
  NOTE_MAKER_LETTERED_NOT_NAMED, NOTE_NAME_TIE_OTHER_FILE, NOTE_NAME_TIE_PAGE_NAME, NOTE_NAME_TIE_PAGE_NAME_CATEGORIES,
  NOTE_RACE_NOT_TOLD, NOTE_RACE_NOT_TOLD_OLDER,
  NOTE_NAME_TIE_BOOK_OTHER_FILE, NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED,
  NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER, NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER_SPELLED,
  NOTE_AGE_FROM_PLUMAGE, NOTE_NAME_WORD_UNSURE, NOTE_NAME_TIE_OTHER_BOOK,
  NOTE_NAME_TIE_PIECES,
  NOTE_MAKER_FROM_OTHER_FILE,
  NOTE_NAME_TIE_BOOK_LIST,
  NOTE_MAKER_YEARS_BY_NAME,
  NOTE_DRAWER_NOT_LETTERED, NOTE_DRAWER_NOT_LETTERED_COLOURED,
  NOTE_NAME_TIE_INFERRED, NOTE_NAME_TIE_INFERRED_ALSO,
  NOTE_INITIALS_NOT_READ,
  NOTE_NAME_TIE_OTHER_FILE_CATEGORY,
  NOTE_YEAR_WITH_FILE_TIME,
  NOTE_FILE_DATA_SOFTWARE,
  NOTE_NAME_TIE_CATALOGUE,
  NOTE_YEAR_IN_A_SPAN,
  NOTE_MAKER_BY_SIGNATURE,
  NOTE_DEDICATION_BESIDE_GROUND,
  NOTE_LICENCE_VERSION_DESCRIBED,
  NOTE_MAKER_LINES_IN_DOUBT,
  NOTE_MAKER_BY_PAGE_LINES_UNREAD,
  NOTE_YEAR_PLATE_OR_VOLUME, NOTE_ONE_FIGURE_OF_SEVERAL, NOTE_MAKER_UNSURE_FITS_NONE,
  NOTE_AUTHOR_NOT_CREDITED, NOTE_WHICH_FIGURE, NOTE_WHICH_FIGURE_PAGE, NOTE_MAKER_OR_DIRECTION, NOTE_MAKER_OR_DIRECTION_ASSISTANT,
  NOTE_WHICH_FIGURE_NAMES, FigureByNames,
  NOTE_NAME_TIE_BOOK_UNDER, NOTE_SEX_NOT_TOLD_BOOK, NOTE_OTHER_KIND_LEFT_OUT, NOTE_NAME_TIE_CATEGORY_TITLE,
  NOTE_PART_OF_WORK_NOT_NAMED, NOTE_PART_OF_WORK_NOT_NAMED_GROUND,
  NOTE_AGES_NOT_TOLD, NOTE_VOLUME_MARGINS_CROPPED, NOTE_NAME_TIE_BOOK_LIST_SPELLED,
  NOTE_MAKER_NOT_A_PERSON, NOTE_DATE_OF_THE_ALBUM, NOTE_FILE_DATA_SOFTWARE_FILE,
  NOTE_NAME_TIE_CATALOGUE_PLATE, NOTE_PRINTED_NAME_CUT_OFF,
  NOTE_MAKER_LINE_CUT_OFF,
  NOTE_NAME_TIE_CATALOGUE_PLATE_LETTERED,
  NOTE_NAME_TIE_CATALOGUE_PLATE_VOLUME,
  NOTE_STONE_BY_A_FIRM,
  NOTE_NAME_TIE_FIGURE_NUMBER,
  NOTE_MAKER_BY_TITLE_WORDS,
  NOTE_YEAR_BY_THE_WORKS_CATEGORY,
  NOTE_FILE_DATA_TERMS_OF_USE,
  NOTE_MAKER_INITIAL_UNSURE,
  NOTE_NO_KNOWN_RESTRICTIONS,
  NOTE_ONE_FIGURE_OF_SEVERAL_LEGEND,
  NOTE_SIGNATURE_IN_DOUBT,
  NOTE_NAME_TIE_BOOK_ENGLISH,
  NOTE_COPYRIGHT_LINE_IN_PRINT,
  NOTE_FIRM_LETTERED_ALONE,
  NOTE_SEX_BY_BOOK_ENTRY,
  NOTE_NAME_TIE_BOOK_INDEX,
  NOTE_SIGNATURE_IN_DOUBT_PIECES,
  NOTE_RECORD_RIGHTS_FIELDS,
  NOTE_AUTHOR_NO_MAKER,
  NOTE_ENGLISH_NAME_TIES,
  NOTE_SIGNATURE_IN_DOUBT_DIFFER,
  NOTE_NAME_TIE_CATALOGUE_PLATE_BOOKS,
  NOTE_SIGNATURE_IN_DOUBT_WORD,
  NOTE_YEAR_OF_THE_WORK_NOT_SAID,
  NOTE_NAME_WORD_UNSURE_SECOND,
  NOTE_MAKER_YEARS_BY_SIGNATURE,
  NOTE_RACE_NOT_TOLD_LETTERED,
  NOTE_COLOURIST_NOT_TOLD,
  NOTE_NAME_TIE_ACCOUNT,
  NOTE_SOURCE_SCAN_LICENCE,
  NOTE_SECOND_LINE_NOT_READ,
  NOTE_SECOND_FIGURE_NOT_NAMED,
  NOTE_SEX_SIGN_NOT_QUOTED,
  NOTE_FILE_PUT_BACK,
  NOTE_LETTERING_NOT_QUOTED, NOTE_AUTHOR_NOT_CREDITED_NO_LETTERING,
  NOTE_FIGURE_BY_PAGE_NOTE,
  NOTE_SEX_AND_AGE_NOT_SAID,
  NOTE_NAME_TIE_SPECIES_FILE,
  NOTE_ENGLISH_NAME_LETTERED,
  NOTE_YEAR_BY_LIBRARY_RECORD,
  NOTE_NAME_THEN_WIDER, NOTE_NAME_THEN_WIDER_DRAWN,
  NOTE_COLOURISTS_NOT_NAMED,
  NOTE_NAME_TIE_BOOK, NOTE_NAME_TIE_CATEGORY, NOTE_NAME_TIE_LIST, NOTE_NAME_TIE_LIST_SPELLED, NOTE_NAME_TIE_PAGE, NOTE_NAME_TIE_UNLETTERED,
  PlateCredit, PlateCredits, RIGHTS_NONE, RIGHTS_NOTICE,
  SCAN_VIA, SCENE_CHANGED, SCENE_TEXT, creditLine, editedLine, groundDetail, groundFacts, groundFill, groundInEnglish,
  groundKey, groundLine,
  licenceInEnglish, licenceKey, licenceName, licenceWords,
  scanWords, sceneWords, shownGroundFacts,
} from './plates.service'
import PlatesFile from '../../assets/data/plates.json'
import BoxesFile from '../../assets/data/plate-boxes.json'

const MANIFEST = 'assets/data/plates.json'
// Where the bird is in each plate's picture, which a card's page asks for with the credits to frame
// the bird (src/app/page-plate/plate-frame.spec.ts is about the frame).
const BOXES = 'assets/data/plate-boxes.json'
const credits = PlatesFile.plates as unknown as PlateCredits
const card = (name: string): BirdCard => initialState.birdCards.find(c => c['Common name'] === name)
// A bird without a plate is the spec's own: a bird of the data that has none today can get one
// tomorrow. It is a whole row of the card data under an id and a name that no card has, so the
// pack has no picture of it.
const BARE: BirdCard = { ...initialState.birdCards.find(isBirdCard), id: 900001, 'Common name': 'A bird that no pack has' }
const state = (assetPack: string, extra: Partial<AppState> = {}) => ({ app: { ...initialState, assetPack, ...extra } })
// What a plate stands on (answered on 14 December 2026): a ground, or, where its record claims none, the licence
// its scan or picture is under. The plates of a file of credits that stand on nothing, by their birds: no ground,
// and no licence with its name, its version and the address of its text.
const birdOf = (id: string): string => initialState.birdCards.find(found => String(found.id) === id)['Common name']
const standsOnNothing = (file: PlateCredits): string[] => Object.keys(file)
  .filter(id => !file[id].ground && !(file[id].licence?.name && file[id].licence?.version && file[id].licence?.url))
  .map(birdOf)
// And what a credit that is drawn, under a plate or in a row of the list of credits, says its plate stands on,
// held to the plate's record: the ground's own line where the record claims a ground, and where it claims none
// the licence's line, with the licence's name as the link to its text, and no line of a ground.
const standingFaults = (drawn: Element, credit: PlateCredit): string[] => {
  const said = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()
  const grounds = Array.from(drawn.querySelectorAll('.ground')).map(said).filter(line => line.startsWith('Public domain: '))
  const link = drawn.querySelector<HTMLAnchorElement>('.licence a:not(.offered)')
  if (!credit.ground && !credit.licence) return ['its record has neither a ground nor a licence']
  const faults: string[] = []
  if (credit.ground) {
    if (!grounds.length) faults.push('it states no ground')
    else if (grounds.length > 1 || grounds[0] !== groundLine(credit, words => words)) {
      faults.push('it states another ground than its record\'s')
    }
  } else {
    if (grounds.length) faults.push('it states a ground that its record does not claim')
    if (!link) faults.push('it names no licence')
    else if (said(link) !== licenceName(credit.licence) || link.getAttribute('href') !== credit.licence.url) {
      faults.push('it does not name the licence of its record with the link to its text')
    }
  }
  return faults
}
// The line of a plate whose scan is under a licence that asks for credit, as both places print it.
const LICENSED_LINE = 'Adapted (cut to the card) from a scan by Biodiversity Heritage Library under CC BY 2.0.'
// The key of that line in the translators' sheet: a scan, without a title.
const LICENCE_LINE = LICENCE_LINES.scan.plain
// Plates that do not exist. A museum's photograph under a ShareAlike licence, and no ground: this site's picture of
// it is offered under that licence too.
const BY_SA_4 = { name: 'CC BY-SA', version: '4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' }
const BY_SA_3_TEXT = 'https://creativecommons.org/licenses/by-sa/3.0/'
// That picture's line as both places print it, cut and edited.
const OWN_LINE = 'Adapted (cut to the card) from "Bittern in the Reeds", a picture by Pat Sample, under CC BY-SA 3.0. '
  + '© 2011 Pat Sample. This adapted picture is offered under CC BY-SA 4.0.'
const EDITED_OWN_LINE = OWN_LINE.replace('(cut to the card)', '(cut to the card, background removed, edges softened)')
const SHARED_ALIKE: PlateCredit = {
  artist: 'Ann Example', work: 'A Made-Up History of Shore Birds', year: '1862', source: 'Example Museum', scan: 'Example Museum',
  page: 'https://museum.example/objects/123/plate-12',
  licence: { ...BY_SA_4, author: 'Pat Sample, Example Museum', offered: BY_SA_4 },
}
// A person's own picture of our own time under an older ShareAlike version, with a title and a copyright notice:
// this site's picture of it is offered under the newest version, which the credit names.
const OWN_PICTURE: PlateCredit = {
  artist: 'Pat Sample', year: '2011', source: 'Example Bird Art', page: 'https://birdart.example/pictures/bittern-in-the-reeds',
  licence: {
    name: 'CC BY-SA', version: '3.0', url: BY_SA_3_TEXT, author: 'Pat Sample', of: 'picture',
    title: 'Bittern in the Reeds', notice: '© 2011 Pat Sample', offered: BY_SA_4,
  },
}
// The same picture, edited after the cut.
const EDITED_PICTURE: PlateCredit = { ...OWN_PICTURE, edited: ['background removed', 'edges softened'] }
// The same picture where the cut left a painted scene out, and that one edited after the cut as well: what
// this site changed is everything in the brackets, in the order it was done.
const SCENE_PICTURE: PlateCredit = { ...OWN_PICTURE, scene: 'removed' }
const SCENE_OWN_LINE = OWN_LINE.replace('(cut to the card)', '(cut to the card, painted scene removed)')
const SCENE_AND_EDIT: PlateCredit = { ...SCENE_PICTURE, edited: ['edges softened'] }
const SCENE_AND_EDIT_LINE = OWN_LINE.replace('(cut to the card)', '(cut to the card, painted scene removed, edges softened)')
// A picture whose maker gave up their rights in it.
// A made-up plate on the ground that rests on two years that were read: its painter died in 1941 and its book
// is of 1912. And a made-up old plate whose page speaks as the holder of the file: the ground and the licence
// together, with the library the scan comes from, the account and the licence the page states.
const DIED_BY_1955: PlateCredit = {
  artist: 'Cora Example', work: 'A Made-Up Book of the Birds of the Straits', year: '1912', source: 'Internet Archive',
  scan: 'Example Town Library', page: 'https://archive.org/details/madeupbirdsofthestraits/page/n77/mode/1up',
  ground: 'died-by-1955', last: 'Cora Example', died: 1941,
}
const DIED_BY_1955_LINE = 'Public domain: Cora Example died in 1941, more than 70 years ago, '
  + 'and the plate was published in 1912, before 1929'
const SPEAKS_AS_HOLDER: PlateCredit = {
  artist: 'Ann Example', work: 'A Made-Up History of Shore Birds', year: '1862', source: 'Example Picture Commons',
  scan: 'Example National Library', page: 'https://pictures.example/file/shore-birds-plate-12',
  ground: 'artist', last: 'Ann Example', died: 1890,
  licence: { name: 'CC BY-SA', version: '3.0', url: BY_SA_3_TEXT, author: 'Platekeeper', offered: BY_SA_4 },
}
const SPEAKS_AS_HOLDER_LINE = 'Adapted (cut to the card) from a scan by Platekeeper under CC BY-SA 3.0. '
  + 'This adapted picture is offered under CC BY-SA 4.0.'
const WAIVED: PlateCredit = {
  artist: 'Pat Sample', year: '2022', source: 'Example Bird Art', page: 'https://birdart.example/pictures/bittern-in-winter', ground: 'cc0',
}

describe('historical plates', () => {
  let http: HttpTestingController
  let store: MockStore<{ app: AppState }>
  let dialog: jasmine.SpyObj<MatDialog>

  const configure = (assetPack: string, declarations: unknown[] = [], data?: { card: BirdCard }) => {
    dialog = jasmine.createSpyObj('MatDialog', ['open'])
    TestBed.configureTestingModule({
      declarations: [...declarations, ...WORDS, IconizePipe, RulingSourcePipe, SafePipe, TranslatePipe],
      providers: [
        provideMockStore({ initialState: state(assetPack) }),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatDialog, useValue: dialog },
        { provide: MAT_DIALOG_DATA, useValue: data },
        // The cards inject the pipe as a service, for the power titles.
        TranslatePipe,
      ],
      // Material, the icon registry, the fitted text and the carousel are not what is under test here.
      schemas: [NO_ERRORS_SCHEMA],
    })
    http = TestBed.inject(HttpTestingController)
    store = TestBed.inject(MockStore)
  }

  // Not every spec here configures a test bed: the ones about plain functions ask the server for
  // nothing, and in Jasmine's random order they may run before any spec that does.
  afterEach(() => {
    http?.verify()
    http = undefined
  })

  describe('creditLine() and groundDetail()', () => {
    const plate: PlateCredit = {
      artist: 'John Gould', work: 'The Birds of Europe', year: '1837', source: 'Wikimedia Commons', page: 'https://example.org',
      ground: 'artist', last: 'Edward Lear', died: 1888,
    }

    it('joins artist, work and year, and leaves out a work that is not known', () => {
      expect(creditLine(plate)).toBe('John Gould · The Birds of Europe · 1837')
      expect(creditLine({ ...plate, work: undefined })).toBe('John Gould · 1837')
    })

    it('names the artist who died last after the ground that rests on it, and nothing after the others', () => {
      expect(groundDetail(plate)).toBe(' (Edward Lear, 1888)')
      expect(groundDetail({ ...plate, ground: 'before-1870', last: undefined, died: undefined })).toBe('')
    })

    // The ground that rests on two years names them in its own line, which has three places for them.
    it('fills the line of the ground that rests on two years with who died last, that year and the year of publication', () => {
      const late: PlateCredit = { ...plate, ground: 'died-by-1955', last: 'Archibald Thorburn', died: 1935, year: '1895' }
      expect(groundFill(late)).toEqual({ artist: 'Archibald Thorburn', died: 1935, year: '1895' })
      expect(groundFill({ ...late, year: '1890–1899' }).year).toBe('1890–1899')
      expect(groundDetail(late)).toBe('')
      expect(groundFill(plate)).toBeUndefined()
      expect(GROUND_TEXT['died-by-1955'].match(/\{\w+\}/g)).toEqual(['{artist}', '{died}', '{year}'])
      for (const [ground, words] of Object.entries(GROUND_TEXT))
        if (ground !== 'died-by-1955') expect(words).withContext(ground).not.toContain('{')
    })

    // The ground of a drawing or a painting that was made by 1849 (answered on 16 December 2026): its line says
    // which of the two the sheet is, that its date is when it was made, as its page gives it, and why that makes
    // it free to show. It says nothing of a print, of a publication, of a person or of a year of anybody's death,
    // and it has no place: the year stands in the credit's first line.
    it('says of a sheet that was made by 1849 that it is a drawing, or a painting, dated by when it was made', () => {
      const english = (words: string) => words
      const drawn: PlateCredit = { ...plate, ground: 'made-by-1849', made: 'drawing', last: undefined, died: undefined, year: '1791–1792' }
      const line = 'Public domain: a drawing, dated by when it was made, as its page gives it; made by 1849, '
        + 'so whoever made it cannot have died after 1955, which is more than 70 years ago'
      expect(GROUND_TEXT['made-by-1849']).toBe(line)
      expect(GROUND_TEXT_PAINTING).toBe(line.replace('a drawing', 'a painting'))
      expect(groundKey(drawn)).toBe(GROUND_TEXT['made-by-1849'])
      expect(groundLine(drawn, english)).toBe(line)
      expect(groundLine({ ...drawn, made: 'painting' }, english)).toBe(line.replace('a drawing', 'a painting'))
      expect(groundKey({ ...drawn, made: 'painting' })).toBe(GROUND_TEXT_PAINTING)
      // Only that ground has a second line: a painting on another ground is told by its ground's own.
      expect(groundKey({ ...plate, made: 'painting' })).toBe(GROUND_TEXT.artist)
      expect(groundDetail(drawn)).toBe('')
      expect(groundFill(drawn)).toBeUndefined()
      expect(groundFacts(drawn, english)).toEqual([])
      for (const words of [GROUND_TEXT['made-by-1849'], GROUND_TEXT_PAINTING]) {
        expect(words).toMatch(/^Public domain: /)
        expect(words).not.toContain('{')
        expect(words).not.toMatch(/print|publish|died in|Commons|Wikimedia|Archive/i)
      }
      // In another language: the translation of the sheet's own line, and English that says so where there is none.
      const german = (words: string) => words === GROUND_TEXT_PAINTING ? 'Gemeinfrei: ein Gemälde' : words
      expect(groundLine({ ...drawn, made: 'painting' }, german)).toBe('Gemeinfrei: ein Gemälde')
      expect(groundLine(drawn, german)).toBe(line)
      expect(groundInEnglish({ ...drawn, made: 'painting' }, german, words => words !== GROUND_TEXT_PAINTING)).toBeFalse()
      expect(groundInEnglish(drawn, german, words => words !== GROUND_TEXT_PAINTING)).toBeTrue()
    })

    // The whole line, as the page's plate and the list of credits show it. The line with places is filled like
    // its neighbours: with a translation that has lost a place the credit would leave out a name or a year that
    // the ground rests on, so such a translation is not used, and the line is then English and says so.
    it('says a ground\'s line in the reader\'s language, and does not use a translation of the line of two years that lost a place', () => {
      const english = (words: string) => words
      const late: PlateCredit = { ...plate, ground: 'died-by-1955', last: 'Archibald Thorburn', died: 1935, year: '1895' }
      const line = 'Public domain: Archibald Thorburn died in 1935, more than 70 years ago, '
        + 'and the plate was published in 1895, before 1929'
      const translatedTo = (translated: string) => (words: string) => words === GROUND_TEXT['died-by-1955'] ? translated : words
      const whole = 'Gemeinfrei: Die Tafel erschien {year}, vor 1929, und {artist} starb {died}'

      expect(groundLine(late, english)).toBe(line)
      expect(groundLine(late, translatedTo(whole))).toBe('Gemeinfrei: Die Tafel erschien 1895, vor 1929, und Archibald Thorburn starb 1935')
      expect(groundInEnglish(late, translatedTo(whole), () => false)).toBeFalse()
      for (const broken of [
        'Gemeinfrei: {artist} starb {died}',
        'Gemeinfrei: Die Tafel erschien {year}, und {artist} ist gestorben',
        'Gemeinfrei: Die Tafel erschien {year}, gestorben {died}',
        'Gemeinfrei: {artist} und {artist} starben {died}, die Tafel erschien {year}',
        'Gemeinfrei: {artist} starb {died}, die Tafel erschien {jahr}',
        '',
      ]) {
        expect(groundLine(late, translatedTo(broken))).withContext(broken).toBe(line)
        expect(groundInEnglish(late, translatedTo(broken), () => false)).withContext(broken).toBeTrue()
      }
      // A name is not a pattern.
      expect(groundLine({ ...late, last: '$& Example' }, english)).toContain('Public domain: $& Example died in 1935')

      // A line without places is the translation, and the ground that rests on an artist's death is followed by who and when.
      const german = (words: string) => words === GROUND_TEXT.artist ? 'Gemeinfrei: Der Künstler starb vor mehr als 100 Jahren' : words
      expect(groundLine(plate, english)).toBe('Public domain: the artist died more than 100 years ago (Edward Lear, 1888)')
      expect(groundLine(plate, german)).toBe('Gemeinfrei: Der Künstler starb vor mehr als 100 Jahren (Edward Lear, 1888)')
      expect(groundInEnglish(plate, german, () => false)).toBeFalse()
      // The lookup says where a language has no row for a line.
      expect(groundInEnglish(plate, english, () => true)).toBeTrue()
      expect(groundInEnglish(late, english, () => true)).toBeTrue()
      // A plate that rests on its licence alone has no such line.
      expect(groundLine({ ...plate, ground: undefined }, english)).toBe('')
      expect(groundInEnglish({ ...plate, ground: undefined }, english, () => true)).toBeFalse()
    })

    // A plate stands on a ground or, where its record claims none, on a licence (answered on 14 December 2026).
    // Every ground the manifest uses has its words, each beginning as a ground's line begins, and a credit that
    // claims no ground names a licence, with its version and the address of its text.
    it('has words for every ground the manifest uses, and a licence in every credit that claims no ground', () => {
      const used = new Set(Object.values(credits).filter(credit => credit.ground).map(credit => credit.ground))
      expect(used.size).toBeGreaterThan(0)
      expect([...used].filter(ground => !GROUND_TEXT[ground])).toEqual([])
      expect(Object.values(GROUND_TEXT).filter(words => !words.startsWith('Public domain: '))).toEqual([])
      expect(standsOnNothing(credits)).toEqual([])
      // The look on made-up credits: one on a ground, one on a licence alone, and two that stand on nothing.
      const robin = card('American Robin')
      expect(standsOnNothing({ [robin.id]: DIED_BY_1955 })).toEqual([])
      expect(standsOnNothing({ [robin.id]: SHARED_ALIKE })).toEqual([])
      expect(standsOnNothing({ [robin.id]: { ...SHARED_ALIKE, licence: undefined } })).toEqual(['American Robin'])
      const noAddress: PlateCredit = { ...SHARED_ALIKE, licence: { ...SHARED_ALIKE.licence, url: '' } }
      expect(standsOnNothing({ [robin.id]: noAddress })).toEqual(['American Robin'])
    })

    // The line that names who made the scan is a sentence around a link, so it is handed out in the
    // two pieces that stand before and after the link.
    it('puts the institution and the source where a language wants them, around the source\'s name', () => {
      const scanned = { ...plate, scan: 'Biodiversity Heritage Library' }

      expect(scanWords(scanned, SCAN_VIA)).toEqual(['Biodiversity Heritage Library, via ', ''])
      expect(scanWords(scanned, '{institution}（{source}経由）')).toEqual(['Biodiversity Heritage Library（', '経由）'])
      expect(scanWords(scanned, 'Aus {source}, gescannt von {institution}'))
        .toEqual(['Aus ', ', gescannt von Biodiversity Heritage Library'])
    })

    it('does not use a translation of that line that has lost one of the two names', () => {
      const scanned = { ...plate, scan: 'Biodiversity Heritage Library' }

      const lost = ['{institution}, über', 'über {source}', '{institution}, über {quelle}', '{source} {source} {institution}', '']
      for (const broken of lost)
        expect(scanWords(scanned, broken)).withContext(broken).toEqual(['Biodiversity Heritage Library, via ', ''])
    })

    // The line of a licence is a sentence around links too: the licence's name, which leads to its text, and for a
    // ShareAlike licence the name of the licence this site's picture is offered under.
    describe('licenceWords()', () => {
      const english = (words: string) => words
      const scanned: Pick<PlateCredit, 'licence' | 'edited'> = {
        licence: {
          name: 'CC BY', version: '2.0', url: 'https://creativecommons.org/licenses/by/2.0/', author: 'Biodiversity Heritage Library',
        },
      }
      const whole = (credit: Pick<PlateCredit, 'licence' | 'edited' | 'scene'>, words = english) => {
        const { before, after, end } = licenceWords(credit, words)
        const offered = credit.licence.offered ? `[${licenceName(credit.licence.offered)}]` : ''
        return `${before}[${licenceName(credit.licence)}]${after}${offered}${end}`
      }

      it('names the licence by its short name and version', () => {
        expect(licenceName(scanned.licence)).toBe('CC BY 2.0')
        expect(licenceName(SHARED_ALIKE.licence)).toBe('CC BY-SA 4.0')
        expect(licenceName(OWN_PICTURE.licence.offered)).toBe('CC BY-SA 4.0')
      })

      it('puts whom the licence asks to be named, and what this site changed, around the licence\'s name', () => {
        expect(licenceWords(scanned, english))
          .toEqual({ before: 'Adapted (cut to the card) from a scan by Biodiversity Heritage Library under ', after: '.', end: '' })
        // A language puts the names where its sentence needs them, and says what was changed in its own words.
        const german: Record<string, string> = {
          [LICENCE_LINE]: 'Lizenz des Scans: {licence}, von {author}. Bearbeitet ({what}).',
          [CUT_TO_THE_CARD]: 'auf die Karte zugeschnitten',
        }
        expect(licenceWords(scanned, text => german[text] ?? text)).toEqual({
          before: 'Lizenz des Scans: ', after: ', von Biodiversity Heritage Library. Bearbeitet (auf die Karte zugeschnitten).', end: '',
        })
      })

      it('has a sentence for a scan and one for a person\'s own picture, each with a title and without', () => {
        const { licence } = OWN_PICTURE
        expect(licenceKey(scanned.licence)).toBe('Adapted ({what}) from a scan by {author} under {licence}.')
        expect(licenceKey({ ...scanned.licence, title: 'Plate 12' }))
          .toBe('Adapted ({what}) from "{title}", a scan by {author}, under {licence}.')
        expect(licenceKey({ ...licence, title: undefined })).toBe('Adapted ({what}) from a picture by {author} under {licence}.')
        expect(licenceKey(licence)).toBe('Adapted ({what}) from "{title}", a picture by {author}, under {licence}.')
        expect(whole({ licence: { ...scanned.licence, title: 'Plate 12' } }))
          .toBe('Adapted (cut to the card) from "Plate 12", a scan by Biodiversity Heritage Library, under [CC BY 2.0].')
        expect(whole({ licence: { ...licence, title: undefined, notice: undefined, offered: undefined } }))
          .toBe('Adapted (cut to the card) from a picture by Pat Sample under [CC BY-SA 3.0].')
      })

      it('prints the copyright notice of the page as the page writes it, after the sentence', () => {
        const { licence } = OWN_PICTURE
        expect(whole({ licence: { ...licence, offered: undefined } }))
          .toBe('Adapted (cut to the card) from "Bittern in the Reeds", a picture by Pat Sample, under [CC BY-SA 3.0]. © 2011 Pat Sample.')
        // A notice that ends its own sentence gets no second full stop.
        expect(whole({ licence: { ...licence, offered: undefined, notice: 'Copyright 2011 Pat Sample. All rights reserved.' } }))
          .toBe('Adapted (cut to the card) from "Bittern in the Reeds", a picture by Pat Sample, under [CC BY-SA 3.0]. '
            + 'Copyright 2011 Pat Sample. All rights reserved.')
      })

      it('names the licence this site\'s picture is offered under where the licence is a ShareAlike one, and only there', () => {
        expect(licenceWords(SHARED_ALIKE, english)).toEqual({
          before: 'Adapted (cut to the card) from a scan by Pat Sample, Example Museum under ',
          after: '. This adapted picture is offered under ',
          end: '.',
        })
        // A source under an older version: the licence of this site's picture is named, and it is another one.
        expect(whole(OWN_PICTURE)).toBe(OWN_LINE.replace(/CC BY-SA \d\.0/g, name => `[${name}]`))
        for (const credit of [SHARED_ALIKE, OWN_PICTURE, EDITED_PICTURE, scanned])
          expect(whole(credit)).not.toContain('same licence')
        expect(licenceWords(scanned, english).end).toBe('')
        expect(whole(scanned)).not.toContain('offered')
        // A language puts the licence's name where its sentence needs it.
        const german = (text: string) => text === OFFERED_UNDER ? 'Unter {licence} wird dieses bearbeitete Bild angeboten.' : text
        expect(licenceWords(SHARED_ALIKE, german)).toEqual({
          before: 'Adapted (cut to the card) from a scan by Pat Sample, Example Museum under ',
          after: '. Unter ',
          end: ' wird dieses bearbeitete Bild angeboten.',
        })
        // And one that has lost the name's place is not used.
        expect(licenceWords(SHARED_ALIKE, text => text === OFFERED_UNDER ? 'Dieses Bild steht unter derselben Lizenz.' : text))
          .toEqual(licenceWords(SHARED_ALIKE, english))
      })

      // A painted scene that the cut left out is a change of the picture too. Under a licence it is said
      // where everything this site changed is said, in the brackets, and the sentence a plate without a
      // licence has for it ("Edited for Wingsearch: painted scene removed.") is not said beside it: the
      // credit would say in two lines what the licence asks to be said, and the licence's line less than was done.
      it('says in the brackets that a painted scene was left out of a licensed picture, and gives the scene no line of its own', () => {
        expect(SCENE_CHANGED.removed).toBe('painted scene removed')
        expect(whole(SCENE_PICTURE)).toBe(SCENE_OWN_LINE.replace(/CC BY-SA \d\.0/g, name => `[${name}]`))
        expect(sceneWords(SCENE_PICTURE, english)).toBe('')
        // The order is the order it was done in: the cut, the scene the cut left out, the edit after the cut.
        expect(whole(SCENE_AND_EDIT)).toBe(SCENE_AND_EDIT_LINE.replace(/CC BY-SA \d\.0/g, name => `[${name}]`))
        expect(editedLine(SCENE_AND_EDIT, english)).toBe('')
        // Without a licence the same plate has its sentence, and no brackets to say it in.
        expect(sceneWords({ scene: 'removed' }, english)).toBe('Edited for Wingsearch: painted scene removed.')
        // In the reader's language, each thing by its own row; and marked as English where every row is.
        const german: Record<string, string> = { 'painted scene removed': 'gemalte Szene entfernt' }
        expect(licenceWords(SCENE_PICTURE, text => german[text] ?? text).before)
          .toBe('Adapted (cut to the card, gemalte Szene entfernt) from "Bittern in the Reeds", a picture by Pat Sample, under ')
        expect(licenceInEnglish(SCENE_PICTURE, text => german[text] ?? text, true)).toBe(false)
        expect(licenceInEnglish(SCENE_PICTURE, english, true)).toBe(true)
      })

      it('says what was done to an edited picture in the brackets, in the tool\'s words, and gives the edit no line of its own', () => {
        expect(whole(EDITED_PICTURE)).toBe(EDITED_OWN_LINE.replace(/CC BY-SA \d\.0/g, name => `[${name}]`))
        expect(editedLine(EDITED_PICTURE, english)).toBe('')
        expect(editedLine({ edited: EDITED_PICTURE.edited }, english)).toBe('Edited for Wingsearch: background removed, edges softened')
        const german: Record<string, string> = {
          [CUT_TO_THE_CARD]: 'auf die Karte zugeschnitten', 'edges softened': 'Kanten weich gemacht',
        }
        expect(licenceWords(EDITED_PICTURE, text => german[text] ?? text).before)
          .toBe('Adapted (auf die Karte zugeschnitten, background removed, Kanten weich gemacht) from "Bittern in the Reeds", '
            + 'a picture by Pat Sample, under ')
      })

      // The credit a licence asks for is not left short of the licence, of the name, of what was changed or of the title.
      it('does not use a translation that has lost a place', () => {
        const lost = ['Lizenz: {licence} ({what})', 'Dank an {author} ({what})', '{licence} {licence} {author} {what}',
          '{lizenz}, {author}, {what}', 'Lizenz des Scans: {licence}, von {author}.', '']
        for (const broken of lost)
          expect(licenceWords(scanned, text => text === LICENCE_LINE ? broken : text)).withContext(broken)
            .toEqual({ before: 'Adapted (cut to the card) from a scan by Biodiversity Heritage Library under ', after: '.', end: '' })
        const titled = LICENCE_LINES.picture.titled
        expect(whole(OWN_PICTURE, text => text === titled ? 'Bearbeitet ({what}) nach einem Bild von {author}, unter {licence}.' : text))
          .withContext('the title').toBe(whole(OWN_PICTURE))
      })

      it('prints a name and a title as they are written, whatever is in them', () => {
        expect(licenceWords({ licence: { ...scanned.licence, author: 'A $& B {licence} $1' } }, english).before)
          .toBe('Adapted (cut to the card) from a scan by A $& B {licence} $1 under ')
        expect(licenceWords({ licence: { ...OWN_PICTURE.licence, title: '{author} $& {what}', author: '{title} $1' } }, english).before)
          .toBe('Adapted (cut to the card) from "{author} $& {what}", a picture by {title} $1, under ')
      })

      it('says whether the line is English inside another language', () => {
        const german = (text: string) => text === LICENCE_LINE ? 'Bearbeitet ({what}). Dank an {author}, Lizenz des Scans: {licence}' : text
        expect(licenceInEnglish(scanned, english, false)).toBeFalse()
        expect(licenceInEnglish(scanned, english, true)).toBeTrue()
        expect(licenceInEnglish(scanned, german, true)).toBeFalse()
        expect(licenceInEnglish({}, english, true)).toBeFalse()
      })

      it('finds every licence of the manifest among those the site owner allowed, with the address of its text', () => {
        const texts: Record<string, string> = Object.fromEntries(['2.0', '2.5', '3.0', '4.0'].flatMap(version => [
          [`CC BY ${version}`, `https://creativecommons.org/licenses/by/${version}/`],
          [`CC BY-SA ${version}`, `https://creativecommons.org/licenses/by-sa/${version}/`],
        ]))
        const licensed = Object.values(credits).filter(credit => credit.licence)
        expect(licensed.length).toBeGreaterThan(0)
        expect(licensed.filter(credit => texts[licenceName(credit.licence)] !== credit.licence.url)).toEqual([])
        expect(licensed.filter(credit => !credit.licence.author?.trim())).toEqual([])
        // A picture under a ShareAlike licence says under which licence this site's picture goes out, and no other does.
        expect(licensed.filter(credit => (credit.licence.name === 'CC BY-SA') !== (credit.licence.offered !== undefined))).toEqual([])
      })
    })

    // A plate that this site edited after it was cut to the card says so in its credit, and what
    // was done, in the fixed words of the tool that did it (scripts/plates/style/plate_style.py).
    describe('editedLine()', () => {
      const english = (words: string) => words

      it('says nothing of a plate that was not edited', () => {
        expect(editedLine({}, english)).toBe('')
        expect(editedLine({ edited: [] }, english)).toBe('')
        expect(editedLine(credits[card('American Robin').id], english)).toBe('')
      })

      it('says what was done, in the order the credit has it', () => {
        expect(editedLine({ edited: ['edges softened'] }, english)).toBe('Edited for Wingsearch: edges softened')
        expect(editedLine({ edited: ['recut', 'background removed', 'edges softened'] }, english))
          .toBe('Edited for Wingsearch: recut, background removed, edges softened')
        expect(editedLine(credits[card('Asian Koel').id], english)).toBe('Edited for Wingsearch: frame removed, edges softened')
      })

      it('puts what was done where a language wants it, in that language\'s words', () => {
        const german: Record<string, string> = {
          [EDITED_LINE]: 'Für Wingsearch bearbeitet ({what})', 'frame removed': 'Rahmen entfernt', 'edges softened': 'Kanten weich gemacht',
        }
        expect(editedLine({ edited: ['frame removed', 'edges softened'] }, text => german[text] ?? text))
          .toBe('Für Wingsearch bearbeitet (Rahmen entfernt, Kanten weich gemacht)')
        // A word without a translation stays English beside the ones that have one.
        expect(editedLine({ edited: ['background removed', 'edges softened'] }, text => german[text] ?? text))
          .toBe('Für Wingsearch bearbeitet (background removed, Kanten weich gemacht)')
      })

      // The credit is not left saying that a plate was edited without saying how.
      it('does not use a translation of the line that has lost the place of what was done', () => {
        for (const broken of ['Für Wingsearch bearbeitet', '{what} und {what}', '{was}', '']) {
          const words = (text: string) => text === EDITED_LINE ? broken : text
          expect(editedLine({ edited: ['recut'] }, words)).withContext(broken).toBe('Edited for Wingsearch: recut')
        }
        // A translation is a text and not a pattern.
        expect(editedLine({ edited: ['recut'] }, text => text === 'recut' ? 'A $& B $1' : text)).toBe('Edited for Wingsearch: A $& B $1')
      })

      it('has a word for everything the manifest says was done to a plate, in the tool\'s order', () => {
        // Which plates were edited is the records' matter, and test/plate-style.test.mjs holds the
        // manifest to them. No plate is named or counted here, so that a later edit changes nothing here.
        const edited = Object.keys(credits).filter(id => credits[id].edited)
        expect(edited.length).toBeGreaterThan(0)
        expect(edited.flatMap(id => credits[id].edited).filter(words => !EDITED_WORDS.includes(words))).toEqual([])
        // In the tool's order, whatever was done, and something was.
        for (const id of edited) {
          expect(credits[id].edited.length).withContext(id).toBeGreaterThan(0)
          expect(credits[id].edited).withContext(id).toEqual(EDITED_WORDS.filter(words => credits[id].edited.includes(words)))
        }
        // A plate whose scan is under a licence that asks for credit may be edited like any other. It has no line of its
        // own for the edit: what was done is said once, in the licence's line, after "cut to the card".
        for (const id of edited.filter(key => credits[key].licence)) {
          expect(editedLine(credits[id], text => text)).withContext(id).toBe('')
          const changed = `(cut to the card, ${credits[id].edited.join(', ')})`
          expect(licenceWords(credits[id], text => text).before).withContext(id).toContain(changed)
        }
      })
    })

    // A ground says what is true of the plate. Where that was read is the record's business, and
    // the credit names the source beside the ground, whichever source it is.
    it('names no source in the words of a ground', () => {
      for (const words of Object.values(GROUND_TEXT)) {
        expect(words).toMatch(/^Public domain: /)
        expect(words).not.toMatch(/Commons|Wikimedia|Archive/)
      }
      for (const words of [RIGHTS_NONE, RIGHTS_NOTICE]) expect(words).not.toMatch(/Commons|Wikimedia|Archive/)
    })
  })

  // What a reader of a plate's ground should be told, each a sentence of its own after the ground:
  // that the source states no rights in its record of the book, or nothing about rights but a
  // copyright notice of long ago, so that the plate stands on the years that were read, and that
  // the artist died less than 100 years ago where the ground is the year of publication.
  describe('groundFacts()', () => {
    const english = (words: string) => words
    const leaf = 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up'
    const published: PlateCredit = {
      artist: 'Ben Example', work: 'A Made-Up Book of Marsh Birds', year: '1918', source: 'Internet Archive',
      scan: 'Example Town Library', page: leaf, ground: 'us-before-1929',
    }

    it('has nothing to add for a plate whose ground says it all', () => {
      expect(groundFacts(published, english)).toEqual([])
      // The artist who died last is named after the `artist` ground itself, not in a sentence beside it.
      const drawn: PlateCredit = { ...published, ground: 'artist', last: 'Ben Example', died: 1890 }
      expect(groundDetail(drawn)).toBe(' (Ben Example, 1890)')
      expect(groundFacts(drawn, english)).toEqual([])
      // A name without a year, or a year without a name, is no sentence.
      expect(groundFacts({ ...published, last: 'Ben Example' }, english)).toEqual([])
      expect(groundFacts({ ...published, died: 1927 }, english)).toEqual([])
    })

    // The ground that rests on two years says who died when in its own line, as the `artist` ground does.
    it('has no sentence about the artist\'s death beside the ground that names it with the year of publication', () => {
      expect(groundFacts({ ...published, ground: 'died-by-1955', last: 'Ben Example', died: 1941 }, english)).toEqual([])
    })

    it('says which name the plate prints for the bird, where the credit names one, after everything else', () => {
      const named: PlateCredit = { ...published, printedName: 'Sterna hawaiiensis' }
      const sentence = 'The plate names this bird Sterna hawaiiensis.'

      expect(groundFacts(named, english)).toEqual([sentence])
      expect(groundFacts({ ...named, rights: 'none' }, english))
        .toEqual(['The source states no rights in its record of the book.', sentence])
      expect(groundFacts({ ...named, ground: 'died-by-1955', last: 'Ben Example', died: 1941 }, english)).toEqual([sentence])
      expect(groundFacts({ ...published, printedName: '' }, english)).toEqual([])
      // In a language's own order, and not in a translation that has lost the name's place.
      const into = (translated: string) => groundFacts(named, words => words === PRINTED_NAME ? translated : words)
      expect(into('Die Tafel nennt diesen Vogel {name}.')).toEqual(['Die Tafel nennt diesen Vogel Sterna hawaiiensis.'])
      expect(into('Die Tafel nennt ihn anders.')).toEqual([sentence])
      // A name is not a pattern.
      expect(groundFacts({ ...published, printedName: '$& $1' }, english)).toEqual(['The plate names this bird $& $1.'])
      // And it says whether it is English inside another language.
      const german = (words: string) => words === PRINTED_NAME ? 'Die Tafel nennt diesen Vogel {name}.' : words
      expect(shownGroundFacts(named, english, true)).toEqual([{ words: sentence, english: true }])
      expect(shownGroundFacts(named, german, true)).toEqual([{ words: 'Die Tafel nennt diesen Vogel Sterna hawaiiensis.', english: false }])
      expect(shownGroundFacts(named, english, false)).toEqual([{ words: sentence, english: false }])
    })

    // A plate may show the female alone where its sheet has no other figure of the bird. Where the
    // sheet letters no word for her, the credit says it in a sentence of its own, after everything
    // else; where it letters one, the name the plate prints carries it and the credit has no `shows`.
    it('says that the plate shows the female, where the credit says so, after everything else', () => {
      const hen: PlateCredit = { ...published, shows: 'female' }
      const sentence = 'The plate shows the female.'

      expect(groundFacts(hen, english)).toEqual([sentence])
      expect(groundFacts({ ...hen, printedName: 'Pipra aureola' }, english)).toEqual(['The plate names this bird Pipra aureola.', sentence])
      expect(groundFacts({ ...hen, rights: 'none' }, english)).toEqual(['The source states no rights in its record of the book.', sentence])
      expect(groundFacts({ ...published, shows: undefined }, english)).toEqual([])
      // In the reader's language where it has the row, and marked as English where it has not.
      const german = (words: string) => words === SHOWS_FEMALE ? 'Die Tafel zeigt das Weibchen.' : words
      expect(groundFacts(hen, german)).toEqual(['Die Tafel zeigt das Weibchen.'])
      expect(shownGroundFacts(hen, english, true)).toEqual([{ words: sentence, english: true }])
      expect(shownGroundFacts(hen, german, true)).toEqual([{ words: 'Die Tafel zeigt das Weibchen.', english: false }])
      expect(shownGroundFacts(hen, english, false)).toEqual([{ words: sentence, english: false }])
    })

    // A credit says what is not known of its plate, or is so of it and has to be said: its notes,
    // each in one sentence, last and in the credit's order. A made-up credit of each kind: the
    // plate's page names another bird, the scan ends before the bird does, the female was told by
    // her plumage, the print's own line on its maker could not be read for certain, and the four
    // ways a name is tied where the plate letters another name than the card's.
    describe('the notes of a credit', () => {
      const another: PlateNote = { kind: 'another-bird', bird: 'Kangaroo Island Emu (Dromaius baudinianus)' }
      const cut: PlateNote = { kind: 'scan-cuts-figure', part: 'the tip of the tail' }
      const plumage: PlateNote = { kind: 'sex-from-plumage' }
      const maker: PlateNote = { kind: 'maker-unsure', role: 'author' }
      const noted = (...notes: PlateNote[]): PlateCredit => ({ ...published, notes })
      const says = {
        another: 'The page of this plate says that it shows another bird than this card\'s: '
          + 'Kangaroo Island Emu (Dromaius baudinianus).',
        cut: 'The scan ends before the bird does, and what is beyond its edge is not shown: the tip of the tail.',
        plumage: 'The plate shows the female alone, which was read from her plumage because neither the plate nor its page says so.',
        maker: 'The print names its maker in a line that could not be read for certain, so the credit names the author its page gives.',
      }

      it('says that the plate\'s page names another bird, and which, in the page\'s words', () => {
        expect(groundFacts(noted(another), english)).toEqual([says.another])
        // The bird is printed as the page writes it, whatever is in it.
        expect(groundFacts(noted({ kind: 'another-bird', bird: '$& $1' }), english))
          .toEqual(['The page of this plate says that it shows another bird than this card\'s: $& $1.'])
      })

      it('says that the scan ends before the bird does, and which part of the bird is beyond its edge', () => {
        expect(groundFacts(noted(cut), english)).toEqual([says.cut])
      })

      it('says that the plate shows the female alone and that this was read from her plumage, in one sentence', () => {
        expect(groundFacts(noted(plumage), english)).toEqual([says.plumage])
        // Such a credit has no `shows`: the sentence of a plate whose page says it is not said beside this one.
        expect(groundFacts(noted(plumage), english)).not.toContain('The plate shows the female.')
      })

      it('says that the print\'s line on its maker could not be read for certain, and what the page says the named one is', () => {
        expect(groundFacts(noted(maker), english)).toEqual([says.maker])
        expect(groundFacts(noted({ kind: 'maker-unsure', role: 'creator' }), english)[0]).toMatch(/so the credit names the creator its page gives\.$/)
      })

      it('says that the year is not known where the year stands, and has no sentence for that note', () => {
        const undated: PlateCredit = {
          ...noted({ kind: 'year-not-known' }), ground: 'artist', last: 'Ben Example', died: 1890, year: 'year not known',
        }

        expect(creditLine(undated)).toBe('Ben Example · A Made-Up Book of Marsh Birds · year not known')
        expect(groundFacts(undated, english)).toEqual([])
      })

      // How a name is tied, where the plate letters another name than the card's: one sentence a
      // kind, which says the lettered name and what ties it to the card's bird, and nothing more.
      describe('how a name is tied', () => {
        const listed: PlateNote = { kind: 'name-tie-list', name: 'Ardea minor' }
        const paged: PlateNote = { kind: 'name-tie-page', name: 'Ardea minor' }
        const filed: PlateNote = { kind: 'name-tie-category', name: 'Ardea minor' }
        const booked: PlateNote = { kind: 'name-tie-book', name: 'Ardea minor' }
        const unlettered: PlateNote = { kind: 'name-tie-unlettered', name: 'Ardea minor' }
        const into = (text: string, translated: string, note: PlateNote) =>
          groundFacts(noted(note), words => words === text ? translated : words)
        const tied = {
          list: 'The plate letters this bird Ardea minor, a name that Wikispecies, which volunteers write, lists for this card\'s bird.',
          page: 'The plate letters this bird Ardea minor, and the page of this plate gives it this card\'s scientific name.',
          category: 'The plate letters this bird Ardea minor, and the page of this plate files it under this card\'s bird.',
          book: 'The plate letters this bird Ardea minor, and its own book also gives it this card\'s scientific name.',
          unlettered: 'The plate bears no name. Its book names the bird Ardea minor, which Wikispecies, written by volunteers, '
            + 'lists for this card\'s bird.',
        }

        it('says which name the plate letters and that a list of names that volunteers write ties it to the card\'s bird', () => {
          expect(groundFacts(noted(listed), english)).toEqual([tied.list])
        })

        it('says which name the plate letters and that the plate\'s own page gives the card\'s scientific name', () => {
          expect(groundFacts(noted(paged), english)).toEqual([tied.page])
        })

        it('says of a tie that rests on a category what the page does, and no more', () => {
          expect(groundFacts(noted(filed), english)).toEqual([tied.category])
          // The page files the plate under the card's bird: that is what the note quotes, and what the sentence says.
          expect(groundFacts(noted(filed), english)[0]).toContain('files it under this card\'s bird')
          // It does not say what the stronger kind says, that the page gives the card's scientific name.
          expect(groundFacts(noted(filed), english)[0]).not.toContain('scientific name')
          // No kind's sentence says "only": what else a page says of its plate is not a note's to speak of.
          for (const sentence of [tied.list, tied.page, tied.category, tied.book]) expect(sentence).not.toContain('only')
        })

        it('says which name the plate letters and that the plate\'s own book gives the card\'s scientific name', () => {
          expect(groundFacts(noted(booked), english)).toEqual([tied.book])
        })

        it('says of a plate that letters no name that it letters none, which name its book gives and what ties that name', () => {
          expect(groundFacts(noted(unlettered), english)).toEqual([tied.unlettered])
          expect(groundFacts(noted(unlettered), english)[0]).toMatch(/^The plate bears no name\. /)
          // Every other kind says which name the plate letters.
          for (const sentence of [tied.list, tied.page, tied.category, tied.book])
            expect(sentence).toMatch(/^The plate letters this bird Ardea minor, /)
          expect(into(NOTE_NAME_TIE_UNLETTERED, 'Die Tafel trägt keinen Namen; ihr Buch nennt den Vogel {name}.', unlettered))
            .toEqual(['Die Tafel trägt keinen Namen; ihr Buch nennt den Vogel Ardea minor.'])
          expect(into(NOTE_NAME_TIE_UNLETTERED, 'Die Tafel trägt keinen Namen.', unlettered)).toEqual([tied.unlettered])
        })

        it('prints the lettered name as the record has it, whatever is in it', () => {
          expect(groundFacts(noted({ kind: 'name-tie-page', name: '$& $1' }), english))
            .toEqual(['The plate letters this bird $& $1, and the page of this plate gives it this card\'s scientific name.'])
        })

        it('says it last, after the ground\'s own sentences, and beside the other notes in the credit\'s order', () => {
          expect(groundFacts({ ...noted(cut, listed), rights: 'none' }, english))
            .toEqual(['The source states no rights in its record of the book.', says.cut, tied.list])
          expect(groundFacts(noted(booked, cut), english)).toEqual([tied.book, says.cut])
        })

        it('puts the name where a language wants it, uses no translation that lost the place, and says when it is English', () => {
          expect(into(NOTE_NAME_TIE_LIST, 'Wikispecies führt {name}, den Namen auf der Tafel, als Namen dieses Vogels.', listed))
            .toEqual(['Wikispecies führt Ardea minor, den Namen auf der Tafel, als Namen dieses Vogels.'])
          expect(into(NOTE_NAME_TIE_LIST, 'Wikispecies führt den Namen der Tafel.', listed)).toEqual([tied.list])
          expect(into(NOTE_NAME_TIE_PAGE, 'Die Seite der Tafel nennt für {name} den Namen der Karte.', paged))
            .toEqual(['Die Seite der Tafel nennt für Ardea minor den Namen der Karte.'])
          expect(into(NOTE_NAME_TIE_PAGE, 'Die Seite der Tafel nennt den Namen der Karte.', paged)).toEqual([tied.page])
          expect(into(NOTE_NAME_TIE_CATEGORY, 'Nur eine Kategorie verbindet {name} mit dem Vogel der Karte.', filed))
            .toEqual(['Nur eine Kategorie verbindet Ardea minor mit dem Vogel der Karte.'])
          expect(into(NOTE_NAME_TIE_CATEGORY, 'Nur eine Kategorie verbindet die Tafel mit dem Vogel.', filed)).toEqual([tied.category])
          expect(into(NOTE_NAME_TIE_BOOK, 'Das Buch der Tafel nennt {name} und den Namen der Karte.', booked))
            .toEqual(['Das Buch der Tafel nennt Ardea minor und den Namen der Karte.'])
          expect(into(NOTE_NAME_TIE_BOOK, '{name} und {name}.', booked)).toEqual([tied.book])
          const german = (words: string) => words === NOTE_NAME_TIE_CATEGORY ? 'Nur eine Kategorie verbindet {name} mit dem Vogel.' : words
          expect(shownGroundFacts(noted(filed, listed), german, true)).toEqual([
            { words: 'Nur eine Kategorie verbindet Ardea minor mit dem Vogel.', english: false },
            { words: tied.list, english: true },
          ])
        })
      })

      // Three more kinds (answered on 13 December 2026): a maker's line of which nothing could be
      // read, a sheet that letters a male and a female where nothing says which is shown, and a
      // name tied in two steps, through the older name the plate's own page gives.
      describe('what could not be read, and a name tied through an older name', () => {
        const unread: PlateNote = { kind: 'maker-line-unread', role: 'author' }
        const untold: PlateNote = { kind: 'sex-not-told' }
        const older: PlateNote = { kind: 'name-tie-older', older: 'Sturnella militaris' }
        const also: PlateNote = { kind: 'name-tie-older', older: 'Sturnella militaris', another: 'Leistes defilippii' }
        const told = {
          unread: 'The print\'s small lettering where a print names its maker could not be read, '
            + 'so the credit names the author its page gives.',
          untold: 'The sheet letters a male and a female, and nothing that was read says which of the two this picture shows.',
          older: 'The page of this plate names it Sturnella militaris, which Wikispecies, which volunteers write, '
            + 'lists for this card\'s bird.',
          also: 'The page of this plate names it Sturnella militaris, which Wikispecies, which volunteers write, '
            + 'lists for this card\'s bird and says was also used for another bird, Leistes defilippii.',
        }

        it('says that nothing of the print\'s line on its maker could be read, and what the page says the named one is', () => {
          expect(groundFacts(noted(unread), english)).toEqual([told.unread])
          expect(groundFacts(noted({ kind: 'maker-line-unread', role: 'artist' }), english)[0])
            .toMatch(/so the credit names the artist its page gives\.$/)
        })

        // The kind's second form (answered on 14 December 2026): the line that could not be read is the engraver's or
        // the lithographer's, beside a line that was read and names who drew the plate, whom the credit names.
        it('says that a second line, of who engraved the print, could not be read, and that the credit names who drew it', () => {
          const beside: PlateNote = { kind: 'maker-line-unread', craft: 'engraver' }
          const toldSo = 'Beside the line that names who drew it, the print has small lettering where such a print names its engraver. '
            + 'The name in it could not be read for certain and is not given, so the credit names only the one who drew the plate.'
          expect(groundFacts(noted(beside), english)).toEqual([toldSo])
          expect(toldSo).not.toMatch(/its page gives/)
          expect(NOTE_MAKER_LINE_UNREAD_BESIDE.match(/\{\w+\}/g)).toEqual(['{craft}'])
          expect(groundFacts(noted({ kind: 'maker-line-unread', craft: 'lithographer' }), english)[0])
            .toMatch(/where such a print names its lithographer\. /)
          const into = (translated: string) =>
            groundFacts(noted(beside), words => words === NOTE_MAKER_LINE_UNREAD_BESIDE ? translated : words)
          expect(into('Die Zeile ({craft}) war nicht zu lesen.')).toEqual(['Die Zeile (engraver) war nicht zu lesen.'])
          expect(into('Die Zeile war nicht zu lesen.')).toEqual([toldSo])
          // The first wording's translation is not used for this one: each is a row of its own.
          const first = (words: string) => words === NOTE_MAKER_LINE_UNREAD ? 'Die Seite nennt: {role}.' : words
          expect(groundFacts(noted(beside), first)).toEqual([toldSo])
        })

        it('says that the sheet letters a male and a female and that nothing says which the picture shows', () => {
          expect(groundFacts(noted(untold), english)).toEqual([told.untold])
        })

        it('says what the two pages say of a name tied in two steps, after the name the plate prints', () => {
          expect(groundFacts({ ...noted(older), printedName: 'Agelaius militaris' }, english))
            .toEqual(['The plate names this bird Agelaius militaris.', told.older])
          expect(groundFacts({ ...noted(also), printedName: 'Agelaius militaris' }, english))
            .toEqual(['The plate names this bird Agelaius militaris.', told.also])
          // The sentence does not say that the print's own name was found in a list.
          expect(told.also).not.toContain('Agelaius')
          // A name is no pattern: what stands in one is printed as it is, in both places.
          expect(groundFacts(noted({ kind: 'name-tie-older', older: '$& $1', another: '$2 $`' }), english))
            .toEqual(['The page of this plate names it $& $1, which Wikispecies, which volunteers write, '
              + 'lists for this card\'s bird and says was also used for another bird, $2 $`.'])
        })

        it('puts both names where a language wants them, and does not use a translation that has lost one', () => {
          const into = (text: string, translated: string, note: PlateNote) =>
            groundFacts(noted(note), words => words === text ? translated : words)

          expect(into(NOTE_NAME_TIE_OLDER_ALSO, 'Wikispecies führt {older}, den Namen der Seite, und nennt auch {another}.', also))
            .toEqual(['Wikispecies führt Sturnella militaris, den Namen der Seite, und nennt auch Leistes defilippii.'])
          expect(into(NOTE_NAME_TIE_OLDER_ALSO, 'Wikispecies führt {older}, den Namen der Seite.', also)).toEqual([told.also])
          expect(into(NOTE_NAME_TIE_OLDER_ALSO, 'Wikispecies nennt {another} als weiteren Vogel.', also)).toEqual([told.also])
          expect(into(NOTE_NAME_TIE_OLDER, 'Wikispecies führt {older}, den Namen der Seite.', older))
            .toEqual(['Wikispecies führt Sturnella militaris, den Namen der Seite.'])
          expect(into(NOTE_NAME_TIE_OLDER, 'Wikispecies führt den Namen der Seite.', older)).toEqual([told.older])
          expect(into(NOTE_MAKER_LINE_UNREAD, 'Als {role} nennt die Seite die Person; die Zeile war nicht zu lesen.', unread))
            .toEqual(['Als author nennt die Seite die Person; die Zeile war nicht zu lesen.'])
          expect(into(NOTE_MAKER_LINE_UNREAD, 'Die Zeile des Drucks war nicht zu lesen.', unread)).toEqual([told.unread])
          expect(into(NOTE_SEX_NOT_TOLD, 'Das Blatt nennt ein Männchen und ein Weibchen.', untold))
            .toEqual(['Das Blatt nennt ein Männchen und ein Weibchen.'])
        })
      })

      // Two kinds of 14 December 2026: who made the picture, where the print says nothing.
      describe('a picture that bears no maker\'s name, and a picture of a painting from a later publication', () => {
        const withRole: PlateNote = { kind: 'maker-not-lettered', role: 'author' }
        const unsaid: PlateNote = { kind: 'maker-not-lettered' }
        const painting: PlateNote = { kind: 'picture-of-a-painting' }
        const told = {
          withRole: 'No signature and no maker\'s line was found on the picture, so the credit names the author its page gives.',
          unsaid: 'No signature and no maker\'s line was found on the picture. '
            + 'The credit names the one its page names, and that page does not say who drew it.',
          painting: 'The picture shows a painting and comes from a later publication, which its page names as its source; '
            + 'the page names nobody who made this picture of the painting.',
        }

        it('says that no maker\'s line was found, and what the page says the named one is', () => {
          expect(groundFacts(noted(withRole), english)).toEqual([told.withRole])
          expect(groundFacts(noted({ kind: 'maker-not-lettered', role: 'artist' }), english)[0])
            .toMatch(/so the credit names the artist its page gives\.$/)
        })

        it('says that the page does not say who drew it, where the note gives no role', () => {
          expect(groundFacts(noted(unsaid), english)).toEqual([told.unsaid])
          // The second wording names no role: it does not say what the named one is.
          expect(told.unsaid).not.toMatch(/author|artist|\{role\}/)
        })

        it('says that a picture of a painting comes from a later publication, and that nobody is named for it', () => {
          expect(groundFacts(noted(withRole, painting), english)).toEqual([told.withRole, told.painting])
        })

        it('puts the role where a language wants it, and does not use a translation that has lost it', () => {
          const into = (text: string, translated: string, note: PlateNote) =>
            groundFacts(noted(note), words => words === text ? translated : words)

          expect(into(NOTE_MAKER_NOT_LETTERED, 'Als {role} nennt die Seite die Person; das Bild trägt keinen Namen.', withRole))
            .toEqual(['Als author nennt die Seite die Person; das Bild trägt keinen Namen.'])
          expect(into(NOTE_MAKER_NOT_LETTERED, 'Das Bild trägt keinen Namen.', withRole)).toEqual([told.withRole])
          expect(into(NOTE_MAKER_NOT_LETTERED_UNSAID, 'Das Bild trägt keinen Namen, und die Seite sagt nicht, wer es zeichnete.', unsaid))
            .toEqual(['Das Bild trägt keinen Namen, und die Seite sagt nicht, wer es zeichnete.'])
          expect(into(NOTE_PICTURE_OF_A_PAINTING, 'Das Bild zeigt ein Gemälde aus einer späteren Veröffentlichung.', painting))
            .toEqual(['Das Bild zeigt ein Gemälde aus einer späteren Veröffentlichung.'])
        })
      })

      // Two more kinds of 14 December 2026: a year that is not shown to be the plate's own.
      describe('a date that is the volume\'s, the edition\'s or the whole work\'s, and a page that gives two years', () => {
        const volume: PlateNote = { kind: 'year-of-the-work', of: 'volume' }
        const edition: PlateNote = { kind: 'year-of-the-work', of: 'edition', rests: true }
        const two: PlateNote = { kind: 'two-years-on-page', other: '1861' }
        const told = {
          volume: 'The date in the credit is that of the volume the plate is from, as its page gives it; '
            + 'when the plate itself was printed was not read.',
          edition: 'The date in the credit is that of the edition the plate is from, as its page gives it, '
            + 'and the plate\'s public-domain ground rests on it; when the plate itself was printed was not read.',
          two: 'The page of this plate gives a second year, 1861, beside the one in the credit, '
            + 'and nothing that was read says which of the two is the plate\'s own.',
        }

        it('says which of the three the date is the date of', () => {
          expect(groundFacts(noted(volume), english)).toEqual([told.volume])
          expect(groundFacts(noted({ kind: 'year-of-the-work', of: 'whole work' }), english)[0])
            .toMatch(/^The date in the credit is that of the whole work the plate is from, as its page gives it; /)
        })

        it('says that the ground rests on that date, where the note says so and only there', () => {
          expect(groundFacts(noted(edition), english)).toEqual([told.edition])
          expect(groundFacts(noted({ kind: 'year-of-the-work', of: 'edition' }), english)[0]).not.toContain('ground')
          expect(groundFacts(noted({ kind: 'year-of-the-work', of: 'edition', rests: false }), english)[0]).not.toContain('ground')
        })

        // The kind's form for a plate that letters a year of its own which two readings do not give alike (answered on
        // 14 December 2026): the sentence says so in the place of "was not read", and gives no figure of that year.
        it('says that the plate letters a year which two readings do not give alike, where the note says so, and gives no figure', () => {
          const lettered: PlateNote = { kind: 'year-of-the-work', of: 'volume', lettered: true }
          const toldSo = 'The date in the credit is that of the volume the plate is from, as its page gives it; '
            + 'the plate letters a year of its own, which two readings do not give alike.'
          expect(groundFacts(noted(lettered), english)).toEqual([toldSo])
          expect(toldSo).not.toMatch(/\d|was not read/)
          expect(NOTE_YEAR_OF_THE_WORK_LETTERED.match(/\{\w+\}/g)).toEqual(['{of}'])
          expect(groundFacts(noted({ kind: 'year-of-the-work', of: 'volume', lettered: false }), english)).toEqual([told.volume])
          const into = (translated: string) =>
            groundFacts(noted(lettered), words => words === NOTE_YEAR_OF_THE_WORK_LETTERED ? translated : words)
          expect(into('Das Datum gilt für: {of}; die Tafel trägt ein eigenes Jahr.'))
            .toEqual(['Das Datum gilt für: volume; die Tafel trägt ein eigenes Jahr.'])
          expect(into('Die Tafel trägt ein eigenes Jahr.')).toEqual([toldSo])
          // The first wording's translation is not used for this one: each is a row of its own.
          const first = (words: string) => words === NOTE_YEAR_OF_THE_WORK ? 'Das Datum gilt für: {of}.' : words
          expect(groundFacts(noted(lettered), first)).toEqual([toldSo])
        })

        it('says the second year a page gives', () => {
          expect(groundFacts(noted(volume, two), english)).toEqual([told.volume, told.two])
        })

        it('puts what the note gives where a language wants it, and does not use a translation that has lost it', () => {
          const into = (text: string, translated: string, note: PlateNote) =>
            groundFacts(noted(note), words => words === text ? translated : words)

          expect(into(NOTE_YEAR_OF_THE_WORK, 'Das Datum gilt für: {of}.', volume)).toEqual(['Das Datum gilt für: volume.'])
          expect(into(NOTE_YEAR_OF_THE_WORK, 'Das Datum gilt für den Band.', volume)).toEqual([told.volume])
          expect(into(NOTE_YEAR_OF_THE_WORK_GROUND, 'Auf dem Datum ({of}) ruht die Gemeinfreiheit.', edition))
            .toEqual(['Auf dem Datum (edition) ruht die Gemeinfreiheit.'])
          expect(into(NOTE_YEAR_OF_THE_WORK_GROUND, 'Auf dem Datum ruht die Gemeinfreiheit.', edition)).toEqual([told.edition])
          // The first wording's translation is not used for the second: each is a row of its own.
          expect(into(NOTE_YEAR_OF_THE_WORK, 'Das Datum gilt für: {of}.', edition)).toEqual([told.edition])
          expect(into(NOTE_TWO_YEARS_ON_PAGE, 'Die Seite nennt auch {other}.', two)).toEqual(['Die Seite nennt auch 1861.'])
          expect(into(NOTE_TWO_YEARS_ON_PAGE, 'Die Seite nennt zwei Jahre.', two)).toEqual([told.two])
        })
      })

      // One more wording of that kind (answered on 17 December 2026): a year of which the record of the scanned volume
      // does not say whether it is the volume's or that of the beginning of the work.
      describe('a year of which the record does not say what it is the year of', () => {
        const notSaid: PlateNote = { kind: 'year-of-the-work', of: 'volume or work', rests: true }
        const told = 'The year in the credit is the one the record of the scanned volume gives. The record does not say whether '
          + 'it is the year of this volume or of the beginning of the work, which was issued in parts, and the year in which the '
          + 'plate itself was printed was read nowhere. The plate\'s ground holds under every year that was read.'

        it('says whose year the credit shows, what the record does not say of it, and that the ground holds under every year', () => {
          expect(groundFacts(noted(notSaid), english)).toEqual([told])
          expect(NOTE_YEAR_OF_THE_WORK_NOT_SAID.match(/\{\w+\}/g)).toBeNull()
          // It gives no year, and does not say when the plate itself was printed.
          expect(NOTE_YEAR_OF_THE_WORK_NOT_SAID).not.toMatch(/\d|was printed in/)
        })

        it('keeps the kind\'s other wordings for a date of which the page says what it is the date of', () => {
          expect(groundFacts(noted({ kind: 'year-of-the-work', of: 'volume', rests: true }), english)[0])
            .toContain('the plate\'s public-domain ground rests on it')
          expect(groundFacts(noted({ kind: 'year-of-the-work', of: 'whole work' }), english)[0]).toContain('whole work')
        })

        it('is said in a language\'s own words for a year of which the record does not say what it is the year of', () => {
          const german = 'Das Jahr ist das des Bandes oder das des Beginns des Werks; der Katalogeintrag sagt es nicht.'
          expect(groundFacts(noted(notSaid), words => words === NOTE_YEAR_OF_THE_WORK_NOT_SAID ? german : words)).toEqual([german])
        })
      })
      // Two more kinds of 14 December 2026: a name that one other page ties.
      describe('a name that the plate\'s page gives and one other page ties, and a name by hand that another file\'s page ties', () => {
        const listed: PlateNote = { kind: 'name-tie-page-name', name: 'Spilopelia chinensis', by: 'wikispecies' }
        const filed: PlateNote = { kind: 'name-tie-page-name', name: 'Calocitta formosa', by: 'categories' }
        const other: PlateNote = {
          kind: 'name-tie-other-file', name: 'Lathria cinerea', gives: ['Lipangus cineraceus', 'Muscicapa caerulescens'],
        }
        const told = {
          listed: 'The plate letters no name of a bird. Its page names the bird Spilopelia chinensis, and Wikispecies, '
            + 'which volunteers write, gives that name and this card\'s scientific name for one species.',
          filed: 'The plate letters no name of a bird. Its page names the bird Calocitta formosa, and only categories of '
            + 'Wikimedia Commons, which volunteers keep, tie that name to this card\'s scientific name.',
          other: 'The print\'s caption is no name of this card\'s bird. A name written by hand on its mount, Lathria cinerea, '
            + 'is set equal to this card\'s scientific name by the page of another file of Wikimedia Commons; '
            + 'the page of this plate gives other names: Lipangus cineraceus, Muscicapa caerulescens.',
        }

        it('says which name the page gives and what ties it: Wikispecies, or categories', () => {
          expect(groundFacts(noted(listed), english)).toEqual([told.listed])
          expect(groundFacts(noted(filed), english)).toEqual([told.filed])
        })

        it('says the hand-written name, that another file\'s page ties it, and the names the plate\'s own page gives', () => {
          expect(groundFacts(noted(other), english)).toEqual([told.other])
          // It does not say that the two files show one plate.
          expect(told.other).not.toMatch(/same plate|one plate|same print/)
          expect(groundFacts(noted({ kind: 'name-tie-other-file', name: 'Lathria cinerea', gives: ['Lipangus cineraceus'] }), english)[0])
            .toMatch(/gives other names: Lipangus cineraceus\.$/)
        })

        it('puts the names where a language wants them, and does not use a translation that has lost one', () => {
          const into = (text: string, translated: string, note: PlateNote) =>
            groundFacts(noted(note), words => words === text ? translated : words)

          expect(into(NOTE_NAME_TIE_PAGE_NAME, 'Die Seite nennt den Vogel {name}.', listed))
            .toEqual(['Die Seite nennt den Vogel Spilopelia chinensis.'])
          expect(into(NOTE_NAME_TIE_PAGE_NAME, 'Die Seite nennt den Vogel anders.', listed)).toEqual([told.listed])
          // Each wording is a row of its own.
          expect(into(NOTE_NAME_TIE_PAGE_NAME, 'Die Seite nennt den Vogel {name}.', filed)).toEqual([told.filed])
          expect(into(NOTE_NAME_TIE_PAGE_NAME_CATEGORIES, 'Nur Kategorien verbinden {name} mit dem Namen der Karte.', filed))
            .toEqual(['Nur Kategorien verbinden Calocitta formosa mit dem Namen der Karte.'])
          expect(into(NOTE_NAME_TIE_OTHER_FILE, 'Die Seite nennt {names}; von Hand steht {name} darauf.', other))
            .toEqual(['Die Seite nennt Lipangus cineraceus, Muscicapa caerulescens; von Hand steht Lathria cinerea darauf.'])
          expect(into(NOTE_NAME_TIE_OTHER_FILE, 'Von Hand steht {name} darauf.', other)).toEqual([told.other])
          expect(into(NOTE_NAME_TIE_OTHER_FILE, 'Die Seite nennt {names}.', other)).toEqual([told.other])
        })
      })

      // One more kind of 14 December 2026: a maker whom the print letters and the credit does not name.
      describe('a maker whom the print letters and the credit does not name', () => {
        const engraver: PlateNote = { kind: 'maker-lettered-not-named', line: 'Guyard sc.', did: 'engraver' }
        const told = 'The print letters "Guyard sc." for its engraver. No page that was read names that one, '
          + 'and the credit names the one the page of this plate gives.'

        it('says the line as it was read, what its word says that one did, and whom the credit names', () => {
          expect(groundFacts(noted(engraver), english)).toEqual([told])
          expect(groundFacts(noted({ kind: 'maker-lettered-not-named', line: 'J. Smit lith.', did: 'lithographer' }), english))
            .toEqual(['The print letters "J. Smit lith." for its lithographer. No page that was read names that one, '
              + 'and the credit names the one the page of this plate gives.'])
        })

        it('stands after the sentence of a maker\'s line that was not read for certain, in the credit\'s order', () => {
          expect(groundFacts(noted({ kind: 'maker-unsure', role: 'illustrator' }, engraver), english).slice(-2)).toEqual([
            'The print names its maker in a line that could not be read for certain, so the credit names the illustrator its page gives.',
            told,
          ])
        })

        it('puts the line and what was done where a language wants them, and does not use a translation that has lost one', () => {
          const into = (translated: string) =>
            groundFacts(noted(engraver), words => words === NOTE_MAKER_LETTERED_NOT_NAMED ? translated : words)

          expect(into('Als {did} nennt der Druck „{line}“.')).toEqual(['Als engraver nennt der Druck „Guyard sc.“.'])
          expect(into('Der Druck nennt „{line}“.')).toEqual([told])
          expect(into('Der Druck nennt seinen {did}.')).toEqual([told])
        })
      })

      // The card of a race with a plate of its species (answered on 13 December 2026).
      describe('the card of a race whose print letters the species alone', () => {
        const race: PlateNote = { kind: 'race-not-told', name: 'Sternula nereis' }
        const told = 'The print letters the species alone, Sternula nereis, and shows that species. '
          + 'This card is one race of it, and nothing that was read says which race the painted bird is.'

        it('says what is known, the species the print letters and shows, and what is not, which race was painted', () => {
          expect(groundFacts(noted(race), english)).toEqual([told])
          expect(groundFacts(noted({ kind: 'race-not-told', name: 'Anser caerulescens' }), english))
            .toEqual(['The print letters the species alone, Anser caerulescens, and shows that species. '
              + 'This card is one race of it, and nothing that was read says which race the painted bird is.'])
        })

        it('stands last, after the other notes, in the credit\'s order', () => {
          expect(groundFacts(noted({ kind: 'maker-unsure', role: 'illustrator' }, race), english).slice(-2)).toEqual([
            'The print names its maker in a line that could not be read for certain, so the credit names the illustrator its page gives.',
            told,
          ])
        })

        it('puts the name where a language wants it, and does not use a translation that has lost it', () => {
          const into = (translated: string) => groundFacts(noted(race), words => words === NOTE_RACE_NOT_TOLD ? translated : words)

          expect(into('Nur die Art, {name}, steht auf dem Druck.')).toEqual(['Nur die Art, Sternula nereis, steht auf dem Druck.'])
          expect(into('Nur die Art steht auf dem Druck.')).toEqual([told])
        })

        // The kind's second form (answered on 14 December 2026): the print letters the species under an older name,
        // which Wikispecies lists for the species.
        it('says under which older name the print letters the species, and that Wikispecies lists it for the species', () => {
          const older: PlateNote = { kind: 'race-not-told', name: 'Anser caerulescens', older: 'Anser hyperboreus' }
          const toldSo = 'The print letters the species alone, under an older name, Anser hyperboreus, which Wikispecies, '
            + 'which volunteers write, lists for Anser caerulescens, and shows that species. '
            + 'This card is one race of it, and nothing that was read says which race the painted bird is.'
          expect(groundFacts(noted(older), english)).toEqual([toldSo])
          expect(NOTE_RACE_NOT_TOLD_OLDER.match(/\{\w+\}/g)).toEqual(['{older}', '{name}'])
          const into = (translated: string) =>
            groundFacts(noted(older), words => words === NOTE_RACE_NOT_TOLD_OLDER ? translated : words)
          expect(into('Der Druck nennt die Art {name} unter dem älteren Namen {older}.'))
            .toEqual(['Der Druck nennt die Art Anser caerulescens unter dem älteren Namen Anser hyperboreus.'])
          // A translation that has lost one of the two places is not used.
          expect(into('Der Druck nennt die Art unter dem älteren Namen {older}.')).toEqual([toldSo])
          expect(into('Der Druck nennt die Art {name} unter einem älteren Namen.')).toEqual([toldSo])
          // The first wording's translation is not used for this one: each is a row of its own.
          const first = (words: string) => words === NOTE_RACE_NOT_TOLD ? 'Nur die Art, {name}, steht auf dem Druck.' : words
          expect(groundFacts(noted(older), first)).toEqual([toldSo])
        })
      })

      // The kind of 14 December 2026 for a leaf of a book: an older name that only the page of another file ties.
      describe('an older name on a print from a book that the page of another file ties', () => {
        const alike: PlateNote = { kind: 'name-tie-book-other-file', name: 'Wilsons Bittern', book: 'Ardea minor' }
        const spelled: PlateNote = {
          kind: 'name-tie-book-other-file', name: 'Havells Tern', book: 'Sterna Havelli', older: 'Sterna havellii',
        }
        const told = {
          alike: 'The plate letters this bird Wilsons Bittern, and its own book names it Ardea minor. The page of another file of '
            + 'Wikimedia Commons, which volunteers write, gives that name as an older name of the bird it names by this card\'s '
            + 'scientific name; the tie rests on that one page.',
          spelled: 'The plate letters this bird Havells Tern, and its own book names it Sterna Havelli. The page of another file of '
            + 'Wikimedia Commons, which volunteers write, gives Sterna havellii, which differs from the book\'s name by one letter at '
            + 'its end, as an older name of the bird it names by this card\'s scientific name; the tie rests on that one page.',
        }

        it('says the lettered name, the name the book gives, and that one other page ties it', () => {
          expect(groundFacts(noted(alike), english)).toEqual([told.alike])
          // It does not say that the two files show one plate, or that the print's own name was found in a list.
          expect(told.alike).not.toMatch(/same plate|one plate|same print|list/)
        })

        it('gives both spellings where the page spells the book\'s name with one letter more or less', () => {
          expect(groundFacts(noted(spelled), english)).toEqual([told.spelled])
          expect(told.spelled).not.toMatch(/same plate|one plate|same print|list/)
        })

        it('puts the names where a language wants them, and does not use a translation that has lost one', () => {
          const into = (text: string, translated: string, note: PlateNote) =>
            groundFacts(noted(note), words => words === text ? translated : words)

          expect(into(NOTE_NAME_TIE_BOOK_OTHER_FILE, 'Das Buch nennt ihn {book}, die Tafel {name}.', alike))
            .toEqual(['Das Buch nennt ihn Ardea minor, die Tafel Wilsons Bittern.'])
          expect(into(NOTE_NAME_TIE_BOOK_OTHER_FILE, 'Die Tafel nennt ihn {name}.', alike)).toEqual([told.alike])
          // Each wording is a row of its own, and the second has three places.
          expect(into(NOTE_NAME_TIE_BOOK_OTHER_FILE, 'Das Buch nennt ihn {book}, die Tafel {name}.', spelled)).toEqual([told.spelled])
          expect(into(NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED, 'Seite: {older}; Buch: {book}; Tafel: {name}.', spelled))
            .toEqual(['Seite: Sterna havellii; Buch: Sterna Havelli; Tafel: Havells Tern.'])
          expect(into(NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED, 'Buch: {book}; Tafel: {name}.', spelled)).toEqual([told.spelled])
          expect(into(NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED, 'Seite: {older}; Buch: {book}; Tafel: {name} und {name}.', spelled))
            .toEqual([told.spelled])
        })
      })

      // The same kind's second form: a leaf that letters no name of a bird, only its number.
      describe('a leaf that letters only its number, whose bird the page of another file ties', () => {
        const numbered: PlateNote = { kind: 'name-tie-book-other-file', number: 'Plate XXXV', book: 'Sialia arctica' }
        const spelled: PlateNote = {
          kind: 'name-tie-book-other-file', number: 'Plate IV', book: 'Sterna Havelli', older: 'Sterna havellii',
        }
        const told = {
          numbered: 'The plate letters no name of a bird, only its number, Plate XXXV. The text of its own book names the bird of '
            + 'that plate Sialia arctica. The page of another file of Wikimedia Commons, which volunteers write, gives that name as '
            + 'an older name of the bird it names by this card\'s scientific name; the tie rests on that one page.',
          spelled: 'The plate letters no name of a bird, only its number, Plate IV. The text of its own book names the bird of '
            + 'that plate Sterna Havelli. The page of another file of Wikimedia Commons, which volunteers write, gives Sterna '
            + 'havellii, which differs from the book\'s name by one letter at its end, as an older name of the bird it names by '
            + 'this card\'s scientific name; the tie rests on that one page.',
        }

        it('says that the plate letters no name, its number, the name its book gives, and that one other page ties it', () => {
          expect(groundFacts(noted(numbered), english)).toEqual([told.numbered])
          // It calls the number no name, and says neither that the two files show one plate nor anything of a list.
          expect(told.numbered).not.toMatch(/letters this bird|same plate|one plate|same print|list/)
        })

        it('gives both spellings where the page spells the book\'s name with one letter more or less', () => {
          expect(groundFacts(noted(spelled), english)).toEqual([told.spelled])
          expect(told.spelled).not.toMatch(/letters this bird|same plate|one plate|same print|list/)
        })

        it('puts the number and the names where a language wants them, and does not use a translation that has lost one', () => {
          const into = (text: string, translated: string, note: PlateNote) =>
            groundFacts(noted(note), words => words === text ? translated : words)

          expect(into(NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER, 'Das Buch nennt ihn {book}, die Tafel hat nur {number}.', numbered))
            .toEqual(['Das Buch nennt ihn Sialia arctica, die Tafel hat nur Plate XXXV.'])
          expect(into(NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER, 'Die Tafel hat nur {number}.', numbered)).toEqual([told.numbered])
          // The first form's rows are not this form's, and each of its two wordings is a row of its own.
          expect(into(NOTE_NAME_TIE_BOOK_OTHER_FILE, 'Das Buch nennt ihn {book}, die Tafel {name}.', numbered)).toEqual([told.numbered])
          expect(into(NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER, 'Das Buch nennt ihn {book}, die Tafel hat nur {number}.', spelled))
            .toEqual([told.spelled])
          expect(into(NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER_SPELLED, 'Seite: {older}; Buch: {book}; Tafel: {number}.', spelled))
            .toEqual(['Seite: Sterna havellii; Buch: Sterna Havelli; Tafel: Plate IV.'])
          expect(into(NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER_SPELLED, 'Buch: {book}; Tafel: {number}.', spelled)).toEqual([told.spelled])
        })
      })

      // A list that spells the name with one letter more or less at its end than the plate letters it (answered on
      // 13 December 2026): the note gives the list's spelling, and the sentence gives both.
      describe('a name that a list of names spells with one letter more or less at its end', () => {
        const alike: PlateNote = { kind: 'name-tie-list', name: 'Ardea minor' }
        const spelled: PlateNote = { kind: 'name-tie-list', name: 'Scops Kennicotti', listed: 'Scops kennicottii' }
        const told = {
          alike: 'The plate letters this bird Ardea minor, a name that Wikispecies, which volunteers write, lists for this card\'s bird.',
          spelled: 'The plate letters this bird Scops Kennicotti, and Wikispecies, which volunteers write, lists for this card\'s '
            + 'bird the name Scops kennicottii, which differs from the plate\'s by one letter at its end.',
        }

        it('says the lettered name alone where the list has it letter for letter', () => {
          expect(groundFacts(noted(alike), english)).toEqual([told.alike])
        })

        it('gives both spellings and says that they differ by one letter at the end', () => {
          expect(groundFacts(noted(spelled), english)).toEqual([told.spelled])
          // It does not say that the list has the name the plate letters.
          expect(told.spelled).not.toMatch(/a name that Wikispecies/)
        })

        it('puts the two spellings where a language wants them, and does not use a translation that has lost one', () => {
          const into = (text: string, translated: string, note: PlateNote) =>
            groundFacts(noted(note), words => words === text ? translated : words)

          expect(into(NOTE_NAME_TIE_LIST_SPELLED, 'Wikispecies führt {listed}, die Tafel schreibt {name}.', spelled))
            .toEqual(['Wikispecies führt Scops kennicottii, die Tafel schreibt Scops Kennicotti.'])
          expect(into(NOTE_NAME_TIE_LIST_SPELLED, 'Die Tafel schreibt {name}.', spelled)).toEqual([told.spelled])
          expect(into(NOTE_NAME_TIE_LIST_SPELLED, 'Wikispecies führt {listed}.', spelled)).toEqual([told.spelled])
          // Each wording is a row of its own: a translation of the first is not said for a note with the list's spelling.
          expect(into(NOTE_NAME_TIE_LIST, 'Wikispecies führt {name}.', spelled)).toEqual([told.spelled])
          expect(into(NOTE_NAME_TIE_LIST_SPELLED, 'Wikispecies führt {listed}, die Tafel schreibt {name}.', alike)).toEqual([told.alike])
        })
      })

      // The kind for a bird's age that nothing but its plumage tells (answered on 12 December 2026).
      describe('a bird\'s age that rests on its plumage alone', () => {
        const young: PlateNote = { kind: 'age-from-plumage', age: 'young' }
        const told = 'The plate shows a young bird, which was read from its plumage because neither the plate nor its page says so.'

        it('says that the plate shows a young bird, and that this was read from its plumage', () => {
          expect(groundFacts(noted(young), english)).toEqual([told])
          // It names no book and no feature of the plumage.
          expect(told).not.toMatch(/book|band|wing|tail|adult/)
        })

        it('is said in a language\'s own words where the language has them', () => {
          const german = 'Die Tafel zeigt einen Jungvogel, was an seinem Gefieder abgelesen wurde.'
          expect(groundFacts(noted(young), words => words === NOTE_AGE_FROM_PLUMAGE ? german : words)).toEqual([german])
        })

        it('stands with the other notes of the credit, in the credit\'s order', () => {
          const tied: PlateNote = { kind: 'name-tie-page', name: 'Aquilla bifasciata' }
          expect(groundFacts(noted(tied, young), english)).toEqual([
            'The plate letters this bird Aquilla bifasciata, and the page of this plate gives it this card\'s scientific name.', told,
          ])
        })
      })

      // The kind for a lettered name of which one word was not read for certain (answered on 14 December 2026).
      describe('a lettered name of which one word was not read for certain', () => {
        const unsure: PlateNote = { kind: 'name-word-unsure', word: 'Psophodes' }
        const told = 'The plate letters this bird Psophodes and a second word, which could not be read for certain and is not the '
          + 'second word of this card\'s scientific name; the page of this plate gives it this card\'s scientific name.'

        it('gives the word that was read and says that a second word stands there, which it does not give', () => {
          expect(groundFacts(noted(unsure), english)).toEqual([told])
          // The sentence has one place, for the word that was read, and no place for another word.
          expect(NOTE_NAME_WORD_UNSURE.match(/\{\w+\}/g)).toEqual(['{word}'])
        })

        it('puts the word where a language\'s own sentence has its place', () => {
          const german = 'Unter dem Vogel steht {word} und ein zweites Wort, das nicht sicher gelesen wurde.'
          expect(groundFacts(noted(unsure), words => words === NOTE_NAME_WORD_UNSURE ? german : words))
            .toEqual(['Unter dem Vogel steht Psophodes und ein zweites Wort, das nicht sicher gelesen wurde.'])
        })

        it('is the English sentence where a translation has lost the place of the word', () => {
          const lost = 'Unter dem Vogel stehen zwei Wörter.'
          expect(groundFacts(noted(unsure), words => words === NOTE_NAME_WORD_UNSURE ? lost : words)).toEqual([told])
        })
      })

      // The kind for a name that a second book ties (answered on 14 December 2026).
      describe('a lettered name that a second book ties', () => {
        const tied: PlateNote = { kind: 'name-tie-other-book', name: 'Myzantha garrula', older: 'Gracula melanocephala' }
        const told = 'The plate letters this bird Myzantha garrula. A second book lists this plate under that name, beside the name '
          + 'Gracula melanocephala, whose second word is the second word of this card\'s scientific name. '
          + 'This card\'s scientific name as it is written today stands in neither book.'

        it('gives the lettered name and the name of the second book, and says that the card\'s name stands in neither book', () => {
          expect(groundFacts(noted(tied), english)).toEqual([told])
          expect(NOTE_NAME_TIE_OTHER_BOOK.match(/\{\w+\}/g)).toEqual(['{name}', '{older}'])
          // It does not say that the older name is the card's bird, or that a list of names has the lettered one.
          expect(told).not.toMatch(/older name of|Wikispecies|list of names/)
        })

        it('puts both names where a language\'s own sentence has their places', () => {
          const german = 'Ein zweites Buch führt diese Tafel als {name} auf, neben {older}.'
          expect(groundFacts(noted(tied), words => words === NOTE_NAME_TIE_OTHER_BOOK ? german : words))
            .toEqual(['Ein zweites Buch führt diese Tafel als Myzantha garrula auf, neben Gracula melanocephala.'])
        })

        it('is the English sentence where a translation has lost one of the two places', () => {
          const lost = 'Ein zweites Buch führt diese Tafel als {name} auf.'
          expect(groundFacts(noted(tied), words => words === NOTE_NAME_TIE_OTHER_BOOK ? lost : words)).toEqual([told])
        })
      })

      // The kind for a title that was read only in pieces, on a file whose own page names no bird (answered on 14 December 2026).
      describe('a title that was read only in pieces', () => {
        const noteOfIt: PlateNote =
          { kind: 'name-tie-pieces', pieces: 'CE … HALOPTERUS PEND … LI … ER', source: 'The Ibis, ser. 1, vol. 1' }
        const told = 'The title under the picture was read only in part: CE … HALOPTERUS PEND … LI … ER. '
          + 'The page of this scan names no bird. The name in full is from the page of another file of Wikimedia Commons'
          + ', which volunteers write; that page gives its source as The Ibis, ser. 1, vol. 1.'

        it('gives the pieces and the other page\'s source, and no name in full', () => {
          expect(groundFacts(noted(noteOfIt), english)).toEqual([told])
          expect(NOTE_NAME_TIE_PIECES.match(/\{\w+\}/g)).toEqual(['{pieces}', '{source}'])
          // It does not say that the two files show one plate, and it spells no name: the pieces are all it has of the title.
          expect(told).not.toMatch(/same (?:plate|print|picture)|one (?:plate|print)|Cephalopterus penduliger/i)
        })

        it('puts both where a language\'s own sentence has their places', () => {
          const german = 'Quelle der anderen Datei: {source}. Gelesen wurde vom Titel nur: {pieces}.'
          expect(groundFacts(noted(noteOfIt), words => words === NOTE_NAME_TIE_PIECES ? german : words))
            .toEqual(['Quelle der anderen Datei: The Ibis, ser. 1, vol. 1. Gelesen wurde vom Titel nur: CE … HALOPTERUS PEND … LI … ER.'])
        })

        it('is the English sentence where a translation has lost one of the two places', () => {
          const lost = 'Gelesen wurde vom Titel nur: {pieces}.'
          expect(groundFacts(noted(noteOfIt), words => words === NOTE_NAME_TIE_PIECES ? lost : words)).toEqual([told])
        })
      })

      // The kind for a maker whom the page of another file names (answered on 14 December 2026).
      describe('a maker whom the page of another file names', () => {
        const noteOfIt: PlateNote = { kind: 'maker-from-other-file', source: 'The Ibis, ser. 1, vol. 1' }
        const told = 'The page of this scan names no artist, and the line under the picture where such a print names who drew it '
          + 'could not be read. The credit\'s artist and the year of that artist\'s death are from the page of another file '
          + 'of Wikimedia Commons, which volunteers write; that page gives its source as The Ibis, ser. 1, vol. 1.'

        it('says where the artist and the year of death are from, with the other page\'s source', () => {
          expect(groundFacts(noted(noteOfIt), english)).toEqual([told])
          expect(NOTE_MAKER_FROM_OTHER_FILE.match(/\{\w+\}/g)).toEqual(['{source}'])
          // It does not say that the plate's own page gives the artist, or that the two files show one plate.
          expect(told).not.toMatch(/its page gives|same (?:plate|print|picture)|one (?:plate|print)/)
        })

        it('puts the source where a language\'s own sentence has its place', () => {
          const german = 'Künstler und Todesjahr stammen von der Seite einer anderen Datei, die als Quelle {source} nennt.'
          expect(groundFacts(noted(noteOfIt), words => words === NOTE_MAKER_FROM_OTHER_FILE ? german : words))
            .toEqual(['Künstler und Todesjahr stammen von der Seite einer anderen Datei, die als Quelle The Ibis, ser. 1, vol. 1 nennt.'])
        })

        it('is the English sentence where a translation has lost the place of the source', () => {
          const lost = 'Künstler und Todesjahr stammen von der Seite einer anderen Datei.'
          expect(groundFacts(noted(noteOfIt), words => words === NOTE_MAKER_FROM_OTHER_FILE ? lost : words)).toEqual([told])
        })
      })

      // The kind for a name tied in two steps through the plate's own book and a list of names (answered on 14 December 2026).
      describe('a name tied in two steps through the plate\'s own book and a list of names', () => {
        const noteOfIt: PlateNote = { kind: 'name-tie-book-list', name: 'Centropelma micropterum', earlier: 'Podiceps micropterus' }
        const told = 'The plate letters this bird Centropelma micropterum. Its own book gives Podiceps micropterus as the bird\'s '
          + 'earlier name, and Wikispecies, which volunteers write, lists that name for this card\'s bird; '
          + 'neither the plate nor its book has this card\'s scientific name.'

        it('gives the lettered name and the earlier name, and says what the book gives and what the list has', () => {
          expect(groundFacts(noted(noteOfIt), english)).toEqual([told])
          expect(NOTE_NAME_TIE_BOOK_LIST.match(/\{\w+\}/g)).toEqual(['{name}', '{earlier}'])
          // It does not say that Wikispecies lists the lettered name, or that the book has the card's name.
          expect(told).not.toMatch(/lists the name the plate letters|also gives it this card/)
        })

        it('puts the two names where a language\'s own sentence has their places', () => {
          const german = 'Das Buch nennt {earlier} als früheren Namen; die Tafel trägt {name}.'
          expect(groundFacts(noted(noteOfIt), words => words === NOTE_NAME_TIE_BOOK_LIST ? german : words))
            .toEqual(['Das Buch nennt Podiceps micropterus als früheren Namen; die Tafel trägt Centropelma micropterum.'])
        })

        it('is the English sentence where a translation has lost one of the two places', () => {
          const lost = 'Die Tafel trägt {name}.'
          expect(groundFacts(noted(noteOfIt), words => words === NOTE_NAME_TIE_BOOK_LIST ? lost : words)).toEqual([told])
        })

        // The kind's second form (answered on 15 December 2026): the book spells the earlier name's second word with
        // one letter more or less than the list does.
        describe('where the book spells the earlier name otherwise than the list does', () => {
          const spelled: PlateNote = { kind: 'name-tie-book-list', name: 'Blue Heron', earlier: 'Ardea cerulea', listed: 'Ardea caerulea' }
          const toldSpelled = 'The plate letters this bird Blue Heron. Its own book gives Ardea cerulea as the bird\'s earlier name, '
            + 'and Wikispecies, which volunteers write, lists Ardea caerulea for this card\'s bird; '
            + 'the book spells the name\'s second word otherwise than the list does, by one letter, and the two are taken for one word. '
            + 'Neither the plate nor its book has this card\'s scientific name.'

          it('gives both spellings and says that the two are taken for one word', () => {
            expect(groundFacts(noted(spelled), english)).toEqual([toldSpelled])
            expect(NOTE_NAME_TIE_BOOK_LIST_SPELLED.match(/\{\w+\}/g)).toEqual(['{name}', '{earlier}', '{listed}'])
            // It does not say that the list has the name as the book spells it.
            expect(toldSpelled).not.toMatch(/lists that name/)
            // Without the list's spelling the note is said in its first wording.
            expect(groundFacts(noted({ kind: 'name-tie-book-list', name: 'Blue Heron', earlier: 'Ardea cerulea' }), english))
              .toEqual([NOTE_NAME_TIE_BOOK_LIST.replace('{name}', 'Blue Heron').replace('{earlier}', 'Ardea cerulea')])
          })

          it('puts the three names where a language\'s own sentence has their places, and is English where one is lost', () => {
            const german = 'Wikispecies führt {listed}; das Buch nennt {earlier}, die Tafel trägt {name}.'
            expect(groundFacts(noted(spelled), words => words === NOTE_NAME_TIE_BOOK_LIST_SPELLED ? german : words))
              .toEqual(['Wikispecies führt Ardea caerulea; das Buch nennt Ardea cerulea, die Tafel trägt Blue Heron.'])
            const lost = 'Das Buch nennt {earlier}, die Tafel trägt {name}.'
            expect(groundFacts(noted(spelled), words => words === NOTE_NAME_TIE_BOOK_LIST_SPELLED ? lost : words)).toEqual([toldSpelled])
          })
        })
      })

      // The kind for a maker's years that rest on a name (answered on 14 December 2026).
      describe('a maker\'s years that rest on a name', () => {
        const noteOfIt: PlateNote = { kind: 'maker-years-by-name', name: 'J. Smit', did: 'lithographer' }
        const told = 'The plate letters J. Smit as its lithographer. The years in the credit are those that Wikimedia Commons, '
          + 'which volunteers write, gives for the person the credit names, whose page there lists the lettered name '
          + 'as another name of that person; no page of the plate\'s book says that the two are one person.'

        it('says whom the plate letters and as what, and where the years are from', () => {
          expect(groundFacts(noted(noteOfIt), english)).toEqual([told])
          expect(NOTE_MAKER_YEARS_BY_NAME.match(/\{\w+\}/g)).toEqual(['{name}', '{did}'])
          // It does not say that the lettered one is the person of the page, or that the line could not be read.
          expect(told).not.toMatch(/could not be read|is the same person|are one person, as/)
        })

        it('puts the name and what that one did where a language\'s own sentence has their places', () => {
          const german = 'Als {did} nennt die Tafel {name}; die Jahre stammen von einer Seite, die diesen Namen führt.'
          expect(groundFacts(noted(noteOfIt), words => words === NOTE_MAKER_YEARS_BY_NAME ? german : words))
            .toEqual(['Als lithographer nennt die Tafel J. Smit; die Jahre stammen von einer Seite, die diesen Namen führt.'])
        })

        it('is the English sentence where a translation has lost one of the two places', () => {
          const lost = 'Die Tafel nennt {name}.'
          expect(groundFacts(noted(noteOfIt), words => words === NOTE_MAKER_YEARS_BY_NAME ? lost : words)).toEqual([told])
        })
      })

      // The kind for a print that letters who put it on stone or engraved it, and nobody as having drawn it (answered on 14 December 2026).
      describe('a print that letters who put it on stone and nobody as having drawn it', () => {
        const noteOfIt: PlateNote = { kind: 'drawer-not-lettered', did: 'lithographer' }
        const told = 'The plate letters its lithographer and nobody as having drawn it; '
          + 'who drew the picture is not said.'

        it('says what the lettered one did and that who drew the picture is not said', () => {
          expect(groundFacts(noted(noteOfIt), english)).toEqual([told])
          expect(NOTE_DRAWER_NOT_LETTERED.match(/\{\w+\}/g)).toEqual(['{did}'])
          // It does not say that the lettered one drew the picture, and nothing of colouring where no quoted word bears it.
          expect(told).not.toMatch(/colou?red|also drew|who drew it/)
        })

        it('puts what that one did where a language\'s own sentence has its place', () => {
          const german = 'Die Tafel nennt nur: {did}.'
          expect(groundFacts(noted(noteOfIt), words => words === NOTE_DRAWER_NOT_LETTERED ? german : words))
            .toEqual(['Die Tafel nennt nur: lithographer.'])
        })

        it('is the English sentence where a translation has lost the place', () => {
          const lost = (words: string) => words === NOTE_DRAWER_NOT_LETTERED ? 'Die Tafel nennt niemanden.' : words
          expect(groundFacts(noted(noteOfIt), lost)).toEqual([told])
        })

        it('says that who coloured the print is not said either, where the note says that the print was coloured', () => {
          const coloured: PlateNote = { kind: 'drawer-not-lettered', did: 'engraver', coloured: true }
          const toldSo = 'The plate letters its engraver and nobody as having drawn it; '
            + 'who drew the picture and who coloured the print is not said.'
          expect(groundFacts(noted(coloured), english)).toEqual([toldSo])
          expect(NOTE_DRAWER_NOT_LETTERED_COLOURED.match(/\{\w+\}/g)).toEqual(['{did}'])
          expect(groundFacts(noted({ kind: 'drawer-not-lettered', did: 'engraver', coloured: false }), english))
            .toEqual(['The plate letters its engraver and nobody as having drawn it; who drew the picture is not said.'])
          // The first wording's translation is not used for this one: each is a row of its own.
          const first = (words: string) => words === NOTE_DRAWER_NOT_LETTERED ? 'Die Tafel nennt nur: {did}.' : words
          expect(groundFacts(noted(coloured), first)).toEqual([toldSo])
        })
      })

      // The kind for a name that a category and inferred data tie (answered on 14 December 2026).
      describe('a name that a category and inferred data tie', () => {
        const noteOfIt: PlateNote = { kind: 'name-tie-inferred', name: 'Ardea Maguari' }
        const told = 'The plate letters this bird Ardea Maguari. The page of this plate files it under this card\'s bird, and its '
          + 'structured data, which says of itself that it was inferred, says that it shows that bird; '
          + 'no page that was read says in a sentence that the lettered name is this card\'s bird.'

        it('gives the lettered name, and says what ties it and that no sentence says the tie', () => {
          expect(groundFacts(noted(noteOfIt), english)).toEqual([told])
          expect(NOTE_NAME_TIE_INFERRED.match(/\{\w+\}/g)).toEqual(['{name}'])
          // It does not say that the page gives the name in its own words, or that only a category ties the plate.
          expect(told).not.toMatch(/gives it this card|only a category/)
        })

        it('puts the name where a language\'s own sentence has its place', () => {
          const german = 'Die Tafel trägt den Namen {name}; nur abgeleitete Daten verbinden ihn mit dem Vogel der Karte.'
          expect(groundFacts(noted(noteOfIt), words => words === NOTE_NAME_TIE_INFERRED ? german : words))
            .toEqual(['Die Tafel trägt den Namen Ardea Maguari; nur abgeleitete Daten verbinden ihn mit dem Vogel der Karte.'])
        })

        it('is the English sentence where a translation has lost the place', () => {
          const lost = (words: string) => words === NOTE_NAME_TIE_INFERRED ? 'Nur abgeleitete Daten.' : words
          expect(groundFacts(noted(noteOfIt), lost)).toEqual([told])
        })

        it('says that the same data also names another bird under the lettered name, where the note names one', () => {
          const also: PlateNote = { kind: 'name-tie-inferred', name: 'Ardea Maguari', another: 'Maguari Stork' }
          const toldSo = told.replace('; no page that was read',
            '; the same data also names another bird, Maguari Stork, under the lettered name, and no page that was read')
          expect(groundFacts(noted(also), english)).toEqual([toldSo])
          expect(NOTE_NAME_TIE_INFERRED_ALSO.match(/\{\w+\}/g)).toEqual(['{name}', '{another}'])
          // The first wording's translation is not used for this one, and a translation that has lost a place is not used.
          const first = (words: string) => words === NOTE_NAME_TIE_INFERRED ? 'Die Tafel trägt {name}.' : words
          expect(groundFacts(noted(also), first)).toEqual([toldSo])
          const lost = (words: string) => words === NOTE_NAME_TIE_INFERRED_ALSO ? 'Die Tafel trägt {name}.' : words
          expect(groundFacts(noted(also), lost)).toEqual([toldSo])
        })
      })

      // The kind for small initials that two readings do not give alike (answered on 14 December 2026).
      describe('small initials that two readings do not give alike', () => {
        const noteOfIt: PlateNote = { kind: 'initials-not-read', where: 'above its title' }
        const told = 'The plate bears small initials above its title. Two readings do not give them alike, '
          + 'so they are not quoted here, and whose they are is not known.'

        it('says where the initials stand, that they are not quoted and that whose they are is not known', () => {
          expect(groundFacts(noted(noteOfIt), english)).toEqual([told])
          expect(NOTE_INITIALS_NOT_READ.match(/\{\w+\}/g)).toEqual(['{where}'])
          // It gives no letter of the initials, and says nothing of who made the plate.
          expect(told).not.toMatch(/[A-Z]\.|drew|engraved|artist/)
        })

        it('puts the place where a language\'s own sentence has its place', () => {
          const german = 'Die Tafel trägt kleine Initialen ({where}), die nicht sicher gelesen wurden.'
          expect(groundFacts(noted(noteOfIt), words => words === NOTE_INITIALS_NOT_READ ? german : words))
            .toEqual(['Die Tafel trägt kleine Initialen (above its title), die nicht sicher gelesen wurden.'])
        })

        it('is the English sentence where a translation has lost the place', () => {
          const lost = (words: string) => words === NOTE_INITIALS_NOT_READ ? 'Kleine Initialen.' : words
          expect(groundFacts(noted(noteOfIt), lost)).toEqual([told])
        })
      })

      // The kind for a name that one category of the page of another file of the same leaf ties (answered on 15 December 2026).
      describe('a name that one category of the page of another file of the same leaf ties', () => {
        const noteOfIt: PlateNote = { kind: 'name-tie-other-file-category', name: 'Cinereous Lark of Falklands Islands' }
        const told = 'The plate letters this bird Cinereous Lark of Falklands Islands and no scientific name. '
          + 'What ties it to this card\'s bird is one category: the page that Wikimedia Commons, which volunteers write, '
          + 'has for a picture of this same leaf of the book is filed under this card\'s scientific name. '
          + 'Nothing in print that was read gives the bird this card\'s name.'

        it('gives the lettered name, and says that one category of a page ties it and nothing in print', () => {
          expect(groundFacts(noted(noteOfIt), english)).toEqual([told])
          expect(NOTE_NAME_TIE_OTHER_FILE_CATEGORY.match(/\{\w+\}/g)).toEqual(['{name}'])
          // It does not say that the plate's own page files it, or that a book gives the name.
          expect(told).not.toMatch(/page of this plate|its own book/)
        })

        it('puts the name where a language\'s own sentence has its place', () => {
          const german = 'Die Tafel nennt {name}; nur eine Kategorie verbindet ihn mit dem Vogel.'
          expect(groundFacts(noted(noteOfIt), words => words === NOTE_NAME_TIE_OTHER_FILE_CATEGORY ? german : words))
            .toEqual(['Die Tafel nennt Cinereous Lark of Falklands Islands; nur eine Kategorie verbindet ihn mit dem Vogel.'])
        })

        it('is the English sentence where a translation has lost the place', () => {
          const lost = (words: string) => words === NOTE_NAME_TIE_OTHER_FILE_CATEGORY ? 'Nur eine Kategorie.' : words
          expect(groundFacts(noted(noteOfIt), lost)).toEqual([told])
        })
      })

      // The kind for a year that the page gives with the day and the hour of the file's own data (answered on 14 December 2026).
      describe('a year that the page gives with the day and the hour of the file\'s own data', () => {
        const dated: PlateNote = { kind: 'year-with-file-time' }
        const told = 'The page of this plate gives its year with a day and an hour that are those of the data stored in the picture file; '
          + 'the plate\'s own year was read nowhere else.'

        it('says that the day and the hour are the file\'s and that the year was read nowhere else, and gives no day and no hour', () => {
          expect(groundFacts(noted(dated), english)).toEqual([told])
          expect(NOTE_YEAR_WITH_FILE_TIME.match(/\{\w+\}/g)).toBeNull()
          expect(told).not.toMatch(/\d/)
        })

        it('is said in a language\'s own sentence', () => {
          const german = 'Die Seite nennt das Jahr mit Tag und Uhrzeit der Datei.'
          expect(groundFacts(noted(dated), words => words === NOTE_YEAR_WITH_FILE_TIME ? german : words)).toEqual([german])
        })
      })

      // The kind for a file whose embedded data name a program while its page says nothing of a change (answered on 13 December 2026).
      describe('a file whose embedded data name a program while its page says nothing of a change', () => {
        const rows = 'Software used: A Photo Editor 10.0; File change date and time: 13:50, 23 November 2022'
        const data: PlateNote = { kind: 'file-data-software', rows }
        const told = `The page of this plate shows data stored in the picture file (${rows}) and says nothing of a change to the picture.`

        it('gives the rows of the file\'s data, each in its own words, and says that the page says nothing of a change', () => {
          expect(groundFacts(noted(data), english)).toEqual([told])
          expect(NOTE_FILE_DATA_SOFTWARE.match(/\{\w+\}/g)).toEqual(['{rows}'])
        })

        it('says neither that the picture was changed, nor that it was not, nor that it was looked at', () => {
          expect(NOTE_FILE_DATA_SOFTWARE).not.toMatch(/was changed|not changed|unchanged|looked|sign of|retouch|edited/i)
        })

        it('puts the rows where a language\'s own sentence has their place', () => {
          const german = 'Die Seite zeigt Daten der Bilddatei: {rows}.'
          expect(groundFacts(noted(data), words => words === NOTE_FILE_DATA_SOFTWARE ? german : words))
            .toEqual([`Die Seite zeigt Daten der Bilddatei: ${rows}.`])
        })

        it('is the English sentence where a translation has lost the place of the rows', () => {
          const lost = 'Die Seite zeigt Daten der Bilddatei.'
          expect(groundFacts(noted(data), words => words === NOTE_FILE_DATA_SOFTWARE ? lost : words)).toEqual([told])
        })
      })

      // The kind for a name that a printed catalogue's list of names ties, against the page of the scan (answered on 14 December 2026).
      describe('a name that a printed catalogue\'s list of names ties, against the page of the scan', () => {
        const tied: PlateNote = {
          kind: 'name-tie-catalogue', name: 'Le Butor de Wilson', first: 'Ardea minor', other: 'Ixobrychus exilis',
        }
        const told = 'The plate letters this bird Le Butor de Wilson. A printed catalogue of bird names has a name of this print in one '
          + 'list of names with Ardea minor, which Wikispecies gives as the name this card\'s species was first described under. The '
          + 'page of the scan names another species for the print, Ixobrychus exilis. The catalogue is quoted as a machine read its '
          + 'scan, the last step rests on Wikispecies, which volunteers write, and no present-day authority was asked.'

        it('says what the print letters, what the catalogue and Wikispecies say, what the scan\'s page names, and what it rests on', () => {
          expect(groundFacts(noted(tied), english)).toEqual([told])
          expect(NOTE_NAME_TIE_CATALOGUE.match(/\{\w+\}/g)).toEqual(['{name}', '{first}', '{other}'])
          expect(told).toMatch(/as a machine read its scan/)
          expect(told).toMatch(/rests on Wikispecies, which volunteers write/)
          expect(told).toMatch(/no present-day authority was asked/)
        })

        it('does not say that the print shows this card\'s bird, or another bird, for certain', () => {
          expect(NOTE_NAME_TIE_CATALOGUE).not.toMatch(/shows|certain|is this card's bird|the same bird/i)
        })

        it('puts the three names where a language wants them, and does not use a translation that has lost one', () => {
          const into = (translated: string) => groundFacts(noted(tied), words => words === NOTE_NAME_TIE_CATALOGUE ? translated : words)

          expect(into('Seite: {other}; Liste: {first}; Druck: {name}.'))
            .toEqual(['Seite: Ixobrychus exilis; Liste: Ardea minor; Druck: Le Butor de Wilson.'])
          expect(into('Liste: {first}; Druck: {name}.')).toEqual([told])
          expect(into('Seite: {other}; Druck: {name}.')).toEqual([told])
          expect(into('Seite: {other}; Liste: {first}.')).toEqual([told])
        })
      })

      // The kind for a year that the page gives only as a span (answered on 14 December 2026).
      describe('a year that the page gives only as a span', () => {
        const span: PlateNote = { kind: 'year-in-a-span', from: '1800', to: '1899', who: 'Ann Example' }
        const told = 'The page of this plate dates the print only between 1800 and 1899, and the one year is not known. The year in this '
          + 'credit is no year of the print: it is the year the page gives for the death of Ann Example, whom it names as an artist.'

        it('says the span, that the one year is not known, and what the year in the credit is', () => {
          expect(groundFacts(noted(span), english)).toEqual([told])
          expect(NOTE_YEAR_IN_A_SPAN.match(/\{\w+\}/g)).toEqual(['{from}', '{to}', '{who}'])
          expect(told).toMatch(/no year of the print/)
        })

        it('puts the two years and the name where a language wants them, and does not use a translation that has lost one', () => {
          const into = (translated: string) => groundFacts(noted(span), words => words === NOTE_YEAR_IN_A_SPAN ? translated : words)

          expect(into('Tod von {who}; Druck zwischen {from} und {to}.')).toEqual(['Tod von Ann Example; Druck zwischen 1800 und 1899.'])
          expect(into('Druck zwischen {from} und {to}.')).toEqual([told])
          expect(into('Tod von {who}; Druck nach {from}.')).toEqual([told])
        })
      })

      // The kind for a maker whom the drawing's own signature names where the page names nobody (answered on 14 December 2026).
      describe('a maker whom the drawing\'s own signature names where the page names nobody', () => {
        const signed: PlateNote = { kind: 'maker-by-signature', name: 'Example' }
        const told = 'The page of this plate names no one who drew it. The drawing is signed Example, and the credit names the one of '
          + 'that name whose own page at Wikimedia Commons was read for who that was and for the year of death.'

        it('says that the page names nobody, that the drawing is signed, and whose page was read', () => {
          expect(groundFacts(noted(signed), english)).toEqual([told])
          expect(NOTE_MAKER_BY_SIGNATURE.match(/\{\w+\}/g)).toEqual(['{name}'])
        })

        it('puts the signature\'s word where a language wants it, and does not use a translation that has lost it', () => {
          const into = (translated: string) => groundFacts(noted(signed), words => words === NOTE_MAKER_BY_SIGNATURE ? translated : words)

          expect(into('Die Zeichnung ist mit {name} signiert.')).toEqual(['Die Zeichnung ist mit Example signiert.'])
          expect(into('Die Zeichnung ist signiert.')).toEqual([told])
        })
      })

      // The kind for a dedication by the holder beside the plate's own ground (answered on 14 December 2026).
      describe('a dedication by the holder beside the plate\'s own ground', () => {
        const dedicated: PlateNote = { kind: 'dedication-beside-ground', holder: 'Example Town Museum' }
        const told = 'The page of this plate states a dedication to the public domain (CC0) by Example Town Museum, the institution the '
          + 'file comes from. The plate does not stand on that dedication: it stands on its own ground, which this credit gives.'

        it('says whose dedication the page states, and that the plate stands on its own ground', () => {
          expect(groundFacts(noted(dedicated), english)).toEqual([told])
          expect(NOTE_DEDICATION_BESIDE_GROUND.match(/\{\w+\}/g)).toEqual(['{holder}'])
          expect(told).toMatch(/does not stand on that dedication/)
        })

        it('puts the holder where a language wants it, and does not use a translation that has lost it', () => {
          const into = (translated: string) =>
            groundFacts(noted(dedicated), words => words === NOTE_DEDICATION_BESIDE_GROUND ? translated : words)

          expect(into('Widmung von {holder}; die Tafel steht auf eigenem Grund.'))
            .toEqual(['Widmung von Example Town Museum; die Tafel steht auf eigenem Grund.'])
          expect(into('Die Tafel steht auf eigenem Grund.')).toEqual([told])
        })
      })

      // The kind for a licence that the page's box and the review state while the description names another version
      // (answered on 14 December 2026).
      describe('a licence whose other version the description names', () => {
        const described: PlateNote = { kind: 'licence-version-described', stated: 'CC BY 2.0', described: 'CC BY 4.0' }
        const told = 'The page of this plate states CC BY 2.0 in its licence box, and the review of the file there says that this '
          + 'licence was confirmed at the place the file came from. The description that came with the file names another version, '
          + 'CC BY 4.0. This credit gives the licence of the box and of the review.'

        it('says what the box states, what the review says, what the description names and which the credit gives', () => {
          expect(groundFacts(noted(described), english)).toEqual([told])
          expect(NOTE_LICENCE_VERSION_DESCRIBED.match(/\{\w+\}/g)).toEqual(['{stated}', '{described}'])
          expect(told).toMatch(/This credit gives the licence of the box and of the review/)
        })

        it('does not say which of the two versions was meant', () => {
          expect(NOTE_LICENCE_VERSION_DESCRIBED).not.toMatch(/meant|right|wrong|mistake|error|in fact/i)
        })

        it('puts the two licences where a language wants them, and does not use a translation that has lost one', () => {
          const into = (translated: string) =>
            groundFacts(noted(described), words => words === NOTE_LICENCE_VERSION_DESCRIBED ? translated : words)

          expect(into('Beschreibung: {described}; Kasten: {stated}.')).toEqual(['Beschreibung: CC BY 4.0; Kasten: CC BY 2.0.'])
          expect(into('Kasten: {stated}.')).toEqual([told])
          expect(into('Beschreibung: {described}.')).toEqual([told])
        })
      })

      // The kind for small lines of a print that were each read with a letter in doubt (answered on 14 December 2026).
      describe('small lines beside the line of the one the credit names, each read with a letter in doubt', () => {
        const doubted: PlateNote = { kind: 'maker-lines-in-doubt', did: 'engraver and printer' }
        const told = 'Beside the line of the one this credit names, the print letters its engraver and printer in small lines that were '
          + 'each read with a letter in doubt. The credit names nobody from those lines.'

        it('says whose lines the print also letters, that each was read with doubt, and that the credit names nobody from them', () => {
          expect(groundFacts(noted(doubted), english)).toEqual([told])
          expect(NOTE_MAKER_LINES_IN_DOUBT.match(/\{\w+\}/g)).toEqual(['{did}'])
          expect(told).toMatch(/The credit names nobody from those lines/)
        })

        it('puts what they did where a language wants it, and does not use a translation that has lost it', () => {
          const into = (translated: string) =>
            groundFacts(noted(doubted), words => words === NOTE_MAKER_LINES_IN_DOUBT ? translated : words)

          expect(into('Kleine Zeilen: {did}; niemand genannt.')).toEqual(['Kleine Zeilen: engraver and printer; niemand genannt.'])
          expect(into('Kleine Zeilen; niemand genannt.')).toEqual([told])
        })
      })

      // The kind for a maker named by the page where the print's own small lines were not read (answered on 14 December 2026).
      describe('a maker named by the page where the print\'s two small lines were not read for certain', () => {
        const byPage: PlateNote = { kind: 'maker-by-page-lines-unread', did: 'engraver' }
        const told = 'The print has two small lines under its picture, and neither was read for certain; one of them is its engraver\'s. '
          + 'The credit names the one whom the page of this plate names as having drawn it.'

        it('says that neither line was read for certain, whose one of them is, and whom the credit names', () => {
          expect(groundFacts(noted(byPage), english)).toEqual([told])
          expect(NOTE_MAKER_BY_PAGE_LINES_UNREAD.match(/\{\w+\}/g)).toEqual(['{did}'])
          expect(told).toMatch(/whom the page of this plate names as having drawn it/)
        })

        it('puts whose line it is where a language wants it, and does not use a translation that has lost it', () => {
          const into = (translated: string) =>
            groundFacts(noted(byPage), words => words === NOTE_MAKER_BY_PAGE_LINES_UNREAD ? translated : words)

          expect(into('Zwei kleine Zeilen, eine davon: {did}.')).toEqual(['Zwei kleine Zeilen, eine davon: engraver.'])
          expect(into('Zwei kleine Zeilen.')).toEqual([told])
        })
      })

      // The kind for a year of which the page does not say what it is the year of (answered on 15 December 2026).
      describe('a year of which the page does not say whether it is the plate\'s or its volume\'s', () => {
        const year: PlateNote = { kind: 'year-plate-or-volume' }
        const told = 'The date in the credit is the one its page gives; that page does not say whether it is the year of the plate itself '
          + 'or of the volume the plate is in, and the print letters no year.'

        it('says whose date it is, what the page does not say and that the print letters no year', () => {
          expect(groundFacts(noted(year), english)).toEqual([told])
          expect(NOTE_YEAR_PLATE_OR_VOLUME.match(/\{\w+\}/g)).toBeNull()
          // It does not say that the plate was printed in that year, and names no volume.
          expect(told).not.toMatch(/was printed in|printed in \d|published in|\d{4}/)
        })

        it('is said in a language\'s own words where the language has them', () => {
          const german = 'Das Jahr ist das der Seite; ob es das Jahr der Tafel oder ihres Bandes ist, sagt die Seite nicht.'
          expect(groundFacts(noted(year), words => words === NOTE_YEAR_PLATE_OR_VOLUME ? german : words)).toEqual([german])
        })

        it('stands with the other notes of the credit, in the credit\'s order', () => {
          const tied: PlateNote = { kind: 'name-tie-list', name: 'Parus montanus' }
          const tiedTold = 'The plate letters this bird Parus montanus, a name that Wikispecies, which volunteers write, '
            + 'lists for this card\'s bird.'
          expect(groundFacts(noted(tied, year), english)).toEqual([tiedTold, told])
        })
      })

      // The kind for one numbered figure of a sheet of several (answered on 15 December 2026).
      describe('one numbered figure of a sheet of several', () => {
        const second: PlateNote = { kind: 'one-figure-of-several', figure: '2', figures: '5' }
        const told = 'This picture is figure 2 of the 5 on its sheet; the print letters the others with other names, and it was not '
          + 'read which of them are races of this card\'s bird and which are another kind of bird.'

        it('says which figure of how many the picture is, and what was not read of the others', () => {
          expect(groundFacts(noted(second), english)).toEqual([told])
          expect(NOTE_ONE_FIGURE_OF_SEVERAL.match(/\{\w+\}/g)).toEqual(['{figure}', '{figures}'])
          // It does not say of another figure that it is, or is not, this card's bird, and gives no name.
          expect(told).not.toMatch(/is a race|are races of this card's bird\.|is another kind|is not|Parus|Poecile/)
        })

        it('puts both numbers where a language\'s own sentence has their places', () => {
          const german = 'Dieses Bild ist Figur {figure} von {figures} auf dem Blatt.'
          expect(groundFacts(noted(second), words => words === NOTE_ONE_FIGURE_OF_SEVERAL ? german : words))
            .toEqual(['Dieses Bild ist Figur 2 von 5 auf dem Blatt.'])
        })

        it('is the English sentence where a translation has lost one of the two places', () => {
          const lost = 'Dieses Bild ist Figur {figure} auf dem Blatt.'
          expect(groundFacts(noted(second), words => words === NOTE_ONE_FIGURE_OF_SEVERAL ? lost : words)).toEqual([told])
        })

        it('stands beside the names of the sheet\'s other birds, which the credit gives in a line of its own', () => {
          const credit = { ...noted(second), also: ['Parus salicarius', 'Parus borealis'] }
          expect(groundFacts(credit, english)).toEqual([told])
        })
      })

      // The second wording of a maker's line that was not read for certain (answered on 15 December 2026).
      describe('a maker\'s line of which what was read for certain fits none of the credited names', () => {
        const unsure: PlateNote = { kind: 'maker-unsure', role: 'author' }
        const none: PlateNote = { kind: 'maker-unsure', role: 'author', fitsNone: true }
        const lead = 'The print names its maker in a line that could not be read for certain, so the credit names the author its page gives'
        const first = lead + '.'
        const told = lead + '; the letters that two readings of that line are both sure of fit none of the names in the credit.'

        it('says the first wording and, after it, that the letters read for certain fit none of the names in the credit', () => {
          expect(groundFacts(noted(none), english)).toEqual([told])
          expect(groundFacts(noted(unsure), english)).toEqual([first])
          expect(told.startsWith(first.slice(0, -1) + '; ')).toBeTrue()
          expect(NOTE_MAKER_UNSURE_FITS_NONE.match(/\{\w+\}/g)).toEqual(['{role}'])
          // It gives no letter of the line and names nobody as the maker.
          expect(told).not.toMatch(/painted by|drawn by|"|pinx|del\./)
        })

        it('puts what the page says the credited one is where a language\'s own sentence has its place', () => {
          const german = 'Die Zeile passt zu keinem Namen; genannt wird, wen die Seite als {role} angibt.'
          expect(groundFacts(noted(none), words => words === NOTE_MAKER_UNSURE_FITS_NONE ? german : words))
            .toEqual(['Die Zeile passt zu keinem Namen; genannt wird, wen die Seite als author angibt.'])
        })

        it('is the English sentence where a translation has lost the place', () => {
          const lost = 'Die Zeile passt zu keinem Namen.'
          expect(groundFacts(noted(none), words => words === NOTE_MAKER_UNSURE_FITS_NONE ? lost : words)).toEqual([told])
        })
      })

      // The kind for what the page says of the one its author field names, where the credit names nobody (answered on
      // 15 December 2026).
      describe('what the page says of the one its author field names, where the credit names nobody', () => {
        const named: PlateNote = { kind: 'author-not-credited', author: 'Carl Sample', called: 'lithographer and printer' }
        const told = 'The page of this plate names Carl Sample as its author and describes that one as "lithographer and printer"; '
          + 'it does not say what that one did for this plate. A small line on the print, which two readings take for a printer\'s line, '
          + 'could not be read for certain. Who drew the bird is not known.'

        it('gives the name and the page\'s words for what that one is, and says that who drew the bird is not known', () => {
          expect(groundFacts(noted(named), english)).toEqual([told])
          expect(NOTE_AUTHOR_NOT_CREDITED.match(/\{\w+\}/g)).toEqual(['{author}', '{called}'])
          // It does not say that the named one drew, engraved, lithographed or printed the plate, or that they did not.
          expect(NOTE_AUTHOR_NOT_CREDITED).not.toMatch(/drew the plate|drawn by|engraved|lithographed|printed (?:by|the|this)|did not/)
        })

        it('puts both where a language\'s own sentence has their places', () => {
          const german = 'Die Seite nennt {author} als Urheber und beschreibt ihn als „{called}“.'
          expect(groundFacts(noted(named), words => words === NOTE_AUTHOR_NOT_CREDITED ? german : words))
            .toEqual(['Die Seite nennt Carl Sample als Urheber und beschreibt ihn als „lithographer and printer“.'])
        })

        it('is the English sentence where a translation has lost one of the two places', () => {
          const lost = 'Die Seite nennt {author} als Urheber.'
          expect(groundFacts(noted(named), words => words === NOTE_AUTHOR_NOT_CREDITED ? lost : words)).toEqual([told])
        })
      })

      // The kind for which figure of a sheet is the card's bird, and what that rests on (answered on 15 December 2026).
      describe('which figure of a sheet of two kinds the picture shows', () => {
        const byOrder: PlateNote = { kind: 'which-figure', figure: 'lower', by: 'order' }
        const byPage: PlateNote = { kind: 'which-figure', figure: 'left', by: 'page' }

        it('says by the order of the print\'s two lines that the figure is taken for the card\'s bird, and never that it is', () => {
          expect(groundFacts(noted(byOrder), english)).toEqual([
            'The sheet shows two birds of two kinds and letters a name for each, on two lines without figure numbers. The picture '
            + 'shows the lower bird, which is taken for this card\'s bird by the order of the two lines alone: no word that was read '
            + 'says which figure is which. The other bird is not in the picture.'])
          expect(NOTE_WHICH_FIGURE.match(/\{\w+\}/g)).toEqual(['{figure}'])
          expect(NOTE_WHICH_FIGURE).toMatch(/is taken for this card's bird by the order of the two lines alone/)
          expect(NOTE_WHICH_FIGURE).not.toMatch(/bird, which is this card's bird|shows this card's bird|for certain/)
        })

        it('says by the page that the page of the plate names the figure as the card\'s bird', () => {
          expect(groundFacts(noted(byPage), english)).toEqual([
            'The sheet shows birds of two kinds, and its lettering does not say which figure is which. The picture shows the left bird, '
            + 'which the page of this plate names as this card\'s bird. The other bird is not in the picture.'])
          expect(NOTE_WHICH_FIGURE_PAGE.match(/\{\w+\}/g)).toEqual(['{figure}'])
        })

        it('says in both that the other bird is not in the picture', () => {
          for (const sentence of [NOTE_WHICH_FIGURE, NOTE_WHICH_FIGURE_PAGE])
            expect(sentence).toMatch(/The other bird is not in the picture\.$/)
        })

        it('puts the figure where a language\'s own sentence has its place, and is English where the place is lost', () => {
          const german = 'Das Bild zeigt den Vogel, der hier steht: {figure}.'
          expect(groundFacts(noted(byPage), words => words === NOTE_WHICH_FIGURE_PAGE ? german : words))
            .toEqual(['Das Bild zeigt den Vogel, der hier steht: left.'])
          expect(groundFacts(noted(byOrder), words => words === NOTE_WHICH_FIGURE ? 'Das Bild zeigt einen der beiden Vögel.' : words))
            .toEqual([groundFacts(noted(byOrder), english)[0]])
        })
      })

      // The kind's form for a sheet of more than two names, or of more figures than names (answered on 16 December 2026):
      // which figure the picture shows rests on the order of the names and of the figures.
      describe('which figure of a sheet of several the picture shows, by the order of the names and of the figures', () => {
        const byNames: FigureByNames = { kind: 'which-figure', figure: 'middle left', by: 'names', birds: '4', kinds: '3' }
        const ofFour: PlateCredit = { ...published, notes: [byNames] }

        it('says how many birds of how many kinds the sheet shows, which figure the picture shows and what that rests on', () => {
          expect(groundFacts(ofFour, english)).toEqual([
            'The sheet shows 4 birds of 3 kinds and letters their names without figure numbers. The picture shows the middle left '
            + 'bird, which is taken for this card\'s bird by the order of the names and of the figures alone: nothing else on the '
            + 'sheet says which figure is which. The other birds are not in the picture.'])
          expect(NOTE_WHICH_FIGURE_NAMES.match(/\{\w+\}/g)).toEqual(['{birds}', '{kinds}', '{figure}'])
        })

        it('says that the figure is taken for the card\'s bird, never that it is, and tells no figure by its plumage', () => {
          expect(NOTE_WHICH_FIGURE_NAMES).toMatch(/is taken for this card's bird by the order of the names and of the figures alone/)
          expect(NOTE_WHICH_FIGURE_NAMES).toMatch(/nothing else on the sheet says which figure is which/)
          expect(NOTE_WHICH_FIGURE_NAMES).not.toMatch(/bird, which is this card's bird|shows this card's bird|for certain|plumage|colou?r/)
          expect(NOTE_WHICH_FIGURE_NAMES).toMatch(/The other birds are not in the picture\.$/)
        })

        it('is another sentence than the two of the kind\'s other forms, which stand as they were', () => {
          const byOrder: PlateNote = { kind: 'which-figure', figure: 'lower', by: 'order' }
          const byPage: PlateNote = { kind: 'which-figure', figure: 'left', by: 'page' }
          expect(groundFacts(noted(byOrder), english)[0]).toContain('by the order of the two lines alone')
          expect(groundFacts(noted(byPage), english)[0]).toContain('which the page of this plate names')
          expect(groundFacts(ofFour, english)[0]).not.toContain('two lines')
        })

        it('puts each of its three values where a language\'s own sentence has its place, and is English where a place is lost', () => {
          const german = 'Das Blatt zeigt {birds} Vögel aus {kinds} Arten; das Bild zeigt den Vogel, der hier steht: {figure}.'
          expect(groundFacts(ofFour, words => words === NOTE_WHICH_FIGURE_NAMES ? german : words))
            .toEqual(['Das Blatt zeigt 4 Vögel aus 3 Arten; das Bild zeigt den Vogel, der hier steht: middle left.'])
          const losses = ['Das Blatt zeigt {birds} Vögel; das Bild zeigt: {figure}.', 'Das Blatt zeigt {birds} Vögel aus {kinds} Arten.']
          for (const lost of losses)
            expect(groundFacts(ofFour, words => words === NOTE_WHICH_FIGURE_NAMES ? lost : words))
              .toEqual([groundFacts(ofFour, english)[0]])
        })
      })

      // The kind for a book that says its stones were drawn by the lettered maker or under that maker's direction
      // (answered on 15 December 2026).
      describe('a book that says its stones were drawn by the lettered maker or under that maker\'s direction', () => {
        const plain: PlateNote = { kind: 'maker-or-direction', maker: 'Example' }
        const thanked: PlateNote = { kind: 'maker-or-direction', maker: 'Example', assistant: true }

        it('says what the book says, and that whose hand drew the stone of this plate is not said', () => {
          expect(groundFacts(noted(plain), english)).toEqual([
            'The print letters Example as its maker, and the credit names that one. The plate\'s own book says that its stones were drawn '
            + 'either by that maker or under that maker\'s direction, so whose hand drew the stone of this plate is not said.'])
          expect(NOTE_MAKER_OR_DIRECTION.match(/\{\w+\}/g)).toEqual(['{maker}'])
        })

        it('says that the book thanks an assistant where its quoted words do, and names none', () => {
          expect(groundFacts(noted(thanked), english)).toEqual([
            'The print letters Example as its maker, and the credit names that one. The plate\'s own book says that its stones were drawn '
            + 'either by that maker or under that maker\'s direction, and thanks that maker and an assistant, so whose hand drew the stone '
            + 'of this plate is not said.'])
          expect(NOTE_MAKER_OR_DIRECTION_ASSISTANT.match(/\{\w+\}/g)).toEqual(['{maker}'])
          expect(NOTE_MAKER_OR_DIRECTION).not.toMatch(/assistant/)
        })

        it('puts the name where a language\'s own sentence has its place, and is English where the place is lost', () => {
          const german = 'Der Druck nennt {maker}; wessen Hand den Stein zeichnete, ist nicht gesagt.'
          expect(groundFacts(noted(plain), words => words === NOTE_MAKER_OR_DIRECTION ? german : words))
            .toEqual(['Der Druck nennt Example; wessen Hand den Stein zeichnete, ist nicht gesagt.'])
          const lost = 'Wessen Hand den Stein zeichnete, ist nicht gesagt.'
          expect(groundFacts(noted(thanked), words => words === NOTE_MAKER_OR_DIRECTION_ASSISTANT ? lost : words))
            .toEqual([groundFacts(noted(thanked), english)[0]])
        })
      })

      // The second form of a name that the plate's own book ties (answered on 15 December 2026): the book's list of
      // names gives the card's species word under another genus and in another spelling.
      describe('a name that the plate\'s own book ties through a name of its list under another genus', () => {
        const under: PlateNote = { kind: 'name-tie-book', name: 'Ardea minor', under: 'Ardea lentiginosns' }
        const told = 'The plate letters this bird Ardea minor. The list of names in its own book\'s account of the bird has Ardea '
          + 'lentiginosns: the species word of this card\'s scientific name, under another genus and in another spelling. The list was '
          + 'read in the text of the scan as a machine read it; the printed page itself was not read.'

        it('gives both names, and says that the list was read as a machine read it and the printed page was not', () => {
          expect(groundFacts(noted(under), english)).toEqual([told])
          expect(NOTE_NAME_TIE_BOOK_UNDER.match(/\{\w+\}/g)).toEqual(['{name}', '{under}'])
          expect(NOTE_NAME_TIE_BOOK_UNDER).not.toMatch(/also gives it this card's scientific name/)
        })

        it('is the first wording for a note without such a name', () => {
          expect(groundFacts(noted({ kind: 'name-tie-book', name: 'Ardea minor' }), english))
            .toEqual(['The plate letters this bird Ardea minor, and its own book also gives it this card\'s scientific name.'])
        })

        it('puts both where a language\'s own sentence has their places, and is English where one is lost', () => {
          const german = 'Die Tafel nennt {name}; die Liste des Buches hat {under}.'
          expect(groundFacts(noted(under), words => words === NOTE_NAME_TIE_BOOK_UNDER ? german : words))
            .toEqual(['Die Tafel nennt Ardea minor; die Liste des Buches hat Ardea lentiginosns.'])
          expect(groundFacts(noted(under), words => words === NOTE_NAME_TIE_BOOK_UNDER ? 'Die Tafel nennt {name}.' : words)).toEqual([told])
        })
      })

      // The third form of a name that the plate's own book ties (answered on 17 December 2026): the plate letters an
      // English name of its time, and its own book gives the plate's figures under the card's English name.
      describe('a name that the plate\'s own book ties by the card\'s English name', () => {
        const byEnglish: PlateNote = { kind: 'name-tie-book', name: 'Stake-driver', english: 'American Bittern' }
        const told = 'The plate letters this bird Stake-driver. Its own book gives the plate\'s figures under this card\'s English '
          + 'name, American Bittern, and calls the bird by either name. The book\'s scientific name for the bird is under another '
          + 'genus, and neither the plate nor its book has this card\'s scientific name. The book is quoted as a machine read its scan.'

        it('gives both English names and no scientific name, and does not say that the book\'s name is the card\'s bird', () => {
          expect(groundFacts(noted(byEnglish), english)).toEqual([told])
          expect(NOTE_NAME_TIE_BOOK_ENGLISH.match(/\{\w+\}/g)).toEqual(['{name}', '{english}'])
          expect(NOTE_NAME_TIE_BOOK_ENGLISH).not.toMatch(/also gives it this card's scientific name|is th(?:is|e) card's bird/)
        })

        it('is the first wording for a note without the card\'s English name, and the second for a name of the book\'s list', () => {
          expect(groundFacts(noted({ kind: 'name-tie-book', name: 'Stake-driver' }), english))
            .toEqual(['The plate letters this bird Stake-driver, and its own book also gives it this card\'s scientific name.'])
          expect(groundFacts(noted({ kind: 'name-tie-book', name: 'Ardea minor', under: 'Ardea lentiginosns' }), english)[0])
            .toMatch(/^The plate letters this bird Ardea minor\. The list of names in its own book's account of the bird has Ardea lentiginosns/)
        })

        it('puts both English names where a language\'s own sentence has their places, and is English where one is lost', () => {
          const german = 'Die Tafel nennt {name}; ihr Buch führt die Figuren unter {english}.'
          expect(groundFacts(noted(byEnglish), words => words === NOTE_NAME_TIE_BOOK_ENGLISH ? german : words))
            .toEqual(['Die Tafel nennt Stake-driver; ihr Buch führt die Figuren unter American Bittern.'])
          const lost = 'Die Tafel nennt {name} allein.'
          expect(groundFacts(noted(byEnglish), words => words === NOTE_NAME_TIE_BOOK_ENGLISH ? lost : words)).toEqual([told])
        })
      })

      // The fourth form of a name that the plate's own book ties (answered on 17 December 2026): the index of the book
      // sets the lettered name beside one scientific name, and its printed line was read once.
      describe('a name that the index of the plate\'s own book ties, whose printed line was read once', () => {
        const byIndex: PlateNote = { kind: 'name-tie-book', name: 'Carol the Meadow Lark', index: true }
        const told = 'The plate letters this bird Carol the Meadow Lark and no scientific name. The index of its own book sets that '
          + 'name beside one scientific name, which the text of the scan, as a machine read it, has with a slip in the genus. The '
          + 'picture of the index\'s leaf prints it as this card\'s scientific name; that printed line was read once.'

        it('says which name the plate letters, where the slip is, and that the printed line was read once', () => {
          expect(groundFacts(noted(byIndex), english)).toEqual([told])
          expect(NOTE_NAME_TIE_BOOK_INDEX.match(/\{\w+\}/g)).toEqual(['{name}'])
          // It gives neither the machine's word nor a scientific name, and does not say that a reading was made twice.
          expect(NOTE_NAME_TIE_BOOK_INDEX).not.toMatch(/Stumella|Sturnella|read twice|two readings/)
        })

        it('is the first wording for a note without the index', () => {
          expect(groundFacts(noted({ kind: 'name-tie-book', name: 'Carol the Meadow Lark' }), english))
            .toEqual(['The plate letters this bird Carol the Meadow Lark, and its own book also gives it this card\'s scientific name.'])
        })

        it('puts the lettered name where a language\'s own sentence of the index has its place, and is English where it is lost', () => {
          const german = 'Die Tafel nennt {name}; das Register des Buches wurde einmal gelesen.'
          expect(groundFacts(noted(byIndex), words => words === NOTE_NAME_TIE_BOOK_INDEX ? german : words))
            .toEqual(['Die Tafel nennt Carol the Meadow Lark; das Register des Buches wurde einmal gelesen.'])
          const lost = 'Das Register des Buches wurde einmal gelesen.'
          expect(groundFacts(noted(byIndex), words => words === NOTE_NAME_TIE_BOOK_INDEX ? lost : words)).toEqual([told])
        })
      })

      // The second form of a sheet of a male and a female (answered on 15 December 2026): the sheet letters neither
      // word, and the plate's own book says that the plate figures a male and a female.
      describe('a male and a female that the plate\'s own book alone tells of', () => {
        const byTheBook: PlateNote = { kind: 'sex-not-told', by: 'book' }
        const told = 'The plate\'s own book says that the plate figures a male and a female. The sheet letters neither word, and '
          + 'nothing that was read says which bird is which.'

        it('says that the book says it, that the sheet letters neither word and that nothing says which bird is which', () => {
          expect(groundFacts(noted(byTheBook), english)).toEqual([told])
          expect(NOTE_SEX_NOT_TOLD_BOOK).not.toMatch(/\{/)
          expect(NOTE_SEX_NOT_TOLD_BOOK).not.toMatch(/The sheet letters a male and a female/)
        })

        it('is the first wording for a sheet that letters the two words', () => {
          expect(groundFacts(noted({ kind: 'sex-not-told' }), english)).toEqual([NOTE_SEX_NOT_TOLD])
        })

        it('is a language\'s own sentence where the language has one', () => {
          const german = 'Das Buch der Tafel sagt, dass sie ein Männchen und ein Weibchen zeigt.'
          expect(groundFacts(noted(byTheBook), words => words === NOTE_SEX_NOT_TOLD_BOOK ? german : words)).toEqual([german])
        })
      })

      // The kind for a bird of another kind that the sheet shows under a title of its own and that was left out of the
      // picture (answered on 15 December 2026).
      describe('a bird of another kind under a title of its own that was left out of the picture', () => {
        const leftOut: PlateNote = { kind: 'other-kind-left-out', title: 'The Bittern', other: 'The Heron' }
        const told = 'The sheet shows this card\'s bird under the title The Bittern and, under a title of its own, The Heron, a bird of '
          + 'another kind. That bird was left out of this picture.'

        it('gives both titles and says that the other bird was left out of the picture', () => {
          expect(groundFacts(noted(leftOut), english)).toEqual([told])
          expect(NOTE_OTHER_KIND_LEFT_OUT.match(/\{\w+\}/g)).toEqual(['{title}', '{other}'])
        })

        it('puts both titles where a language\'s own sentence has their places, and is English where one is lost', () => {
          const german = 'Das Blatt zeigt unter {other} einen anderen Vogel als unter {title}; er fehlt im Bild.'
          expect(groundFacts(noted(leftOut), words => words === NOTE_OTHER_KIND_LEFT_OUT ? german : words))
            .toEqual(['Das Blatt zeigt unter The Heron einen anderen Vogel als unter The Bittern; er fehlt im Bild.'])
          const lost = 'Ein anderer Vogel, {other}, fehlt im Bild.'
          expect(groundFacts(noted(leftOut), words => words === NOTE_OTHER_KIND_LEFT_OUT ? lost : words)).toEqual([told])
        })
      })

      // A name that only a category of the file's page ties, with the title the plate letters beside it (answered on
      // 15 December 2026): the title is shown as the plate spells it.
      describe('a name that only a category ties, with a title the plate spells otherwise than the card\'s name', () => {
        const titled: PlateNote = { kind: 'name-tie-category', name: 'Ardea minor', title: 'American Bittorn' }
        const told = 'The plate letters this bird Ardea minor, with the title American Bittorn, and the page of this plate files it '
          + 'under this card\'s bird.'

        it('shows the title as it is spelled, beside the name, and does not say that it is the card\'s name', () => {
          expect(groundFacts(noted(titled), english)).toEqual([told])
          expect(NOTE_NAME_TIE_CATEGORY_TITLE.match(/\{\w+\}/g)).toEqual(['{name}', '{title}'])
          expect(NOTE_NAME_TIE_CATEGORY_TITLE).not.toMatch(/same name|one name|spelling/)
        })

        it('is the first wording for a note without a title', () => {
          expect(groundFacts(noted({ kind: 'name-tie-category', name: 'Ardea minor' }), english))
            .toEqual(['The plate letters this bird Ardea minor, and the page of this plate files it under this card\'s bird.'])
        })

        it('puts both where a language\'s own sentence has their places, and is English where one is lost', () => {
          const german = 'Die Tafel nennt {name} unter dem Titel {title}.'
          expect(groundFacts(noted(titled), words => words === NOTE_NAME_TIE_CATEGORY_TITLE ? german : words))
            .toEqual(['Die Tafel nennt Ardea minor unter dem Titel American Bittorn.'])
          const lost = 'Die Tafel nennt {name}.'
          expect(groundFacts(noted(titled), words => words === NOTE_NAME_TIE_CATEGORY_TITLE ? lost : words)).toEqual([told])
        })
      })

      // The kind for a year from the page, whose part of the work the page does not name (answered on 15 December 2026).
      describe('a year from the page, whose part of the work the page does not name', () => {
        const plain: PlateNote = { kind: 'part-of-work-not-named' }
        const resting: PlateNote = { kind: 'part-of-work-not-named', rests: true }
        const tail = 'that page names, in words, no volume, part or plate number of the work, and none is lettered on the scan, '
          + 'so which part of the work the plate came out in was not read.'
        const told = { plain: `The year in the credit is the one its page gives; ${tail}`,
          resting: `The year in the credit is the one its page gives, and the plate's public-domain ground rests on it; ${tail}` }

        it('says that the year is its page\'s, that page and print name no part of the work, and that the part was not read', () => {
          expect(groundFacts(noted(plain), english)).toEqual([told.plain])
          expect(groundFacts(noted({ kind: 'part-of-work-not-named', rests: false }), english)).toEqual([told.plain])
          // It has no place, and it names no volume, part or plate by a number.
          expect(NOTE_PART_OF_WORK_NOT_NAMED.match(/\{\w+\}/g)).toBeNull()
          expect(told.plain).not.toMatch(/\d|\b(?:volume|part|plate) [IVXLC]+\b/)
          // It puts no doubt on the year: it does not say that the year was not read.
          expect(told.plain).not.toMatch(/year (?:is not known|was not read|was read nowhere)/)
        })

        it('says that the plate\'s ground rests on that year where it does, in the words a date of the work says it', () => {
          expect(groundFacts(noted(resting), english)).toEqual([told.resting])
          expect(NOTE_PART_OF_WORK_NOT_NAMED_GROUND.match(/\{\w+\}/g)).toBeNull()
          const [before, after] = NOTE_PART_OF_WORK_NOT_NAMED.split('; ')
          expect(NOTE_PART_OF_WORK_NOT_NAMED_GROUND).toBe(`${before}, and the plate's public-domain ground rests on it; ${after}`)
          expect(NOTE_YEAR_OF_THE_WORK_GROUND).toContain(', and the plate\'s public-domain ground rests on it; ')
        })

        it('is said in a language\'s own words where the language has them, each wording by itself', () => {
          const german = 'Das Jahr ist das der Seite; welcher Teil des Werks es war, wurde nicht gelesen.'
          const first = (words: string) => words === NOTE_PART_OF_WORK_NOT_NAMED ? german : words
          expect(groundFacts(noted(plain), first)).toEqual([german])
          // A language that has the first wording alone says the second in English.
          expect(groundFacts(noted(resting), first)).toEqual([told.resting])
        })

        it('stands with the other notes of the credit, in the credit\'s order', () => {
          const unlettered: PlateNote = { kind: 'maker-not-lettered' }
          expect(groundFacts(noted(unlettered, resting), english).slice(-1)).toEqual([told.resting])
          expect(groundFacts(noted(unlettered, resting), english).length).toBe(2)
        })
      })

      // The kind for a sheet whose own legend names an adult bird and a young one (answered on 15 December 2026).
      describe('a sheet whose legend names an adult bird and a young one', () => {
        const note: PlateNote = { kind: 'ages-not-told' }
        const told = 'The sheet shows two birds, by its own legend an adult and a young one. '
          + 'This card names no age and no sex, and which bird is which was not read for certain.'

        it('says that the sheet shows an adult and a young bird by its legend, and that which is which was not read for certain', () => {
          expect(groundFacts(noted(note), english)).toEqual([told])
          // It has no place, so nothing of a figure inside the picture and no place of a bird can stand in it.
          expect(NOTE_AGES_NOT_TOLD.match(/\{\w+\}/g)).toBeNull()
          // It does not say which bird of the picture is the adult and which the young one.
          expect(told).not.toMatch(/\b(?:upper|lower|left|right|large|small|front|behind|blue|white)\b/)
          expect(told).not.toMatch(/\d/)
        })

        it('is said in a language\'s own words where the language has them', () => {
          const german = 'Das Blatt zeigt zwei Vögel; welcher der alte und welcher der junge ist, wurde nicht sicher gelesen.'
          expect(groundFacts(noted(note), (words: string) => words === NOTE_AGES_NOT_TOLD ? german : words)).toEqual([german])
        })

        it('stands with the other notes of the credit, in the credit\'s order', () => {
          const sexes: PlateNote = { kind: 'sex-not-told' }
          expect(groundFacts(noted(sexes, note), english).slice(-1)).toEqual([told])
          expect(groundFacts(noted(sexes, note), english).length).toBe(2)
        })
      })

      // The kind for a library's record of the book that says some of its plates have cropped margins, and not which
      // (answered on 15 December 2026).
      describe('a record of the book that says some of its plates have cropped margins', () => {
        const says = 'several plates in vols. 6 & 7 have closely cropped margins which affect the illustrations'
        const note: PlateNote = { kind: 'volume-margins-cropped', says }
        const told = `The library's record of the scanned book says: "${says}". `
          + 'It does not say which plates, so whether this plate is one of them is not known.'

        it('gives the record\'s own words and says that whether this plate is one of the cropped ones is not known', () => {
          expect(groundFacts(noted(note), english)).toEqual([told])
          expect(NOTE_VOLUME_MARGINS_CROPPED.match(/\{\w+\}/g)).toEqual(['{says}'])
          // Its own words say neither that this plate is cropped nor that it is not.
          expect(NOTE_VOLUME_MARGINS_CROPPED).not.toMatch(/cropped/)
          expect(NOTE_VOLUME_MARGINS_CROPPED).toContain('whether this plate is one of them is not known')
        })

        it('is said in a language\'s own words where the language has them, with the record\'s words where it puts them', () => {
          const german = 'Ob diese Tafel dazu gehört, ist nicht bekannt. Der Eintrag der Bibliothek sagt: „{says}“.'
          const words = (text: string) => text === NOTE_VOLUME_MARGINS_CROPPED ? german : text
          expect(groundFacts(noted(note), words)).toEqual([german.replace('{says}', says)])
          // A translation that has lost the place is not used.
          const lost = (text: string) => text === NOTE_VOLUME_MARGINS_CROPPED ? 'Ob diese Tafel dazu gehört, ist nicht bekannt.' : text
          expect(groundFacts(noted(note), lost)).toEqual([told])
        })

        it('stands with the other notes of the credit, in the credit\'s order', () => {
          const ages: PlateNote = { kind: 'ages-not-told' }
          expect(groundFacts(noted(ages, note), english).slice(-1)).toEqual([told])
          expect(groundFacts(noted(ages, note), english).length).toBe(2)
        })
      })

      // The kind for an artist's line that is no person's name (answered on 16 December 2026).
      describe('an artist\'s line that is the page\'s name for whoever drew an album\'s unsigned sheets', () => {
        const note: PlateNote = { kind: 'maker-not-a-person' }
        const told = 'The artist\'s name in this credit is the name its page gives for whoever drew the unsigned sheets of an album; '
          + 'it is not the name of a known person, and who drew this sheet is not known.'

        it('says whose name the credit gives, that it is no known person\'s, and that who drew this sheet is not known', () => {
          expect(groundFacts(noted(note), english)).toEqual([told])
          // It has no place, so it can name nobody: not a person, and not to whom the sheets were attributed before.
          expect(NOTE_MAKER_NOT_A_PERSON.match(/\{\w+\}/g)).toBeNull()
          expect(told).not.toMatch(/attribut/)
        })

        it('is said in a language\'s own words where the language has them', () => {
          const german = 'Der Name ist der, den die Seite für die Zeichner der unsignierten Blätter eines Albums angibt; '
            + 'wer dieses Blatt zeichnete, ist nicht bekannt.'
          expect(groundFacts(noted(note), (words: string) => words === NOTE_MAKER_NOT_A_PERSON ? german : words)).toEqual([german])
        })

        it('stands after the note for a sheet on which no maker\'s line was found, each said once', () => {
          const unlettered: PlateNote = { kind: 'maker-not-lettered', role: 'author' }
          const both = groundFacts(noted(unlettered, note), english)
          expect(both.length).toBe(2)
          expect(both[0]).toBe('No signature and no maker\'s line was found on the picture, so the credit names the author its page gives.')
          expect(both[1]).toBe(told)
        })
      })

      // The kind for a date that is the span of years of an album (answered on 16 December 2026).
      describe('a date that is the span of years of an album', () => {
        const note: PlateNote = { kind: 'date-of-the-album' }
        const told = 'The date in the credit is the span of years its page gives for the album the sheet is from; '
          + 'the year in which this sheet was drawn was read nowhere.'

        it('says that the date is the album\'s span and that the sheet\'s own year was read nowhere', () => {
          expect(groundFacts(noted(note), english)).toEqual([told])
          // It has no place and no figure, so it gives no year for the sheet.
          expect(NOTE_DATE_OF_THE_ALBUM.match(/\{\w+\}/g)).toBeNull()
          expect(told).not.toMatch(/\d/)
          // It says nothing of a print or of a publication: a drawing was made, and this one is not known to have been printed.
          expect(told).not.toMatch(/print|publish|publication|came out|edition|volume/i)
        })

        it('is said in a language\'s own words where the language has them', () => {
          const german = 'Das Datum ist die Spanne der Jahre, die die Seite für das Album angibt; '
            + 'das Jahr dieses Blattes wurde nirgends gelesen.'
          expect(groundFacts(noted(note), (words: string) => words === NOTE_DATE_OF_THE_ALBUM ? german : words)).toEqual([german])
        })

        it('stands with the other notes of the credit, in the credit\'s order', () => {
          const unlettered: PlateNote = { kind: 'maker-not-lettered', role: 'author' }
          expect(groundFacts(noted(unlettered, note), english).slice(-1)).toEqual([told])
          expect(groundFacts(noted(unlettered, note), english).length).toBe(2)
        })
      })

      // The kind for a name tied through a printed catalogue that enters the very plate (answered on 17 December 2026).
      describe('a name tied through a printed catalogue that enters the very plate', () => {
        const entered: PlateNote = { kind: 'name-tie-catalogue-plate', name: 'Threskiornis strictipennis', first: 'Ibis molucca' }
        const told = 'A printed catalogue enters this plate under Threskiornis strictipennis, the name its own book gives it, '
          + 'in the list of names under the heading of one species. The same list has Ibis molucca, which Wikispecies gives '
          + 'as the name this card\'s species was first described under. The catalogue is quoted as a machine read its scan, '
          + 'the last step rests on Wikispecies, which volunteers write, and no present-day authority was asked.'

        it('says under which name the catalogue enters the plate, how its list reaches the card\'s bird and what the tie rests on', () => {
          expect(groundFacts(noted(entered), english)).toEqual([told])
          expect(NOTE_NAME_TIE_CATALOGUE_PLATE.match(/\{\w+\}/g)).toEqual(['{name}', '{first}'])
          // It does not say that the catalogue's plate is this plate for certain, and it says what was not asked.
          expect(NOTE_NAME_TIE_CATALOGUE_PLATE).not.toMatch(/for certain|is this plate|the same plate/)
          expect(NOTE_NAME_TIE_CATALOGUE_PLATE)
            .toMatch(/as a machine read its scan.*Wikispecies, which volunteers write.*no present-day authority was asked/)
        })

        it('puts both names where a language\'s own sentence has their places, and is English where one is lost', () => {
          const german = 'Ein gedruckter Katalog führt diese Tafel unter {name}, in einer Liste mit {first}.'
          expect(groundFacts(noted(entered), words => words === NOTE_NAME_TIE_CATALOGUE_PLATE ? german : words))
            .toEqual(['Ein gedruckter Katalog führt diese Tafel unter Threskiornis strictipennis, in einer Liste mit Ibis molucca.'])
          const lost = 'Ein gedruckter Katalog führt diese Tafel unter {name}.'
          expect(groundFacts(noted(entered), words => words === NOTE_NAME_TIE_CATALOGUE_PLATE ? lost : words)).toEqual([told])
        })
      })
      // Its second wording (answered on 17 December 2026): the plate letters the name itself, and the catalogue's list
      // holds the card's scientific name.
      describe('a name that the plate letters, tied through a printed catalogue that enters the very plate', () => {
        const lettered: PlateNote = { kind: 'name-tie-catalogue-plate', name: 'Falco aurantius', card: 'Falco rufigularis' }
        const told = 'The plate letters this bird Falco aurantius. A printed catalogue enters this plate under that name '
          + 'in the list of names under the heading of one species, and the same list has Falco rufigularis, this card\'s '
          + 'scientific name. The plate bears no number: its number is from its volume\'s list of plates. '
          + 'The catalogue is quoted as a machine read its scan, and no present-day authority was asked.'

        it('says which name the plate letters, that the list has the card\'s name and where the plate\'s number is from', () => {
          expect(groundFacts(noted(lettered), english)).toEqual([told])
          expect(NOTE_NAME_TIE_CATALOGUE_PLATE_LETTERED.match(/\{\w+\}/g)).toEqual(['{name}', '{card}'])
          // It does not say that the catalogue's plate is this plate for certain, and it names no step through Wikispecies.
          expect(NOTE_NAME_TIE_CATALOGUE_PLATE_LETTERED).not.toMatch(/for certain|is this plate|the same plate|Wikispecies/)
          expect(NOTE_NAME_TIE_CATALOGUE_PLATE_LETTERED).toMatch(/as a machine read its scan, and no present-day authority was asked/)
        })

        it('is the kind\'s first wording for a note with a first name, and this one for a note with the card\'s name', () => {
          const entered: PlateNote = { kind: 'name-tie-catalogue-plate', name: 'Threskiornis strictipennis', first: 'Ibis molucca' }
          expect(groundFacts(noted(entered), english)[0]).toContain('the name its own book gives it')
          expect(groundFacts(noted(lettered), english)[0]).not.toContain('the name its own book gives it')
        })

        it('puts both names where a language\'s own sentence has their places, and is English where one is lost', () => {
          const german = 'Die Tafel nennt den Vogel {name}; ein gedruckter Katalog führt sie in einer Liste mit {card}.'
          expect(groundFacts(noted(lettered), words => words === NOTE_NAME_TIE_CATALOGUE_PLATE_LETTERED ? german : words))
            .toEqual(['Die Tafel nennt den Vogel Falco aurantius; ein gedruckter Katalog führt sie in einer Liste mit Falco rufigularis.'])
          const lost = 'Die Tafel nennt den Vogel {name}.'
          expect(groundFacts(noted(lettered), words => words === NOTE_NAME_TIE_CATALOGUE_PLATE_LETTERED ? lost : words)).toEqual([told])
        })
      })
      // Its third wording (answered on 17 December 2026): the plate letters the name and bears no number, its volume's list
      // of plates gives it none, and the catalogue's line is held by the work and its volume.
      describe('a name that the plate letters, tied through a printed catalogue by the work and its volume', () => {
        const byVolume: PlateNote = {
          kind: 'name-tie-catalogue-plate', name: 'Ortygometra tabuensis', card: 'Zapornia tabuensis', volume: 'II',
        }
        const told = 'The plate letters this bird Ortygometra tabuensis. A printed catalogue has that name in the list of names '
          + 'under the heading of one species and cites this plate\'s work there, with its volume II; the same list has '
          + 'Zapornia tabuensis, this card\'s scientific name. The plate bears no number, and the number of the plate that the '
          + 'catalogue cites was held against none. The catalogue is quoted as a machine read its scan, and no present-day '
          + 'authority was asked.'

        it('says which name the plate letters, how the catalogue cites its work and that the plate\'s number was held against none', () => {
          expect(groundFacts(noted(byVolume), english)).toEqual([told])
          expect(NOTE_NAME_TIE_CATALOGUE_PLATE_VOLUME.match(/\{\w+\}/g)).toEqual(['{name}', '{volume}', '{card}'])
          // It does not say that the catalogue's plate is this plate, and it gives no number of a plate.
          expect(NOTE_NAME_TIE_CATALOGUE_PLATE_VOLUME).not.toMatch(/for certain|is this plate|the same plate|enters this plate|Wikispecies|\d/)
          expect(NOTE_NAME_TIE_CATALOGUE_PLATE_VOLUME).toMatch(/the number of the plate that the catalogue cites was held against none/)
        })

        it('is the kind\'s second wording for a note without a volume, and this one for a note with it', () => {
          const lettered: PlateNote = { kind: 'name-tie-catalogue-plate', name: 'Falco aurantius', card: 'Falco rufigularis' }
          expect(groundFacts(noted(lettered), english)[0]).toContain('its number is from its volume\'s list of plates')
          expect(groundFacts(noted(byVolume), english)[0]).not.toContain('its number is from its volume\'s list of plates')
        })

        it('puts its three things where a language\'s own sentence has their places, and is English where one is lost', () => {
          const german = 'Band {volume}: die Tafel nennt den Vogel {name}, und die Liste des Katalogs hat {card}.'
          const said = (words: string) => words === NOTE_NAME_TIE_CATALOGUE_PLATE_VOLUME ? german : words
          expect(groundFacts(noted(byVolume), said))
            .toEqual(['Band II: die Tafel nennt den Vogel Ortygometra tabuensis, und die Liste des Katalogs hat Zapornia tabuensis.'])
          const short = 'Die Tafel nennt den Vogel {name} ({card}).'
          const lost = (words: string) => words === NOTE_NAME_TIE_CATALOGUE_PLATE_VOLUME ? short : words
          expect(groundFacts(noted(byVolume), lost)).toEqual([told])
        })
      })
      // Its fourth wording (answered on 17 December 2026): the plate letters a name in another language and a number, and no
      // Latin name, and a second book and a printed catalogue each enter it under the card's scientific name.
      describe('a plate without a Latin name that a second book and a printed catalogue enter under the card\'s scientific name', () => {
        const byBooks: PlateNote = { kind: 'name-tie-catalogue-plate', name: 'l\'Onoré rayé, de Cayenne', under: 'Tigrisoma lineatum' }
        const told = 'The plate letters this bird l\'Onoré rayé, de Cayenne, and no Latin name. A second book and a printed '
          + 'catalogue each enter this plate, by its work, its number and its caption, under this card\'s scientific name, '
          + 'Tigrisoma lineatum; both give another volume\'s number than the record of the scan. They are quoted as a machine '
          + 'read their scans, and no present-day authority was asked.'

        it('says which name the plate letters, how the two books enter it and that the volumes\' numbers differ', () => {
          expect(groundFacts(noted(byBooks), english)).toEqual([told])
          expect(NOTE_NAME_TIE_CATALOGUE_PLATE_BOOKS.match(/\{\w+\}/g)).toEqual(['{name}', '{under}'])
          // It does not say that the books' plate is this plate for certain, and it gives no number.
          expect(NOTE_NAME_TIE_CATALOGUE_PLATE_BOOKS).not.toMatch(/for certain|is this plate|the same plate|Wikispecies|\d/)
          expect(NOTE_NAME_TIE_CATALOGUE_PLATE_BOOKS).toMatch(/both give another volume's number than the record of the scan/)
        })

        it('keeps the kind\'s three other wordings for a note without the heading the books enter the plate under', () => {
          const lettered: PlateNote = { kind: 'name-tie-catalogue-plate', name: 'Falco aurantius', card: 'Falco rufigularis' }
          expect(groundFacts(noted(lettered), english)[0]).toContain('its number is from its volume\'s list of plates')
          expect(groundFacts(noted(byBooks), english)[0]).not.toContain('its number is from its volume\'s list of plates')
        })

        it('puts the lettered name and the card\'s name where a language has them, and is English where one is lost', () => {
          const german = 'Unter {under} führen zwei Bücher die Tafel, die den Vogel {name} nennt.'
          const said = (words: string) => words === NOTE_NAME_TIE_CATALOGUE_PLATE_BOOKS ? german : words
          expect(groundFacts(noted(byBooks), said))
            .toEqual(['Unter Tigrisoma lineatum führen zwei Bücher die Tafel, die den Vogel l\'Onoré rayé, de Cayenne nennt.'])
          const short = 'Zwei Bücher führen die Tafel unter {under}.'
          const lost = (words: string) => words === NOTE_NAME_TIE_CATALOGUE_PLATE_BOOKS ? short : words
          expect(groundFacts(noted(byBooks), lost)).toEqual([told])
        })
      })
      // The second wording of a lettered name of which one word was not read for certain (answered on 17 December 2026):
      // a second name under the title, whose second word was read and whose first word is given nowhere.
      describe('a second name under the title whose second word was read', () => {
        const second: PlateNote = { kind: 'name-word-unsure', word: 'phasianellus', which: 'second' }
        const told = 'Under its title the plate letters a second name of two words. Its second word is phasianellus, the second '
          + 'word of this card\'s scientific name; its first word could not be read for certain, is not the first word of this '
          + 'card\'s scientific name, and is not given.'

        it('gives the second word that was read and says that the first is not given', () => {
          expect(groundFacts(noted(second), english)).toEqual([told])
          expect(NOTE_NAME_WORD_UNSURE_SECOND.match(/\{\w+\}/g)).toEqual(['{word}'])
        })

        it('keeps the kind\'s first wording for a first word that was read', () => {
          expect(groundFacts(noted({ kind: 'name-word-unsure', word: 'Charadrius' }), english)[0])
            .toContain('The plate letters this bird Charadrius and a second word')
        })

        it('puts the second word where a language has its place, and is English where the place is lost', () => {
          const german = 'Das zweite Wort des zweiten Namens ist {word}; das erste ist nicht angegeben.'
          expect(groundFacts(noted(second), words => words === NOTE_NAME_WORD_UNSURE_SECOND ? german : words))
            .toEqual(['Das zweite Wort des zweiten Namens ist phasianellus; das erste ist nicht angegeben.'])
          const lost = 'Das erste Wort des zweiten Namens ist nicht angegeben.'
          expect(groundFacts(noted(second), words => words === NOTE_NAME_WORD_UNSURE_SECOND ? lost : words)).toEqual([told])
        })
      })
      // The second wording of a maker's years that rest on a name (answered on 17 December 2026): a picture that is
      // signed with a name alone, and the book's name for the author of its plates.
      describe('a picture that is signed, whose name and years in the credit are those of a person\'s page', () => {
        const signed: PlateNote = { kind: 'maker-years-by-name', name: 'A.Example', by: 'signature', called: 'Miss A. Exemple' }
        const told = 'The picture is signed A.Example, and the Introduction of its book, as a machine read its scan, names '
          + 'Miss A. Exemple as the author of its plates. The name and the years in the credit are those that Wikimedia Commons, '
          + 'which volunteers write, gives for the painter; no page of the plate\'s book says that the two are one person.'

        it('gives the signature and the book\'s name for the author of its plates, and says on what the tie rests', () => {
          expect(groundFacts(noted(signed), english)).toEqual([told])
          expect(NOTE_MAKER_YEARS_BY_SIGNATURE.match(/\{\w+\}/g)).toEqual(['{name}', '{called}'])
          expect(NOTE_MAKER_YEARS_BY_SIGNATURE).toContain('no page of the plate\'s book says that the two are one person')
        })

        it('keeps the kind\'s first wording for a line of the print that says who made the plate', () => {
          expect(groundFacts(noted({ kind: 'maker-years-by-name', name: 'J. Smit', did: 'lithographer' }), english)[0])
            .toContain('The plate letters J. Smit as its lithographer.')
        })

        it('puts both names where a language has their places, and is English where a place is lost', () => {
          const german = 'Signiert {name}; das Buch nennt {called}.'
          expect(groundFacts(noted(signed), words => words === NOTE_MAKER_YEARS_BY_SIGNATURE ? german : words))
            .toEqual(['Signiert A.Example; das Buch nennt Miss A. Exemple.'])
          const lost = 'Signiert {name}.'
          expect(groundFacts(noted(signed), words => words === NOTE_MAKER_YEARS_BY_SIGNATURE ? lost : words)).toEqual([told])
        })
      })
      // The third wording of a race that was not told (answered on 17 December 2026): the card is a species, and the
      // plate letters its scientific name and, after it, the name of a race.
      describe('a plate that letters the card\'s scientific name and the name of a race after it', () => {
        const lettered: PlateNote = { kind: 'race-not-told', name: 'Botaurus lentiginosus exemplaris', lettered: 'race' }
        const told = 'The plate letters this bird Botaurus lentiginosus exemplaris: this card\'s scientific name and, after it, the '
          + 'name of a race. Which race of today the plate\'s bird is was read nowhere.'

        it('gives the name as the plate letters it and says that the race of today was read nowhere', () => {
          expect(groundFacts(noted(lettered), english)).toEqual([told])
          expect(NOTE_RACE_NOT_TOLD_LETTERED.match(/\{\w+\}/g)).toEqual(['{name}'])
        })

        it('keeps the kind\'s first wording for the card of a race whose print letters the species alone', () => {
          expect(groundFacts(noted({ kind: 'race-not-told', name: 'Anser caerulescens' }), english)[0])
            .toContain('The print letters the species alone, Anser caerulescens, and shows that species.')
        })

        it('puts the name where a language has its place, and is English where the place is lost', () => {
          const german = 'Die Tafel nennt den Vogel {name}; welche Rasse von heute es ist, wurde nirgends gelesen.'
          expect(groundFacts(noted(lettered), words => words === NOTE_RACE_NOT_TOLD_LETTERED ? german : words))
            .toEqual(['Die Tafel nennt den Vogel Botaurus lentiginosus exemplaris; welche Rasse von heute es ist, wurde nirgends gelesen.'])
          const lost = 'Welche Rasse von heute es ist, wurde nirgends gelesen.'
          expect(groundFacts(noted(lettered), words => words === NOTE_RACE_NOT_TOLD_LETTERED ? lost : words)).toEqual([told])
        })
      })
      // The kind for a colourist who is not told (answered on 17 December 2026).
      describe('a colourist who is not told', () => {
        const notTold: PlateNote = { kind: 'colourist-not-told' }
        const told = 'The book says that its plates were printed as lithographs and coloured by one of two colourists, and does not '
          + 'say which of the two coloured this plate. Neither is lettered on it.'

        it('says what the book says of its plates, and names nobody', () => {
          expect(groundFacts(noted(notTold), english)).toEqual([told])
          expect(NOTE_COLOURIST_NOT_TOLD.match(/\{\w+\}/g)).toBeNull()
        })

        it('is said in a language that has it', () => {
          const german = 'Das Buch sagt nicht, wer von beiden diese Tafel koloriert hat.'
          expect(groundFacts(noted(notTold), words => words === NOTE_COLOURIST_NOT_TOLD ? german : words)).toEqual([german])
        })
      })
      // What the plate's own account says of the lettered name, beside the tie by a list of names (answered on 17
      // December 2026).
      describe('what the plate\'s own account says of the name, beside the tie by a list of names', () => {
        const byTheAccount: PlateNote = { kind: 'name-tie-account', name: 'Anas gibberifrons' }
        const told = 'The plate\'s own account in the same volume is headed Anas gibberifrons, the name the plate letters. It says '
          + 'that the bird is the species that was described under this card\'s scientific name, lists that name among its names, '
          + 'and holds the lettered name to be wider than this card\'s bird. The account was read in the text of a scan of the '
          + 'volume as a machine read it; the printed page itself was not read.'

        it('says what the account says and lists, how it was read, and that it holds the lettered name to be wider', () => {
          expect(groundFacts(noted(byTheAccount), english)).toEqual([told])
          expect(NOTE_NAME_TIE_ACCOUNT.match(/\{\w+\}/g)).toEqual(['{name}'])
          expect(NOTE_NAME_TIE_ACCOUNT).not.toMatch(/is this card's bird|this card's bird alone/)
        })

        it('stands after the sentence of the tie by the list, which is said as without it', () => {
          const tie: PlateNote = { kind: 'name-tie-list', name: 'Anas gibberifrons' }
          const facts = groundFacts(noted(tie, byTheAccount), english)
          expect(facts).toEqual([...groundFacts(noted(tie), english), told])
        })

        it('puts the name of the account\'s heading where a language has its place, and is English where the place is lost', () => {
          const german = 'Der eigene Bericht der Tafel im selben Band ist mit {name} überschrieben.'
          expect(groundFacts(noted(byTheAccount), words => words === NOTE_NAME_TIE_ACCOUNT ? german : words))
            .toEqual(['Der eigene Bericht der Tafel im selben Band ist mit Anas gibberifrons überschrieben.'])
          const lost = 'Der eigene Bericht der Tafel im selben Band nennt den Namen.'
          expect(groundFacts(noted(byTheAccount), words => words === NOTE_NAME_TIE_ACCOUNT ? lost : words)).toEqual([told])
        })
      })
      // What the record of the scan that a file's page links says of a licence, beside the plate's own ground (answered
      // on 17 December 2026).
      describe('what the record of the scan that a file\'s page links says of a licence', () => {
        const ofTheScan: PlateNote = { kind: 'source-scan-licence', licence: 'CC BY-NC 3.0',
          library: 'Natural History Museum Library, London' }
        const told = 'The page of this plate states the public domain and no licence. Its Source field links a scan of the volume at '
          + 'the Internet Archive, and the record of that scan states the licence CC BY-NC 3.0 for the scan and names Natural History '
          + 'Museum Library, London as the library the scan is from. The plate is made from the file of Wikimedia Commons alone, and '
          + 'its ground rests on what that file\'s own page gives.'

        it('says what the page states, what the record of the linked scan states and of what, and on what the ground rests', () => {
          expect(groundFacts(noted(ofTheScan), english)).toEqual([told])
          expect(NOTE_SOURCE_SCAN_LICENCE.match(/\{\w+\}/g)).toEqual(['{licence}', '{library}'])
        })

        it('has no judgement on the reach of the scan\'s licence', () => {
          expect(NOTE_SOURCE_SCAN_LICENCE).not
            .toMatch(/binds?|applies to the plate|does not apply|holds? (?:the|a) (?:copy)?right|may be used/)
        })

        it('puts the licence and the library where a language has their places, and is English where a place is lost', () => {
          const german = 'Der Datensatz des verlinkten Scans nennt {library} und die Lizenz {licence}.'
          expect(groundFacts(noted(ofTheScan), words => words === NOTE_SOURCE_SCAN_LICENCE ? german : words))
            .toEqual(['Der Datensatz des verlinkten Scans nennt Natural History Museum Library, London und die Lizenz CC BY-NC 3.0.'])
          const lost = 'Der Datensatz des verlinkten Scans nennt die Lizenz {licence}.'
          expect(groundFacts(noted(ofTheScan), words => words === NOTE_SOURCE_SCAN_LICENCE ? lost : words)).toEqual([told])
        })
      })
      // A second small line under the picture that two readings do not give for certain, beside a maker's line that is
      // read (answered on 17 December 2026).
      describe('a second small line that was not read for certain, beside a maker\'s line that is read', () => {
        const second: PlateNote = { kind: 'second-line-not-read', line: 'Smit lith.', where: 'under the picture at the right' }
        const told = 'Under the picture the print letters “Smit lith.”. The page of this plate names the one this credit names as its '
          + 'author, and the plate\'s own account in the same volume, read as a machine read its scan, names the one who took the '
          + 'drawing by the same surname. A second small line stands under the picture at the right. Two readings of the scan, made '
          + 'apart, did not read it for certain, so nothing of it is quoted, and the credit names nobody from it.'

        it('says what the print letters, whom the page and the account name, and that nothing of the second line is quoted', () => {
          expect(groundFacts(noted(second), english)).toEqual([told])
          expect(NOTE_SECOND_LINE_NOT_READ.match(/\{\w+\}/g)).toEqual(['{line}', '{where}'])
        })

        it('never says whose line the second one is', () => {
          expect(NOTE_SECOND_LINE_NOT_READ).not.toMatch(/printer|engraver|line of the/)
        })

        it('puts the line and the place where a language has them, and is English where a place is lost', () => {
          const german = 'Der Druck trägt „{line}“; eine zweite Zeile steht {where} und wurde nicht sicher gelesen.'
          expect(groundFacts(noted(second), words => words === NOTE_SECOND_LINE_NOT_READ ? german : words))
            .toEqual(['Der Druck trägt „Smit lith.“; eine zweite Zeile steht under the picture at the right und wurde nicht sicher '
              + 'gelesen.'])
          const lost = 'Der Druck trägt „{line}“; eine zweite Zeile wurde nicht sicher gelesen.'
          expect(groundFacts(noted(second), words => words === NOTE_SECOND_LINE_NOT_READ ? lost : words)).toEqual([told])
        })
      })
      // A small second figure in the painted scene, with no lettering beside it, of which nothing that was read says what
      // it is (answered on 17 December 2026).
      describe('a small second figure of which nothing that was read says what it is', () => {
        const secondFigure: PlateNote = { kind: 'second-figure-not-named', where: 'in the background at the right' }
        const told = 'Beside the bird of this picture the sheet has a small second figure in the background at the right, with no '
          + 'lettering beside it. Nothing that was read says what that figure is, and this record names no second species.'

        it('says that the sheet has the figure, that nothing says what it is, and that the record names no second species', () => {
          expect(groundFacts(noted(secondFigure), english)).toEqual([told])
          expect(NOTE_SECOND_FIGURE_NOT_NAMED.match(/\{\w+\}/g)).toEqual(['{where}'])
        })

        it('names no species, no sex and no age for the figure, and never calls it the same bird', () => {
          expect(NOTE_SECOND_FIGURE_NOT_NAMED).not.toMatch(/same bird|same species|\bmale\b|female|young|adult/)
        })

        it('puts the figure\'s place where a language has it, and is English where the place is lost', () => {
          const german = 'Das Blatt hat {where} eine kleine zweite Figur ohne Beschriftung.'
          expect(groundFacts(noted(secondFigure), words => words === NOTE_SECOND_FIGURE_NOT_NAMED ? german : words))
            .toEqual(['Das Blatt hat in the background at the right eine kleine zweite Figur ohne Beschriftung.'])
          const lost = 'Das Blatt hat eine kleine zweite Figur ohne Beschriftung.'
          expect(groundFacts(noted(secondFigure), words => words === NOTE_SECOND_FIGURE_NOT_NAMED ? lost : words)).toEqual([told])
        })
      })
      // A small sign after the printed title whose form two readings do not settle (answered on 17 December 2026).
      describe('a sign after the printed title that is not quoted', () => {
        const sign: PlateNote = { kind: 'sex-sign-not-quoted', where: 'after the comma of the title under the picture' }
        const told = 'A small sign stands after the comma of the title under the picture. Two readings of the scan, made apart, did '
          + 'not settle its form, so it is not quoted. The plate\'s own account in the same volume, read as a machine read its scan, '
          + 'says that the birds that died turned out to be males and that the drawing was taken from one of them. This record '
          + 'says nothing of a sex.'

        it('says where the sign stands, that it is not quoted, what the account says, and that the record says no sex', () => {
          expect(groundFacts(noted(sign), english)).toEqual([told])
          expect(NOTE_SEX_SIGN_NOT_QUOTED.match(/\{\w+\}/g)).toEqual(['{where}'])
        })

        it('quotes no sign, and never says that the bird of the picture is a male', () => {
          expect(NOTE_SEX_SIGN_NOT_QUOTED).not.toMatch(/[♂♀]|is a male|shows the male|the male\b|female/)
        })

        it('puts the sign\'s place where a language has it, and is English where the place is lost', () => {
          const german = 'Ein kleines Zeichen steht {where}. Es wird nicht zitiert.'
          expect(groundFacts(noted(sign), words => words === NOTE_SEX_SIGN_NOT_QUOTED ? german : words))
            .toEqual(['Ein kleines Zeichen steht after the comma of the title under the picture. Es wird nicht zitiert.'])
          const lost = 'Ein kleines Zeichen steht hinter dem Titel. Es wird nicht zitiert.'
          expect(groundFacts(noted(sign), words => words === NOTE_SEX_SIGN_NOT_QUOTED ? lost : words)).toEqual([told])
        })
      })
      // A file whose page lists more than one version, where the current entry says in words that it is the first one
      // again (answered on 17 December 2026).
      describe('a file whose first version was put back', () => {
        const putBack: PlateNote = { kind: 'file-put-back', versions: '3' }
        const told = 'The page of this plate lists 3 versions of its file. By its own entry in the file history the current one is '
          + 'the first version again, with the first one\'s size. No sentence of the page says that the picture itself was changed.'

        it('says how many versions the page lists, that the current one is the first again, and that no sentence says a change', () => {
          expect(groundFacts(noted(putBack), english)).toEqual([told])
          expect(NOTE_FILE_PUT_BACK.match(/\{\w+\}/g)).toEqual(['{versions}'])
        })

        it('names no account, and says neither that the picture was changed nor that it was not', () => {
          expect(NOTE_FILE_PUT_BACK).not.toMatch(/account|upload|user|was not changed|is unchanged/i)
        })

        it('puts the number of versions where a language has it, and is English where the place is lost', () => {
          const german = 'Die Seite nennt {versions} Fassungen der Datei.'
          expect(groundFacts(noted(putBack), words => words === NOTE_FILE_PUT_BACK ? german : words))
            .toEqual(['Die Seite nennt 3 Fassungen der Datei.'])
          const lost = 'Die Seite nennt mehrere Fassungen der Datei.'
          expect(groundFacts(noted(putBack), words => words === NOTE_FILE_PUT_BACK ? lost : words)).toEqual([told])
        })
      })
      // A credit that names nobody because nothing of the scan could be quoted (answered on 17 December 2026): two
      // readings of the scan, made apart, found no lettering on it.
      describe('a credit that names nobody because two readings of the scan found no lettering', () => {
        const nothing: PlateNote = { kind: 'lettering-not-quoted' }
        const told = 'The scan that this plate is made from was read for lettering twice, apart, and each reading found none: '
          + 'the scan shows no line that names a maker. Nothing is quoted, and the credit therefore names nobody.'

        it('says that two readings of the scan found no lettering, that nothing is quoted and that the credit names nobody', () => {
          expect(groundFacts(noted(nothing), english)).toEqual([told])
          expect(NOTE_LETTERING_NOT_QUOTED.match(/\{\w+\}/g)).toBeNull()
        })

        it('speaks of the scan, names no person and says of no line what it is', () => {
          expect(NOTE_LETTERING_NOT_QUOTED).not.toMatch(/\bprint\b|\bsheet\b|printer|drew|drawn|engrav|lithograph|"/)
        })

        it('is said in a language\'s own sentence where the language has one', () => {
          const german = 'Der Scan wurde zweimal nach Beschriftung abgesucht, und keine Lesung fand eine.'
          expect(groundFacts(noted(nothing), words => words === NOTE_LETTERING_NOT_QUOTED ? german : words)).toEqual([german])
        })
      })

      // The second wording of the kind for what the page says of the one its author field names (answered on
      // 17 December 2026), for a plate whose scan shows no lettering.
      describe('what the page says of the one its author field names, where the scan shows no lettering', () => {
        const called = 'lithographer and printer'
        const named: PlateNote = { kind: 'author-not-credited', author: 'Carl Sample', called, noLettering: true }
        const told = 'The page of this plate names Carl Sample as its author and describes that one as "lithographer and printer"; '
          + 'it does not say what that one did for this plate. Who drew the bird is not known.'

        it('gives the name and the page\'s words for what that one is, with no word of a small line of the print', () => {
          expect(groundFacts(noted(named), english)).toEqual([told])
          expect(NOTE_AUTHOR_NOT_CREDITED_NO_LETTERING.match(/\{\w+\}/g)).toEqual(['{author}', '{called}'])
          expect(NOTE_AUTHOR_NOT_CREDITED_NO_LETTERING).not.toMatch(/small line|printer|drew the plate|drawn by|engraved|lithographed/)
        })

        it('stands after the sentence that two readings of the scan found no lettering, in the credit\'s order', () => {
          const nothing: PlateNote = { kind: 'lettering-not-quoted' }
          expect(groundFacts(noted(nothing, named), english)).toEqual([english(NOTE_LETTERING_NOT_QUOTED), told])
        })

        it('puts the name and the page\'s words where a language\'s own second wording has their places', () => {
          const german = 'Die Seite nennt {author} als Urheber und beschreibt ihn als „{called}“. Wer zeichnete, ist nicht bekannt.'
          expect(groundFacts(noted(named), words => words === NOTE_AUTHOR_NOT_CREDITED_NO_LETTERING ? german : words))
            .toEqual(['Die Seite nennt Carl Sample als Urheber und beschreibt ihn als „lithographer and printer“. '
              + 'Wer zeichnete, ist nicht bekannt.'])
        })

        it('is the English second wording where a translation of it has lost one of the two places', () => {
          const lost = 'Die Seite nennt {author} als Urheber. Wer den Vogel zeichnete, ist nicht bekannt.'
          expect(groundFacts(noted(named), words => words === NOTE_AUTHOR_NOT_CREDITED_NO_LETTERING ? lost : words)).toEqual([told])
        })
      })
      // Which figure of a sheet is the card's bird, by a note that the page lays on the picture (answered on
      // 17 December 2026).
      describe('which figure of a sheet is the card\'s bird, by a note that the page lays on the picture', () => {
        const laidOn: PlateNote = { kind: 'figure-by-page-note', figure: 'upper' }
        const told = 'The sheet shows birds of more than one kind, and the scan bears no caption that names any of them. Which figure is '
          + 'this card\'s bird is said by the page of this plate alone, in a note laid on the picture: the box of that note lies in the '
          + 'upper half of the sheet.'

        it('says that the page alone says which figure is the card\'s bird, and in which half the note\'s box lies', () => {
          expect(groundFacts(noted(laidOn), english)).toEqual([told])
          expect(NOTE_FIGURE_BY_PAGE_NOTE.match(/\{\w+\}/g)).toEqual(['{figure}'])
        })

        it('does not say that the figure is the card\'s bird for certain, or that the other bird is not in the picture', () => {
          expect(NOTE_FIGURE_BY_PAGE_NOTE).not.toMatch(/for certain|other bird is not/)
        })

        it('puts the half where a language has it, and is English where the half\'s place is lost', () => {
          const german = 'Welche Figur der Vogel dieser Karte ist, sagt allein die Seite: in der {figure} Hälfte.'
          expect(groundFacts(noted(laidOn), words => words === NOTE_FIGURE_BY_PAGE_NOTE ? german : words))
            .toEqual(['Welche Figur der Vogel dieser Karte ist, sagt allein die Seite: in der upper Hälfte.'])
          const lost = 'Welche Figur der Vogel dieser Karte ist, sagt allein die Seite.'
          expect(groundFacts(noted(laidOn), words => words === NOTE_FIGURE_BY_PAGE_NOTE ? lost : words)).toEqual([told])
        })
      })
      // Neither the scan nor what was read on the page says the sex or the age of the bird drawn (answered on
      // 17 December 2026).
      describe('a plate of which nothing that was read says the sex or the age of the bird drawn', () => {
        const unsaid: PlateNote = { kind: 'sex-and-age-not-said' }
        const told = 'Nothing lettered on the scan and nothing that was read on the page of this plate says the sex or the age of the '
          + 'bird drawn.'

        it('says that nothing lettered on the scan and nothing read on the page says the sex or the age', () => {
          expect(groundFacts(noted(unsaid), english)).toEqual([told])
          expect(NOTE_SEX_AND_AGE_NOT_SAID.match(/\{\w+\}/g)).toBeNull()
        })

        it('says no sex and no age for the bird drawn', () => {
          expect(NOTE_SEX_AND_AGE_NOT_SAID).not.toMatch(/\bmale\b|female|adult|young/)
        })

        it('is said in the words a language has for it', () => {
          const german = 'Weder der Scan noch die Seite sagt Geschlecht oder Alter des gezeichneten Vogels.'
          expect(groundFacts(noted(unsaid), words => words === NOTE_SEX_AND_AGE_NOT_SAID ? german : words)).toEqual([german])
        })
      })
      // A name tied by the page's one category of a bird and by the site's own species file (answered on
      // 17 December 2026).
      describe('a name tied by the page\'s one category of a bird and by the site\'s own species file', () => {
        const says = 'eBird split Example Bird; Avis vetus is now the resident Other Bird.'
        const filed: PlateNote = { kind: 'name-tie-species-file', lettered: 'Example Bird, Avis exemplaris', filed: 'Avis nova', says }
        const told = 'The plate letters this bird Example Bird, Avis exemplaris. The page of this plate files it under Avis nova, '
          + 'which the site\'s own species file takes for this card\'s bird. Against that tie: this card\'s scientific name stands '
          + `nowhere on that page; of that name the species file says “${says}”; and one category alone ties the lettered name `
          + 'to that species, a category of a wiki that volunteers write.'

        it('says which name the plate letters, under which name its page files it, and what speaks against the tie', () => {
          expect(groundFacts(noted(filed), english)).toEqual([told])
          expect(NOTE_NAME_TIE_SPECIES_FILE.match(/\{\w+\}/g)).toEqual(['{lettered}', '{filed}', '{says}'])
        })

        it('does not say that the lettered name is this card\'s bird, or that a printed text says so', () => {
          expect(NOTE_NAME_TIE_SPECIES_FILE).not.toMatch(/is this card's bird|in print|printed text/)
          expect(NOTE_NAME_TIE_SPECIES_FILE).toMatch(/Against that tie: .*nowhere on that page; .*one category alone/)
        })

        it('puts the three where a language has them, and is English where a place is lost', () => {
          const german = 'Die Tafel nennt {lettered}; die Seite führt sie unter {filed}; die Artendatei sagt: „{says}“.'
          expect(groundFacts(noted(filed), words => words === NOTE_NAME_TIE_SPECIES_FILE ? german : words))
            .toEqual([`Die Tafel nennt Example Bird, Avis exemplaris; die Seite führt sie unter Avis nova; die Artendatei sagt: „${says}“.`
            ])
          const lost = 'Die Tafel nennt {lettered}; die Seite führt sie unter {filed}.'
          expect(groundFacts(noted(filed), words => words === NOTE_NAME_TIE_SPECIES_FILE ? lost : words)).toEqual([told])
        })
      })
      // A print that letters this card's own English name, on a page that names no bird (answered on
      // 19 December 2026).
      describe('a print that letters the card\'s own English name, on a page that names no bird', () => {
        const lettered: PlateNote = { kind: 'english-name-lettered', name: 'EXAMPLE BIRD', latin: 'Avis exemplaris (Gm.)' }
        const told = 'The plate letters this card\'s English name, EXAMPLE BIRD, and that name is what ties the plate to this card. '
          + 'Beside it the plate letters another Latin name, Avis exemplaris (Gm.), of which one word was read with a doubt. '
          + 'The page of this plate gives it no name of a bird: its fields, its tags and its categories hold neither '
          + 'this card\'s English name nor its scientific name, '
          + 'and a tag that is a word for birds or one word of this card\'s English name names no one bird by itself. '
          + 'No page that was read gives this card\'s scientific name for the plate.'

        it('says that the English name is the tie, which other Latin name the plate letters, and that no page names the bird', () => {
          expect(groundFacts(noted(lettered), english)).toEqual([told])
          expect(NOTE_ENGLISH_NAME_LETTERED.match(/\{\w+\}/g)).toEqual(['{name}', '{latin}'])
        })

        it('does not say that the other Latin name is this card\'s bird, which bird it means or how old it is', () => {
          expect(NOTE_ENGLISH_NAME_LETTERED).not.toMatch(/is this card's bird|names this bird|older|earlier|former|synonym|Wikispecies/)
          expect(NOTE_ENGLISH_NAME_LETTERED)
            .toMatch(/that name is what ties the plate to this card\. .*one word was read with a doubt\. .*no name of a bird/)
        })

        it('stands without the sentence for a printed name, which such a credit does not have', () => {
          expect(groundFacts(noted(lettered), english).join(' ')).not.toContain('The plate names this bird')
        })

        it('puts the two where a language has them, and is English where a place is lost', () => {
          const german = 'Die Tafel trägt den englischen Namen {name}; daneben {latin}, ein Wort davon unsicher gelesen.'
          expect(groundFacts(noted(lettered), words => words === NOTE_ENGLISH_NAME_LETTERED ? german : words))
            .toEqual(['Die Tafel trägt den englischen Namen EXAMPLE BIRD; daneben Avis exemplaris (Gm.), ein Wort davon unsicher gelesen.'])
          const lost = 'Die Tafel trägt den englischen Namen {name}.'
          expect(groundFacts(noted(lettered), words => words === NOTE_ENGLISH_NAME_LETTERED ? lost : words)).toEqual([told])
        })
      })
      // The kind for a printed name that the scan cuts off (answered on 17 December 2026).
      describe('a printed name that the scan cuts off', () => {
        const cutOff: PlateNote = { kind: 'printed-name-cut-off', heading: 'Threskiornis strictipennis, White Ibis',
          says: 'The Plate represents two birds rather less than two-thirds of the natural size.', plate: '46' }
        const told = 'The scan cuts off the name printed under this plate, and what is left of its letters settles no word. '
          + 'The leaf of text beside the plate in its own book is headed Threskiornis strictipennis, White Ibis and says of its plate: '
          + '“The Plate represents two birds rather less than two-thirds of the natural size.” '
          + 'The book\'s list of plates has that name as plate 46. '
          + 'The book is quoted as a machine read its scan, and the plate\'s own title was not read.'

        it('says that the scan cuts the name off, how the leaf of text is headed, what it says of its plate and the list\'s number', () => {
          expect(groundFacts(noted(cutOff), english)).toEqual([told])
          expect(NOTE_PRINTED_NAME_CUT_OFF.match(/\{\w+\}/g)).toEqual(['{heading}', '{says}', '{plate}'])
          // It gives no letter of the cut title, and says that the title was not read.
          expect(NOTE_PRINTED_NAME_CUT_OFF).not.toMatch(/the plate letters|is lettered/i)
          expect(NOTE_PRINTED_NAME_CUT_OFF).toMatch(/settles no word.*the plate's own title was not read\.$/)
        })

        it('puts its three things where a language\'s own sentence has their places, and is English where one is lost', () => {
          const german = 'Tafel {plate}: der Scan schneidet den Namen ab. Das Textblatt heißt {heading} und sagt: „{says}“'
          expect(groundFacts(noted(cutOff), words => words === NOTE_PRINTED_NAME_CUT_OFF ? german : words))
            .toEqual(['Tafel 46: der Scan schneidet den Namen ab. Das Textblatt heißt Threskiornis strictipennis, White Ibis und sagt: '
              + '„The Plate represents two birds rather less than two-thirds of the natural size.“'])
          const lost = 'Der Scan schneidet den Namen ab. Das Textblatt heißt {heading} und sagt: „{says}“'
          expect(groundFacts(noted(cutOff), words => words === NOTE_PRINTED_NAME_CUT_OFF ? lost : words)).toEqual([told])
        })

        it('stands before the note that says how a printed catalogue ties the name, in the credit\'s order', () => {
          const entered: PlateNote = { kind: 'name-tie-catalogue-plate', name: 'Threskiornis strictipennis', first: 'Ibis molucca' }
          const both = groundFacts(noted(cutOff, entered), english)
          expect(both.length).toBe(2)
          expect(both[0]).toBe(told)
          expect(both[1]).toContain('A printed catalogue enters this plate under Threskiornis strictipennis')
        })
      })
      // The kind for a maker's line that the scan cuts off (answered on 17 December 2026).
      describe('a maker\'s line that the scan cuts off', () => {
        const lineCut: PlateNote = { kind: 'maker-line-cut-off' }
        const told = 'The scan ends in the plate\'s lower margin and cuts off the small line where the plates of this book name '
          + 'who drew them and put them on stone. No letter of it could be read, so the credit names no artist.'

        it('says that the scan cuts the line off and that the credit names no artist, and names nobody', () => {
          expect(groundFacts(noted(lineCut), english)).toEqual([told])
          // It has no place, so it gives no name: not the book's author either.
          expect(NOTE_MAKER_LINE_CUT_OFF.match(/\{\w+\}/g)).toBeNull()
          expect(NOTE_MAKER_LINE_CUT_OFF).not.toMatch(/its page gives|author|creator/i)
        })

        it('is said in a language\'s own words where the language has them', () => {
          const german = 'Der Scan endet im unteren Rand der Tafel und schneidet die Zeile der Zeichner ab.'
          expect(groundFacts(noted(lineCut), (words: string) => words === NOTE_MAKER_LINE_CUT_OFF ? german : words)).toEqual([german])
        })
      })
      // The kind for a firm that the plate letters as having put it on stone and coloured it (answered on 17 December 2026).
      describe('a firm that the plate letters as having put it on stone', () => {
        const firm: PlateNote = { kind: 'stone-by-a-firm', firm: 'Bowen & Co.' }
        const told = 'The plate also letters the imprint of a firm, Bowen & Co., which put it on stone and coloured it. '
          + 'No year of death was read for the firm, which has none, and who of the firm worked on this stone was read nowhere; '
          + 'so the plate does not stand on the ground of makers who died more than 100 years ago.'

        it('names the firm, says that no year was read for it and why the plate stands on another ground', () => {
          expect(groundFacts(noted(firm), english)).toEqual([told])
          expect(NOTE_STONE_BY_A_FIRM.match(/\{\w+\}/g)).toEqual(['{firm}'])
          // It names nobody of the firm and gives the firm no year.
          expect(NOTE_STONE_BY_A_FIRM).not.toMatch(/\d{4}|\{who\}|\{name\}|\{year\}/)
          expect(NOTE_STONE_BY_A_FIRM).toMatch(/who of the firm worked on this stone was read nowhere/)
        })

        it('puts the firm where a language\'s own sentence has its place, and is English where the place is lost', () => {
          const german = 'Die Tafel nennt außerdem die Firma {firm}, die sie auf Stein gebracht und koloriert hat.'
          expect(groundFacts(noted(firm), words => words === NOTE_STONE_BY_A_FIRM ? german : words))
            .toEqual(['Die Tafel nennt außerdem die Firma Bowen & Co., die sie auf Stein gebracht und koloriert hat.'])
          const lost = 'Die Tafel nennt außerdem eine Firma.'
          expect(groundFacts(noted(firm), words => words === NOTE_STONE_BY_A_FIRM ? lost : words)).toEqual([told])
        })
      })
      // The kind for a figure of a page of several that the number printed beside it ties to its bird (answered on
      // 17 December 2026).
      describe('a figure tied to its bird by the number printed beside it', () => {
        const numbered: PlateNote = { kind: 'name-tie-figure-number', page: '157', number: '419', race: 'Nyctidromus albicollis merrilli' }
        const told = 'The page of this scan names no bird: the scan is page 157 of its book. '
          + 'Beside the figure the print letters the number 419 alone; the text of that number on the same page names the bird '
          + 'Nyctidromus albicollis merrilli, the name of a race of this card\'s species, broken over two lines, '
          + 'and the book\'s table of its birds gives that name with that page. '
          + 'The credit names the card\'s bird and does not say the race.'

        it('says that the page names no bird, what ties the figure to its text, and that the credit does not say the race', () => {
          expect(groundFacts(noted(numbered), english)).toEqual([told])
          expect(NOTE_NAME_TIE_FIGURE_NUMBER.match(/\{\w+\}/g)).toEqual(['{page}', '{number}', '{race}'])
          // It does not call the race the card's bird, and does not say that the figure shows that race.
          expect(NOTE_NAME_TIE_FIGURE_NUMBER).not.toMatch(/shows|is the card's bird|this card's bird is/i)
          expect(NOTE_NAME_TIE_FIGURE_NUMBER).toMatch(/the name of a race of this card's species.*does not say the race\.$/)
        })

        it('puts its three things where a language\'s own sentence has their places, and is English where one is lost', () => {
          const german = 'Neben der Figur steht nur die Zahl {number}; ihr Text nennt den Vogel {race}. Seite {page}.'
          expect(groundFacts(noted(numbered), words => words === NOTE_NAME_TIE_FIGURE_NUMBER ? german : words))
            .toEqual(['Neben der Figur steht nur die Zahl 419; ihr Text nennt den Vogel Nyctidromus albicollis merrilli. Seite 157.'])
          const lost = 'Neben der Figur steht nur die Zahl {number}; ihr Text nennt den Vogel {race}.'
          expect(groundFacts(noted(numbered), words => words === NOTE_NAME_TIE_FIGURE_NUMBER ? lost : words)).toEqual([told])
        })
      })
      // The kind for a maker whom the words of the book's title name (answered on 17 December 2026).
      describe('a maker whom the words of the book\'s title name', () => {
        const titled: PlateNote = { kind: 'maker-by-title-words' }
        const told = 'The figure bears no signature. The credit names the one whom the book\'s title, as the page of this scan gives it, '
          + 'names for the book\'s drawings; the page\'s author field names the one who wrote the book before that one.'

        it('says that the figure bears no signature and whom the credit names, and has no place', () => {
          expect(groundFacts(noted(titled), english)).toEqual([told])
          expect(NOTE_MAKER_BY_TITLE_WORDS.match(/\{\w+\}/g)).toBeNull()
          // It does not say that the figure is signed, and names nobody.
          expect(NOTE_MAKER_BY_TITLE_WORDS).not.toMatch(/is signed|signed by|drew this figure/i)
          expect(NOTE_MAKER_BY_TITLE_WORDS).toMatch(/^The figure bears no signature\..*names for the book's drawings/)
        })

        it('is said in a language\'s own words where the language has them', () => {
          const german = 'Die Figur ist nicht signiert.'
          expect(groundFacts(noted(titled), (words: string) => words === NOTE_MAKER_BY_TITLE_WORDS ? german : words)).toEqual([german])
        })
      })
      // The kind for a year that the library's record of the volume gives (decided on 18 and 19 December 2026).
      describe('a year that the library\'s record of the volume gives', () => {
        const byLibrary: PlateNote = { kind: 'year-by-library-record', doubted: '[1875?]' }
        const told = 'The year in the credit is from the library\'s record of the volume that this plate\'s page names, and the '
          + 'plate\'s public-domain ground rests on it. The title page of that volume prints no year, and this plate\'s page gives '
          + 'the year with a mark of doubt, as [1875?]. The library\'s record does not say whether its year is that of this volume '
          + 'or of the whole work.'

        it('says where the year is from, that the ground rests on it, and what is not known of it, with the page\'s own words', () => {
          expect(groundFacts(noted(byLibrary), english)).toEqual([told])
          expect(NOTE_YEAR_BY_LIBRARY_RECORD.match(/\{\w+\}/g)).toEqual(['{doubted}'])
          // It gives no year of its own, and does not say that the plate was scanned from the volume whose record gives the year.
          expect(NOTE_YEAR_BY_LIBRARY_RECORD).not.toMatch(/\d{4}|scanned volume|was scanned|was printed in/i)
          expect(NOTE_YEAR_BY_LIBRARY_RECORD).toMatch(/^The year in the credit is from the library's record of the volume that this plate's page names/)
          expect(NOTE_YEAR_BY_LIBRARY_RECORD).toMatch(/does not say whether its year is that of this volume or of the whole work\.$/)
        })

        it('is said in a language\'s own words where the language has them, with the page\'s words in their place', () => {
          const german = 'Das Jahr stammt aus dem Katalogeintrag der Bibliothek; die Seite der Tafel nennt es mit Vorbehalt: {doubted}.'
          const said = (words: string) => words === NOTE_YEAR_BY_LIBRARY_RECORD ? german : words
          expect(groundFacts(noted(byLibrary), said)).toEqual([german.replace('{doubted}', '[1875?]')])
        })

        it('is the English sentence where a translation has lost the place of the page\'s words', () => {
          const german = 'Das Jahr stammt aus dem Katalogeintrag der Bibliothek.'
          const said = (words: string) => words === NOTE_YEAR_BY_LIBRARY_RECORD ? german : words
          expect(groundFacts(noted(byLibrary), said)).toEqual([told])
        })
      })
      // The kind for a name that the plate's own book takes wider than the card's bird is taken today
      // (decided on 23 December 2026).
      describe('a name that the plate\'s own book takes wider than the card\'s bird is taken today', () => {
        const wider: PlateNote = { kind: 'name-then-wider', name: 'Puffinus yelkouanus', split: 'the Balearic shearwater' }
        const figure: PlateNote = {
          kind: 'name-then-wider', name: 'Puffinus yelkouanus', split: 'the Balearic shearwater',
          drawn: 'the front bird is drawn from a specimen got at Torbay, in Devonshire, in August 1875',
        }
        const told = 'The plate\'s own book names this bird Puffinus yelkouanus and takes that name wider than this card\'s bird is '
          + 'taken today: Wikipedia, which volunteers write, says that the Balearic shearwater has since been separated from this '
          + 'card\'s species. Which of the two the painted bird is was read nowhere.'
        const more = ' The book says that the front bird is drawn from a specimen got at Torbay, in Devonshire, in August 1875.'

        it('says which name the book gives, what has since been separated, and that which of the two it is was read nowhere', () => {
          expect(groundFacts(noted(wider), english)).toEqual([told])
          expect(NOTE_NAME_THEN_WIDER.match(/\{\w+\}/g)).toEqual(['{name}', '{split}'])
          // It never says which of the two the painted bird is.
          expect(NOTE_NAME_THEN_WIDER).not.toMatch(/the painted bird is (the|a|this)|shows the|is this card's bird/i)
          expect(NOTE_NAME_THEN_WIDER).toMatch(/Which of the two the painted bird is was read nowhere\.$/)
        })

        it('has one sentence more where the record gives what the book says of its figure, and no other word changes', () => {
          expect(groundFacts(noted(figure), english)).toEqual([told + more])
          expect(NOTE_NAME_THEN_WIDER_DRAWN).toBe(NOTE_NAME_THEN_WIDER + ' The book says that {drawn}.')
          expect(NOTE_NAME_THEN_WIDER_DRAWN.match(/\{\w+\}/g)).toEqual(['{name}', '{split}', '{drawn}'])
        })

        it('is said in a language\'s own words where the language has them, with each thing in its place', () => {
          const german = 'Das Buch nennt den Vogel {name}; abgetrennt wurde seither {split}.'
          const longer = 'Abgetrennt wurde seither {split}; das Buch nennt den Vogel {name} und sagt: {drawn}.'
          const said = (words: string) => words === NOTE_NAME_THEN_WIDER ? german : words === NOTE_NAME_THEN_WIDER_DRAWN ? longer : words
          expect(groundFacts(noted(wider), said))
            .toEqual(['Das Buch nennt den Vogel Puffinus yelkouanus; abgetrennt wurde seither the Balearic shearwater.'])
          expect(groundFacts(noted(figure), said)).toEqual(['Abgetrennt wurde seither the Balearic shearwater; das Buch nennt den Vogel '
            + 'Puffinus yelkouanus und sagt: the front bird is drawn from a specimen got at Torbay, in Devonshire, in August 1875.'])
        })

        it('is the English sentence where a translation has lost one of its places', () => {
          const lost = 'Das Buch nennt den Vogel {name}.'
          const lostFigure = 'Das Buch nennt den Vogel {name}; abgetrennt wurde seither {split}.'
          const said = (words: string) => words === NOTE_NAME_THEN_WIDER ? lost : words === NOTE_NAME_THEN_WIDER_DRAWN ? lostFigure : words
          expect(groundFacts(noted(wider), said)).toEqual([told])
          expect(groundFacts(noted(figure), said)).toEqual([told + more])
        })
      })
      // The kind for those who coloured a book's plates, where the book names them only together
      // (answered on 23 December 2026).
      describe('those who coloured the plates, where the book names them only together', () => {
        const together: PlateNote = { kind: 'colourists-not-named', group: 'Dr. Sharpe’s talented daughters' }
        const told = 'The book says that its plates are coloured by hand and that their colouring was entrusted to Dr. Sharpe’s '
          + 'talented daughters. It names none of them, does not say who of them coloured this plate, and none is lettered on it.'

        it('says what the book says of the colouring, in the book\'s own words for those people, and names none of them', () => {
          expect(groundFacts(noted(together), english)).toEqual([told])
          expect(NOTE_COLOURISTS_NOT_NAMED.match(/\{\w+\}/g)).toEqual(['{group}'])
          // It never says who of them coloured this plate, and has no place for a name of one of them.
          expect(NOTE_COLOURISTS_NOT_NAMED).not.toMatch(/was coloured by|\{name\}|\{colourist\}/i)
          expect(NOTE_COLOURISTS_NOT_NAMED).toMatch(/does not say who of them coloured this plate, and none is lettered on it\.$/)
        })

        it('is said in a language\'s own words where the language has them, with the book\'s words in their place', () => {
          const german = 'Das Buch sagt, dass seine Tafeln von Hand koloriert sind; die Kolorierung wurde {group} anvertraut.'
          const said = (words: string) => words === NOTE_COLOURISTS_NOT_NAMED ? german : words
          expect(groundFacts(noted(together), said))
            .toEqual(['Das Buch sagt, dass seine Tafeln von Hand koloriert sind; die Kolorierung wurde Dr. Sharpe’s talented daughters '
              + 'anvertraut.'])
        })

        it('is the English sentence where a translation has lost the place of the book\'s words', () => {
          const german = 'Das Buch sagt, dass seine Tafeln von Hand koloriert sind.'
          const said = (words: string) => words === NOTE_COLOURISTS_NOT_NAMED ? german : words
          expect(groundFacts(noted(together), said)).toEqual([told])
        })
      })
      // The kind for a year that the page of the scan does not give (answered on 17 December 2026).
      describe('a year that the page of the scan does not give', () => {
        const byCategory: PlateNote = { kind: 'year-by-the-works-category' }
        const told = 'The page of this scan gives no date. The year in the credit is the one that the page of the book\'s category at '
          + 'Wikimedia Commons and the record of a scan of a copy of the book at the Internet Archive give for the book; '
          + 'which printing of the book the scan shows was not read.'

        it('says that the page gives no date, where the year is from, and that the printing was not read, and has no place', () => {
          expect(groundFacts(noted(byCategory), english)).toEqual([told])
          expect(NOTE_YEAR_BY_THE_WORKS_CATEGORY.match(/\{\w+\}/g)).toBeNull()
          // It gives no year of the plate and does not say when the plate was printed.
          expect(NOTE_YEAR_BY_THE_WORKS_CATEGORY).not.toMatch(/\d{4}|was printed in|first printing/i)
          expect(NOTE_YEAR_BY_THE_WORKS_CATEGORY).toMatch(/^The page of this scan gives no date\..*was not read\.$/)
        })

        it('is said in a language\'s own words where the language has them', () => {
          const german = 'Die Seite dieses Scans nennt kein Datum.'
          const said = (words: string) => words === NOTE_YEAR_BY_THE_WORKS_CATEGORY ? german : words
          expect(groundFacts(noted(byCategory), said)).toEqual([german])
        })
      })
      // The kind for what the data inside a scan's file say of a provider and of terms of use (answered on 16 December 2026).
      describe('what a file\'s data say of a provider and of terms of use', () => {
        const terms: PlateNote = {
          kind: 'file-data-terms-of-use', library: 'Smithsonian Libraries', under: '“Online copyright statement” and “Usage terms”',
        }
        const told = 'The data inside the scan\'s file name Smithsonian Libraries as the file\'s provider, its source and its author, '
          + 'and hold two addresses on that library\'s site, under the words “Online copyright statement” and “Usage terms”. '
          + 'The plate is shown on the ground its credit names.'

        it('says whom the file\'s data name, under which words they hold two addresses and on what the plate is shown, and no more', () => {
          expect(groundFacts(noted(terms), english)).toEqual([told])
          expect(NOTE_FILE_DATA_TERMS_OF_USE.match(/\{\w+\}/g)).toEqual(['{library}', '{under}'])
          // It does not say what stands at the addresses, and neither that the library allows the use nor that it does not.
          expect(NOTE_FILE_DATA_TERMS_OF_USE).not.toMatch(/allow|permit|forbid|free to use|may be used|fees?|http/i)
          expect(NOTE_FILE_DATA_TERMS_OF_USE).toMatch(/The plate is shown on the ground its credit names\.$/)
        })

        it('puts its two things where a language\'s own sentence has their places, and is English where one is lost', () => {
          const german = 'Unter den Worten {under} stehen zwei Adressen; die Daten der Datei nennen {library}.'
          const said = (words: string) => words === NOTE_FILE_DATA_TERMS_OF_USE ? german : words
          expect(groundFacts(noted(terms), said)).toEqual([
            'Unter den Worten “Online copyright statement” and “Usage terms” stehen zwei Adressen; '
              + 'die Daten der Datei nennen Smithsonian Libraries.',
          ])
          const lost = (words: string) => words === NOTE_FILE_DATA_TERMS_OF_USE ? 'Die Daten der Datei nennen {library}.' : words
          expect(groundFacts(noted(terms), lost)).toEqual([told])
        })
      })
      // The second wording of the kind for one numbered figure of a sheet of several (answered on 17 December 2026):
      // for a note that has what the plate's legend calls the picture's figure.
      describe('one numbered figure of a plate of several, with what the legend calls it', () => {
        const sixth: PlateNote = { kind: 'one-figure-of-several', figure: '6', figures: '7', legend: 'MOUNTAIN CHICKADEE' }
        const told = 'The plate shows 7 numbered figures of birds. This card\'s bird is the one the print numbers 6, '
          + 'the figure that was cut out for this picture; the plate\'s legend calls it “MOUNTAIN CHICKADEE”.'

        it('says how many figures the plate shows, which number was cut, and what the legend calls it', () => {
          expect(groundFacts(noted(sixth), english)).toEqual([told])
          expect(NOTE_ONE_FIGURE_OF_SEVERAL_LEGEND.match(/\{\w+\}/g)).toEqual(['{figures}', '{figure}', '{legend}'])
          // It says nothing of the other figures.
          expect(told).not.toMatch(/other|races|another kind|was not read/)
        })

        it('is the first wording for a note without what the legend calls the figure', () => {
          const plain: PlateNote = { kind: 'one-figure-of-several', figure: '6', figures: '7' }
          expect(groundFacts(noted(plain), english)[0]).toContain('This picture is figure 6 of the 7 on its sheet')
        })

        it('puts the three things where a language\'s own sentence has their places', () => {
          const german = 'Figur {figure} von {figures}; die Legende nennt sie „{legend}“.'
          expect(groundFacts(noted(sixth), words => words === NOTE_ONE_FIGURE_OF_SEVERAL_LEGEND ? german : words))
            .toEqual(['Figur 6 von 7; die Legende nennt sie „MOUNTAIN CHICKADEE“.'])
        })

        it('is the English sentence where a translation has lost one of the three places', () => {
          const lost = 'Figur {figure} von {figures}.'
          expect(groundFacts(noted(sixth), words => words === NOTE_ONE_FIGURE_OF_SEVERAL_LEGEND ? lost : words)).toEqual([told])
        })
      })

      // A file whose page says of rights only that no copyright restrictions are known (answered on 15 December 2026).
      describe('a file whose page says of rights only that no copyright restrictions are known', () => {
        const notice: PlateNote = { kind: 'no-known-restrictions' }
        const told = 'The page of this scan says of rights only that no copyright restrictions are known: '
          + 'it does not say that the plate is in the public domain, and it names no licence. '
          + 'The plate is shown because the record of the volume it is from gives its year and its place of publication, '
          + 'in the United States before 1929.'

        it('says what the page says of rights and what it does not, and why the plate is shown', () => {
          expect(groundFacts(noted(notice), english)).toEqual([told])
          // It has no place, names nobody, and does not say that the plate is free of rights.
          expect(NOTE_NO_KNOWN_RESTRICTIONS).not.toMatch(/\{\w+\}|free of|holder|holds/)
        })

        it('is said in a language\'s own sentence of the notice, which has no place to lose', () => {
          const german = 'Die Seite des Scans sagt zu den Rechten nur, dass keine Einschränkungen bekannt sind.'
          const said = (words: string) => words === NOTE_NO_KNOWN_RESTRICTIONS ? german : words
          expect(groundFacts(noted(notice), said)).toEqual([german])
        })
      })
      // A signature on the picture that two readings did not read for certain (answered on 17 December 2026): the
      // first form of the kind for a signature, or a maker's word, that two readings do not give whole or alike.
      describe('a signature on the picture that was not read', () => {
        const signed: PlateNote = { kind: 'signature-in-doubt', where: 'in its lower right corner', as: 'not-read' }
        const told = 'The picture bears a signature in its lower right corner. Two readings of the scan, made apart, '
          + 'did not read it for certain, so it is not quoted, and the credit names nobody.'

        it('says where the signature stands, that it was not read for certain, and that the credit names nobody', () => {
          expect(groundFacts(noted(signed), english)).toEqual([told])
          expect(NOTE_SIGNATURE_IN_DOUBT.match(/\{\w+\}/g)).toEqual(['{where}'])
          // It gives no letter of the signature and does not say whose it is.
          expect(told).not.toMatch(/signature of|signed by|\[[A-Za-z]\]|Fuertes/)
        })

        it('puts where the signature stands where a language\'s own sentence has that place', () => {
          const german = 'Das Bild trägt eine Signatur {where}, die nicht sicher gelesen wurde.'
          expect(groundFacts(noted(signed), words => words === NOTE_SIGNATURE_IN_DOUBT ? german : words))
            .toEqual(['Das Bild trägt eine Signatur in its lower right corner, die nicht sicher gelesen wurde.'])
        })

        it('is the English sentence where a translation has lost its one place', () => {
          const lost = 'Das Bild trägt eine Signatur, die nicht sicher gelesen wurde.'
          expect(groundFacts(noted(signed), words => words === NOTE_SIGNATURE_IN_DOUBT ? lost : words)).toEqual([told])
        })
      })
      // What the print itself says of rights and of its publisher beside the record of its book (answered on 17
      // December 2026): a copyright line of the volume's year in the print, and another publisher on the title page.
      describe('a copyright line that the print carries and the record of the book does not have', () => {
        const inPrint: PlateNote = { kind: 'copyright-line-in-print' }
        const told = 'The record of this plate\'s book states no rights. The print of the journal\'s number that the plate is in '
          + 'carries a copyright line of the volume\'s year, as a machine read its scan. The record of the book names one publisher, '
          + 'and the volume\'s own title page prints another; both give a place in the United States.'

        it('says what the record states, what the print carries and what the title page prints, and no more', () => {
          expect(groundFacts(noted(inPrint), english)).toEqual([told])
          expect(NOTE_COPYRIGHT_LINE_IN_PRINT).not.toMatch(/\{/)
          // It does not say who holds a right, that the line is in force, or that it is not.
          expect(told).not.toMatch(/holds|held by|in force|run out|expired|renewed|public domain/i)
        })

        it('is said in a language\'s own sentence of the copyright line, which has no place to lose', () => {
          const german = 'Der Druck trägt eine Urheberrechtszeile des Jahres seines Bandes.'
          expect(groundFacts(noted(inPrint), words => words === NOTE_COPYRIGHT_LINE_IN_PRINT ? german : words)).toEqual([german])
        })
      })
      // A firm that the print letters as its one maker, and nobody who drew the bird (answered on 17 December 2026).
      describe('a firm that the print letters as its one maker', () => {
        const firm: PlateNote = { kind: 'firm-lettered-alone', firm: 'Bowen & Co.' }
        const told = 'The print letters one line of a maker: a firm, Bowen & Co., which put it on stone and coloured it. '
          + 'It letters nobody who drew the bird, so the credit says artist not named, and who drew the bird is not known.'

        it('names the firm, says what it did, and says that who drew the bird is not known', () => {
          expect(groundFacts(noted(firm), english)).toEqual([told])
          expect(NOTE_FIRM_LETTERED_ALONE.match(/\{\w+\}/g)).toEqual(['{firm}'])
          // It does not say that the firm drew the bird, and names nobody of the firm.
          expect(told).not.toMatch(/drawn by|drew it|painted by|of the firm/)
        })

        it('puts the firm\'s name where a language\'s own sentence has its place, and is English where the place is lost', () => {
          const german = 'Der Druck nennt nur eine Firma, {firm}; wer den Vogel zeichnete, ist nicht bekannt.'
          expect(groundFacts(noted(firm), words => words === NOTE_FIRM_LETTERED_ALONE ? german : words))
            .toEqual(['Der Druck nennt nur eine Firma, Bowen & Co.; wer den Vogel zeichnete, ist nicht bekannt.'])
          const lost = 'Der Druck nennt nur eine Firma; wer den Vogel zeichnete, ist nicht bekannt.'
          expect(groundFacts(noted(firm), words => words === NOTE_FIRM_LETTERED_ALONE ? lost : words)).toEqual([told])
        })
      })
      // The sex of the bird by the entry of the book's own explanation of the plates (answered on 17 December 2026).
      describe('the sex of the bird by the entry of its book\'s own explanation of the plates', () => {
        const byTheEntry: PlateNote = { kind: 'sex-by-book-entry', name: 'Podiceps Clarkii' }
        const told = 'The print letters no word of a sex. The record says that the plate shows the female because the explanation '
          + 'of the plates in its own volume gives the specimen figured under the name the plate letters, Podiceps Clarkii, as a '
          + 'female. The entry is taken for this plate\'s by the lettered name and not by the plate\'s number, and the book is quoted '
          + 'as a machine read its scan.'

        it('says by what the record says the sex, and that the entry is tied by the lettered name and not by the plate\'s number', () => {
          expect(groundFacts(noted(byTheEntry), english)).toEqual([told])
          expect(NOTE_SEX_BY_BOOK_ENTRY.match(/\{\w+\}/g)).toEqual(['{name}'])
        })

        it('stands beside the sentence that the plate shows the female', () => {
          const facts = groundFacts({ ...noted(byTheEntry), shows: 'female' }, english)
          expect(facts).toContain(told)
          expect(facts).toContain('The plate shows the female.')
        })

        it('puts the lettered name where a language\'s own sentence has its place, and is English where the place is lost', () => {
          const german = 'Der Druck nennt kein Geschlecht; die Erklärung der Tafeln nennt unter {name} ein Weibchen.'
          expect(groundFacts(noted(byTheEntry), words => words === NOTE_SEX_BY_BOOK_ENTRY ? german : words))
            .toEqual(['Der Druck nennt kein Geschlecht; die Erklärung der Tafeln nennt unter Podiceps Clarkii ein Weibchen.'])
          const lost = 'Der Druck nennt kein Geschlecht.'
          expect(groundFacts(noted(byTheEntry), words => words === NOTE_SEX_BY_BOOK_ENTRY ? lost : words)).toEqual([told])
        })
      })
      // The second form of the kind for a signature that two readings do not give whole or alike (answered on 17
      // December 2026): both readings give pieces of the signature letter for letter, and each doubts other letters.
      describe('a signature on the picture of which two readings give pieces alike', () => {
        const pieces: PlateNote = { kind: 'signature-in-doubt', where: 'in its lower right corner', as: 'pieces' }
        const told = 'The picture bears a signature in its lower right corner. Two readings of the scan, made apart, give '
          + 'pieces of it alike, letter for letter, and each doubts other letters, so it is not given whole. That the picture '
          + 'is by the one the credit names rests on the text of the plate\'s own book, as a machine read its scan, and on the '
          + 'record of that book.'

        it('says where the signature stands, how the two readings stand, and on which words the credit\'s name rests', () => {
          expect(groundFacts(noted(pieces), english)).toEqual([told])
          expect(NOTE_SIGNATURE_IN_DOUBT_PIECES.match(/\{\w+\}/g)).toEqual(['{where}'])
          // It gives no letter of the signature and does not say that the signature is the credited one's.
          expect(told).not.toMatch(/signature of|signed by|is the signature|\[[A-Za-z]\]|Agassiz/)
        })

        it('is the first wording for a signature that was not read', () => {
          expect(groundFacts(noted({ kind: 'signature-in-doubt', where: 'in its lower right corner', as: 'not-read' }), english))
            .toEqual(['The picture bears a signature in its lower right corner. Two readings of the scan, made apart, did not read '
              + 'it for certain, so it is not quoted, and the credit names nobody.'])
        })

        it('puts where the signature stands where a language\'s own sentence has that place, and is English where it is lost', () => {
          const german = 'Das Bild trägt eine Signatur {where}, von der zwei Lesungen Teile gleich lesen.'
          expect(groundFacts(noted(pieces), words => words === NOTE_SIGNATURE_IN_DOUBT_PIECES ? german : words))
            .toEqual(['Das Bild trägt eine Signatur in its lower right corner, von der zwei Lesungen Teile gleich lesen.'])
          const lost = 'Das Bild trägt eine Signatur, von der zwei Lesungen Teile gleich lesen.'
          expect(groundFacts(noted(pieces), words => words === NOTE_SIGNATURE_IN_DOUBT_PIECES ? lost : words)).toEqual([told])
        })
      })

      // What the record of a book says its statement of rights rests on (answered on 17 December 2026).
      describe('what the record of a book says its statement of rights rests on', () => {
        const restsOn: PlateNote = { kind: 'record-rights-fields', date: '1919', region: 'US' }
        const told = 'The record of this plate\'s book states that the book is not in copyright. It says in further fields that this '
          + 'rests on a notice of copyright that was seen, with the stated date 1919, and that it is said for the region US. The '
          + 'plate itself is shown on the ground its credit names.'

        it('says what the record states, what that rests on, and that the plate is shown on the ground its credit names', () => {
          expect(groundFacts(noted(restsOn), english)).toEqual([told])
          expect(NOTE_RECORD_RIGHTS_FIELDS.match(/\{\w+\}/g)).toEqual(['{date}', '{region}'])
          // It does not say who entered the fields, and not whether the statement is right.
          expect(NOTE_RECORD_RIGHTS_FIELDS).not.toMatch(/entered|operator|is right|is wrong|is in the public domain/)
        })

        it('puts the date and the region where a language\'s own sentence has their places, and is English where one is lost', () => {
          const german = 'Der Datensatz des Buches nennt einen Vermerk mit dem Jahr {date} für die Region {region}.'
          expect(groundFacts(noted(restsOn), words => words === NOTE_RECORD_RIGHTS_FIELDS ? german : words))
            .toEqual(['Der Datensatz des Buches nennt einen Vermerk mit dem Jahr 1919 für die Region US.'])
          const lost = 'Der Datensatz des Buches nennt einen Vermerk mit dem Jahr {date}.'
          expect(groundFacts(noted(restsOn), words => words === NOTE_RECORD_RIGHTS_FIELDS ? lost : words)).toEqual([told])
        })
      })
      // An author of the book who died later than the ground counts, and who is no maker of the plate (answered on 17
      // December 2026).
      describe('an author of the book who died later than the ground counts and is no maker of the plate', () => {
        const noMaker: PlateNote = { kind: 'author-no-maker', years: '1874-1965', after: '1955' }
        const told = 'The record of this plate\'s book names the book\'s author beside the painter, with the author\'s years, '
          + '1874-1965: the author died later than 1955. By the book\'s title page, as a machine read it, the author wrote the '
          + 'book and its illustrations in colour are the painter\'s. Nothing that was read says that the author drew or painted '
          + 'for the book, and the plate\'s ground counts those who painted or drew the plate.'

        it('says whom the record names beside the painter, what the title page says, and whom the ground counts', () => {
          expect(groundFacts(noted(noMaker), english)).toEqual([told])
          expect(NOTE_AUTHOR_NO_MAKER.match(/\{\w+\}/g)).toEqual(['{years}', '{after}'])
          // It names nobody, and it does not say for certain that the author had no hand in the pictures.
          expect(NOTE_AUTHOR_NO_MAKER).not.toMatch(/Burgess|had no hand|did not draw|never drew/)
        })

        it('puts the author\'s years and the ground\'s year where a language has their places, and is English where one is lost', () => {
          const german = 'Der Datensatz des Buches nennt den Autor mit den Jahren {years}; er starb nach {after}.'
          expect(groundFacts(noted(noMaker), words => words === NOTE_AUTHOR_NO_MAKER ? german : words))
            .toEqual(['Der Datensatz des Buches nennt den Autor mit den Jahren 1874-1965; er starb nach 1955.'])
          const lost = 'Der Datensatz des Buches nennt den Autor mit den Jahren {years}.'
          expect(groundFacts(noted(noMaker), words => words === NOTE_AUTHOR_NO_MAKER ? lost : words)).toEqual([told])
        })
      })
      // A plate tied to its card by the card's English name, whose own volume gives the bird of that name another
      // scientific name (answered on 17 December 2026).
      describe('a plate tied by the card\'s English name whose own volume gives the bird another scientific name', () => {
        const byEnglish: PlateNote = { kind: 'english-name-ties', name: 'Great-tailed Grackle', latin: 'Megaquiscalus major macrourus' }
        const told = 'The print letters this bird Great-tailed Grackle, which is this card\'s English name, and that name is what ties '
          + 'the plate to its card. The text of the plate\'s own volume gives the bird of that name another scientific name than this '
          + 'card\'s, Megaquiscalus major macrourus, and calls it one of two races of one species. This card\'s scientific name stands '
          + 'nowhere in that volume, as a machine read its scan, and no page that was read says that the volume\'s name is this '
          + 'card\'s bird.'

        it('says which name ties the plate, which other scientific name its volume gives, and what no page says', () => {
          expect(groundFacts(noted(byEnglish), english)).toEqual([told])
          expect(NOTE_ENGLISH_NAME_TIES.match(/\{\w+\}/g)).toEqual(['{name}', '{latin}'])
          // It does not say that the volume's name is the card's bird, or an older name of it.
          expect(NOTE_ENGLISH_NAME_TIES).not.toMatch(/older name|earlier name|same bird/)
        })

        it('puts the English name and the volume\'s name where a language has their places, and is English where one is lost', () => {
          const german = 'Der Druck nennt den Vogel {name}; sein Band nennt ihn {latin}.'
          expect(groundFacts(noted(byEnglish), words => words === NOTE_ENGLISH_NAME_TIES ? german : words))
            .toEqual(['Der Druck nennt den Vogel Great-tailed Grackle; sein Band nennt ihn Megaquiscalus major macrourus.'])
          const lost = 'Der Druck nennt den Vogel {name}.'
          expect(groundFacts(noted(byEnglish), words => words === NOTE_ENGLISH_NAME_TIES ? lost : words)).toEqual([told])
        })
      })
      // The third form of the kind for a signature that two readings do not give whole or alike (answered on 17
      // December 2026): the two readings differ, and no letter of the signature is given.
      describe('a signature on the picture that two readings do not give alike', () => {
        const differ: PlateNote = { kind: 'signature-in-doubt', where: 'at its lower right corner', as: 'differ' }
        const told = 'The picture bears a signature at its lower right corner. Two readings of the scan, made apart, do not give '
          + 'it alike, so no letter of it is quoted. The credit\'s name rests on lines of the text of the plate\'s own book, as a '
          + 'machine read its scan, which name that one; the record of that book does not.'

        it('says where the signature stands, that no letter of it is quoted, and on which lines the credit\'s name rests', () => {
          expect(groundFacts(noted(differ), english)).toEqual([told])
          expect(NOTE_SIGNATURE_IN_DOUBT_DIFFER.match(/\{\w+\}/g)).toEqual(['{where}'])
          // It gives no letter of the signature and does not say that the signature is the credited one's.
          expect(told).not.toMatch(/signature of|signed by|is the signature|\[[A-Za-z]\]|Fuertes/)
        })

        it('keeps the wordings of the two other forms as they are', () => {
          expect(groundFacts(noted({ kind: 'signature-in-doubt', where: 'in its lower right corner', as: 'not-read' }), english))
            .toEqual(['The picture bears a signature in its lower right corner. Two readings of the scan, made apart, did not read '
              + 'it for certain, so it is not quoted, and the credit names nobody.'])
          expect(groundFacts(noted({ kind: 'signature-in-doubt', where: 'in its lower right corner', as: 'pieces' }), english)[0])
            .toContain('give pieces of it alike, letter for letter')
        })

        it('puts where a signature that is read two ways stands where a language has that place, and is English where it is lost', () => {
          const german = 'Das Bild trägt eine Signatur {where}, die zwei Lesungen verschieden lesen.'
          expect(groundFacts(noted(differ), words => words === NOTE_SIGNATURE_IN_DOUBT_DIFFER ? german : words))
            .toEqual(['Das Bild trägt eine Signatur at its lower right corner, die zwei Lesungen verschieden lesen.'])
          const lost = 'Das Bild trägt eine Signatur, die zwei Lesungen verschieden lesen.'
          expect(groundFacts(noted(differ), words => words === NOTE_SIGNATURE_IN_DOUBT_DIFFER ? lost : words)).toEqual([told])
        })
      })

      // The fourth form of the kind for a signature, or a maker's word, that two readings do not give whole or alike
      // (answered on 17 December 2026): one small word of which one reading doubts a letter, so the word is not quoted.
      describe('a maker\'s word on the print of which one of two readings doubts a letter', () => {
        const word: PlateNote = { kind: 'signature-in-doubt', where: 'in the lower border of its frame', as: 'word' }
        const told = 'The print bears one small word in the lower border of its frame, where such a print names its maker. One '
          + 'of two readings of the scan, made apart, gives it for certain and the other doubts one letter of it, so the word is '
          + 'not quoted. The credit names the one whom the record of the plate\'s book names as the maker of its plates.'

        it('says where the word stands, how the two readings stand, that it is not quoted, and whom the record of the book names', () => {
          expect(groundFacts(noted(word), english)).toEqual([told])
          expect(NOTE_SIGNATURE_IN_DOUBT_WORD.match(/\{\w+\}/g)).toEqual(['{where}'])
          // It gives no letter of the word and does not say that the word is the credited one's name.
          expect(told).not.toMatch(/word is (?:the|that|his|her)|is the credited one's|signed by|\[[A-Za-z]\]|Martinet/)
        })

        it('keeps the wordings of the three other forms of a signature as they are', () => {
          expect(groundFacts(noted({ kind: 'signature-in-doubt', where: 'at its lower right corner', as: 'differ' }), english)[0])
            .toContain('do not give it alike, so no letter of it is quoted')
          expect(groundFacts(noted({ kind: 'signature-in-doubt', where: 'in its lower right corner', as: 'not-read' }), english)[0])
            .toContain('did not read it for certain, so it is not quoted, and the credit names nobody')
          expect(groundFacts(noted({ kind: 'signature-in-doubt', where: 'in its lower right corner', as: 'pieces' }), english)[0])
            .toContain('give pieces of it alike, letter for letter')
        })

        it('puts where a maker\'s word stands where a language has that place, and is English where it is lost', () => {
          const german = 'Der Druck trägt {where} ein kleines Wort, das zwei Lesungen nicht gleich sicher lesen.'
          expect(groundFacts(noted(word), words => words === NOTE_SIGNATURE_IN_DOUBT_WORD ? german : words))
            .toEqual(['Der Druck trägt in the lower border of its frame ein kleines Wort, das zwei Lesungen nicht gleich sicher lesen.'])
          const lost = 'Der Druck trägt ein kleines Wort, das zwei Lesungen nicht gleich sicher lesen.'
          expect(groundFacts(noted(word), words => words === NOTE_SIGNATURE_IN_DOUBT_WORD ? lost : words)).toEqual([told])
        })
      })
      // The kind for a maker's line of which one initial was not read for certain (answered on 17 December 2026).
      describe('a maker\'s line of which one initial was not read for certain', () => {
        const initial: PlateNote = { kind: 'maker-initial-unsure' }
        const told = 'The print\'s small line names the maker as the one who drew the plate and put it on stone. '
          + 'Of the two initials before the name in that line, the second could not be read for certain. '
          + 'The credit names the maker whom the record of the book names with both initials.'

        it('says what the line names the maker as, that the second initial was not read for certain, and whom the credit names', () => {
          expect(groundFacts(noted(initial), english)).toEqual([told])
          // It has no place, and it gives no initial: no single capital before a point, and no letter in brackets.
          expect(NOTE_MAKER_INITIAL_UNSURE).not.toMatch(/\{\w+\}|\b[A-Z]\.|\[[A-Za-z]\]/)
        })

        it('is said in a language\'s own sentence, which has no place to lose', () => {
          const german = 'Die kleine Zeile nennt den Zeichner; der zweite Anfangsbuchstabe wurde nicht sicher gelesen.'
          const said = (words: string) => words === NOTE_MAKER_INITIAL_UNSURE ? german : words
          expect(groundFacts(noted(initial), said)).toEqual([german])
        })
      })
      // The second wording of the kind for a file's data (answered on 16 December 2026): the file's own data, read
      // from the file itself where its page shows no table of them.
      describe('a file whose own data name a program, where its page shows no table of them', () => {
        const note: PlateNote = { kind: 'file-data-software', file: 'A Photo Editor 10.0' }
        const told = 'The data stored in the picture file name A Photo Editor 10.0; they were read from the file itself, '
          + 'since the page of this plate shows no table of them, and that page says nothing of a change to the picture.'

        it('says what the file\'s data name, that they were read from the file itself, and that its page tells of no change', () => {
          expect(groundFacts(noted(note), english)).toEqual([told])
          expect(NOTE_FILE_DATA_SOFTWARE_FILE.match(/\{\w+\}/g)).toEqual(['{file}'])
          // It says neither that the picture was changed nor that it was not.
          expect(NOTE_FILE_DATA_SOFTWARE_FILE).not.toMatch(/was changed|not changed|unchanged|edited|retouch|looked at/)
        })

        it('leaves the kind\'s first wording to a credit that has the rows of the page\'s table', () => {
          const rows: PlateNote = { kind: 'file-data-software', rows: 'Software used: A Photo Editor 10.0' }
          expect(groundFacts(noted(rows), english)).toEqual([
            'The page of this plate shows data stored in the picture file (Software used: A Photo Editor 10.0) '
              + 'and says nothing of a change to the picture.',
          ])
        })

        it('is said in a language\'s own words where the language has them, with the file\'s words where it puts them', () => {
          const german = 'Aus der Bilddatei selbst gelesen: {file}. Die Seite sagt nichts von einer Änderung des Bildes.'
          const words = (text: string) => text === NOTE_FILE_DATA_SOFTWARE_FILE ? german : text
          expect(groundFacts(noted(note), words)).toEqual([german.replace('{file}', 'A Photo Editor 10.0')])
          // A translation that has lost the place is not used.
          const short = 'Die Seite sagt nichts von einer Änderung des Bildes.'
          const lost = (text: string) => text === NOTE_FILE_DATA_SOFTWARE_FILE ? short : text
          expect(groundFacts(noted(note), lost)).toEqual([told])
        })
      })

      it('says every note, after everything else and in the credit\'s order', () => {
        expect(groundFacts({ ...noted(cut, another), rights: 'none', printedName: 'Pipra aureola' }, english)).toEqual([
          'The source states no rights in its record of the book.', 'The plate names this bird Pipra aureola.', says.cut, says.another,
        ])
        expect(groundFacts(noted(another, cut, plumage, maker), english)).toEqual([says.another, says.cut, says.plumage, says.maker])
        expect(groundFacts(noted(), english)).toEqual([])
        expect(groundFacts({ ...published, notes: undefined }, english)).toEqual([])
      })

      it('puts what a note gives where a language wants it, and does not use a translation that has lost its place', () => {
        const into = (text: string, translated: string, note: PlateNote) =>
          groundFacts(noted(note), words => words === text ? translated : words)

        expect(into(NOTE_ANOTHER_BIRD, 'Laut der Seite dieser Tafel zeigt sie {bird} und nicht den Vogel dieser Karte.', another)).toEqual([
          'Laut der Seite dieser Tafel zeigt sie Kangaroo Island Emu (Dromaius baudinianus) und nicht den Vogel dieser Karte.',
        ])
        expect(into(NOTE_ANOTHER_BIRD, 'Die Seite dieser Tafel nennt einen anderen Vogel.', another)).toEqual([says.another])
        expect(into(NOTE_SCAN_CUTS_FIGURE, 'Der Scan endet vor dem Vogel; es fehlt: {part}.', cut))
          .toEqual(['Der Scan endet vor dem Vogel; es fehlt: the tip of the tail.'])
        expect(into(NOTE_SCAN_CUTS_FIGURE, 'Der Scan endet vor dem Vogel.', cut)).toEqual([says.cut])
        expect(into(NOTE_MAKER_UNSURE, 'Als {role} nennt die Seite die Person, die hier steht; die Zeile des Drucks blieb unklar.', maker))
          .toEqual(['Als author nennt die Seite die Person, die hier steht; die Zeile des Drucks blieb unklar.'])
        expect(into(NOTE_MAKER_UNSURE, 'Die Zeile des Drucks war nicht sicher zu lesen.', maker)).toEqual([says.maker])
        // A place written twice is no place either.
        expect(into(NOTE_ANOTHER_BIRD, '{bird} und {bird}.', another)).toEqual([says.another])
        // The sentence without a place is the language's as it is.
        expect(into(NOTE_SEX_FROM_PLUMAGE, 'Die Tafel zeigt nur das Weibchen, was an seinem Gefieder abgelesen wurde.', plumage))
          .toEqual(['Die Tafel zeigt nur das Weibchen, was an seinem Gefieder abgelesen wurde.'])
      })

      it('says of a note\'s sentence too whether it is English inside another language', () => {
        const german = (words: string) => words === NOTE_ANOTHER_BIRD ? 'Laut der Seite dieser Tafel zeigt sie {bird}.' : words

        expect(shownGroundFacts(noted(another, plumage), english, false))
          .toEqual([{ words: says.another, english: false }, { words: says.plumage, english: false }])
        expect(shownGroundFacts(noted(another, plumage), english, true))
          .toEqual([{ words: says.another, english: true }, { words: says.plumage, english: true }])
        expect(shownGroundFacts(noted(another, plumage), german, true)).toEqual([
          { words: 'Laut der Seite dieser Tafel zeigt sie Kangaroo Island Emu (Dromaius baudinianus).', english: false },
          { words: says.plumage, english: true },
        ])
        // A translation that lost the place is not used, and the sentence says that it is English.
        const lost = (words: string) => words === NOTE_ANOTHER_BIRD ? 'Die Seite nennt einen anderen Vogel.' : words
        expect(shownGroundFacts(noted(another), lost, true)).toEqual([{ words: says.another, english: true }])
      })
    })

    it('says that the source states no rights, where the credit says so', () => {
      expect(groundFacts({ ...published, rights: 'none' }, english)).toEqual(['The source states no rights in its record of the book.'])
    })

    it('says when the artist died beside a ground that rests on a year', () => {
      for (const ground of ['us-before-1929', 'before-1870', 'old-publication', 'printed-by-1849'] as const)
        expect(groundFacts({ ...published, ground, last: 'Ben Example', died: 1927 }, english))
          .withContext(ground).toEqual(['Ben Example died in 1927.'])
    })

    // "Copyright 1855 by John Cassin" in the record of a book is not "no rights": the credit says
    // what the record holds, with the year.
    it('says that the source notes a copyright of long ago and nothing else, where the credit says so', () => {
      expect(groundFacts({ ...published, rights: 'notice', noticeYear: 1855 }, english))
        .toEqual(['The source notes a copyright of 1855 in its record of the book and says nothing else about rights.'])
      // Never the sentence that the source states no rights, and no sentence without the year.
      expect(groundFacts({ ...published, rights: 'notice' }, english)).toEqual([])
      expect(groundFacts({ ...published, noticeYear: 1855 }, english)).toEqual([])
    })

    it('says both, the artist first', () => {
      expect(groundFacts({ ...published, last: 'Ben Example', died: 1927, rights: 'none' }, english))
        .toEqual(['Ben Example died in 1927.', 'The source states no rights in its record of the book.'])
      expect(groundFacts({ ...published, last: 'Ben Example', died: 1927, rights: 'notice', noticeYear: 1855 }, english)).toEqual([
        'Ben Example died in 1927.',
        'The source notes a copyright of 1855 in its record of the book and says nothing else about rights.',
      ])
    })

    it('puts the name and the year where a language wants them, and does not use a translation that has lost one', () => {
      const died: PlateCredit = { ...published, last: 'Ben Example', died: 1927 }
      const into = (translated: string) => groundFacts(died, words => words === ARTIST_DIED ? translated : words)

      expect(into('{year}年に{artist}が死去。')).toEqual(['1927年にBen Exampleが死去。'])
      expect(into('{artist} starb {year}.')).toEqual(['Ben Example starb 1927.'])
      for (const broken of ['{artist} starb.', 'Gestorben {year}.', '{artist} {artist} {year}', '{artist} starb {jahr}.', ''])
        expect(into(broken)).withContext(broken).toEqual(['Ben Example died in 1927.'])
    })

    // What a template needs beside the sentence: whether it is English inside another language, so
    // that the element can say so (`lang="en"`).
    it('says of each sentence whether it is English inside another language', () => {
      const both: PlateCredit = { ...published, last: 'Ben Example', died: 1927, rights: 'none' }
      const german = (words: string) => words === ARTIST_DIED ? '{artist} starb {year}.' : words

      // On the English site nothing is English inside another language.
      expect(shownGroundFacts(both, english, false)).toEqual([
        { words: 'Ben Example died in 1927.', english: false },
        { words: 'The source states no rights in its record of the book.', english: false },
      ])
      // In German, with one of the two sentences translated.
      expect(shownGroundFacts(both, german, true)).toEqual([
        { words: 'Ben Example starb 1927.', english: false },
        { words: 'The source states no rights in its record of the book.', english: true },
      ])
      // A translation that lost a place is not used, so what is shown is English.
      expect(shownGroundFacts(both, words => words === ARTIST_DIED ? '{artist} ist gestorben.' : words, true)[0])
        .toEqual({ words: 'Ben Example died in 1927.', english: true })
    })

    it('puts the year of the notice where a language wants it, and does not use a translation that has lost it', () => {
      const noted: PlateCredit = { ...published, rights: 'notice', noticeYear: 1855 }
      const into = (translated: string) => groundFacts(noted, words => words === RIGHTS_NOTICE ? translated : words)

      expect(into('書誌情報には{year}年の著作権表示があります。')).toEqual(['書誌情報には1855年の著作権表示があります。'])
      for (const broken of ['Die Quelle vermerkt ein Copyright.', 'Copyright von {jahr}.', '{year} {year}', ''])
        expect(into(broken)).withContext(broken)
          .toEqual(['The source notes a copyright of 1855 in its record of the book and says nothing else about rights.'])
    })

    // A book can give a bird a scientific name that was first given to another bird. A reader who
    // looks the name up finds the other bird, so the credit says it, after everything about the
    // ground.
    it('says that the book\'s name for the bird was first given to another bird, where the credit names it', () => {
      const named: PlateCredit = { ...published, nameOfAnother: 'Phalacrocorax dilophus' }
      const sentence = 'The book names this bird Phalacrocorax dilophus, a name that was first given to another bird.'

      expect(groundFacts(named, english)).toEqual([sentence])
      expect(groundFacts({ ...named, rights: 'none' }, english))
        .toEqual(['The source states no rights in its record of the book.', sentence])
      expect(groundFacts({ ...named, ground: 'artist', last: 'Ben Example', died: 1890 }, english)).toEqual([sentence])
      expect(groundFacts({ ...published, nameOfAnother: '' }, english)).toEqual([])
    })

    it('puts that name where a language wants it, and does not use a translation that has lost its place', () => {
      const named: PlateCredit = { ...published, nameOfAnother: 'Phalacrocorax dilophus' }
      const into = (translated: string) => groundFacts(named, words => words === NAME_OF_ANOTHER ? translated : words)

      expect(into('Das Buch nennt diesen Vogel {name}; der Name galt zuerst einem anderen Vogel.'))
        .toEqual(['Das Buch nennt diesen Vogel Phalacrocorax dilophus; der Name galt zuerst einem anderen Vogel.'])
      for (const broken of ['Das Buch nennt diesen Vogel anders.', '{name} {name}', 'Das Buch nennt ihn {Name}.', ''])
        expect(into(broken)).withContext(broken)
          .toEqual(['The book names this bird Phalacrocorax dilophus, a name that was first given to another bird.'])
      // A name is not a pattern.
      expect(groundFacts({ ...published, nameOfAnother: '$& $1' }, english))
        .toEqual(['The book names this bird $& $1, a name that was first given to another bird.'])
    })

    it('says of that sentence too whether it is English inside another language, whatever name is in it', () => {
      const named: PlateCredit = { ...published, rights: 'none', nameOfAnother: 'Phalacrocorax dilophus' }
      const sentence = 'The book names this bird Phalacrocorax dilophus, a name that was first given to another bird.'
      const german = (words: string) => words === NAME_OF_ANOTHER ? 'Das Buch nennt diesen Vogel {name}.' : words

      expect(shownGroundFacts(named, english, false).map(fact => fact.english)).toEqual([false, false])
      // The name is a scientific one, the same in every language: the sentence is the language's by its own words.
      expect(shownGroundFacts(named, german, true)).toEqual([
        { words: 'The source states no rights in its record of the book.', english: true },
        { words: 'Das Buch nennt diesen Vogel Phalacrocorax dilophus.', english: false },
      ])
      // A language without the row, and one whose translation lost the name's place: English, and said so.
      expect(shownGroundFacts(named, english, true)[1]).toEqual({ words: sentence, english: true })
      expect(shownGroundFacts(named, words => words === NAME_OF_ANOTHER ? 'Das Buch nennt ihn anders.' : words, true)[1])
        .toEqual({ words: sentence, english: true })
    })

    // The credits the site ships: the six plates of the one book whose record says nothing about
    // rights but "Copyright 1855 by John Cassin", a plate whose source states no rights, a
    // plate whose book gives the bird a name that was first another bird's, and the plates that
    // print another name than their card's. The line of the ground of the two years names who
    // died last and when itself, so such a plate has no sentence for that.
    it('has a sentence for the shipped plates whose credit has one, and for no other', () => {
      const withFact = Object.keys(credits).filter(id => groundFacts(credits[id], english).length)

      expect(withFact.length).toBeGreaterThan(0)
      const diedLately = (id: string) => !['artist', 'died-by-1955'].includes(credits[id].ground) && credits[id].died
      // A note has a sentence, but for the note that the year is not known, which the year's place says.
      const noteSays = (id: string) => (credits[id].notes ?? []).some(note => note.kind !== 'year-not-known')
      const saysSo = (id: string) =>
        credits[id].rights || credits[id].nameOfAnother || credits[id].printedName || credits[id].shows || noteSays(id)
      expect(withFact.filter(id => !saysSo(id) && !diedLately(id))).toEqual([])
      expect(Object.keys(credits).filter(id => saysSo(id) && !withFact.includes(id))).toEqual([])
      // The name the plate prints is the last sentence but for the one about what the plate shows
      // and the sentences of the credit's notes, which come after everything else.
      for (const id of Object.keys(credits).filter(key => credits[key].printedName))
        expect(groundFacts({ ...credits[id], shows: undefined, notes: undefined }, english).pop()).withContext(id)
          .toBe(`The plate names this bird ${credits[id].printedName}.`)
      for (const id of Object.keys(credits).filter(key => credits[key].shows))
        expect(groundFacts({ ...credits[id], notes: undefined }, english).pop()).withContext(id).toBe('The plate shows the female.')
      const named = Object.keys(credits).filter(id => credits[id].nameOfAnother)
      expect(named.length).toBeGreaterThan(0)
      for (const id of named)
        expect(groundFacts({ ...credits[id], notes: undefined }, english).pop()).withContext(id)
          .toBe(`The book names this bird ${credits[id].nameOfAnother}, a name that was first given to another bird.`)
      // Every note of a shipped credit is of a kind the site has words for, and the credit says each:
      // as many sentences more as it has notes with a sentence.
      for (const id of Object.keys(credits).filter(key => credits[key].notes)) {
        const kinds = credits[id].notes.map(note => note.kind)
        const known = ['another-bird', 'scan-cuts-figure', 'sex-from-plumage', 'sex-not-told', 'maker-unsure', 'maker-line-unread',
          'year-not-known', 'name-tie-list', 'name-tie-page', 'name-tie-category', 'name-tie-book', 'name-tie-unlettered', 'name-tie-older',
          'maker-not-lettered', 'picture-of-a-painting', 'year-of-the-work', 'two-years-on-page',
          'name-tie-page-name', 'name-tie-other-file', 'maker-lettered-not-named', 'race-not-told',
          'name-tie-book-other-file', 'age-from-plumage', 'name-word-unsure', 'name-tie-other-book', 'name-tie-pieces',
          'maker-from-other-file',
          'name-tie-book-list',
          'maker-years-by-name',
          'drawer-not-lettered',
          'name-tie-inferred',
          'initials-not-read',
          'name-tie-other-file-category',
          'year-with-file-time', 'file-data-software', 'name-tie-catalogue', 'year-in-a-span', 'maker-by-signature',
          'dedication-beside-ground', 'licence-version-described', 'maker-lines-in-doubt', 'maker-by-page-lines-unread',
          'year-plate-or-volume', 'one-figure-of-several',
          'author-not-credited', 'which-figure', 'maker-or-direction', 'other-kind-left-out',
          'part-of-work-not-named', 'ages-not-told', 'volume-margins-cropped',
          'maker-not-a-person', 'date-of-the-album', 'name-tie-catalogue-plate', 'printed-name-cut-off', 'maker-line-cut-off',
          'stone-by-a-firm', 'name-tie-figure-number', 'maker-by-title-words', 'year-by-the-works-category', 'file-data-terms-of-use',
          'maker-initial-unsure', 'no-known-restrictions', 'signature-in-doubt', 'copyright-line-in-print', 'firm-lettered-alone',
          'sex-by-book-entry', 'record-rights-fields', 'author-no-maker', 'english-name-ties', 'colourist-not-told', 'name-tie-account',
          'source-scan-licence', 'second-line-not-read', 'second-figure-not-named', 'sex-sign-not-quoted', 'file-put-back',
          'lettering-not-quoted', 'figure-by-page-note', 'sex-and-age-not-said', 'name-tie-species-file', 'english-name-lettered',
          'year-by-library-record', 'name-then-wider', 'colourists-not-named']
        expect(kinds.filter(kind => !known.includes(kind))).withContext(id).toEqual([])
        const without = groundFacts({ ...credits[id], notes: undefined }, english)
        expect(groundFacts(credits[id], english).length - without.length).withContext(id)
          .toBe(kinds.filter(kind => kind !== 'year-not-known').length)
        expect(credits[id].year === 'year not known').withContext(id).toBe(kinds.includes('year-not-known'))
      }
      // Nothing stated about rights, or a notice alone, is said only of a plate that stands on
      // a year of its own that was read; a notice only beside a year of publication in the United
      // States, where a copyright of a year before 1929 has run out.
      const onYears = ['us-before-1929', 'printed-by-1849']
      // ONE more case (answered on 17 December 2026): the ground of a painter who died by 1955, where the
      // source states no rights at all, never beside a notice, and the credit says who died and when, in
      // 1955 or earlier. That the record quotes both years of that ground is held where the records are
      // read (test/plates.test.mjs).
      const twoYears = (credit: PlateCredit) => credit.ground === 'died-by-1955' && credit.rights === 'none'
        && !!credit.last && credit.died !== undefined && credit.died <= 1955
      // And ONE more (decided on 23 December 2026): the ground of makers who died more than 100 years
      // ago, where the source states no rights at all, never beside a notice, and the credit says who
      // died and when, in 1925 or earlier. Until then that ground was one of the list above and was
      // asked nothing. That the record quotes those years from the record of the plate's own scanned
      // volume is held where the records are read (test/plates.test.mjs).
      const byItsMaker = (credit: PlateCredit) => credit.ground === 'artist' && credit.rights === 'none'
        && !!credit.last && credit.died !== undefined && credit.died <= 1925
      const offItsGround = (credit: PlateCredit) => !!credit.rights && !onYears.includes(credit.ground)
        && !twoYears(credit) && !byItsMaker(credit)
      expect(Object.values(credits).filter(offItsGround)).toEqual([])
      // The case, tried on planted credits: taken with the two years' ground, and refused beside a
      // notice, without the one who died, with a year of death after 1955 and on a ground of the source's word.
      const planted: PlateCredit = {
        artist: 'Cora Example', work: 'A Book of Birds', year: '1912', source: 'Internet Archive',
        page: 'https://archive.org/details/abook/page/n77/mode/1up',
        ground: 'died-by-1955', last: 'Cora Example', died: 1941, rights: 'none',
      }
      expect(offItsGround(planted)).toBeFalse()
      const unnamed: PlateCredit = { ...planted, last: undefined, died: undefined }
      for (const ground of onYears)
        expect(offItsGround({ ...unnamed, ground: ground as PlateCredit['ground'] })).withContext(ground).toBeFalse()
      expect(offItsGround({ ...planted, rights: 'notice', noticeYear: 1912 })).withContext('beside a notice').toBeTrue()
      expect(offItsGround({ ...planted, last: undefined })).withContext('without the one who died').toBeTrue()
      expect(offItsGround({ ...planted, died: undefined })).withContext('without the year of death').toBeTrue()
      expect(offItsGround({ ...planted, died: 1956 })).withContext('a year of death after 1955').toBeTrue()
      for (const ground of ['before-1870', 'old-publication', 'made-by-1849'])
        expect(offItsGround({ ...planted, ground: ground as PlateCredit['ground'] })).withContext(ground).toBeTrue()
      // The case of 23 December 2026, tried on planted credits: taken on the ground of makers who died
      // more than 100 years ago, and refused beside a notice, without the one who died, without the
      // year, with 1926, and with the painter of the two years' credit, who died in 1941.
      const drawn: PlateCredit = { ...planted, ground: 'artist', year: '1907–1912', died: 1921 }
      expect(offItsGround(drawn)).toBeFalse()
      expect(offItsGround({ ...drawn, died: 1925 })).withContext('1925').toBeFalse()
      expect(offItsGround({ ...drawn, rights: 'notice', noticeYear: 1912 })).withContext('artist beside a notice').toBeTrue()
      expect(offItsGround({ ...drawn, last: undefined })).withContext('artist without the one who died').toBeTrue()
      expect(offItsGround({ ...drawn, died: undefined })).withContext('artist without the year of death').toBeTrue()
      expect(offItsGround({ ...drawn, died: 1926 })).withContext('artist with 1926').toBeTrue()
      expect(offItsGround({ ...planted, ground: 'artist' })).withContext('artist with 1941').toBeTrue()
      expect(offItsGround({ ...unnamed, ground: 'artist' })).withContext('artist with nobody').toBeTrue()
      const noted = Object.values(credits).filter(credit => credit.rights === 'notice' || credit.noticeYear)
      expect(noted.length).toBeGreaterThan(0)
      expect(noted.filter(credit => credit.rights !== 'notice' || credit.ground !== 'us-before-1929' || !(credit.noticeYear < 1929)))
        .toEqual([])
    })
  })

  // A plate whose painted scene was left out is not the plate as it was drawn, and its credit says
  // so. Every other plate says nothing of the kind. (A plate that was edited after the cut says what
  // was done in a line of its own, editedLine() above: the two are different fields of a credit.)
  describe('sceneWords()', () => {
    const english = (words: string) => words
    const EDITED = 'Edited for Wingsearch: painted scene removed.'
    const drawn: PlateCredit = {
      artist: 'Ben Example', work: 'A Made-Up Book of Marsh Birds', year: '1848', source: 'Internet Archive',
      scan: 'Example Town Library', page: 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up',
      ground: 'artist', last: 'Ben Example', died: 1890,
    }

    it('says that a plate was edited for the site, and what was left out, where the credit says so', () => {
      expect(sceneWords({ ...drawn, scene: 'removed' }, english)).toBe(EDITED)
      expect(SCENE_TEXT.removed).toBe(EDITED)
    })

    it('says nothing for a plate whose scene was not left out, or for something the site has no words for', () => {
      expect(sceneWords(drawn, english)).toBe('')
      expect(sceneWords({ ...drawn, scene: 'recoloured' as PlateCredit['scene'] }, english)).toBe('')
      // What was done to a plate after the cut is another field, and this sentence does not follow it.
      const editedAfterTheCut: PlateCredit = { ...drawn, edited: ['background removed'] }
      expect(sceneWords(editedAfterTheCut, english)).toBe('')
      // And a picture under a licence says it in the licence's own line, with everything else this site changed.
      expect(sceneWords({ ...drawn, scene: 'removed', licence: OWN_PICTURE.licence }, english)).toBe('')
    })

    it('says it in the reader\'s language', () => {
      const german = (words: string) => words === EDITED ? 'Für Wingsearch bearbeitet: gemalte Szene entfernt.' : words
      expect(sceneWords({ ...drawn, scene: 'removed' }, german)).toBe('Für Wingsearch bearbeitet: gemalte Szene entfernt.')
    })

    // The credits the site ships: the plates whose painted scene was left out are from books at the
    // Internet Archive, and they are the only ones that have this sentence. Such a plate may be edited
    // after the cut as well (answered on 11 December 2026): its credit then says both, the scene's
    // sentence and, in the line of the edit, what the edit did.
    it('has the sentence for the shipped plates whose scene was left out, which are plates from books, and for no other', () => {
      const without = Object.keys(credits).filter(id => credits[id].scene)

      expect(without.length).toBeGreaterThan(0)
      expect(without.length).toBeLessThan(Object.keys(credits).length)
      expect(without.filter(id => sceneWords(credits[id], english) !== EDITED)).toEqual([])
      expect(without.filter(id => credits[id].source !== 'Internet Archive')).toEqual([])
      expect(Object.keys(credits).filter(id => !credits[id].scene && sceneWords(credits[id], english))).toEqual([])
      const both = without.filter(id => credits[id].edited && !credits[id].licence)
      expect(both.filter(id => !editedLine(credits[id], english).startsWith('Edited for Wingsearch: '))).toEqual([])
      expect(both.filter(id => sceneWords(credits[id], english) === editedLine(credits[id], english))).toEqual([])
    })
  })

  // The one question a card's page asks: is there a plate to show, and what is its credit.
  describe('PagePlates', () => {
    const robin = card('American Robin')
    const bare = BARE
    const picture = (id: number) => `assets/cards/birds-plates/${id}.webp`
    let seen: (Plate | null)[]
    // The picture and the credit of each answer. Its frame is left to plate-frame.spec.ts.
    const watch = (id: number) => {
      seen = []
      return TestBed.inject(PagePlates).plateOf(id).subscribe(plate => seen.push(plate && { picture: plate.picture, credit: plate.credit }))
    }

    // A card's page shows the card's plate to every visitor. What is chosen as "Bird display" says
    // how the cards are painted; the plate stands on the page beside the card, with its credit.
    // American Robin has a hand-drawn card too, so with that pack chosen its card shows a picture
    // that is not a plate, and its page the plate all the same.
    it('answers with the plate and asks for its credit, whatever pictures are chosen for the cards', () => {
      for (const pack of [DEFAULT_ASSET_PACK, SILHOUETTES, 'robbie', PLATES, 'no such pack', undefined]) {
        TestBed.resetTestingModule()
        configure(pack)
        watch(robin.id)
        expect(seen).withContext(String(pack)).toEqual([{ picture: picture(robin.id), credit: null }])

        http.expectOne(BOXES).flush(BoxesFile)
        http.expectOne(MANIFEST).flush(PlatesFile)
        expect(seen).withContext(String(pack)).toEqual([
          { picture: picture(robin.id), credit: null }, { picture: picture(robin.id), credit: credits[robin.id] },
        ])
      }
    })

    // First the plate's place, at once, so that the page is laid out with it from its first frame;
    // then the plate with its credit.
    it('answers with the plate\'s place at once and with its credit when the file is here, which is fetched once', () => {
      configure(DEFAULT_ASSET_PACK)
      watch(robin.id)
      expect(seen).toEqual([{ picture: picture(robin.id), credit: null }])
      http.expectOne(BOXES).flush(BoxesFile)
      http.expectOne(MANIFEST).flush(PlatesFile)
      expect(seen[1]).toEqual({ picture: picture(robin.id), credit: credits[robin.id] })

      const owl = card('Barn Owl').id
      watch(owl)
      http.expectNone(MANIFEST)
      http.expectNone(BOXES)
      expect(seen[seen.length - 1]).toEqual({ picture: picture(owl), credit: credits[owl] })
    })

    it('answers none for a card the pack has no plate for, and fetches nothing for it, whatever is chosen', () => {
      // The spec's own bird: no card of the data has its id, and the pack's list does not name it.
      expect(initialState.birdCards.some(other => other.id === bare.id)).toBe(false)
      expect(hasPlate(bare.id)).toBe(false)
      for (const pack of [DEFAULT_ASSET_PACK, 'robbie', PLATES]) {
        TestBed.resetTestingModule()
        configure(pack)
        watch(bare.id)

        http.expectNone(MANIFEST)
        http.expectNone(BOXES)
        expect(seen).withContext(pack).toEqual([null])
      }
    })

    // The page that is open while the visitor changes "Bird display" keeps the plate it has.
    it('says nothing new, and asks for nothing again, when the choice changes under an open page', () => {
      configure(DEFAULT_ASSET_PACK)
      watch(robin.id)
      http.expectOne(BOXES).flush(BoxesFile)
      http.expectOne(MANIFEST).flush(PlatesFile)
      for (const pack of [PLATES, 'robbie', SILHOUETTES])
        store.setState(state(pack))

      expect(seen).toEqual([{ picture: picture(robin.id), credit: null }, { picture: picture(robin.id), credit: credits[robin.id] }])
      http.expectNone(MANIFEST)
      http.expectNone(BOXES)
    })

    it('answers none when the file cannot be fetched, and asks again the next time', () => {
      configure(DEFAULT_ASSET_PACK)
      watch(robin.id)
      http.expectOne(BOXES).flush(BoxesFile)
      http.expectOne(MANIFEST).flush(null, { status: 504, statusText: 'Gateway Timeout' })
      expect(seen[seen.length - 1]).toBeNull()

      watch(robin.id)
      http.expectNone(BOXES)
      http.expectOne(MANIFEST).flush(PlatesFile)
      expect(seen[seen.length - 1].credit).toEqual(credits[robin.id])
    })

    // `PagePlates.plateOf()` is the one place that decides who is shown a plate on a card's page, and
    // it cannot go by what a visitor chose: the service is made here where there is no store to ask.
    it('decides without the visitor\'s choice: it answers where there is no store to read one from', () => {
      TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] })
      http = TestBed.inject(HttpTestingController)
      watch(robin.id)
      http.expectOne(BOXES).flush(BoxesFile)
      http.expectOne(MANIFEST).flush(PlatesFile)

      expect(seen).toEqual([{ picture: picture(robin.id), credit: null }, { picture: picture(robin.id), credit: credits[robin.id] }])
    })
  })

  // The plate on a card's page, with the credits the site ships: what stands under the picture.
  describe('on a card\'s page', () => {
    let fixture: ComponentFixture<PagePlateComponent>
    const show = (bird: BirdCard, file: unknown = PlatesFile, beakNote = true): HTMLElement => {
      configure(PLATES, [PagePlateComponent])
      let plate: Plate | null
      TestBed.inject(PagePlates).plateOf(bird.id).subscribe(answer => plate = answer)
      http.expectOne(BOXES).flush(BoxesFile)
      http.expectOne(MANIFEST).flush(file)
      fixture = TestBed.createComponent(PagePlateComponent)
      fixture.componentRef.setInput('plate', plate)
      fixture.componentRef.setInput('name', bird['Common name'])
      fixture.componentRef.setInput('beakNote', beakNote)
      fixture.detectChanges()
      return fixture.nativeElement
    }
    const text = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()
    const caption = (el: HTMLElement) => Array.from(el.querySelectorAll('figcaption > span')).map(text)

    it('credits the plate under it: artist, work, year, the source with a link to the scan, and the ground', () => {
      const el = show(card('American Robin'))

      expect(text(el.querySelector('figcaption .credit'))).toBe('John Gould, Elizabeth Gould and Edward Lear · The Birds of Europe · 1837')
      // The page of this scan names nobody the scan comes from, so the line is the source's alone.
      expect(credits[card('American Robin').id].scan).toBeUndefined()
      expect(text(el.querySelector('figcaption .source'))).toBe('Source: Wikimedia Commons')
      expect(text(el.querySelector('figcaption'))).not.toContain('Scan')
      expect(text(el.querySelector('figcaption .ground')))
        .toBe('Public domain: the artist died more than 100 years ago (Edward Lear, 1888)')
      const scan = el.querySelector<HTMLAnchorElement>('figcaption a')
      expect(text(scan)).toBe('Wikimedia Commons')
      expect(scan.href).toBe('https://commons.wikimedia.org/wiki/File:GouldBirdsEuropeIIMigratory_Ouzel.jpg')
      expect(scan.target).toBe('_blank')
      expect(scan.rel).toBe('noopener noreferrer')
    })

    // Where the scan's page names who the scan comes from, the credit names them first and the
    // source after them, in one line, and the source's name is still the link.
    it('names who the scan comes from and the source in one line, where the scan\'s page names them', () => {
      const condor = card('California Condor')
      expect(credits[condor.id].scan).toBe('Biodiversity Heritage Library')
      const el = show(condor, PlatesFile, false)

      expect(caption(el)).toEqual([
        'John James Audubon · The Birds of America · 1840',
        'Scan: Biodiversity Heritage Library, via Wikimedia Commons',
        'Public domain: published more than 140 years ago, and the source states that its author died more than 70 years ago',
      ])
      expect(text(el.querySelector('figcaption'))).not.toContain('Source')
      const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('figcaption a'))
      expect(links.map(text)).toEqual(['Wikimedia Commons'])
      expect(links[0].href).toBe(credits[condor.id].page)
      expect(links[0].target).toBe('_blank')
      expect(links[0].rel).toBe('noopener noreferrer')
    })

    // A plate whose scan is under a licence that asks for credit: the licence's name, which is the
    // link to its text, whom it asks to be named, and that the picture is not the scan as it was.
    // The line stands after the one with the link to the scan's page and before the ground.
    it('credits a plate whose scan is under a licence as the licence asks', () => {
      const avocet = card('American Avocet')
      expect(credits[avocet.id].licence).toEqual({
        name: 'CC BY', version: '2.0', url: 'https://creativecommons.org/licenses/by/2.0/', author: 'Biodiversity Heritage Library',
      })
      const el = show(avocet, PlatesFile, false)

      expect(caption(el)).toEqual([
        'John James Audubon · The Birds of America · 1843',
        'Scan: Biodiversity Heritage Library, via Wikimedia Commons',
        LICENSED_LINE,
        'Public domain: published more than 140 years ago, and the source states that its author died more than 70 years ago',
      ])
      const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('figcaption a'))
      expect(links.map(text)).toEqual(['Wikimedia Commons', 'CC BY 2.0'])
      expect(links[0].href).toBe(credits[avocet.id].page)
      expect(links[1].href).toBe('https://creativecommons.org/licenses/by/2.0/')
      expect(links[1].target).toBe('_blank')
      expect(links[1].rel).toBe('noopener noreferrer')
      expect(links[1].closest('span').className).toBe('licence')
    })

    it('has no line about a licence under a plate whose scan has none', () => {
      const el = show(card('American Robin'))

      expect(credits[card('American Robin').id].licence).toBeUndefined()
      expect(el.querySelector('figcaption .licence')).toBeNull()
      expect(text(el.querySelector('figcaption'))).not.toMatch(/Licence|Adapted|CC BY/)
    })

    // A made-up plate that rests on a licence alone, under a ShareAlike licence, so that the spec holds
    // whatever the pack has. It has no ground, and nothing is printed in a ground's place.
    it('credits a plate that rests on a licence alone, and names the licence its picture is offered under', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: SHARED_ALIKE } }, false)

      expect(caption(el)).toEqual([
        'Ann Example · A Made-Up History of Shore Birds · 1862',
        'Scan: Example Museum, via Example Museum',
        'Adapted (cut to the card) from a scan by Pat Sample, Example Museum under CC BY-SA 4.0. '
          + 'This adapted picture is offered under CC BY-SA 4.0.',
      ])
      expect(el.querySelector('figcaption .ground')).toBeNull()
      expect(text(el.querySelector('figcaption'))).not.toContain('Public domain')
      const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('figcaption .licence a'))
      expect(links.map(text)).toEqual(['CC BY-SA 4.0', 'CC BY-SA 4.0'])
      expect(links.map(link => link.href)).toEqual([BY_SA_4.url, BY_SA_4.url])
      expect(links.map(link => link.className)).toEqual(['', 'offered'])
    })

    // The credit under a plate says what the plate stands on (answered on 14 December 2026): the ground's own
    // line, or, for a plate whose record claims no ground, the licence, its name the link to its text, and no
    // line of a ground. Held under every plate of the manifest that claims no ground, and tried on made-up plates.
    it('names, under every plate that claims no ground, the licence it stands on, with the link to its text', () => {
      for (const id of Object.keys(credits).filter(key => !credits[key].ground)) {
        const bird = initialState.birdCards.find(found => String(found.id) === id)
        expect(standingFaults(show(bird, PlatesFile, false).querySelector('figcaption'), credits[id]))
          .withContext(bird['Common name']).toEqual([])
        TestBed.resetTestingModule()
      }
      const robin = card('American Robin')
      const under = (drawn: PlateCredit, record: PlateCredit): string[] => {
        const faults = standingFaults(show(robin, { plates: { [robin.id]: drawn } }, false).querySelector('figcaption'), record)
        TestBed.resetTestingModule()
        return faults
      }
      expect(under(SHARED_ALIKE, SHARED_ALIKE)).toEqual([])
      expect(under(DIED_BY_1955, DIED_BY_1955)).toEqual([])
      expect(under(SPEAKS_AS_HOLDER, SPEAKS_AS_HOLDER)).toEqual([])
      // A credit that names no licence under a plate whose record rests on one alone, and one that names another
      // licence beside a ground that the record does not claim.
      expect(under({ ...SHARED_ALIKE, licence: undefined }, SHARED_ALIKE)).toEqual(['it names no licence'])
      expect(under(SPEAKS_AS_HOLDER, SHARED_ALIKE)).toEqual([
        'it states a ground that its record does not claim',
        'it does not name the licence of its record with the link to its text',
      ])
      // A credit that states no ground under a plate whose record claims one, and a record with neither.
      expect(under(SHARED_ALIKE, SPEAKS_AS_HOLDER)).toEqual(['it states no ground'])
      expect(under(DIED_BY_1955, { ...SHARED_ALIKE, licence: undefined })).toEqual(['its record has neither a ground nor a licence'])
    })

    // A person's own picture under an older ShareAlike version, edited after the cut: who made it, its title,
    // the licence it is under, the notice its page carries, what this site did to it, and the licence this
    // site's picture is offered under, which is another one. Each licence's name is the link to its own text.
    it('credits a person\'s own picture under an older ShareAlike version: what was done, and the licence it is offered under', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: EDITED_PICTURE } }, false)

      expect(caption(el)).toEqual([
        'Pat Sample · 2011',
        'Source: Example Bird Art',
        EDITED_OWN_LINE,
      ])
      // What was done is said once, in the licence's line.
      expect(el.querySelector('figcaption .edited')).toBeNull()
      expect(text(el.querySelector('figcaption'))).not.toMatch(/Edited for Wingsearch|same licence|Public domain/)
      const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('figcaption .licence a'))
      expect(links.map(text)).toEqual(['CC BY-SA 3.0', 'CC BY-SA 4.0'])
      expect(links.map(link => link.href)).toEqual([BY_SA_3_TEXT, BY_SA_4.url])
      for (const link of links) {
        expect(link.target).toBe('_blank')
        expect(link.rel).toBe('noopener noreferrer')
      }
      expect(el.querySelector<HTMLAnchorElement>('figcaption .source a').href).toBe(EDITED_PICTURE.page)
    })

    // A licensed picture whose painted scene the cut left out: the scene is in the brackets of the licence's
    // line, and the caption has no line "Edited for Wingsearch" of any kind.
    it('says under a licensed picture whose painted scene was left out what was changed once, in the licence\'s line', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: SCENE_PICTURE } }, false)

      expect(caption(el)).toEqual(['Pat Sample · 2011', 'Source: Example Bird Art', SCENE_OWN_LINE])
      expect(el.querySelector('figcaption .scene-removed')).toBeNull()
      expect(el.querySelector('figcaption .edited')).toBeNull()
      expect(text(el.querySelector('figcaption'))).not.toMatch(/Edited for Wingsearch/)
      expect(text(el.querySelector('figcaption .licence'))).toContain('(cut to the card, painted scene removed)')
    })

    // A plate whose painter died by 1955 and that was published before 1929: one line says both years.
    it('says under a plate that rests on two years who painted it, when the painter died and when the plate was published', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: DIED_BY_1955 } }, false)

      expect(caption(el)).toEqual([
        'Cora Example · A Made-Up Book of the Birds of the Straits · 1912',
        'Scan: Example Town Library, via Internet Archive',
        DIED_BY_1955_LINE,
      ])
      expect(el.querySelector('figcaption .fact')).toBeNull()
      const link = el.querySelector<HTMLAnchorElement>('figcaption .source a')
      expect(text(link)).toBe('Internet Archive')
      expect(link.href).toBe(DIED_BY_1955.page)
    })

    // A span of years is said as the credit's first line has it, and the name the plate prints after the ground.
    it('says a span of years of publication as the credit has it, and after the ground which name the plate prints', () => {
      const robin = card('American Robin')
      const years: PlateCredit = { ...DIED_BY_1955, year: '1890–1899', printedName: 'Sterna hawaiiensis' }
      const el = show(robin, { plates: { [robin.id]: years } }, false)

      expect(caption(el).slice(2)).toEqual([
        'Public domain: Cora Example died in 1941, more than 70 years ago, and the plate was published in 1890–1899, before 1929',
        'The plate names this bird Sterna hawaiiensis.',
      ])
    })

    it('follows a late language file in the line of the ground that rests on two years, and keeps the name and both years', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: DIED_BY_1955 } }, false)

      store.setState(state(PLATES, { translatedContent: {
        [GROUND_TEXT['died-by-1955']]: { Translated: 'Gemeinfrei: Die Tafel erschien {year}, vor 1929, und {artist} starb {died}' },
      } }))
      fixture.detectChanges()

      expect(text(el.querySelector('figcaption .ground')))
        .toBe('Gemeinfrei: Die Tafel erschien 1912, vor 1929, und Cora Example starb 1941')
    })

    // The plain lookup fills whatever translation it has: one without {year} would be shown without the year.
    it('does not use a translation of that line that has lost one of its places: the line is the English one and says so', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: DIED_BY_1955 } }, false)
      const ground = () => el.querySelector('figcaption .ground')
      const german = (translated: string) => {
        store.setState(state(PLATES, { language: 'de', translatedContent: { [GROUND_TEXT['died-by-1955']]: { Translated: translated } } }))
        fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck()
        fixture.detectChanges()
      }

      for (const broken of ['Gemeinfrei: {artist} starb {died}', 'Gemeinfrei: Die Tafel erschien {year}, {artist} ist gestorben']) {
        german(broken)
        expect(text(ground())).withContext(broken).toBe(DIED_BY_1955_LINE)
        expect([ground().getAttribute('lang'), ground().getAttribute('dir')]).withContext(broken).toEqual(['en', 'ltr'])
      }
      german('Gemeinfrei: Die Tafel erschien {year}, vor 1929, und {artist} starb {died}')
      expect(text(ground())).toBe('Gemeinfrei: Die Tafel erschien 1912, vor 1929, und Cora Example starb 1941')
      expect([ground().getAttribute('lang'), ground().getAttribute('dir')]).toEqual([null, null])
    })

    // An old plate whose page speaks as the holder of the file: the library the scan comes from, the account and
    // the licence the page states, each with its link, and the ground on which the plate itself stands.
    it('credits an old plate whose page speaks as the holder: the library, the account, the licence with its link, and the ground', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: SPEAKS_AS_HOLDER } }, false)

      expect(caption(el)).toEqual([
        'Ann Example · A Made-Up History of Shore Birds · 1862',
        'Scan: Example National Library, via Example Picture Commons',
        SPEAKS_AS_HOLDER_LINE,
        'Public domain: the artist died more than 100 years ago (Ann Example, 1890)',
      ])
      const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('figcaption a'))
      expect(links.map(text)).toEqual(['Example Picture Commons', 'CC BY-SA 3.0', 'CC BY-SA 4.0'])
      expect(links.map(link => link.href)).toEqual([SPEAKS_AS_HOLDER.page, BY_SA_3_TEXT, BY_SA_4.url])
      for (const link of links) {
        expect(link.target).toBe('_blank')
        expect(link.rel).toBe('noopener noreferrer')
      }
      expect(text(el.querySelector('figcaption'))).not.toContain('same licence')
    })

    // A picture whose maker gave up their rights in it: a ground of its own, and no line about a licence.
    it('says of a picture under CC0 that its maker waived all rights in it', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: WAIVED } }, false)

      expect(caption(el))
        .toEqual(['Pat Sample · 2022', 'Source: Example Bird Art', 'Public domain: its maker waived all rights in it (CC0 1.0)'])
      expect(el.querySelector('figcaption .licence')).toBeNull()
      expect(GROUND_TEXT.cc0).toBe('Public domain: its maker waived all rights in it (CC0 1.0)')
    })

    it('follows a late language file in the line about the licence, in the order that language has', () => {
      const el = show(card('American Avocet'), PlatesFile, false)
      const line = () => text(el.querySelector('figcaption .licence'))
      const again = () => {
        fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck()
        fixture.detectChanges()
      }
      expect(line()).toBe(LICENSED_LINE)

      store.setState(state(PLATES, { translatedContent: {
        [LICENCE_LINE]: { Translated: 'Bearbeitet ({what}). Dank an {author}, Lizenz des Scans: {licence}' },
      } }))
      again()

      expect(line()).toBe('Bearbeitet (cut to the card). Dank an Biodiversity Heritage Library, Lizenz des Scans: CC BY 2.0')
      // The link is the licence's name and nothing more, wherever the sentence has it.
      expect(text(el.querySelector('figcaption .licence a'))).toBe('CC BY 2.0')

      // A translation that has lost the place of the name: the English words, with the licence and the name.
      store.setState(state(PLATES, { translatedContent: { [LICENCE_LINE]: { Translated: 'Lizenz des Scans: {licence}' } } }))
      again()
      expect(line()).toBe(LICENSED_LINE)
    })

    // A plate that was edited after the cut: one line more, after where the scan is from and before
    // the ground, in the tool's words.
    it('says under an edited plate that this site edited it and what was done', () => {
      const el = show(card('Asian Koel'))

      expect(caption(el)).toEqual([
        'François-Nicolas Martinet · Iconographia Zoologica · before 1804',
        'Scan: Special Collections of the University of Amsterdam, via Wikimedia Commons',
        'Edited for Wingsearch: frame removed, edges softened',
        'Public domain: the artist died more than 100 years ago (François-Nicolas Martinet, 1804)',
        'The plate may face the other way than the printed card. The beak icon shows the printed direction.',
      ])
      expect(el.querySelector('figcaption .edited').className).toBe('edited')

      TestBed.resetTestingModule()
      expect(text(show(card('American Bittern')).querySelector('figcaption .edited')))
        .toBe('Edited for Wingsearch: recut, background removed, edges softened')
    })

    it('has no such line under a plate that was not edited', () => {
      for (const name of ['American Robin', 'American Crow', 'Alpine Swift']) {
        const el = show(card(name))
        expect(credits[card(name).id].edited).withContext(name).toBeUndefined()
        expect(el.querySelector('figcaption .edited')).withContext(name).toBeNull()
        expect(text(el.querySelector('figcaption'))).withContext(name).not.toContain('Edited')
        TestBed.resetTestingModule()
      }
    })

    it('follows a late language file in the line about the edit, and keeps what was done', () => {
      const el = show(card('Anhinga'))
      const line = () => text(el.querySelector('figcaption .edited'))
      const again = () => {
        fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck()
        fixture.detectChanges()
      }
      expect(line()).toBe('Edited for Wingsearch: background removed, edges softened')

      store.setState(state(PLATES, { translatedContent: {
        [EDITED_LINE]: { Translated: 'Für Wingsearch bearbeitet: {what}' },
        'background removed': { Translated: 'Hintergrund entfernt' },
        'edges softened': { Translated: 'Kanten weich gemacht' },
      } }))
      again()
      expect(line()).toBe('Für Wingsearch bearbeitet: Hintergrund entfernt, Kanten weich gemacht')

      // A translation that has lost the place of what was done: the English line.
      store.setState(state(PLATES, { translatedContent: { [EDITED_LINE]: { Translated: 'Für Wingsearch bearbeitet' } } }))
      again()
      expect(line()).toBe('Edited for Wingsearch: background removed, edges softened')
    })

    it('names a library with the citation it asks for', () => {
      const el = show(card('Toco Toucan'))

      expect(text(el.querySelector('figcaption .source')))
        .toBe('Scan: Typ 805L.34, Houghton Library, Harvard University, via Wikimedia Commons')
    })

    it('says on a bird\'s page that the plate may face the other way, and nothing of it on a card that prints no beak', () => {
      const el = show(card('American Robin'))
      expect(text(el.querySelector('figcaption .note')))
        .toBe('The plate may face the other way than the printed card. The beak icon shows the printed direction.')

      TestBed.resetTestingModule()
      const hermit = card('Minute Hermit')
      expect(hermit.CardType).toBe('Hummingbird')
      const other = show(hermit, PlatesFile, false)
      expect(text(other.querySelector('figcaption .credit'))).toContain('A Monograph of the Trochilidae')
      expect(other.querySelector('figcaption .note')).toBeNull()
      expect(text(other.querySelector('figcaption'))).not.toContain('beak icon')
    })

    it('names the other species drawn on a shared plate', () => {
      const el = show(card('Kea'))

      expect(text(el.querySelector('figcaption .also'))).toBe('Also on the plate: Nestor meridionalis')
    })

    it('leaves out a work the record does not hold, and guesses nothing in its place', () => {
      const noWork = Object.keys(credits).find(id => !credits[id].work)
      const el = show(initialState.birdCards.find(c => c.id === Number(noWork)))

      expect(text(el.querySelector('figcaption .credit'))).toBe(`${credits[noWork].artist} · ${credits[noWork].year}`)
    })

    // The pack is not "Wikimedia Commons only". A plate from a book in a library: the source's
    // name is the library's, and the link goes to the leaf.
    it('credits a plate from another source with that source\'s name and the scan\'s page there', () => {
      const leaf = 'https://archive.org/details/madeuphistoryofshorebirds/page/n123'
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: {
        artist: 'Ann Example', work: 'A Made-Up History of Shore Birds', year: '1862', source: 'Internet Archive', page: leaf,
        ground: 'artist', last: 'Ann Example', died: 1890,
      } } }, false)

      expect(caption(el)).toEqual([
        'Ann Example · A Made-Up History of Shore Birds · 1862',
        'Source: Internet Archive',
        'Public domain: the artist died more than 100 years ago (Ann Example, 1890)',
      ])
      expect(el.querySelector<HTMLAnchorElement>('figcaption a').href).toBe(leaf)
      expect(text(el)).not.toContain('Wikimedia')
    })

    // The same plate where the book's record names the library that scanned it.
    it('names the library that scanned a book before the source the scan was read at', () => {
      const leaf = 'https://archive.org/details/madeuphistoryofshorebirds/page/n123'
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: {
        artist: 'Ann Example', work: 'A Made-Up History of Shore Birds', year: '1862', source: 'Internet Archive',
        scan: 'Example Town Library', page: leaf, ground: 'artist', last: 'Ann Example', died: 1890,
      } } })

      expect(text(el.querySelector('figcaption .source'))).toBe('Scan: Example Town Library, via Internet Archive')
      expect(text(el.querySelector('figcaption a'))).toBe('Internet Archive')
      expect(el.querySelector<HTMLAnchorElement>('figcaption a').href).toBe(leaf)
    })

    // A plate from a book at the Internet Archive, as the site ships it: the library the book's
    // record names, the leaf in the book reader, and the fifth ground, which is arithmetic.
    it('says of a plate that was printed by 1849 why that settles it', () => {
      const crow = card('House Crow')
      expect(credits[crow.id].ground).toBe('printed-by-1849')
      const el = show(crow, PlatesFile, false)

      expect(caption(el)).toEqual([
        'Nicolas Huet · Nouveau recueil de planches coloriées d\'oiseaux · 1838',
        'Scan: Smithsonian Libraries, via Internet Archive',
        'Public domain: printed by 1849, so its artist cannot have died after 1955, which is more than 70 years ago',
      ])
      const link = el.querySelector<HTMLAnchorElement>('figcaption a')
      expect(text(link)).toBe('Internet Archive')
      expect(link.href).toBe('https://archive.org/details/Nouveaurecueild2Temm/page/n207/mode/1up')
      expect(el.querySelector('figcaption .fact')).toBeNull()
    })

    // The record of Cassin's book holds one line about rights, "Copyright 1855 by John Cassin".
    it('says after the ground that the source notes a copyright of 1855 and nothing else, where the record of the book does', () => {
      const woodpecker = card('Acorn Woodpecker')
      expect(credits[woodpecker.id].rights).toBe('notice')
      expect(credits[woodpecker.id].noticeYear).toBe(1855)
      const el = show(woodpecker, PlatesFile, false)

      expect(caption(el)).toEqual([
        'George G. White and William E. Hitchcock · '
          + 'Illustrations of the Birds of California, Texas, Oregon, British and Russian America · 1862',
        'Scan: University of Pittsburgh Library System, via Internet Archive',
        // The plate is one that was edited after the cut: its trunk fades where it was cut.
        'Edited for Wingsearch: edges softened',
        'Public domain: published in the United States before 1929',
        'The source notes a copyright of 1855 in its record of the book and says nothing else about rights.',
      ])
      expect(Array.from(el.querySelectorAll('figcaption .fact')).map(text))
        .toEqual(['The source notes a copyright of 1855 in its record of the book and says nothing else about rights.'])
    })

    it('follows a late language file in the sentence about the notice, and keeps the year', () => {
      const woodpecker = card('Acorn Woodpecker')
      const el = show(woodpecker, PlatesFile, false)
      const facts = () => Array.from(el.querySelectorAll('figcaption .fact')).map(text)
      const again = (translatedContent: AppState['translatedContent']) => {
        store.setState(state(PLATES, { translatedContent }))
        fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck()
        fixture.detectChanges()
      }

      again({ [RIGHTS_NOTICE]: { Translated: 'Die Quelle vermerkt ein Copyright von {year} und sonst nichts zu Rechten.' } })
      expect(facts()).toEqual(['Die Quelle vermerkt ein Copyright von 1855 und sonst nichts zu Rechten.'])

      // A translation that has lost the place of the year: the English sentence, with the year.
      again({ [RIGHTS_NOTICE]: { Translated: 'Die Quelle vermerkt ein Copyright.' } })
      expect(facts()).toEqual(['The source notes a copyright of 1855 in its record of the book and says nothing else about rights.'])
    })

    it('says nothing after the ground of a plate whose source states that it is in the public domain', () => {
      // Published in the United States before 1929 too, from a book whose record states its rights.
      const bushtit = card('Bushtit')
      expect(credits[bushtit.id].ground).toBe('us-before-1929')
      expect(credits[bushtit.id].rights).toBeUndefined()
      const el = show(bushtit, PlatesFile, false)

      expect(caption(el)).toEqual([
        'John James Audubon · The Birds of America · 1841',
        'Scan: Smithsonian Libraries, via Internet Archive',
        'Public domain: published in the United States before 1929',
      ])
    })

    // A made-up plate, so that the spec does not rest on which plates the pack has.
    it('says when the artist died, where the ground is the year of publication and that was less than 100 years ago', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: {
        artist: 'Ben Example', work: 'A Made-Up Book of Marsh Birds', year: '1918',
        source: 'Internet Archive', scan: 'Example Town Library',
        page: 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up',
        ground: 'us-before-1929', last: 'Ben Example', died: 1927, rights: 'none',
      } } }, false)

      expect(caption(el)).toEqual([
        'Ben Example · A Made-Up Book of Marsh Birds · 1918',
        'Scan: Example Town Library, via Internet Archive',
        'Public domain: published in the United States before 1929',
        'Ben Example died in 1927.',
        'The source states no rights in its record of the book.',
      ])
    })

    // A made-up plate, so that the sentence is held whatever the pack has.
    it('says under the artist\'s line that the plate was edited for Wingsearch, where the credit says that its scene was left out', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: {
        artist: 'Ben Example', work: 'A Made-Up Book of Marsh Birds', year: '1848',
        source: 'Internet Archive', scan: 'Example Town Library',
        page: 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up',
        ground: 'artist', last: 'Ben Example', died: 1890, scene: 'removed',
      } } }, false)

      expect(caption(el)).toEqual([
        'Ben Example · A Made-Up Book of Marsh Birds · 1848',
        'Edited for Wingsearch: painted scene removed.',
        'Scan: Example Town Library, via Internet Archive',
        'Public domain: the artist died more than 100 years ago (Ben Example, 1890)',
      ])
      expect(text(el.querySelector('figcaption .scene-removed'))).toBe('Edited for Wingsearch: painted scene removed.')
      // The line of a plate that was edited after the cut is another one, and this plate has none.
      expect(el.querySelector('figcaption .edited')).toBeNull()
    })

    it('says nothing of an edit under a plate that is shown as it was drawn', () => {
      const robin = card('American Robin')
      expect(credits[robin.id].scene).toBeUndefined()
      expect(credits[robin.id].edited).toBeUndefined()
      const el = show(robin)

      expect(el.querySelector('figcaption .scene-removed')).toBeNull()
      expect(el.querySelector('figcaption .edited')).toBeNull()
      expect(text(el.querySelector('figcaption'))).not.toContain('Edited')
    })

    it('follows a late language file in the sentence about the edit', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: {
        artist: 'Ben Example', year: '1848', source: 'Internet Archive', scan: 'Example Town Library',
        page: 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up',
        ground: 'artist', last: 'Ben Example', died: 1890, scene: 'removed',
      } } }, false)
      expect(text(el.querySelector('figcaption .scene-removed'))).toBe('Edited for Wingsearch: painted scene removed.')

      store.setState(state(PLATES, { translatedContent: {
        [SCENE_TEXT.removed]: { Translated: 'Für Wingsearch bearbeitet: gemalte Szene entfernt.' },
      } }))
      fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck()
      fixture.detectChanges()

      expect(text(el.querySelector('figcaption .scene-removed'))).toBe('Für Wingsearch bearbeitet: gemalte Szene entfernt.')
    })

    // The lines about a painted scene, a licence and an edit say that they are English where they
    // are, as the lines above and below them do: a line is English where it came out as the English
    // one, and a line of which the language has one part and not another says neither.
    describe('says of a line that it is English inside another language, and only there', () => {
      const mark = (el: HTMLElement, line: string) => {
        const span = el.querySelector(`figcaption .${line}`)
        return [span.getAttribute('lang'), span.getAttribute('dir')]
      }
      const again = (extra: Partial<AppState>) => {
        store.setState(state(PLATES, extra))
        fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck()
        fixture.detectChanges()
      }

      it('the sentence that the painted scene was removed', () => {
        const robin = card('American Robin')
        const el = show(robin, { plates: { [robin.id]: {
          artist: 'Ben Example', year: '1848', source: 'Internet Archive', scan: 'Example Town Library',
          page: 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up',
          ground: 'artist', last: 'Ben Example', died: 1890, scene: 'removed',
        } } }, false)

        expect(mark(el, 'scene-removed')).toEqual([null, null])
        again({ language: 'de' })
        expect(mark(el, 'scene-removed')).toEqual(['en', 'ltr'])
        again({ language: 'de', translatedContent: {
          [SCENE_TEXT.removed]: { Translated: 'Für Wingsearch bearbeitet: gemalte Szene entfernt.' },
        } })
        expect(mark(el, 'scene-removed')).toEqual([null, null])
      })

      it('the line about the licence of the scan', () => {
        const el = show(card('American Avocet'), PlatesFile, false)

        expect(mark(el, 'licence')).toEqual([null, null])
        again({ language: 'de' })
        expect(mark(el, 'licence')).toEqual(['en', 'ltr'])
        again({ language: 'de', translatedContent: {
          [LICENCE_LINE]: { Translated: 'Bearbeitet ({what}). Dank an {author}, Lizenz des Scans: {licence}' },
        } })
        expect(mark(el, 'licence')).toEqual([null, null])
        // A translation that has lost the place of the name is not used, so the line is the English one.
        again({ language: 'de', translatedContent: { [LICENCE_LINE]: { Translated: 'Lizenz des Scans: {licence}' } } })
        expect(text(el.querySelector('figcaption .licence'))).toBe(LICENSED_LINE)
        expect(mark(el, 'licence')).toEqual(['en', 'ltr'])
      })

      it('the line about what this site did to the plate after the cut', () => {
        const el = show(card('Anhinga'))

        expect(mark(el, 'edited')).toEqual([null, null])
        again({ language: 'de' })
        expect(mark(el, 'edited')).toEqual(['en', 'ltr'])
        // The line in German around what was done in English: neither.
        again({ language: 'de', translatedContent: { [EDITED_LINE]: { Translated: 'Für Wingsearch bearbeitet: {what}' } } })
        expect(text(el.querySelector('figcaption .edited'))).toBe('Für Wingsearch bearbeitet: background removed, edges softened')
        expect(mark(el, 'edited')).toEqual([null, null])
        again({ language: 'de', translatedContent: {
          [EDITED_LINE]: { Translated: 'Für Wingsearch bearbeitet: {what}' },
          'background removed': { Translated: 'Hintergrund entfernt' },
          'edges softened': { Translated: 'Kanten weich gemacht' },
        } })
        expect(mark(el, 'edited')).toEqual([null, null])
      })
    })

    it('follows a late language file in the sentences beside the ground, and keeps the name and the year', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: {
        artist: 'Ben Example', year: '1918', source: 'Internet Archive', scan: 'Example Town Library',
        page: 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up',
        ground: 'us-before-1929', last: 'Ben Example', died: 1927, rights: 'none',
      } } }, false)
      const facts = () => Array.from(el.querySelectorAll('figcaption .fact')).map(text)
      const again = (translatedContent: AppState['translatedContent']) => {
        store.setState(state(PLATES, { translatedContent }))
        fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck()
        fixture.detectChanges()
      }
      expect(facts()).toEqual(['Ben Example died in 1927.', 'The source states no rights in its record of the book.'])

      again({
        [ARTIST_DIED]: { Translated: '{artist} starb {year}.' },
        [RIGHTS_NONE]: { Translated: 'Die Quelle nennt in ihrem Eintrag zum Buch keine Rechte.' },
      })
      expect(facts()).toEqual(['Ben Example starb 1927.', 'Die Quelle nennt in ihrem Eintrag zum Buch keine Rechte.'])

      // A translation that has lost the place of the year: the English sentence, with both.
      again({ [ARTIST_DIED]: { Translated: '{artist} ist gestorben.' } })
      expect(facts()).toEqual(['Ben Example died in 1927.', 'The source states no rights in its record of the book.'])
    })

    it('marks a sentence beside the ground as English where the language has none, and only there', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: {
        artist: 'Ben Example', year: '1918', source: 'Internet Archive', scan: 'Example Town Library',
        page: 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up',
        ground: 'us-before-1929', last: 'Ben Example', died: 1927, rights: 'none',
      } } }, false)
      const marks = () => Array.from(el.querySelectorAll('figcaption .fact'))
        .map(fact => [fact.getAttribute('lang'), fact.getAttribute('dir')])
      const again = (extra: Partial<AppState>) => {
        store.setState(state(PLATES, extra))
        fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck()
        fixture.detectChanges()
      }
      // The English site marks nothing.
      expect(marks()).toEqual([[null, null], [null, null]])

      again({ language: 'de', translatedContent: { [ARTIST_DIED]: { Translated: '{artist} starb {year}.' } } })
      expect(marks()).toEqual([[null, null], ['en', 'ltr']])

      // A translation that has lost the place of the year is not used: the sentence is English, and says so.
      again({ language: 'de', translatedContent: { [ARTIST_DIED]: { Translated: '{artist} ist gestorben.' } } })
      expect(marks()).toEqual([['en', 'ltr'], ['en', 'ltr']])
    })

    it('marks the sentence about the book\'s name for the bird as English where the language has none, and only there', () => {
      const robin = card('American Robin')
      const el = show(robin, { plates: { [robin.id]: {
        artist: 'Ben Example', year: '1918', source: 'Internet Archive', scan: 'Example Town Library',
        page: 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up',
        ground: 'us-before-1929', nameOfAnother: 'Phalacrocorax dilophus',
      } } }, false)
      const fact = () => Array.from(el.querySelectorAll('figcaption .fact'))
        .map(line => [text(line), line.getAttribute('lang'), line.getAttribute('dir')])
      const again = (extra: Partial<AppState>) => {
        store.setState(state(PLATES, extra))
        fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck()
        fixture.detectChanges()
      }
      const sentence = 'The book names this bird Phalacrocorax dilophus, a name that was first given to another bird.'
      // The English site marks nothing.
      expect(fact()).toEqual([[sentence, null, null]])

      // A language that has the row says the sentence in its own words, and marks nothing.
      again({ language: 'de', translatedContent: { [NAME_OF_ANOTHER]: { Translated: 'Das Buch nennt diesen Vogel {name}.' } } })
      expect(fact()).toEqual([['Das Buch nennt diesen Vogel Phalacrocorax dilophus.', null, null]])

      // A language without it shows the English sentence and says that it is English.
      again({ language: 'lt', translatedContent: {} })
      expect(fact()).toEqual([[sentence, 'en', 'ltr']])
    })

    it('opens the list of all credits', () => {
      const el = show(card('American Robin'))
      const button = el.querySelector<HTMLButtonElement>('figcaption button.all')
      expect(text(button)).toBe('Plate credits')
      expect(button.type).toBe('button')
      button.click()

      expect(dialog.open).toHaveBeenCalledTimes(1)
      expect(dialog.open.calls.mostRecent().args[0]).toBe(PlateCreditsDialogComponent)
    })

    // While the file of credits is on its way the page holds the plate's place, so that nothing
    // moves when it arrives, and shows no picture: a plate is never shown without its credit. The
    // credit's own place is held too, at the room the page gives it (`--caption-room`: the height
    // of the longest credit, where the plate has a column of its own with other parts under it).
    it('holds the plate\'s place and the room of its credit, with no picture and no words, until the credit is here', async () => {
      configure(PLATES, [PagePlateComponent])
      const robin = card('American Robin')
      fixture = TestBed.createComponent(PagePlateComponent)
      fixture.componentRef.setInput('plate', { picture: 'assets/cards/birds/2.webp?plate-without-credit', credit: null })
      fixture.componentRef.setInput('name', robin['Common name'])
      fixture.nativeElement.style.width = '320px'
      fixture.nativeElement.style.setProperty('--caption-room', '300px')
      fixture.detectChanges()
      const el: HTMLElement = fixture.nativeElement

      const frame = el.querySelector<HTMLElement>('.frame')
      expect(Math.round(frame.offsetHeight / frame.offsetWidth * 100)).toBe(Math.round(684 / 446 * 100))
      const whole = el.getBoundingClientRect().height
      // In view, and still no picture asked for.
      frame.scrollIntoView()
      for (let i = 0; i < 5; i++)
        await new Promise(resolve => requestAnimationFrame(resolve))
      fixture.detectChanges()
      expect(el.querySelector('img')).toBeNull()
      expect(text(el.querySelector('figcaption'))).toBe('')
      expect(el.querySelector('figcaption').getBoundingClientRect().height).toBe(300)

      // The credit arrives: the words, and the picture, in the same place.
      const height = frame.getBoundingClientRect().height
      fixture.componentRef.setInput('plate', { picture: 'assets/cards/birds/2.webp?plate-without-credit', credit: credits[robin.id] })
      fixture.detectChanges()
      for (let i = 0; i < 200 && !el.querySelector('img'); i++) {
        await new Promise(resolve => setTimeout(resolve, 25))
        fixture.detectChanges()
      }
      expect(el.querySelector('img').getAttribute('src')).toBe('assets/cards/birds/2.webp?plate-without-credit')
      expect(text(el.querySelector('figcaption .credit'))).toContain('The Birds of Europe')
      expect(frame.getBoundingClientRect().height).toBe(height)
      // The credit stands at the top of the room that was held, and the whole is as tall as before.
      expect(el.querySelector('figcaption').getBoundingClientRect().height).toBe(300)
      expect(el.getBoundingClientRect().height).toBe(whole)
      const lines = Array.from(el.querySelectorAll<HTMLElement>('figcaption > *'))
      expect(lines[0].getBoundingClientRect().top).toBeCloseTo(el.querySelector('figcaption').getBoundingClientRect().top, 0)
      expect(lines[lines.length - 1].getBoundingClientRect().bottom - lines[0].getBoundingClientRect().top).toBeLessThan(200)

      // Where the page holds no room (the plate is the last part of the page), the credit is as tall as its words.
      fixture.nativeElement.style.removeProperty('--caption-room')
      expect(el.querySelector('figcaption').getBoundingClientRect().height).toBeLessThan(200)
      window.scrollTo(0, 0)
    })

    // On a card's own address the page is open from the first moment, and the credits file can
    // be there before the language file. Words that went through the pure `translate` pipe stayed
    // as they were drawn, in English.
    it('follows a language file that arrives after the credit is drawn', () => {
      const el = show(card('American Robin'))
      expect(text(el.querySelector('figcaption button.all'))).toBe('Plate credits')

      store.setState(state(PLATES, { translatedContent: {
        'Plate credits': { Translated: 'Nachweise der Bildtafeln' },
        Source: { Translated: 'Quelle' },
        'Public domain: the artist died more than 100 years ago': {
          Translated: 'Gemeinfrei: Wer die Tafel schuf, starb vor mehr als 100 Jahren',
        },
      } }))
      fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck()
      fixture.detectChanges()

      expect(text(el.querySelector('figcaption button.all'))).toBe('Nachweise der Bildtafeln')
      expect(text(el.querySelector('figcaption .source'))).toBe('Quelle: Wikimedia Commons')
      expect(text(el.querySelector('figcaption .ground')))
        .toBe('Gemeinfrei: Wer die Tafel schuf, starb vor mehr als 100 Jahren (Edward Lear, 1888)')
      // Names, titles and years are the same in every language.
      expect(text(el.querySelector('figcaption .credit'))).toBe('John Gould, Elizabeth Gould and Edward Lear · The Birds of Europe · 1837')
    })

    it('follows a late language file in the line that names who the scan comes from, in the order that language has', () => {
      const el = show(card('California Condor'))
      const line = () => text(el.querySelector('figcaption .source'))
      const again = () => {
        fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck()
        fixture.detectChanges()
      }
      expect(line()).toBe('Scan: Biodiversity Heritage Library, via Wikimedia Commons')

      store.setState(state(PLATES, { translatedContent: {
        Scan: { Translated: 'スキャン' },
        [SCAN_VIA]: { Translated: '{institution}（{source}経由）' },
      } }))
      again()

      expect(line()).toBe('スキャン: Biodiversity Heritage Library（Wikimedia Commons経由）')
      // The link is the source's name and nothing more, wherever the sentence has it.
      expect(text(el.querySelector('figcaption .source a'))).toBe('Wikimedia Commons')

      // A translation that has lost the place of a name: the English words, with both names.
      store.setState(state(PLATES, { translatedContent: {
        Scan: { Translated: 'Scan' },
        [SCAN_VIA]: { Translated: '{institution}, über' },
      } }))
      again()
      expect(line()).toBe('Scan: Biodiversity Heritage Library, via Wikimedia Commons')
    })
  })


  describe('the credits list', () => {
    const open = (extra: Partial<AppState> = {}, file: unknown = PlatesFile): HTMLElement => {
      configure(SILHOUETTES, [PlateCreditsDialogComponent])
      store.setState(state(SILHOUETTES, extra))
      const fixture = TestBed.createComponent(PlateCreditsDialogComponent)
      fixture.detectChanges()
      http.expectOne(MANIFEST).flush(file)
      fixture.detectChanges()
      return fixture.nativeElement
    }
    const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('li'))
    const text = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()

    // A licensed row, as a file of credits gives it and as the list draws it: its bird, the licence's line in the
    // words of the credit under the plate, the links of that line, each with its licence's own name and address,
    // and how many other links the row has, which is the one to the scan's page. A licensed row has one link to
    // its licence's text, and a row whose credit names the licence its picture is offered under has one more,
    // to the text of that licence: another version than its scan's, or the very licence its scan is under.
    interface LicensedRow { bird: string, line: string, links: { name: string, address: string }[], others: number }
    const owedRows = (file: PlateCredits): LicensedRow[] => Object.keys(file).filter(id => file[id].licence).map(id => {
      const { licence } = file[id]
      const { before, after, end } = licenceWords(file[id], words => words)
      const named = [licence, ...(licence.offered ? [licence.offered] : [])]
      return {
        bird: initialState.birdCards.find(found => String(found.id) === id)['Common name'],
        line: `${before}${licenceName(licence)}${after}${licence.offered ? licenceName(licence.offered) : ''}${end}`
          .replace(/\s+/g, ' ').trim(),
        links: named.map(one => ({ name: licenceName(one), address: one.url })),
        others: 1,
      }
    })
    const drawnRows = (all: HTMLElement[]): LicensedRow[] => all.filter(found => found.querySelector('.licence')).map(found => ({
      bird: text(found.querySelector('.bird')),
      line: text(found.querySelector('.licence')),
      links: Array.from(found.querySelectorAll<HTMLAnchorElement>('.licence a'))
        .map(link => ({ name: text(link), address: link.getAttribute('href') })),
      others: found.querySelectorAll('a').length - found.querySelectorAll('.licence a').length,
    }))
    const byBird = (list: LicensedRow[]) => [...list].sort((one, other) => one.bird.localeCompare(other.bird))
    // What is wrong with the links of the rows that are drawn, held to the rows a file of credits gives.
    const linkFaults = (drawn: LicensedRow[], owed: LicensedRow[]): string[] => {
      const faults: string[] = []
      for (const row of byBird(owed)) {
        const found = drawn.find(one => one.bird === row.bird)
        if (!found) faults.push(`${row.bird}: its row has no line for its licence`)
        else if (found.links.length > row.links.length) faults.push(`${row.bird}: its row has a link more than its record names`)
        else if (found.links.length < row.links.length) {
          faults.push(`${row.bird}: its row lacks the link to the licence its picture is offered under`)
        } else if (JSON.stringify(found.links) !== JSON.stringify(row.links)) faults.push(`${row.bird}: its row links another licence`)
        else if (found.others !== row.others) faults.push(`${row.bird}: its row links something else than its scan's page`)
      }
      for (const row of byBird(drawn)) {
        if (!owed.some(one => one.bird === row.bird)) faults.push(`${row.bird}: its row has a line for a licence its record lacks`)
      }
      return faults
    }

    // Whether or not the plates are the chosen pictures: the list can be read before choosing them.
    it('lists every plate in the manifest, once, with the plates off as well', () => {
      const el = open()

      expect(rows(el).length).toBe(Object.keys(credits).length)
      expect(text(el.querySelector('h2'))).toBe(`Plate credits (${Object.keys(credits).length})`)
      expect(new Set(rows(el).map(row => text(row.querySelector('.bird')))).size).toBe(rows(el).length)
    })

    it('gives each plate its bird, artist, work, year, source with the link to the scan, and ground', () => {
      const robin = rows(open()).find(row => text(row.querySelector('.bird')) === 'American Robin')

      expect(text(robin.querySelector('.credit'))).toBe('John Gould, Elizabeth Gould and Edward Lear · The Birds of Europe · 1837')
      expect(text(robin.querySelector('.source'))).toBe('Source: Wikimedia Commons')
      expect(text(robin.querySelector('.ground')))
        .toBe('Public domain: the artist died more than 100 years ago (Edward Lear, 1888)')
      expect(text(robin.querySelector('a'))).toBe('Wikimedia Commons')
      expect(robin.querySelector('a').href).toBe('https://commons.wikimedia.org/wiki/File:GouldBirdsEuropeIIMigratory_Ouzel.jpg')
      expect(robin.querySelector('a').target).toBe('_blank')
      expect(robin.querySelector('a').rel).toBe('noopener noreferrer')
    })

    it('names a source and links to a scan in every row', () => {
      const links = rows(open()).map(row => row.querySelector<HTMLAnchorElement>('.source a'))

      expect(links.filter(link => !link || !text(link) || !/^https:\/\//.test(link.href))).toEqual([])
    })

    // The same line as in the credit under a card: who made the scan where its page says, and the source.
    it('names who made the scan in the rows whose credit does, and in no other', () => {
      const all = rows(open())
      const line = (name: string) => text(all.find(row => text(row.querySelector('.bird')) === name).querySelector('.source'))

      expect(line('California Condor')).toBe('Scan: Biodiversity Heritage Library, via Wikimedia Commons')
      expect(line('Toco Toucan')).toBe('Scan: Typ 805L.34, Houghton Library, Harvard University, via Wikimedia Commons')
      expect(line('American Robin')).toBe('Source: Wikimedia Commons')
      const withScan = Object.values(credits).filter(credit => credit.scan).length
      expect(withScan).toBeGreaterThan(0)
      expect(withScan).toBeLessThan(all.length)
      expect(all.filter(row => text(row.querySelector('.source')).startsWith('Scan: ')).length).toBe(withScan)
      expect(all.filter(row => text(row.querySelector('.source')).startsWith('Source: ')).length).toBe(all.length - withScan)
      // One link a row: the source's name, to the scan's page.
      expect(all.filter(row => row.querySelectorAll('.source a').length !== 1)).toEqual([])
    })

    it('follows a language file that arrives after the list is drawn, in that line', () => {
      configure(SILHOUETTES, [PlateCreditsDialogComponent])
      const fixture = TestBed.createComponent(PlateCreditsDialogComponent)
      fixture.detectChanges()
      http.expectOne(MANIFEST).flush(PlatesFile)
      fixture.detectChanges()
      const all = rows(fixture.nativeElement)
      const line = (name: string) => text(all.find(row => text(row.querySelector('.bird')) === name).querySelector('.source'))

      store.setState(state(SILHOUETTES, { translatedContent: {
        Scan: { Translated: 'Skan' },
        Source: { Translated: 'Źródło' },
        [SCAN_VIA]: { Translated: '{institution}, za pośrednictwem {source}' },
      } }))
      fixture.detectChanges()

      expect(line('California Condor')).toBe('Skan: Biodiversity Heritage Library, za pośrednictwem Wikimedia Commons')
      expect(line('American Robin')).toBe('Źródło: Wikimedia Commons')
    })

    // The same two credits in the list: the line of the ground that rests on two years, filled, and the row of a
    // plate whose page speaks as the holder of the file.
    it('says both years in the row of a plate that rests on them, and credits a page that speaks as the holder as under the plate', () => {
      const robin = card('American Robin')
      const crow = card('American Crow')
      const named: PlateCredit = { ...DIED_BY_1955, printedName: 'Turdus migratorius propinquus' }
      const all = rows(open({}, { plates: { [robin.id]: named, [crow.id]: SPEAKS_AS_HOLDER } }))
      const row = (name: string) => all.find(found => text(found.querySelector('.bird')) === name)

      expect(Array.from(row('American Robin').querySelectorAll('span')).map(text)).toEqual([
        'American Robin',
        'Cora Example · A Made-Up Book of the Birds of the Straits · 1912',
        'Scan: Example Town Library, via Internet Archive',
        DIED_BY_1955_LINE,
        'The plate names this bird Turdus migratorius propinquus.',
      ])
      expect(row('American Robin').querySelector<HTMLAnchorElement>('.source a').href).toBe(DIED_BY_1955.page)
      expect(Array.from(row('American Crow').querySelectorAll('span')).map(text)).toEqual([
        'American Crow',
        'Ann Example · A Made-Up History of Shore Birds · 1862',
        'Scan: Example National Library, via Example Picture Commons',
        SPEAKS_AS_HOLDER_LINE,
        'Public domain: the artist died more than 100 years ago (Ann Example, 1890)',
      ])
      const links = Array.from(row('American Crow').querySelectorAll<HTMLAnchorElement>('a'))
      expect(links.map(text)).toEqual(['Example Picture Commons', 'CC BY-SA 3.0', 'CC BY-SA 4.0'])
      expect(links.map(link => link.href)).toEqual([SPEAKS_AS_HOLDER.page, BY_SA_3_TEXT, BY_SA_4.url])
    })

    // What each row says its plate stands on (answered on 14 December 2026), held to a file of credits: the
    // ground's own line, or, for a plate whose record claims no ground, the licence's line with the link to the
    // licence's text, and then no line of a ground. A record with neither stands on nothing, and so does its row.
    const rowFaults = (all: HTMLElement[], file: PlateCredits): string[] => {
      const rowOf = new Map(all.map(row => [text(row.querySelector('.bird')), row]))
      return Object.keys(file).flatMap(id => {
        const row = rowOf.get(birdOf(id))
        return (row ? standingFaults(row, file[id]) : ['the list has no row for it']).map(fault => `${birdOf(id)}: ${fault}`)
      })
    }

    it('states for every plate what it stands on: its ground, or, where its record claims none, its licence', () => {
      const all = rows(open())

      expect(rowFaults(all, credits)).toEqual([])
      // A row whose record claims a ground begins its lines about the ground with that ground, and no other row does.
      const grounded = Object.values(credits).filter(credit => credit.ground).length
      expect(grounded).toBeGreaterThan(0)
      const first = all.map(row => row.querySelector('.ground')).filter(line => line && text(line).startsWith('Public domain: '))
      expect(first.length).toBe(grounded)
    })

    // The same look on two made-up rows, one on a licence alone and one on a ground with a licence beside it, and
    // then with one fault each: the rows as they are drawn, held to a file of credits that says something else.
    it('finds a row with neither a ground nor a licence, a row without its ground and a row without its licence', () => {
      const robin = card('American Robin')
      const crow = card('American Crow')
      const file: PlateCredits = { [robin.id]: SHARED_ALIKE, [crow.id]: SPEAKS_AS_HOLDER }
      const drawn = rows(open({}, { plates: file }))

      expect(rowFaults(drawn, file)).toEqual([])
      // The robin's record has neither a ground nor a licence.
      const nothing: PlateCredits = { ...file, [robin.id]: { ...SHARED_ALIKE, licence: undefined } }
      expect(rowFaults(drawn, nothing)).toEqual(['American Robin: its record has neither a ground nor a licence'])
      // The robin's record claims a ground, and its row states none.
      const grounded: PlateCredits = { ...file, [robin.id]: { ...SHARED_ALIKE, ground: 'artist', last: 'Ann Example', died: 1890 } }
      expect(rowFaults(drawn, grounded)).toEqual(['American Robin: it states no ground'])
      // The crow's record claims no ground and rests on its licence alone, and its row states a ground;
      // and the crow's record claims another ground than its row states.
      const alone: PlateCredits = { ...file, [crow.id]: { ...SPEAKS_AS_HOLDER, ground: undefined } }
      expect(rowFaults(drawn, alone)).toEqual(['American Crow: it states a ground that its record does not claim'])
      const other: PlateCredits = { ...file, [crow.id]: { ...SPEAKS_AS_HOLDER, ground: 'before-1870' } }
      expect(rowFaults(drawn, other)).toEqual(['American Crow: it states another ground than its record\'s'])
      // The robin's record rests on another licence than its row names.
      const by3 = { ...SHARED_ALIKE.licence, version: '3.0', url: BY_SA_3_TEXT }
      expect(rowFaults(drawn, { ...file, [robin.id]: { ...SHARED_ALIKE, licence: by3 } }))
        .toEqual(['American Robin: it does not name the licence of its record with the link to its text'])
      // A row that is not there, and a row that names no licence, held to a record that rests on one alone.
      expect(rowFaults(drawn.slice(0, 0), { [crow.id]: SPEAKS_AS_HOLDER })).toEqual(['American Crow: the list has no row for it'])
      TestBed.resetTestingModule()
      const bare = rows(open({}, { plates: { [robin.id]: { ...SHARED_ALIKE, licence: undefined } } }))
      expect(rowFaults(bare, { [robin.id]: SHARED_ALIKE })).toEqual(['American Robin: it names no licence'])
    })

    // The second place a licence is credited, in the words of the first: the licence's name as the
    // link to its text, whom it asks to be named, and that the picture was cut to the card.
    it('credits a licence in the rows whose scan is under one, in the words of the credit under the plate, and in no other', () => {
      const all = rows(open())
      const row = (name: string) => all.find(found => text(found.querySelector('.bird')) === name)

      const avocet = row('American Avocet')
      expect(Array.from(avocet.querySelectorAll('span')).map(text)).toEqual([
        'American Avocet',
        'John James Audubon · The Birds of America · 1843',
        'Scan: Biodiversity Heritage Library, via Wikimedia Commons',
        LICENSED_LINE,
        'Public domain: published more than 140 years ago, and the source states that its author died more than 70 years ago',
      ])
      const link = avocet.querySelector<HTMLAnchorElement>('.licence a')
      expect(text(link)).toBe('CC BY 2.0')
      expect(link.href).toBe('https://creativecommons.org/licenses/by/2.0/')
      expect(link.target).toBe('_blank')
      expect(link.rel).toBe('noopener noreferrer')

      expect(row('American Robin').querySelector('.licence')).toBeNull()
      const licensed = Object.values(credits).filter(credit => credit.licence).length
      expect(licensed).toBeGreaterThan(0)
      expect(all.filter(found => found.querySelector('.licence')).length).toBe(licensed)
      // By kinds, as the manifest holds them: one link to the licence's text in such a row, beside the one to the
      // scan's page, and one more in a row whose credit names the licence its picture is offered under. Each
      // link has its licence's own name and address, in the line that the credit under the plate has.
      expect(linkFaults(drawnRows(all), owedRows(credits))).toEqual([])
      expect(byBird(drawnRows(all))).toEqual(byBird(owedRows(credits)))
      const offered = Object.values(credits).filter(credit => credit.licence?.offered).length
      expect(all.filter(found => found.querySelector('.licence .offered')).length).toBe(offered)
      expect(all.filter(found => found.querySelectorAll('a').length !== 1 + found.querySelectorAll('.licence a').length)).toEqual([])
    })

    // The same look on two made-up rows, one under CC BY and one under a ShareAlike licence whose picture is offered
    // under a later version, and then with one fault each: the rows as they are drawn, held to a file of credits
    // that says something else of one of them.
    it('finds a second link in a row whose record names no other version, and a ShareAlike row without its second link', () => {
      const robin = card('American Robin')
      const crow = card('American Crow')
      const scanned: PlateCredit = {
        ...SPEAKS_AS_HOLDER,
        licence: { name: 'CC BY', version: '2.0', url: 'https://creativecommons.org/licenses/by/2.0/', author: 'Platekeeper' },
      }
      const file: PlateCredits = { [robin.id]: scanned, [crow.id]: SPEAKS_AS_HOLDER }
      const drawn = drawnRows(rows(open({}, { plates: file })))

      expect(linkFaults(drawn, owedRows(file))).toEqual([])
      expect(byBird(drawn)).toEqual(byBird(owedRows(file)))
      expect(byBird(drawn).map(row => row.links.map(link => link.name))).toEqual([['CC BY-SA 3.0', 'CC BY-SA 4.0'], ['CC BY 2.0']])

      // The crow's record names no other version, and its row has the second link.
      const alone = { name: 'CC BY-SA', version: '3.0', url: BY_SA_3_TEXT, author: 'Platekeeper' }
      const noOther: PlateCredits = { ...file, [crow.id]: { ...SPEAKS_AS_HOLDER, licence: alone } }
      expect(linkFaults(drawn, owedRows(noOther))).toEqual(['American Crow: its row has a link more than its record names'])
      expect(byBird(drawn)).not.toEqual(byBird(owedRows(noOther)))

      // The robin's picture is offered under a later version of its ShareAlike licence, and its row has one link.
      const shared: PlateCredits = { ...file, [robin.id]: SPEAKS_AS_HOLDER }
      expect(linkFaults(drawn, owedRows(shared)))
        .toEqual(['American Robin: its row lacks the link to the licence its picture is offered under'])
      expect(byBird(drawn)).not.toEqual(byBird(owedRows(shared)))

      // A row whose record has no licence, and a row that links another licence than its record's.
      expect(linkFaults(drawn, owedRows({ [crow.id]: SPEAKS_AS_HOLDER })))
        .toEqual(['American Robin: its row has a line for a licence its record lacks'])
      const by4 = { ...scanned.licence, version: '4.0', url: 'https://creativecommons.org/licenses/by/4.0/' }
      const other: PlateCredits = { ...file, [robin.id]: { ...scanned, licence: by4 } }
      expect(linkFaults(drawn, owedRows(other))).toEqual(['American Robin: its row links another licence'])
    })

    // The second place an edit is told, in the words of the first.
    it('says what was done in the rows of the plates that were edited, in the words of the credit under the plate, and in no other', () => {
      const all = rows(open())
      const row = (name: string) => all.find(found => text(found.querySelector('.bird')) === name)

      expect(Array.from(row('Asian Koel').querySelectorAll(':scope > span')).map(text)).toEqual([
        'Asian Koel',
        'François-Nicolas Martinet · Iconographia Zoologica · before 1804',
        'Scan: Special Collections of the University of Amsterdam, via Wikimedia Commons',
        'Edited for Wingsearch: frame removed, edges softened',
        'Public domain: the artist died more than 100 years ago (François-Nicolas Martinet, 1804)',
      ])
      expect(text(row('Andean Condor').querySelector('.edited'))).toBe('Edited for Wingsearch: background removed, edges softened')
      expect(row('American Robin').querySelector('.edited')).toBeNull()
      // How many plates were edited is the records' matter and is typed nowhere: the list has the line in as
      // many rows as the credits file has edited plates that are under no licence, and in no other. A plate under
      // a licence that asks for credit says what was done in the licence's own line, after "cut to the card".
      const edited = Object.values(credits).filter(credit => credit.edited)
      const underALicence = edited.filter(credit => credit.licence)
      expect(edited.length).toBeGreaterThan(underALicence.length)
      expect(all.filter(found => found.querySelector('.edited')).length).toBe(edited.length - underALicence.length)
      expect(all.filter(found => found.querySelector('.edited') && found.querySelector('.licence'))).toEqual([])
      const more = Object.values(credits).filter(credit => credit.licence && (credit.edited || credit.scene))
      const licenceLine = (found: Element) => found.querySelector('.licence')?.textContent ?? ''
      expect(all.filter(found => /\(cut to the card, [^)]+\)/.test(licenceLine(found))).length).toBe(more.length)
    })

    it('says above the rows what the pictures are, what was done to some of them and how', () => {
      const paragraphs = Array.from(open().querySelectorAll('.plate-credits > p')).map(text)

      // The paragraph about the plates that were edited after the cut, and after it, in the same
      // paragraph, the sentence about the plates whose painted scene the cutter left out: no outline
      // was marked for those, which the paragraph's fourth sentence would otherwise be read to say.
      expect(paragraphs[0]).toBe(`${ABOUT_THE_PICTURES} ${ABOUT_A_SCENE}`)
      expect(ABOUT_THE_PICTURES).toBe('The bird pictures are plates from old bird books and, where a credit says so, '
        + 'newer pictures by their makers, each in the public domain or under a free licence that its credit names. '
        + 'Each was cut to the card from the scan or the picture its credit links to. '
        + 'On some, this site cut the plate again, took away a frame or a painted background, or softened a cut edge; '
        + 'the credit of such a plate says so. Where a background was taken away, a program marked the bird\'s outline and plain code '
        + 'removed the rest. Nothing was drawn, filled, repainted, recoloured or mirrored.')
      expect(ABOUT_A_SCENE).toBe('Where a credit says "painted scene removed", the bird stood in a painted scene and the scene '
        + 'around it was left out as the plate was cut to the card.')
    })

    it('follows a language file that arrives after the list is drawn, in the line about an edit', () => {
      configure(SILHOUETTES, [PlateCreditsDialogComponent])
      const fixture = TestBed.createComponent(PlateCreditsDialogComponent)
      fixture.detectChanges()
      http.expectOne(MANIFEST).flush(PlatesFile)
      fixture.detectChanges()
      const koel = rows(fixture.nativeElement).find(row => text(row.querySelector('.bird')) === 'Asian Koel')
      expect(text(koel.querySelector('.edited'))).toBe('Edited for Wingsearch: frame removed, edges softened')

      store.setState(state(SILHOUETTES, { translatedContent: {
        [EDITED_LINE]: { Translated: 'Zmieniono dla Wingsearch: {what}' },
        'frame removed': { Translated: 'usunięto ramkę' },
      } }))
      fixture.detectChanges()

      expect(text(koel.querySelector('.edited'))).toBe('Zmieniono dla Wingsearch: usunięto ramkę, edges softened')
    })

    it('says above the rows what a licence\'s credit names and what was done to the picture', () => {
      const paragraphs = Array.from(open().querySelectorAll('.plate-credits > p')).map(text)

      expect(paragraphs.length).toBe(4)
      expect(paragraphs[2]).toBe('Where the page of a scan or of a picture states a licence that asks for credit, '
        + 'the credit names the licence, with a link to its text, whom the licence asks to be named, '
        + 'and the title where the page gives one. '
        + 'Such a picture is an adapted one: it was cut to the card, and its credit says what else this site did to it. '
        + 'Nothing in it was drawn, filled, repainted, recoloured or mirrored. '
        + 'Where the licence is a ShareAlike licence, this site offers its adapted picture under the licence that the credit names for it, '
        + 'and nothing else of the site changes licence with it.')
    })

    it('lists a plate that rests on a licence alone without a ground, and with the licence its picture is offered under', () => {
      configure(SILHOUETTES, [PlateCreditsDialogComponent])
      const fixture = TestBed.createComponent(PlateCreditsDialogComponent)
      fixture.detectChanges()
      http.expectOne(MANIFEST).flush({ plates: { [card('American Robin').id]: SHARED_ALIKE } })
      fixture.detectChanges()
      const [only] = rows(fixture.nativeElement)

      expect(Array.from(only.querySelectorAll('span')).map(text)).toEqual([
        'American Robin',
        'Ann Example · A Made-Up History of Shore Birds · 1862',
        'Scan: Example Museum, via Example Museum',
        'Adapted (cut to the card) from a scan by Pat Sample, Example Museum under CC BY-SA 4.0. '
          + 'This adapted picture is offered under CC BY-SA 4.0.',
      ])
      expect(only.querySelector('.ground')).toBeNull()
    })

    // The row of a person's own picture says what the credit under its plate says, to the letter: the same
    // line, with the same two links.
    it('lists a person\'s own picture under an older ShareAlike version as the credit under its plate has it', () => {
      configure(SILHOUETTES, [PlateCreditsDialogComponent])
      const fixture = TestBed.createComponent(PlateCreditsDialogComponent)
      fixture.detectChanges()
      http.expectOne(MANIFEST).flush({ plates: { [card('American Robin').id]: EDITED_PICTURE, [card('American Avocet').id]: WAIVED } })
      fixture.detectChanges()
      const [avocet, robin] = rows(fixture.nativeElement)

      expect(Array.from(robin.querySelectorAll('span')).map(text)).toEqual([
        'American Robin',
        'Pat Sample · 2011',
        'Source: Example Bird Art',
        EDITED_OWN_LINE,
      ])
      expect(robin.querySelector('.edited')).toBeNull()
      const links = Array.from(robin.querySelectorAll<HTMLAnchorElement>('.licence a'))
      expect(links.map(text)).toEqual(['CC BY-SA 3.0', 'CC BY-SA 4.0'])
      expect(links.map(link => link.href)).toEqual([BY_SA_3_TEXT, BY_SA_4.url])
      expect(links.map(link => `${link.target} ${link.rel}`)).toEqual(['_blank noopener noreferrer', '_blank noopener noreferrer'])
      // And a picture under CC0 has its ground and no line about a licence.
      expect(Array.from(avocet.querySelectorAll('span')).map(text)).toEqual([
        'American Avocet', 'Pat Sample · 2022', 'Source: Example Bird Art', 'Public domain: its maker waived all rights in it (CC0 1.0)',
      ])
    })

    // The row of a licensed picture whose painted scene was left out says what its credit under the plate says.
    it('lists a licensed picture whose painted scene was left out with the scene in the licence\'s line, and no line of its own', () => {
      configure(SILHOUETTES, [PlateCreditsDialogComponent])
      const fixture = TestBed.createComponent(PlateCreditsDialogComponent)
      fixture.detectChanges()
      http.expectOne(MANIFEST).flush({ plates: { [card('American Robin').id]: SCENE_AND_EDIT } })
      fixture.detectChanges()
      const [robin] = rows(fixture.nativeElement)

      expect(Array.from(robin.querySelectorAll('span')).map(text))
        .toEqual(['American Robin', 'Pat Sample · 2011', 'Source: Example Bird Art', SCENE_AND_EDIT_LINE])
      expect(robin.querySelector('.scene-removed')).toBeNull()
      expect(robin.querySelector('.edited')).toBeNull()
      expect(text(robin)).not.toMatch(/Edited for Wingsearch/)
    })

    it('follows a language file that arrives after the list is drawn, in the line about the licence', () => {
      configure(SILHOUETTES, [PlateCreditsDialogComponent])
      const fixture = TestBed.createComponent(PlateCreditsDialogComponent)
      fixture.detectChanges()
      http.expectOne(MANIFEST).flush(PlatesFile)
      fixture.detectChanges()
      const avocet = rows(fixture.nativeElement).find(row => text(row.querySelector('.bird')) === 'American Avocet')
      expect(text(avocet.querySelector('.licence'))).toBe(LICENSED_LINE)

      store.setState(state(SILHOUETTES, { translatedContent: {
        [LICENCE_LINE]: { Translated: 'Licencja skanu: {licence}, podziękowania dla {author}. Zmieniono: {what}.' },
        [CUT_TO_THE_CARD]: { Translated: 'przycięto do karty' },
      } }))
      fixture.detectChanges()

      expect(text(avocet.querySelector('.licence')))
        .toBe('Licencja skanu: CC BY 2.0, podziękowania dla Biodiversity Heritage Library. Zmieniono: przycięto do karty.')
    })

    // The same sentences as under a card's plate, in the rows whose credit has them.
    it('says after a row\'s ground what that ground has beside it, and in no other row', () => {
      const all = rows(open())
      const row = (name: string) => all.find(li => text(li.querySelector('.bird')) === name)
      const facts = (li: Element) => Array.from(li.querySelectorAll('.fact')).map(text)

      expect(text(row('Acorn Woodpecker').querySelector('.source')))
        .toBe('Scan: University of Pittsburgh Library System, via Internet Archive')
      expect(text(row('Acorn Woodpecker').querySelector('.ground'))).toBe('Public domain: published in the United States before 1929')
      expect(facts(row('Acorn Woodpecker')))
        .toEqual(['The source notes a copyright of 1855 in its record of the book and says nothing else about rights.'])
      expect(text(row('House Crow').querySelector('.ground')))
        .toBe('Public domain: printed by 1849, so its artist cannot have died after 1955, which is more than 70 years ago')
      expect(facts(row('House Crow'))).toEqual([])
      expect(facts(row('American Robin'))).toEqual([])
      expect(facts(row('Bushtit'))).toEqual([])
      const withFact = Object.values(credits).filter(credit => groundFacts(credit, words => words).length).length
      expect(withFact).toBeGreaterThan(0)
      expect(all.filter(li => facts(li).length).length).toBe(withFact)
    })

    it('says in a row when the artist died, where the ground is the year of publication, in the site\'s language', () => {
      const robin = card('American Robin')
      const translatedContent = { [ARTIST_DIED]: { Translated: '{year}年に{artist}が死去。' } }
      const el = open({ translatedContent }, { plates: { [robin.id]: {
        artist: 'Ben Example', work: 'A Made-Up Book of Marsh Birds', year: '1918',
        source: 'Internet Archive', scan: 'Example Town Library',
        page: 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up',
        ground: 'us-before-1929', last: 'Ben Example', died: 1927, rights: 'none',
      } } })

      expect(rows(el).length).toBe(1)
      expect(Array.from(rows(el)[0].querySelectorAll('.ground')).map(text)).toEqual([
        'Public domain: published in the United States before 1929',
        '1927年にBen Exampleが死去。',
        'The source states no rights in its record of the book.',
      ])
    })

    // The row's line of the ground that rests on two years is the line under the plate: filled where the language
    // has it whole, and English, marked, where its translation has lost a place.
    it('does not use, in a row, a translation of the line of the two years that has lost one of its places', () => {
      const robin = card('American Robin')
      const file = { plates: { [robin.id]: DIED_BY_1955 } }
      const ground = (translated: string) => {
        const el = open({ language: 'de', translatedContent: { [GROUND_TEXT['died-by-1955']]: { Translated: translated } } }, file)
        const line = rows(el)[0].querySelector('.ground')
        return [text(line), line.getAttribute('lang'), line.getAttribute('dir')]
      }

      expect(ground('Gemeinfrei: Die Tafel erschien {year}, vor 1929, und {artist} starb {died}'))
        .toEqual(['Gemeinfrei: Die Tafel erschien 1912, vor 1929, und Cora Example starb 1941', null, null])
      TestBed.resetTestingModule()
      expect(ground('Gemeinfrei: {artist} starb {died}')).toEqual([DIED_BY_1955_LINE, 'en', 'ltr'])
    })

    it('marks in a row what is English inside another language: the ground and the sentences beside it', () => {
      const robin = card('American Robin')
      const translatedContent = { [ARTIST_DIED]: { Translated: '{year}年に{artist}が死去。' } }
      const file = { plates: { [robin.id]: {
        artist: 'Ben Example', work: 'A Made-Up Book of Marsh Birds', year: '1918',
        source: 'Internet Archive', scan: 'Example Town Library',
        page: 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up',
        ground: 'us-before-1929', last: 'Ben Example', died: 1927, rights: 'none',
      } } }
      const marks = (el: HTMLElement) => Array.from(rows(el)[0].querySelectorAll('.ground')).map(line => line.getAttribute('lang'))

      // The ground and the second sentence have no Japanese here; the first sentence has.
      expect(marks(open({ language: 'ja', translatedContent }, file))).toEqual(['en', null, 'en'])
    })

    // The same of the sentence that a book's name for the bird was first given to another bird.
    describe('the sentence about the book\'s name for the bird, in a row', () => {
      const file = () => ({ plates: { [card('American Robin').id]: {
        artist: 'Ben Example', work: 'A Made-Up Book of Marsh Birds', year: '1918',
        source: 'Internet Archive', scan: 'Example Town Library',
        page: 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up',
        ground: 'us-before-1929', nameOfAnother: 'Phalacrocorax dilophus',
      } } })
      const fact = (el: HTMLElement) => Array.from(rows(el)[0].querySelectorAll('.fact'))
        .map(line => [text(line), line.getAttribute('lang')])

      it('says that it is English in a language that has no words for it', () => {
        expect(fact(open({ language: 'lt', translatedContent: {} }, file())))
          .toEqual([['The book names this bird Phalacrocorax dilophus, a name that was first given to another bird.', 'en']])
      })

      it('says nothing of its language where the language has it', () => {
        const german = { [NAME_OF_ANOTHER]: { Translated: 'Das Buch nennt diesen Vogel {name}.' } }
        expect(fact(open({ language: 'de', translatedContent: german }, file())))
          .toEqual([['Das Buch nennt diesen Vogel Phalacrocorax dilophus.', null]])
      })

      it('says nothing of its language on the English site', () => {
        expect(fact(open({}, file())))
          .toEqual([['The book names this bird Phalacrocorax dilophus, a name that was first given to another bird.', null]])
      })
    })

    // The paragraphs above the rows, and the lines of a row about a painted scene, where the scan is
    // from, a licence and an edit: each says that it is English where the language has none of it.
    it('marks the paragraphs above the rows and the lines of the rows that are English inside another language', () => {
      const el = open({ language: 'de' })
      const paragraphs = Array.from(el.querySelectorAll('.plate-credits > p'))

      expect(paragraphs.map(paragraph => [paragraph.getAttribute('lang'), paragraph.getAttribute('dir')]))
        .toEqual([['en', 'ltr'], ['en', 'ltr'], ['en', 'ltr'], ['en', 'ltr']])
      for (const line of ['scene-removed', 'source', 'licence', 'edited']) {
        const lines = Array.from(el.querySelectorAll(`li .${line}`))
        expect(lines.length).withContext(line).toBeGreaterThan(0)
        const unmarked = lines.filter(span => span.getAttribute('lang') !== 'en' || span.getAttribute('dir') !== 'ltr')
        expect(unmarked.length).withContext(line).toBe(0)
      }
    })

    it('marks none of those lines, and no paragraph, where the language has their words', () => {
      const el = open({ language: 'de', translatedContent: {
        [ABOUT_THE_PICTURES]: { Translated: 'Die Vogelbilder sind Tafeln aus alten Vogelbüchern.' },
        [ABOUT_A_SCENE]: { Translated: 'Wo ein Nachweis „gemalte Szene entfernt“ sagt, stand der Vogel in einer gemalten Szene.' },
        [SCENE_TEXT.removed]: { Translated: 'Für Wingsearch bearbeitet: gemalte Szene entfernt.' },
        Scan: { Translated: 'Scan' },
        Source: { Translated: 'Quelle' },
        [LICENCE_LINE]: { Translated: 'Bearbeitet ({what}). Dank an {author}, Lizenz des Scans: {licence}' },
        [EDITED_LINE]: { Translated: 'Für Wingsearch bearbeitet: {what}' },
      } })

      expect(el.querySelector('.plate-credits > p').getAttribute('lang')).toBeNull()
      expect(el.querySelector('.plate-credits > p').getAttribute('dir')).toBeNull()
      for (const line of ['scene-removed', 'source', 'licence', 'edited']) {
        const lines = Array.from(el.querySelectorAll(`li .${line}`))
        expect(lines.length).withContext(line).toBeGreaterThan(0)
        expect(lines.filter(span => span.hasAttribute('lang')).length).withContext(line).toBe(0)
      }
    })

    // The first paragraph is two rows. With one of them in the language it is neither language's.
    it('marks the first paragraph as neither where the language has one of its two parts', () => {
      const el = open({ language: 'de', translatedContent: {
        [ABOUT_A_SCENE]: { Translated: 'Wo ein Nachweis „gemalte Szene entfernt“ sagt, stand der Vogel in einer gemalten Szene.' },
      } })
      const first = el.querySelector('.plate-credits > p')

      expect(text(first))
        .toBe(`${ABOUT_THE_PICTURES} Wo ein Nachweis „gemalte Szene entfernt“ sagt, stand der Vogel in einer gemalten Szene.`)
      expect(first.hasAttribute('lang')).toBeFalse()
      expect(first.hasAttribute('dir')).toBeFalse()
    })

    it('marks no paragraph above the rows on the English site', () => {
      expect(open().querySelectorAll('.plate-credits > p[lang], .plate-credits > p[dir]').length).toBe(0)
    })

    it('marks nothing in a row on the English site', () => {
      const robin = card('American Robin')
      const el = open({}, { plates: { [robin.id]: {
        artist: 'Ben Example', year: '1918', source: 'Internet Archive', page: 'https://archive.org/details/madeupbookofmarshbirds',
        ground: 'us-before-1929', last: 'Ben Example', died: 1927, rights: 'none',
      } } })

      expect(Array.from(rows(el)[0].querySelectorAll('[lang]')).length).toBe(0)
    })

    // The same sentence as under a card's plate, in the rows whose plate had its painted scene left out.
    it('says in a row that its plate was edited for Wingsearch, where its scene was left out, and in no other row', () => {
      const all = rows(open())
      const without = Object.values(credits).filter(credit => credit.scene).length

      expect(without).toBeGreaterThan(0)
      expect(all.filter(li => li.querySelector('.scene-removed')).length).toBe(without)
      const said = all.filter(li => li.querySelector('.scene-removed')).map(li => text(li.querySelector('.scene-removed')))
      expect(said.filter(words => words !== 'Edited for Wingsearch: painted scene removed.')).toEqual([])
      const robin = all.find(li => text(li.querySelector('.bird')) === 'American Robin')
      expect(robin.querySelector('.scene-removed')).toBeNull()
      // A row says "Edited for Wingsearch" twice exactly where its plate's painted scene was left out and the plate
      // was edited after that cut (answered on 11 December 2026): every other row has one of the two lines or neither.
      const both = Object.values(credits).filter(credit => credit.scene && credit.edited && !credit.licence).length
      expect(all.filter(li => li.querySelector('.scene-removed') && li.querySelector('.edited')).length).toBe(both)
    })

    it('says in a row that its plate was edited in the site\'s language, between the artist\'s line and the source', () => {
      const robin = card('American Robin')
      const translatedContent = { [SCENE_TEXT.removed]: { Translated: 'Für Wingsearch bearbeitet: gemalte Szene entfernt.' } }
      const el = open({ translatedContent }, { plates: { [robin.id]: {
        artist: 'Ben Example', work: 'A Made-Up Book of Marsh Birds', year: '1848',
        source: 'Internet Archive', scan: 'Example Town Library',
        page: 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up',
        ground: 'artist', last: 'Ben Example', died: 1890, scene: 'removed',
      } } })

      expect(rows(el).length).toBe(1)
      expect(Array.from(rows(el)[0].querySelectorAll('span')).map(span => span.className.split(' ')[0]))
        .toEqual(['bird', 'credit', 'scene-removed', 'source', 'ground'])
      expect(text(rows(el)[0].querySelector('.scene-removed'))).toBe('Für Wingsearch bearbeitet: gemalte Szene entfernt.')
    })

    it('follows the cards\' order and names, which are the site language\'s', () => {
      const robin = card('American Robin')
      const renamed = initialState.birdCards.map(c => c.id === robin.id ? { ...c, 'Common name': 'Wanderdrossel' } : c).reverse()
      const el = open({ birdCards: renamed })
      const names = rows(el).map(row => text(row.querySelector('.bird')))

      expect(names).toContain('Wanderdrossel')
      expect(names).not.toContain('American Robin')
      expect(names).toEqual(renamed.filter(c => credits[c.id]).map(c => c['Common name']))
    })
  })

  describe('on the cards', () => {
    const render = <T>(component: new (...args: unknown[]) => T, bird: BirdCard, assetPack: string,
                       inputs: Record<string, unknown> = {}): { el: HTMLElement, fixture: ComponentFixture<T> } => {
      configure(assetPack, [component])
      const fixture = TestBed.createComponent(component)
      fixture.componentRef.setInput('card', bird)
      Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value))
      fixture.detectChanges()
      return { el: fixture.nativeElement, fixture }
    }
    const art = (el: HTMLElement) => el.querySelector<HTMLElement>('.content-wrapper').style.backgroundImage
    const beak = (el: HTMLElement) => Array.from(el.querySelectorAll('.beak img')).map(img => img.getAttribute('alt'))

    it('paints the plate on a bird that has one and the silhouette on one that has not', () => {
      const robin = card('American Robin')
      expect(art(render(BirdCardComponent, robin, PLATES).el)).toContain(`assets/cards/birds-plates/${robin.id}.webp`)

      TestBed.resetTestingModule()
      expect(hasPlate(BARE.id)).toBe(false)
      expect(art(render(BirdCardComponent, BARE, PLATES).el)).toContain(`assets/cards/birds/${BARE.id}.webp`)
    })

    it('paints the silhouette while the plates are off', () => {
      const robin = card('American Robin')

      expect(art(render(BirdCardComponent, robin, SILHOUETTES).el)).toContain(`assets/cards/birds/${robin.id}.webp`)
    })

    it('follows the choice without being recreated', () => {
      const robin = card('American Robin')
      const { el, fixture } = render(BirdCardComponent, robin, SILHOUETTES)
      store.setState(state(PLATES))
      fixture.detectChanges()

      expect(art(el)).toContain(`assets/cards/birds-plates/${robin.id}.webp`)
      // A card draws its beak mark when it is told to and not because it shows a plate.
      expect(beak(el)).toEqual([])
    })

    // Every card on the screen is checked on every pass. The picture used to be bound through a new
    // observable on each check, which the async pipe subscribed to again each time, and the marker
    // added a second pipe; a card now reads the chosen pack once.
    it('subscribes to the chosen pack once, however often it is checked, and follows a new bird and the choice', () => {
      configure(SILHOUETTES, [BirdCardComponent])
      let subscriptions = 0
      const select = store.select.bind(store) as (selector: (s: { app: AppState }) => unknown) => Observable<unknown>
      spyOn(store, 'select').and.callFake(((selector: (s: { app: AppState }) => unknown) => {
        const selected = select(selector)
        // The chosen pack is not the only word a card reads from the store (the lookup reads the
        // language), so the selector is known by what it answers, not by answering a word.
        return selector(state('a pack')) !== 'a pack' ? selected : new Observable(subscriber => {
          subscriptions++
          return selected.subscribe(subscriber)
        })
      }) as never)
      const fixture = TestBed.createComponent(BirdCardComponent)
      const robin = card('American Robin')
      const owl = card('Barn Owl')
      fixture.componentRef.setInput('card', robin)
      fixture.detectChanges()
      fixture.detectChanges()
      expect(art(fixture.nativeElement)).toContain(`assets/cards/birds/${robin.id}.webp`)

      // The detail dialog is reused for the next bird by replacing its card.
      fixture.componentRef.setInput('card', owl)
      fixture.detectChanges()
      expect(art(fixture.nativeElement)).toContain(`assets/cards/birds/${owl.id}.webp`)

      store.setState(state(PLATES))
      fixture.detectChanges()
      expect(art(fixture.nativeElement)).toContain(`assets/cards/birds-plates/${owl.id}.webp`)
      expect(subscriptions).toBe(1)
    })

    // The list tells its cards so while a beak filter is on; a card's page always does.
    it('shows the printed beak direction on a card that shows a plate when the card is told to, and on no card that is not', () => {
      const robin = card('American Robin')
      expect(robin['Beak direction']).toBe('R')
      expect(beak(render(BirdCardComponent, robin, PLATES, { showBeakDirection: true }).el)).toEqual(['beak_pointing_right'])

      TestBed.resetTestingModule()
      expect(beak(render(BirdCardComponent, robin, PLATES).el)).toEqual([])

      TestBed.resetTestingModule()
      expect(beak(render(BirdCardComponent, robin, SILHOUETTES).el)).toEqual([])

      TestBed.resetTestingModule()
      expect(beak(render(BirdCardComponent, BARE, PLATES).el)).toEqual([])
    })

    it('strikes through both directions for a bird whose printed card faces neither way', () => {
      const owl = card('Barn Owl')
      expect(owl['Beak direction']).toBe('N')
      const { el } = render(BirdCardComponent, owl, PLATES, { showBeakDirection: true })

      expect(beak(el)).toEqual(['beak_pointing_left', 'beak_pointing_right'])
      expect(el.querySelector('.beak').classList).toContain('neither')
    })

    it('counts a card with two birds facing left as facing left', () => {
      const grebe = card('Great Crested Grebe')
      expect(grebe['Beak direction']).toBe('LL')
      const { el } = render(BirdCardComponent, grebe, PLATES, { showBeakDirection: true })

      expect(beak(el)).toEqual(['beak_pointing_left'])
      expect(el.querySelector('.beak').classList).not.toContain('neither')
    })

    it('leaves the detail dialog\'s own beak icon as it was while the plates are off', () => {
      const { el } = render(BirdCardComponent, card('American Robin'), SILHOUETTES, { showBeakDirection: true })

      expect(beak(el)).toEqual(['beak_pointing_right'])
      expect(el.querySelector('.beak').classList).not.toContain('printed')
    })

    // The card data marks one card `LL`, which counts as facing left and only left. The icon of a
    // page's card came from a table of its own that had no line for that mark, so this card's page
    // drew none.
    it('draws the beak icon of a card with two birds facing left on its page while the plates are off', () => {
      const grebe = card('Great Crested Grebe')
      expect(grebe['Beak direction']).toBe('LL')
      const { el } = render(BirdCardComponent, grebe, SILHOUETTES, { showBeakDirection: true })

      expect(beak(el)).toEqual(['beak_pointing_left'])
      expect(el.querySelector('.beak').classList).not.toContain('printed')
    })

    // Every bird card, drawn as its page draws it for a visitor who has not chosen the plates. The
    // icons are written out mark by mark and not taken from the function that draws them, so a mark
    // the data gains later fails here until somebody has said what its card draws.
    it('draws on a card\'s page the beak icon of every bird\'s mark, and both icons for a bird that faces neither way', () => {
      const ICONS: Record<string, string[]> = {
        L: ['beak_pointing_left'],
        LL: ['beak_pointing_left'],
        LR: ['beak_pointing_left', 'beak_pointing_right'],
        N: ['beak_pointing_left', 'beak_pointing_right'],
        R: ['beak_pointing_right'],
      }
      const birds = initialState.birdCards.filter(isBirdCard)
      const { el, fixture } = render(BirdCardComponent, birds[0], SILHOUETTES, { showBeakDirection: true })
      const drawnWrongly = birds.filter(bird => {
        fixture.componentRef.setInput('card', bird)
        fixture.detectChanges()
        return JSON.stringify(beak(el)) !== JSON.stringify(ICONS[bird['Beak direction']])
      })

      expect(drawnWrongly.map(bird => `${bird['Common name']} (${bird['Beak direction']})`)).toEqual([])
      // Every line of the table was tried on a card: the data has a bird of each mark.
      expect([...new Set(birds.map(bird => bird['Beak direction'] as string))].sort()).toEqual(Object.keys(ICONS))
    })

    it('gives a hummingbird card the printed direction too, when the card is told to', () => {
      const hermit = card('Minute Hermit')
      expect(hermit['Beak direction']).toBe('L')
      const shown = render(HummingbirdCardComponent, hermit, PLATES, { showBeakDirection: true }).el
      expect(art(shown)).toContain(`assets/cards/birds-plates/${hermit.id}.webp`)
      expect(beak(shown)).toEqual(['beak_pointing_left'])

      TestBed.resetTestingModule()
      const off = render(HummingbirdCardComponent, hermit, SILHOUETTES).el
      expect(art(off)).toContain(`assets/cards/birds/${hermit.id}.webp`)
      expect(beak(off)).toEqual([])
    })
  })
})
