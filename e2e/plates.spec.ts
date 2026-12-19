import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { APIRequestContext, BrowserContext, Locator, Page } from '@playwright/test'
import { DENSE_SCREEN } from '../src/app/page-plate/plate-frame'
import { FILTERS_BESIDE } from '../src/app/search/filters-beside'
import { FAN_ART_FILTER } from '../src/app/store/fan-art-filter'
import { test, expect, searchBox, tiles, birdCount, openFilters, filtersFrame, showList, languageName, pickLanguage, PARTS_OF_A_PAGE, firstPage } from './fixtures'
import { MADE_UP_CREDIT, MADE_UP_FACTS_CREDIT, MADE_UP_ID, flatPicture } from './made-up-plate.mjs'
import { roomForALateCredit } from './credit-room'
import { goOnTo, resizeTo, shows } from './open-page'
import { watchThePage } from './page-watch'
import { LISTED } from './languages-today'

// The historical plates in the real build (src/app/plates/, src/app/page-plate/, scripts/plates/):
// what a visitor who has chosen nothing is shown, and the last option of the "Bird display" select
// in the filter panel. A bird that has a plate is painted with it in the list and on its card; a
// bird without one keeps its silhouette. The page of a bird that has a plate shows the plate whole
// with its credit under it whatever is chosen, and a bird without one has no plate on its page. With
// the silhouettes or another pack chosen the list and the cards ask for nothing of the pack, and a
// bird's page for its own plate and the credits (display-and-plate.spec.ts holds that page for the
// visitors who chose another display). Each test runs at 1280x800 and at 390x844, and the
// guard in fixtures.ts applies here too: no test reaches the sources the credits link to, which
// are Wikimedia Commons and the Internet Archive.

// Common Grackle has a plate, and the page of its scan names the library that made the scan;
// Abbott's Booby has none. All are found by scientific name, which is the same in every language.
const GRACKLE = {
  id: 83,
  scientific: 'Quiscalus quiscula',
  names: { en: 'Common Grackle', de: 'Purpurgrackel' },
  credit: 'Mark Catesby · Natural History of Carolina · 1729',
  scanBy: 'Biodiversity Heritage Library',
  ground: 'Public domain: the artist died more than 100 years ago',
  detail: ' (Mark Catesby, 1749)',
  scan: 'https://commons.wikimedia.org/wiki/File:The_natural_history_of_Carolina,_Florida_and_the_Bahama_Islands_(T._12)_BHL42116952.jpg',
}
// A plate that this site edited after it was cut to the card, and that is public domain by its
// artist's death: the list names him and the year, and says what was done.
const BITTERN = {
  name: 'American Bittern',
  scanBy: 'University of Pittsburgh',
  edited: 'Edited for Wingsearch: recut, background removed, edges softened',
  ground: 'Public domain: the artist died more than 100 years ago',
  detail: ' (John James Audubon, 1851)',
}
// A plate that is public domain by the age of its publication, from a scan of the same library.
const CONDOR = {
  name: 'California Condor',
  credit: 'John James Audubon · The Birds of America · 1840',
  scanBy: 'Biodiversity Heritage Library',
  ground: 'Public domain: published more than 140 years ago, and the source states that its author died more than 70 years ago',
  scan: 'https://commons.wikimedia.org/wiki/File:The_birds_of_America_(Pl._1)_BHL40383022.jpg',
}
// A plate was found for the Ultramarine Grosbeak and is held back (scripts/plates/decisions.json), to be looked at again:
// its record and its picture stay out of the pack until a look has settled what its line names. It keeps its silhouette.
// The example is a bird whose scientific name finds one card in the search, which is how these tests find a bird: the
// Sarus Crane's, whose plate is held back too, finds the site's three cranes of its genus.
// (The Willow Tit's plate was this example while it was held back; it is in the pack since 16 December 2026. The
// Emu's first plate was the example after it, until the card got another print on 18 December 2026, and then the
// first plate of Major Mitchell's Cockatoo, until that card got another print on 19 December 2026.)
const HELD_BACK = { id: 697, scientific: 'Cyanoloxia brissonii', names: { en: 'Ultramarine Grosbeak', de: 'Ultramarinkardinal' } }
const BOOBY = { id: 263, scientific: 'Papasula abbotti', names: { en: 'Abbott\'s Booby', de: 'Abbott-Tölpel' } }
// The library of this scan asks to be named with the scan's shelf mark.
const TOUCAN = { id: 692, scan: 'Scan: Typ 805L.34, Houghton Library, Harvard University, via Wikimedia Commons' }
// The record of this plate names no book: the credit leaves the work out.
const OYSTERCATCHER = { id: 9, credit: 'John Gerrard Keulemans · 1896' }
// A hummingbird with a plate. Hummingbird cards print no beak direction.
const WOODSTAR = { id: 2000, name: 'Amethyst Woodstar' }
// The Coppersmith Barbet: a page that has little beside its plate, so that the plate's column is
// taller than the parts beside it.
const BARBET = 376
// The plates whose credit takes the most lines under the page's plate (measured over every plate
// in every language, in a column 270px and 320px wide): the long name of a library, a second
// species on the plate, a library's citation. And a hummingbird's, which has no sentence about a beak.
// Of the plates from books: two of the six from the book with the longest title, whose credit also
// has a sentence after its ground, and one with the longest ground. Both of the two were edited
// after the cut, which a credit says in a line more; the second's line names two things that were
// done and takes two lines, and its credit was the longest of a bird's page until the last of this list came.
// The next two are a bird and a hummingbird whose scan is under a licence that asks for credit,
// which is one line more (plates-licence.spec.ts holds what that line says): the hummingbird's is
// the longest of a hummingbird's page.
// The next two have a sentence after their ground that came later: the longest ground with the
// sentence that the source states no rights, and the sentence about a name that was first given to
// another bird.
// The last is on the ground of the two years, whose sentence says both: its scan is under a licence
// that asks for credit, it was edited after the cut, which its licence's line then says, and its
// plate prints another name than its card's, which is a sentence more. In a column 270px wide it is
// as tall as the longest credit before it.
// The last two are prints of one collection whose first line names two artists, the one who drew the
// plate and the one who engraved it or put it on stone, which is a line more where the column is
// narrow: a hummingbird's, which is then as tall as the tallest credit of a hummingbird's page, in a
// column 320px wide in every language, and a bird's.
// The one after them has everything the second of the plates from books has, and the sentence about a name
// that was first given to another bird after it: it was the longest credit of a bird's page until the last
// of this list came.
// The two after it say what is not known of their plates, a sentence a note: a hummingbird's with three notes,
// the longest credit of a hummingbird's page, and a bird's whose scan is under a ShareAlike licence, whose
// line also names the licence its picture is offered under, with four notes: it was the longest credit of a
// bird's page until a later one of this list came.
// The next rests on its licence alone, so its credit has no line of a ground: its first line names three
// people, its licence's line also says what was done after the cut, the sheet's other birds have a line of
// their own, and it has four notes.
// The one after it has notes of more than one sentence: a bird's whose scan is under a licence that asks for
// credit, with four notes, one of them of three sentences: it was the longest credit of a bird's page until
// the one after it in this list came.
// That one is a leaf of a book whose sheet shows two kinds of bird: its credit names the other kind
// and has four notes after its ground, on which figure is taken for the card's bird, on how its name is
// tied, on who drew its stone and on its year: it was the longest credit of a bird's page until the two
// after it in this list came.
// Those two are leaves of books whose notes are longer. The first of them letters no Latin name: its
// credit says which name the plate prints and that the source states no rights, and has three notes, on
// how two books tie the name, on the small word where such a print names its maker and on its year. The
// second stands on the ground of the two years and has four notes of three sentences each, on how the
// index of its book ties the name, on its signature, on what the record of its book says its statement of
// rights rests on and on the book's author: it was the longest credit of a bird's page until the last of
// this list came.
// The very last is a file of Wikimedia Commons on the ground of the two years whose credit has seven notes
// after its ground, six of them of several sentences: on how a list ties the name its plate letters, on
// what the plate's own account says of that name, on the licence that the record of the scan its page
// links states, on a second small line that was not read, on a small second figure that nothing names, on
// a sign after its title that is not quoted and on the versions of its file: the longest credit of a
// bird's page.
const LONGEST = [
  497, 593, 95, 239, 580, 110, 376, 692, 2002, 2, 140, 401, 269, 2017, 656, 99, 706, 2032, 641, 660, 2007, 640, 445, 458, 264, 669, 584,
  293,
]
// The languages that have words of their own for the credit: English, and every language of the
// list whose file in the build under test has the pack's name. `m` on that row says that a machine
// translated it.
const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const packName = (language: string): { Translated?: string, m?: boolean } | undefined =>
  JSON.parse(readFileSync(join(SITE, 'assets', 'data', 'i18n', `${language}.json`), 'utf8')).other['Historical plates']
const WORDED = ['en', ...LISTED.map(language => language.code).filter(code => code !== 'en' && packName(code)?.Translated)]
// The four of them whose words take the most room on a phone.
const WORDIEST = ['pl', 'nl', 'ja', 'es']
// Prints no beak direction (it faces neither way), and has a plate.
const BARN_OWL = { id: 22, scientific: 'Tyto alba' }
// Six eggs, the most a card has, and a plate.
const COAL_TIT = { id: 76, scientific: 'Periparus ater' }
// The plates from books at the Internet Archive. The record of a book names the library its scan
// comes from, so every such credit has the line "Scan: <library>, via Internet Archive", and the
// link is to the leaf in the Archive's book reader. One plate for each way such a credit says why
// the plate is in the public domain.
const ARCHIVE = 'Internet Archive'
// What a ground can have beside it, each a sentence of its own after the ground.
const RIGHTS_NONE = 'The source states no rights in its record of the book.'
const RIGHTS_NOTICE = 'The source notes a copyright of {year} in its record of the book and says nothing else about rights.'
const ARTIST_DIED = '{artist} died in {year}.'
// And one sentence in the same place that is about the bird's name, not about the ground.
const NAME_OF_ANOTHER = 'The book names this bird {name}, a name that was first given to another bird.'
type Say = (text: string) => string
// A sentence beside a ground, in the words of a language.
type Fact = (say: Say) => string
const noticeOf = (year: number): Fact => say => say(RIGHTS_NOTICE).replace('{year}', String(year))
// A note of a credit can speak of rights as well, in the sentence of its kind: each such kind with its sentence.
const NOTES_ON_RIGHTS: Record<string, string> = {
  'no-known-restrictions': 'The page of this scan says of rights only that no copyright restrictions are known: it does not say that the '
    + 'plate is in the public domain, and it names no licence. The plate is shown because the record of the volume it '
    + 'is from gives its year and its place of publication, in the United States before 1929.',
  'copyright-line-in-print': 'The record of this plate\'s book states no rights. The print of the journal\'s number that the plate is in '
    + 'carries a copyright line of the volume\'s year, as a machine read its scan. The record of the book names one '
    + 'publisher, and the volume\'s own title page prints another; both give a place in the United States.',
}
// The sentences of that table, for the rows of the list of credits whose credit has such a note.
const notesOnRights = (credits: { notes?: { kind: string }[] }[]) =>
  credits.flatMap(credit => (credit.notes ?? []).map(note => NOTES_ON_RIGHTS[note.kind]).filter(Boolean))
const namedAs = (name: string): Fact => say => say(NAME_OF_ANOTHER).replace('{name}', name)
const inEnglish = (facts: Fact[]) => facts.map(fact => fact(text => text))
// The artists are those the plate itself prints, and the one who died last did so more than 100 years ago.
const OWL = {
  id: 337,
  credit: 'John Gould and Henry Constantine Richter · The Birds of Australia · 1848',
  scanBy: 'Smithsonian Libraries',
  ground: 'Public domain: the artist died more than 100 years ago',
  detail: ' (Henry Constantine Richter, 1902)',
  facts: [] as Fact[],
  scan: 'https://archive.org/details/birdsAustraliav1Goul/page/n279/mode/1up',
}
// In print by 1849, by an artist whose year of death was read nowhere: the ground is arithmetic,
// and the credit prints its two years.
const CROW = {
  id: 401,
  credit: 'Nicolas Huet · Nouveau recueil de planches coloriées d\'oiseaux · 1838',
  scanBy: 'Smithsonian Libraries',
  ground: 'Public domain: printed by 1849, so its artist cannot have died after 1955, which is more than 70 years ago',
  detail: '',
  facts: [] as Fact[],
  scan: 'https://archive.org/details/Nouveaurecueild2Temm/page/n207/mode/1up',
}
// Published in Philadelphia in 1862, in a book whose record at the Archive has no field about
// rights and one line about them in its description, "Copyright 1855 by John Cassin": the plate
// stands on the year and the place, and the credit says that the source notes a copyright of
// 1855 and nothing else about rights. (It said "The source states no rights" until that line was
// read in the fetched record.) Its credit is also the longest of the pack: the book's title
// takes three lines, and the sentence two to four; and the plate is one that this site edited
// after the cut (the trunk fades where it was cut), which its credit says in a line of its own.
const WOODPECKER = {
  id: 2,
  scientific: 'Melanerpes formicivorus',
  names: { en: 'Acorn Woodpecker', de: 'Eichelspecht' },
  credit: 'George G. White and William E. Hitchcock · '
    + 'Illustrations of the Birds of California, Texas, Oregon, British and Russian America · 1862',
  scanBy: 'University of Pittsburgh Library System',
  source: ARCHIVE,
  ground: 'Public domain: published in the United States before 1929',
  detail: '',
  facts: [noticeOf(1855)],
  edited: 'Edited for Wingsearch: edges softened',
  scan: 'https://archive.org/details/illustrationsofb00cass/page/n23/mode/1up',
}
// In print in 1841, in a volume whose record at the Archive has no field that speaks of rights: the
// plate stands on the year, which is printed on the plate itself, and the credit says that the
// source states no rights. The first plate of the pack with that sentence.
const BUNTING = {
  id: 656,
  scientific: 'Passerina leclancherii',
  credit: 'Prêtre · Magasin de Zoologie · 1841',
  scanBy: 'Natural History Museum Library, London',
  ground: 'Public domain: printed by 1849, so its artist cannot have died after 1955, which is more than 70 years ago',
  detail: '',
  facts: [(say => say(RIGHTS_NONE)) as Fact],
  scan: 'https://archive.org/details/magasindezoologi12pari/page/n126/mode/1up',
}
// Published in Washington in 1859, on a plate that letters no name of anyone: the credit says
// "artist not named" where the artist's name stands, in every language, and the plate stands on
// the year and the place.
const FINCH = {
  id: 65,
  credit: 'artist not named · Reports of Explorations and Surveys · 1858–1859',
  scanBy: 'MBLWHOI Library',
  ground: 'Public domain: published in the United States before 1929',
  detail: '',
  facts: [] as Fact[],
  scan: 'https://archive.org/details/reportsofexplora10unit/page/n636/mode/1up',
}
// Audubon's octavo edition heads this bird's account Phalacrocorax dilophus, a name that was first
// given to another bird: a reader who looks the name up finds that one, so the credit says it,
// after the ground.
const CORMORANT = {
  id: 99,
  scientific: 'Phalacrocorax auritus',
  credit: 'John James Audubon · The Birds of America · 1843',
  scanBy: 'Smithsonian Libraries',
  ground: 'Public domain: published in the United States before 1929',
  detail: '',
  facts: [namedAs('Phalacrocorax dilophus')],
  scan: 'https://archive.org/details/birdsofamericafr06audu/page/n561/mode/1up',
}
// A plate from a book whose bird stood in a painted scene. The scene was left out when the plate was
// cut to the card, which is an edit of the plate, and the credit says so in a line of its own, under
// the artist, the work and the year. (It is not one of the plates that were edited after the cut,
// which say what was done in another line, after the line where the scan is from.)
const COOT = {
  id: 5,
  scientific: 'Fulica americana',
  names: { en: 'American Coot', de: 'Amerik. Blässhuhn' },
  credit: 'John James Audubon · The Birds of America · 1842',
  scanBy: 'Smithsonian Libraries',
  ground: 'Public domain: published in the United States before 1929',
  detail: '',
  facts: [] as Fact[],
  scan: 'https://archive.org/details/birdsofamericafr05audu/page/n192/mode/1up',
}
const SCENE_REMOVED = 'Edited for Wingsearch: painted scene removed.'
// Has a plate and a picture in Robbie's pack. The page of its scan names nobody who made the scan.
const ROBIN = {
  id: 11,
  scientific: 'Turdus migratorius',
  name: 'American Robin',
  names: { en: 'American Robin', de: 'Wanderdrossel' },
  credit: 'John Gould, Elizabeth Gould and Edward Lear · The Birds of Europe · 1837',
  ground: 'Public domain: the artist died more than 100 years ago',
  detail: ' (Edward Lear, 1888)',
}

// The pack's strings, as keys of the language files' `other` section.
const PLATES_NAME = 'Historical plates'
// The footer's line about the pictures a visitor is shown without having chosen them.
const PICTURES_LINE = 'The painted birds are plates from old bird books, not the game\'s art.'
const CREDITS_NAME = 'Plate credits'
const BEAK_NOTE = 'The plate may face the other way than the printed card. The beak icon shows the printed direction.'
// The line of a credit that says where the scan is from: who made it and the source, or the source alone.
const SCAN_VIA = '{institution}, via {source}'
const scanLine = (say: (text: string) => string, institution: string, source = 'Wikimedia Commons') =>
  `${say('Scan')}: ${say(SCAN_VIA).replace('{institution}', institution).replace('{source}', source)}`
const sourceLine = (say: (text: string) => string, source = 'Wikimedia Commons') => `${say('Source')}: ${source}`
// The list of all credits: its four paragraphs. The first is two strings: what the pictures are and
// what was done to some of them after the cut, and then the sentence about the plates whose painted
// scene was left out by the cut itself.
const LIST_ABOUT = [
  'The bird pictures are plates from old bird books and, where a credit says so, newer pictures by their makers, '
    + 'each in the public domain or under a free licence that its credit names. '
    + 'Each was cut to the card from the scan or the picture its credit links to. '
    + 'On some, this site cut the plate again, took away a frame or a painted background, or softened a cut edge; '
    + 'the credit of such a plate says so. Where a background was taken away, a program marked the bird\'s outline and plain code '
    + 'removed the rest. Nothing was drawn, filled, repainted, recoloured or mirrored. '
    + 'Where a credit says "painted scene removed", the bird stood in a painted scene and the scene around it was left out '
    + 'as the plate was cut to the card.',
  'The scans are files of Wikimedia Commons or pages of books at the Internet Archive. Where the page of a file names '
    + 'the library, museum or other holder that the scan comes from, the credit names it; for a book at the Internet '
    + 'Archive it is the library that the record of the book there names as its contributor. The repository of this '
    + 'site lists every file as it was fetched by a program that names itself to the server, with its address, '
    + 'the time of the request and its checksum.',
  'Where the page of a scan or of a picture states a licence that asks for credit, the credit names the licence, '
    + 'with a link to its text, whom the licence asks to be named, and the title where the page gives one. '
    + 'Such a picture is an adapted one: it was cut to the card, and its credit says what else this site did to it. '
    + 'Nothing in it was drawn, filled, repainted, recoloured or mirrored. '
    + 'Where the licence is a ShareAlike licence, this site offers its adapted picture under the licence that the credit names for it, '
    + 'and nothing else of the site changes licence with it.',
  'A plate is held back, and its bird keeps its silhouette, where a bird cannot be taken out of its painted '
    + 'scene whole.',
]
const NOT_OFFICIAL = 'Note that this asset pack is not an official art that comes with Wingspan.'
// The sentence of the note of Robbie's birds, as the translators' sheet has it: `{name}` is who helped.
const ROBBIES_NOTE = 'This fan art is drawn by Robbie with the help from {name} 👏'

const PLATE = /\/assets\/cards\/birds-plates\/(\d+)\.webp$/
// A plate's larger picture, which only a card's page asks for, and only on a screen with more device pixels than CSS pixels.
const LARGER = /\/assets\/cards\/birds-plates\/large\/(\d+)\.webp$/
const CREDITS = /\/assets\/data\/plates\.json$/
// The scans live on Wikimedia Commons and at the Internet Archive, and the site must never fetch
// from either: the pictures are its own files and the credit is a plain link.
const SOURCES = /(^|\.)(wikimedia\.org|wikipedia\.org|wikidata\.org|archive\.org)$/

/** What the page asks for, as it asks: plate pictures (with the status they came back with), the credits file, the sources. */
function watch(context: BrowserContext) {
  const seen = { plates: [] as string[], larger: [] as string[], loaded: [] as number[], credits: [] as string[], sources: [] as string[] }
  context.on('request', request => {
    const url = request.url()
    if (PLATE.test(url)) seen.plates.push(url)
    if (LARGER.test(url)) seen.larger.push(url)
    if (CREDITS.test(url)) seen.credits.push(url)
    if (SOURCES.test(new URL(url).hostname)) seen.sources.push(url)
  })
  context.on('response', response => {
    const plate = PLATE.exec(response.url())
    if (plate && response.status() === 200) seen.loaded.push(Number(plate[1]))
  })
  return seen
}

/** The "Bird display" select, at the foot of the filter panel. */
const packSelect = (page: Page) => page.locator('.assetPack-select mat-select')
/** The name of the chosen pack in the closed field. The field cuts a long name short on screen; its text is whole. */
const packField = (page: Page) => page.locator('.assetPack-select .mat-mdc-select-value-text')
/**
 * The note that opens when a pack is chosen that is neither the silhouettes nor the plates, which
 * are what a visitor who chose nothing sees: of the site's packs, Robbie's birds.
 */
const packNote = (page: Page) => page.getByRole('dialog').filter({ has: page.locator('app-asset-pack-dialog') })
/** The footer's button to the list of every plate's credit, after the line that says what the painted birds are. */
const footerCredits = (page: Page) => page.locator('footer').getByRole('button', { name: CREDITS_NAME })
/** The list of every plate's credit. */
const creditsList = (page: Page) => page.getByRole('dialog').filter({ has: page.locator('.plate-credits') })
/**
 * The plate on a card's page, the credit under it, and its lines: who made it, where the scan is
 * from, why it may be shown, and after that whatever the ground has beside it for this plate
 * (three lines for most plates).
 */
const pagePlate = (dialog: Locator) => dialog.locator('app-page-plate')
const credit = (dialog: Locator) => pagePlate(dialog).locator('figcaption')
const facts = (dialog: Locator) => credit(dialog).locator('.credit, .source, .ground')
/** The page of a card: what scrolls. */
const scroller = (page: Page) => page.locator('.card-page')
/**
 * The file the page's plate is drawn from, once it is drawn: the card's picture, or on a screen
 * with more device pixels the plate's larger picture
 * (plate-large.spec.ts holds which screen is given which, and that every plate here has one).
 */
const drawnFile = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0 ? img.currentSrc : ''
const pageFile = (id: number | string) => new RegExp(`/assets/cards/birds-plates/(large/)?${id}\\.webp$`)
/**
 * The address the page's plate is given as its `src`, which is the one picture it draws: the card's
 * picture, and on a screen with more device pixels the plate's larger picture where the plate has one.
 */
const LARGER_FILES = join(__dirname, '..', 'src', 'assets', 'cards', 'birds-plates', 'large')
async function pageSrc(page: Page, id: number | string) {
  const dense = await page.evaluate(screen => matchMedia(screen).matches, DENSE_SCREEN)
  return new RegExp(`assets/cards/birds-plates/${dense && existsSync(join(LARGER_FILES, `${id}.webp`)) ? 'large/' : ''}${id}\\.webp$`)
}
/** Tiles of the grid that are painted with a plate. */
const platesInGrid = (page: Page) => page.locator('.card-grid .content-wrapper[style*="birds-plates/"]')
/** The picture a tile or the dialog's card paints, as the address in its style. */
const art = (card: Locator) => card.locator('.content-wrapper').first()

/** Opens the list of packs the way a visitor does: the filter panel, the select at its foot. */
async function openPackList(page: Page) {
  await openFilters(page)
  await packSelect(page).click()
  await expect(page.getByRole('option').first()).toBeVisible()
}

/**
 * Chooses a pack by the name the list prints. The silhouettes and the plates open nothing; a pack
 * that is neither opens its note.
 */
async function choosePack(page: Page, name: string) {
  await openPackList(page)
  await page.getByRole('option', { name, exact: true }).click()
  await expect(page.getByRole('option')).toHaveCount(0)
}

/** A visitor who has answered the cookie question and whose stored choice of a display is `pack`. */
async function chose(context: BrowserContext, baseURL: string, pack: string) {
  const { hostname } = new URL(baseURL)
  await context.addCookies(Object.entries({ consent: 'denied', assetPack: pack })
    .map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

/** The display the browser has stored, or nothing. */
const storedDisplay = async (context: BrowserContext) => (await context.cookies()).find(cookie => cookie.name === 'assetPack')?.value

/**
 * The next visit to the whole list: the same page, loaded again without a search text. A reloaded
 * page comes back scrolled to where it was, and the select sits at the lower edge of the open
 * panel, so the page is a little way down when a pack has just been chosen. Coming back there, the
 * list can load its second page of cards at once: 36 cards where a visit shows 18. So the page goes
 * back to its top first.
 */
async function visitAgain(page: Page) {
  await searchBox(page).fill('')
  await expect(page).toHaveURL(url => !url.searchParams.has('find'))
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.reload()
  await expect(tiles(page)).toHaveCount(firstPage(page))
}

/** The language file's words for the pack's strings. A string nobody has translated shows in English. */
async function wordsOf(request: APIRequestContext, language: string) {
  const other = language === 'en' ? {} : (await (await request.get(`assets/data/i18n/${language}.json`)).json()).other
  return (string: string): string => other[string]?.Translated || string
}

/** Shows the site in `language`, which is kept in a cookie. */
async function setLanguage(context: BrowserContext, baseURL: string, language: string) {
  if (language === 'en') return
  const { hostname } = new URL(baseURL)
  await context.addCookies(['consent=denied', `language=${language}`].map(cookie => {
    const [name, value] = cookie.split('=')
    return { name, value, domain: hostname, path: '/wingsearch' }
  }))
}

async function find(page: Page, scientific: string) {
  await searchBox(page).fill(scientific)
  // The one tile, and that bird's: a list of one tile can be the list of the search before, which is in
  // the page until this search is drawn.
  await expect(tiles(page).locator('.scientific')).toHaveText([scientific])
  await expect(tiles(page)).toHaveCount(1)
  return tiles(page).first()
}

/** The picture each of the first `count` tiles is painted with once it is near the screen: its folder and its card's id. */
async function paintedWith(page: Page, count: number) {
  const pictures: { folder: string, id: string, printedBeak: boolean }[] = []
  for (let at = 0; at < count; at++) {
    const tile = tiles(page).nth(at)
    await tile.scrollIntoViewIfNeeded()
    await expect(art(tile)).toHaveAttribute('style', /assets\/cards\/birds[^/]*\/\d+\.webp/)
    const [, folder, id] = /assets\/cards\/(birds[^/]*)\/(\d+)\.webp/.exec(await art(tile).getAttribute('style'))
    pictures.push({ folder, id, printedBeak: await tile.locator('.beak').count() > 0 })
  }
  return pictures
}

test('with nothing chosen, a bird that has a plate is painted with it and every other card keeps its silhouette; '
  + 'nothing opens, nothing is stored, and the "Bird display" field says "Historical plates"', async ({ page, context, request }) => {
  const seen = watch(context)
  const withPlate = new Set(Object.keys((await (await request.get('assets/data/plates.json')).json()).plates))
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // The first 18 cards, each looked at where it stands: the plate where the bird has one and the
  // silhouette where it has none, and on neither the printed beak direction, which a card of the
  // list draws only while a beak filter is on (e2e/beak-mark.spec.ts).
  const pictures = await paintedWith(page, 18)
  expect(pictures.map(({ folder }) => folder)).toEqual(pictures.map(({ id }) => withPlate.has(id) ? 'birds-plates' : 'birds'))
  expect(pictures.map(({ printedBeak }) => printedBeak), 'the printed beak direction, on no card while no beak filter is on')
    .toEqual(pictures.map(() => false))
  expect(pictures.filter(({ id }) => withPlate.has(id)).length, 'cards of the first 18 that show a plate').toBeGreaterThan(3)
  expect(pictures.filter(({ id }) => !withPlate.has(id)).length, 'cards of the first 18 that keep their silhouette').toBeGreaterThan(0)
  // Of the pack the list asks for pictures of birds that have one, each once, and for nothing else:
  // not for the credits, and not for a larger picture, which is a page's.
  await page.waitForLoadState('networkidle')
  const asked = seen.plates.map(url => PLATE.exec(url)[1])
  expect(asked.filter(id => !withPlate.has(id)), 'plates asked for of birds that have none').toEqual([])
  expect(asked.length, 'a plate was asked for twice').toBe(new Set(asked).size)
  expect(seen.larger, 'larger plate pictures requested by the list').toEqual([])
  expect(seen.credits, 'credits file requested by the list').toEqual([])

  // The panel's field names what is shown, and its list has it chosen. Nothing has opened by itself.
  await page.evaluate(() => window.scrollTo(0, 0))
  await openFilters(page)
  await expect(packField(page)).toHaveText(PLATES_NAME)
  await packSelect(page).click()
  await expect(page.getByRole('option', { selected: true })).toHaveText(PLATES_NAME)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('option')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // The cards again: in a narrow window the list is not drawn while the filters stand in its place.
  await showList(page)

  // The page of a bird that has a plate: its card is painted with the plate, with the printed beak
  // under its eggs, and the plate stands whole in its own place with its credit under it.
  const grackle = await find(page, GRACKLE.scientific)
  await expect(art(grackle)).toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${GRACKLE.id}\\.webp`))
  await expect(grackle.locator('.beak')).toHaveCount(0)
  await grackle.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('app-bird-card .title')).toHaveText(GRACKLE.names.en)
  await expect(art(dialog)).toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${GRACKLE.id}\\.webp`))
  await expect(dialog.locator('app-bird-card .beak')).toHaveCount(1)
  await expect(dialog.locator('app-bird-card .beak img')).toHaveAttribute('alt', 'beak_pointing_left')
  await pagePlate(dialog).locator('.frame').scrollIntoViewIfNeeded()
  const whole = pagePlate(dialog).getByRole('img')
  await expect(whole).toHaveAttribute('src', await pageSrc(page, GRACKLE.id))
  await expect.poll(() => whole.evaluate(drawnFile)).toMatch(pageFile(GRACKLE.id))
  await expect(facts(dialog)).toHaveText(
    [GRACKLE.credit, scanLine(text => text, GRACKLE.scanBy), GRACKLE.ground + GRACKLE.detail])
  await expect(credit(dialog).locator('.note')).toHaveText(BEAK_NOTE)
  // And a bird the site has no plate for: its silhouette in the list and on its page, which has no
  // plate down to its end, where a plate would stand on a phone.
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  const booby = await find(page, BOOBY.scientific)
  await expect(art(booby)).toHaveAttribute('style', new RegExp(`assets/cards/birds/${BOOBY.id}\\.webp`))
  await expect(booby.locator('.beak')).toHaveCount(0)
  await booby.click()
  await expect(dialog.locator('app-bird-card .title')).toHaveText(BOOBY.names.en)
  await expect(art(dialog)).toHaveAttribute('style', new RegExp(`assets/cards/birds/${BOOBY.id}\\.webp`))
  await expect(dialog.locator('app-species-links').getByRole('navigation')).toBeVisible()   // the species links, so the page is drawn
  await scroller(page).evaluate(el => el.scrollTo(0, el.scrollHeight))
  await expect(pagePlate(dialog)).toHaveCount(0)
  await expect(page.locator('.card-page.with-plate')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  await page.waitForLoadState('networkidle')
  expect(seen.plates.map(url => PLATE.exec(url)[1]), 'a plate was requested for a bird that has none').not.toContain(String(BOOBY.id))
  expect(seen.credits.length, 'the credits file is fetched once, by the page of the bird that has a plate').toBe(1)
  expect(seen.sources).toEqual([])
  // Nothing was kept.
  expect(await context.cookies()).toEqual([])
})

// The silhouettes are a choice like any other, and for a visitor who made it the pack is what it was
// while the silhouettes were what everyone started with.
test('with the silhouettes chosen, the list asks for nothing of the pack; a bird\'s page asks for its own plate', async ({
  page, context, baseURL,
}) => {
  await chose(context, baseURL, 'silhouette')
  const seen = watch(context)
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await openFilters(page)
  await expect(packField(page)).toHaveText('Silhouettes')
  // The plates had a switch and a question mark of their own here.
  await expect(page.locator('.plates-toggle, .plates-credits')).toHaveCount(0)
  await expect(filtersFrame(page)).not.toContainText(/historical plates|(picture|plate) credits/i)
  // The cards again: a list that is not drawn, as it is not under the open filters of a narrow window, takes no cards.
  await showList(page)

  // More than the first screen: three more pages of the grid. No card of them is painted with a
  // plate, and nothing of the pack is asked for.
  // Three pages of cards more, each made up to whole rows as the first is.
  for (const count of [2, 3, 4].map(pages => pages * firstPage(page))) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(tiles(page)).toHaveCount(count)
  }
  await expect(platesInGrid(page)).toHaveCount(0)
  await page.waitForLoadState('networkidle')
  expect(seen.plates, 'plate pictures requested by the list with the silhouettes chosen').toEqual([])
  expect(seen.larger, 'larger plate pictures requested by the list with the silhouettes chosen').toEqual([])
  expect(seen.credits, 'credits file requested by the list with the silhouettes chosen').toEqual([])

  // The page of a bird that has a plate: its card is the silhouette, with the one beak mark the
  // card of a page has, and the plate stands in its own place with its credit under it.
  const grackle = await find(page, GRACKLE.scientific)
  await expect(art(grackle)).toHaveAttribute('style', new RegExp(`assets/cards/birds/${GRACKLE.id}\\.webp`))
  await expect(grackle.locator('.beak')).toHaveCount(0)
  await grackle.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('app-bird-card .title')).toHaveText(GRACKLE.names.en)
  await expect(art(dialog)).toHaveAttribute('style', new RegExp(`assets/cards/birds/${GRACKLE.id}\\.webp`))
  await expect(dialog.locator('app-bird-card .beak')).toHaveCount(1)
  await pagePlate(dialog).locator('.frame').scrollIntoViewIfNeeded()
  const whole = pagePlate(dialog).getByRole('img')
  await expect(whole).toHaveAttribute('src', await pageSrc(page, GRACKLE.id))
  await expect.poll(() => whole.evaluate(drawnFile)).toMatch(pageFile(GRACKLE.id))
  await expect(facts(dialog)).toHaveText(
    [GRACKLE.credit, scanLine(text => text, GRACKLE.scanBy), GRACKLE.ground + GRACKLE.detail])
  await expect(credit(dialog).locator('.note')).toHaveText(BEAK_NOTE)
  // And the page of a bird the site has no plate for, down to its end, which is where a plate
  // would stand on a phone.
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  const booby = await find(page, BOOBY.scientific)
  await booby.click()
  await expect(dialog.locator('app-bird-card .title')).toHaveText(BOOBY.names.en)
  await expect(dialog.locator('app-species-links').getByRole('navigation')).toBeVisible()   // the species links, so the page is drawn
  await scroller(page).evaluate(el => el.scrollTo(0, el.scrollHeight))
  await expect(pagePlate(dialog)).toHaveCount(0)
  await expect(page.locator('.card-page.with-plate')).toHaveCount(0)

  // Of the pack, the one page asked for the credits and for its own picture, once each.
  await page.waitForLoadState('networkidle')
  expect([...seen.plates, ...seen.larger].map(url => pageFile(GRACKLE.id).test(url)), 'pictures of the pack that were asked for')
    .toEqual([true])
  expect(seen.credits.length, 'the credits file is fetched once').toBe(1)
  expect(seen.sources).toEqual([])
})

test('the "Bird display" list offers the silhouettes first and the historical plates last, which is what is chosen', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await openPackList(page)

  await expect(page.getByRole('option')).toHaveText(['Silhouettes', 'Robbie\'s birds', PLATES_NAME])
  await expect(page.getByRole('option', { selected: true })).toHaveText(PLATES_NAME)
})

test('with another pack chosen, the list asks for nothing of the pack, '
  + 'and a bird\'s page shows the plate beside a card in the chosen pack\'s picture', async ({ page, context }) => {
  // The visit begins on a list without the Robin, whose plate the bird's page is held to asking for
  // once, further down. With nothing chosen the list's cards are painted with their plates, and a
  // browser that has a picture in the page already can draw it in another place without asking for
  // it a second time: on the whole list the Robin is among the first cards.
  await page.goto('./?find=hawk')
  await expect(tiles(page).first().locator('.title')).toContainText(/hawk/i)
  await expect(tiles(page).locator('.scientific').filter({ hasText: ROBIN.scientific })).toHaveCount(0)
  await expect(platesInGrid(page).first()).toBeVisible()
  await choosePack(page, 'Robbie\'s birds')
  // That pack's note is headed by the pack's name, and has nothing about plates in it.
  await expect(packNote(page).getByRole('heading', { level: 2 })).toHaveText('Robbie\'s birds')
  await expect(packNote(page)).toContainText('This fan art is drawn by Robbie')
  await expect(packNote(page)).toContainText(NOT_OFFICIAL)
  await expect(packNote(page).getByRole('button', { name: CREDITS_NAME })).toHaveCount(0)
  await packNote(page).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await showList(page)
  // What the page asks for from here on: the plates of the first cards were asked for before the choice.
  await page.waitForLoadState('networkidle')
  const seen = watch(context)

  // Two pages of every bird, so the count is over more than one card: no card is painted with a
  // plate and nothing of the pack is asked for.
  await searchBox(page).fill('')
  await expect(tiles(page).nth(17)).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect(tiles(page).nth(35)).toBeVisible()
  await expect(platesInGrid(page)).toHaveCount(0)
  await page.waitForLoadState('networkidle')
  expect(seen.plates, 'plate pictures requested by the list with another pack chosen').toEqual([])
  expect(seen.larger, 'larger plate pictures requested by the list with another pack chosen').toEqual([])
  expect(seen.credits, 'credits file requested by the list with another pack chosen').toEqual([])

  // A bird that has a plate and a picture in the chosen pack: the pack's picture in the list and on
  // the card of its page, and the plate in its own place on that page, with its credit.
  const robin = await find(page, ROBIN.scientific)
  await expect(art(robin)).toHaveAttribute('style', new RegExp(`assets/cards/birds-robbie/${ROBIN.id}\\.webp`))
  await expect(robin.locator('.beak')).toHaveCount(0)
  await robin.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('app-bird-card .title')).toHaveText(ROBIN.name)
  await expect(art(dialog)).toHaveAttribute('style', new RegExp(`assets/cards/birds-robbie/${ROBIN.id}\\.webp`))
  await expect(dialog.locator('app-bird-card .beak')).toHaveCount(1)
  await pagePlate(dialog).locator('.frame').scrollIntoViewIfNeeded()
  const whole = pagePlate(dialog).getByRole('img')
  await expect(whole).toHaveAttribute('src', await pageSrc(page, ROBIN.id))
  await expect.poll(() => whole.evaluate(drawnFile)).toMatch(pageFile(ROBIN.id))
  await expect(facts(dialog)).toHaveText([ROBIN.credit, sourceLine(text => text), ROBIN.ground + ROBIN.detail])
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  await page.waitForLoadState('networkidle')
  expect([...seen.plates, ...seen.larger].map(url => pageFile(ROBIN.id).test(url)), 'pictures of the pack that were asked for')
    .toEqual([true])
  expect(seen.credits.length, 'the credits file is fetched once').toBe(1)
  expect(seen.sources).toEqual([])
})

for (const language of ['en', 'de'] as const) {
  test(`with nothing chosen: the plate on a bird that has one and, on its page, the plate with its credit; none for the rest (${language})`,
    async ({ page, context, baseURL, request }) => {
      const seen = watch(context)
      // The pack's words are in the workbooks for translators. Until one fills a string in it
      // shows in English, so the expected words are read from the language file the build ships.
      const words = await wordsOf(request, language)
      await setLanguage(context, baseURL, language)
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      // The field of the panel names what is shown, in the site's language.
      await openFilters(page)
      await expect(packField(page)).toHaveText(words(PLATES_NAME))
      await showList(page)

      // In the grid: the plate, loaded from the site itself, and no beak mark while no beak filter is on.
      const grackle = await find(page, GRACKLE.scientific)
      await expect(grackle.locator('.title')).toHaveText(GRACKLE.names[language])
      await expect(art(grackle)).toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${GRACKLE.id}\\.webp`))
      await expect.poll(() => seen.loaded).toContain(GRACKLE.id)
      await expect(grackle.locator('.beak')).toHaveCount(0)

      // On the bird's page: the card with the plate, and the plate whole in a place of its own, with
      // its credit under it: who made the plate, who the scan comes from and where it is, why it may
      // be shown, and that the printed card may face the other way. One line names the library and
      // the source, and the source's name is the link.
      await grackle.click()
      const dialog = page.getByRole('dialog')
      await expect(dialog.locator('app-bird-card .title')).toHaveText(GRACKLE.names[language])
      await expect(art(dialog)).toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${GRACKLE.id}\\.webp`))
      // The symbol's name is a text of the language, like every name of a symbol.
      await expect(dialog.locator('app-bird-card .beak img')).toHaveAttribute('alt', words('beak_pointing_left'))
      await pagePlate(dialog).locator('.frame').scrollIntoViewIfNeeded()
      const whole = pagePlate(dialog).getByRole('img')
      await expect(whole).toHaveAttribute('src', await pageSrc(page, GRACKLE.id))
      await expect(whole).toHaveAccessibleName(`${GRACKLE.names[language]}: ${GRACKLE.credit}`)
      await expect.poll(() => whole.evaluate(drawnFile)).toMatch(pageFile(GRACKLE.id))
      await expect(facts(dialog)).toHaveText(
        [GRACKLE.credit, scanLine(words, GRACKLE.scanBy), words(GRACKLE.ground) + GRACKLE.detail])
      await expect(credit(dialog)).not.toContainText(`${words('Source')}:`)
      await expect(credit(dialog).locator('.note')).toHaveText(words(BEAK_NOTE))
      const scan = credit(dialog).getByRole('link')
      await expect(scan).toHaveText('Wikimedia Commons')
      await expect(scan).toHaveAttribute('href', GRACKLE.scan)
      await expect(scan).toHaveAttribute('target', '_blank')
      await expect(scan).toHaveAttribute('rel', /\bnoopener\b/)
      // The credit leads to the full list, which opens on top of the page; closed, the page is as it was.
      await credit(dialog).getByRole('button', { name: words(CREDITS_NAME) }).click()
      await expect(creditsList(page).getByRole('heading', { name: words(CREDITS_NAME) })).toBeVisible()
      await creditsList(page).getByRole('button', { name: words('Close') }).click()
      await expect(creditsList(page)).toHaveCount(0)
      await expect(dialog.locator('app-bird-card .title')).toHaveText(GRACKLE.names[language])
      await expect(credit(dialog)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)

      // A plate whose page names nobody the scan comes from: the line is the source's alone.
      const robin = await find(page, ROBIN.scientific)
      await robin.click()
      await expect(dialog.locator('app-bird-card .title')).toHaveText(ROBIN.names[language])
      await expect(facts(dialog)).toHaveText([ROBIN.credit, sourceLine(words), words(ROBIN.ground) + ROBIN.detail])
      await expect(credit(dialog).getByRole('link')).toHaveText('Wikimedia Commons')
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)

      // A bird whose plate is held back: as a bird without one. Nothing of the plate is asked for.
      const heldBack = await find(page, HELD_BACK.scientific)
      await expect(heldBack.locator('.title')).toHaveText(HELD_BACK.names[language])
      await expect(art(heldBack)).toHaveAttribute('style', new RegExp(`assets/cards/birds/${HELD_BACK.id}\\.webp`))
      await expect(heldBack.locator('.beak')).toHaveCount(0)
      await heldBack.click()
      await expect(dialog.locator('app-bird-card .title')).toHaveText(HELD_BACK.names[language])
      await expect(dialog.locator('app-species-links').getByRole('navigation')).toBeVisible()   // the species links, so the page is drawn
      await scroller(page).evaluate(el => el.scrollTo(0, el.scrollHeight))
      await expect(pagePlate(dialog)).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)

      // A bird without a plate: the silhouette, no beak marker, no plate on its page.
      const booby = await find(page, BOOBY.scientific)
      await expect(booby.locator('.title')).toHaveText(BOOBY.names[language])
      await expect(art(booby)).toHaveAttribute('style', new RegExp(`assets/cards/birds/${BOOBY.id}\\.webp`))
      await expect(booby.locator('.beak')).toHaveCount(0)
      await booby.click()
      await expect(dialog.locator('app-bird-card .title')).toHaveText(BOOBY.names[language])
      await expect(dialog.locator('app-species-links').getByRole('navigation')).toBeVisible()   // the species links, so the page is drawn
      await scroller(page).evaluate(el => el.scrollTo(0, el.scrollHeight))
      await expect(pagePlate(dialog)).toHaveCount(0)

      await page.waitForLoadState('networkidle')
      expect(seen.plates.map(url => PLATE.exec(url)[1]), 'a plate was requested for a bird that has none')
        .not.toContain(String(BOOBY.id))
      expect(seen.plates.map(url => PLATE.exec(url)[1]), 'a plate was requested for a bird whose plate is held back')
        .not.toContain(String(HELD_BACK.id))
      expect(seen.credits.length, 'the credits file is fetched once').toBe(1)
      expect(seen.sources, 'requests the page made to the sources of the scans').toEqual([])
    })
}

// The select is part of the panel from the start, so it is drawn before the language file is
// there, and it stays on screen while the language is changed: its names have to follow both.
test('after a reload, the field and the list name the plates in the site\'s language',
  async ({ page, context, baseURL, request }) => {
    const words = await wordsOf(request, 'de')
    expect(words(PLATES_NAME), 'the German name of the plates').not.toBe(PLATES_NAME)
    // The two other packs go by the names the build's German file has for them, which are the English ones where it has none.
    const names = [words('Silhouettes'), words('Robbie\'s birds'), words(PLATES_NAME)]
    await setLanguage(context, baseURL, 'de')
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await openFilters(page)
    await expect(packField(page)).toHaveText(words(PLATES_NAME))

    await page.reload()
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await openFilters(page)
    await expect(languageName(page)).toHaveText('Deutsch')
    await expect(packField(page)).toHaveText(words(PLATES_NAME))
    await packSelect(page).click()
    await expect(page.getByRole('option')).toHaveText(names)
    await expect(page.getByRole('option', { selected: true })).toHaveText(words(PLATES_NAME))
  })

test('the field and the list follow a change of language made in the same panel', async ({ page, request }) => {
  const words = await wordsOf(request, 'de')
  const german = words(PLATES_NAME)
  expect(german, 'the German name of the plates').not.toBe(PLATES_NAME)
  const chooseLanguage = async (name: string) => {
    await pickLanguage(page, name)
    await expect(languageName(page)).toHaveText(name)
  }
  const namesInList = async () => {
    await packSelect(page).click()
    const names = await page.getByRole('option').allTextContents()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('option')).toHaveCount(0)
    return names.map(name => name.trim())
  }
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await openFilters(page)
  await expect(packField(page)).toHaveText(PLATES_NAME)

  await chooseLanguage('Deutsch')
  await expect(packField(page)).toHaveText(german)
  expect(await namesInList()).toEqual([words('Silhouettes'), words('Robbie\'s birds'), german])

  await chooseLanguage('English')
  await expect(packField(page)).toHaveText(PLATES_NAME)
  expect(await namesInList()).toEqual(['Silhouettes', 'Robbie\'s birds', PLATES_NAME])
})

// The closed field used to be 94px wide and cut every name but "Silhouettes" short ("Historical pla…").
// It is 144px now, which holds the longest name on one line. Where the row cannot give it that (a
// 320px screen, beside the Fan Art toggle) the name goes on two lines. Either way the field's
// box in the row is the one a short name has, so nothing beside or below it moves.
// While the Fan Art Pack filter is hidden (src/app/store/fan-art-filter.ts) its toggle is not in
// the row: the field then has its 144px on every screen and its line to itself. (It shared the line
// with Reset while the filters were a panel; Reset is in the foot of the filters' frame.)
const NAMES_SHOWN_WHOLE = WORDED
// A language whose name for the plates is longer than the closed field holds, by the width of the
// window: the field then ends the name with an ellipsis, and the open list has it whole. Such a
// language is named here and held to it, so that a shorter name takes it out of the list.
const NAME_CUT: { [code: string]: number[] } = {
  // "Исторически илюстрации"
  bg: [1280, 390, 320],
}

test('every language that has a name for the plates has one that is not the English name, and the names people wrote are each their own',
  async ({ request }) => {
    const names: [string, string][] = []
    for (const language of NAMES_SHOWN_WHOLE) names.push([language, (await wordsOf(request, language))(PLATES_NAME)])
    // A name that people wrote is its language's own. A machine's can be another language's
    // letter for letter (two kinds of one language), so it is held to not being the English one.
    const byPeople = names.filter(([language]) => language === 'en' || !packName(language)?.m)
    expect(new Set(byPeople.map(([, name]) => name)).size, 'every language has a name of its own for the plates').toBe(byPeople.length)
    for (const [language, name] of names) if (language !== 'en') expect(name, `${language}: its name for the plates`).not.toBe(PLATES_NAME)
  })

// A test a language and a width: with every language in one test, a width took a minute.
for (const [width, height] of [[1280, 800], [390, 844], [320, 568]]) {
  for (const language of NAMES_SHOWN_WHOLE) {
    test(`the closed field shows the pack's name whole in ${language}, at ${width}px`,
      async ({ page, context, baseURL, request, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'a phone\'s widths in the phone project, the desktop\'s in the desktop project')
      await page.setViewportSize({ width, height })
      const { hostname } = new URL(baseURL)
      const cookie = (name: string, value: string) => ({ name, value, domain: hostname, path: '/wingsearch' })

      /** The filter panel with this pack chosen, in this language. */
      const show = async (pack: string, language: string) => {
        await context.clearCookies()
        await context.addCookies([cookie('consent', 'denied'), cookie('assetPack', pack)])
        // The language is named in the address. The text finds no card, so the page is the panel and little else.
        await page.goto(`./?find=images${language === 'en' ? '' : `&lang=${language}`}`)
        await openFilters(page)
        await expect(packSelect(page)).toBeVisible()
        if (language !== 'en') await expect(languageName(page)).not.toHaveText('English')
        await page.evaluate(() => document.fonts.ready)
      }
      /** The field as it is drawn now. */
      const field = () => page.evaluate(() => {
        const round = (n: number) => Math.round(n * 10) / 10
        const form = document.querySelector('app-search aside.filters .filters-form').getBoundingClientRect()
        const inForm = (el: Element) => {
          const r = el.getBoundingClientRect()
          return [r.left - form.left, r.top - form.top, r.width, r.height].map(round)
        }
        const wrapper = document.querySelector('.assetPack-wrapper')
        const value = wrapper.querySelector('.mat-mdc-select-value')
        const arrow = wrapper.querySelector('.mat-mdc-select-arrow-wrapper').getBoundingClientRect()
        // The name itself, by a range around its text: where it is when nothing cuts it.
        const range = document.createRange()
        range.selectNodeContents(wrapper.querySelector('mat-select-trigger'))
        const lines = [...range.getClientRects()].filter(r => r.width > 0)
        const room = value.getBoundingClientRect()
        const own = wrapper.getBoundingClientRect()
        const count = new Set(lines.map(r => Math.round(r.top))).size
        // Cut at the side (the field ends a name that is too long with an ellipsis), or a line
        // more than the field has room for. By lines and their middles, not by the height of the
        // letters: a font's letters are taller than the line they are set on.
        const middle = (r: DOMRect) => (r.top + r.bottom) / 2
        return {
          name: range.toString().trim(),
          lines: count,
          cut: lines.some(r => r.left < room.left - 0.5 || r.right > room.right + 0.5 || middle(r) < room.top || middle(r) > room.bottom)
            || value.scrollWidth > value.clientWidth || count * parseFloat(getComputedStyle(value).lineHeight) > room.height + 0.5,
          underArrow: lines.some(r => r.right > arrow.left + 0.5),
          outsideField: lines.some(r => r.bottom > own.bottom + 0.5 || r.right > own.right + 0.5),
          pageWider: document.documentElement.scrollWidth - innerWidth,
          // What must not move: the field's own box and the Fan Art toggle before it (while the
          // site has that filter), by their places in the form, which scrolls by itself beside the
          // list, and how large the form is, which is what everything after the field stands by.
          // (Reset stood after the field while the filters were a panel. It is in the foot of the
          // filters' frame now, which stays where it is whatever the form holds.)
          boxes: {
            field: inForm(wrapper),
            fanArt: document.querySelector('.fan-art-toggle') ? inForm(document.querySelector('.fan-art-toggle')) : null,
            form: [round(form.width), round(form.height)],
          },
        }
      })

      // How tall the field's box is where a name takes one line: on a 390px screen. A second line
      // on a narrower screen must not make it taller, or everything under it moves down.
      await page.setViewportSize({ width: Math.max(width, 390), height })
      await show('plates', 'de')
      const oneLine = await field()
      expect(oneLine.lines, 'the name is not on one line where the field has its whole width').toBe(1)
      await page.setViewportSize({ width, height })

      // In English the other pack with a long name is looked at too.
      const chosen = [
        ...(language === 'en' ? [['robbie', 'en', 'Robbie\'s birds']] : []),
        ['plates', language, (await wordsOf(request, language))(PLATES_NAME)],
      ]
      for (const [pack, , name] of chosen) {
        await show(pack, language)
        const long = await field()
        if (pack === 'plates' && NAME_CUT[language]?.includes(width)) {
          expect(long, `"${name}" (${language}) at ${width}px, which NAME_CUT names: it is no longer cut`)
            .toMatchObject({ name, cut: true, pageWider: 0 })
        } else {
          expect(long, `"${name}" (${language}) at ${width}px`)
            .toMatchObject({ name, cut: false, underArrow: false, outsideField: false, pageWider: 0 })
        }
        expect(long.lines, `"${name}" (${language}) at ${width}px, in lines`).toBeLessThanOrEqual(width < 360 ? 2 : 1)
        expect(Math.abs(long.boxes.field[3] - oneLine.boxes.field[3]),
          `the field with "${name}" (${language}) at ${width}px is not as tall as with one line`).toBeLessThanOrEqual(0.5)
        // On a phone the field shares a line with the Fan Art toggle: beside it, not under it. The
        // line does not break for the wider field. (On a wide screen the toggle is a row further up.)
        // Without the toggle the field has its line to itself: Reset, which it shared the line with
        // while the filters were a panel, is in the foot of the filters' frame.
        expect(!!long.boxes.fanArt, 'the Fan Art toggle is in the panel').toBe(FAN_ART_FILTER)
        if (width < 600 && FAN_ART_FILTER) {
          const beside = long.boxes.fanArt
          expect(Math.abs(beside[1] + beside[3] / 2 - (long.boxes.field[1] + long.boxes.field[3] / 2)),
            'the Fan Art toggle and the field are not on one line').toBeLessThan(long.boxes.field[3] / 2)
        }

        // The same panel with the short name of the silhouettes, as the language has it: nothing is anywhere else.
        const silhouettes = (await wordsOf(request, language))('Silhouettes')
        await packSelect(page).click()
        await page.getByRole('option', { name: silhouettes, exact: true }).click()
        await expect(page.getByRole('option')).toHaveCount(0)
        await expect(packField(page)).toHaveText(silhouettes)
        const short = await field()
        expect(short).toMatchObject({ name: silhouettes, lines: 1, cut: false, underArrow: false, pageWider: 0 })
        expect(long.boxes, `"${name}" (${language}) at ${width}px moves something that "${silhouettes}" does not`).toEqual(short.boxes)
      }
    })
  }
}

// A card's own address shows its page from the first moment, and the credits file is smaller
// than a language file, so it can be there first. The language file is held back here until the
// credit is on screen, and the credit's words have to follow it.
for (const bird of [
  {
    ...GRACKLE, kind: 'a plate whose page names a library', line: (say: Say) => scanLine(say, GRACKLE.scanBy), word: SCAN_VIA,
    source: 'Wikimedia Commons', facts: [] as Fact[],
  },
  {
    ...ROBIN, kind: 'a plate whose page names nobody', line: (say: Say) => sourceLine(say), word: 'Source',
    source: 'Wikimedia Commons', facts: [] as Fact[],
  },
  {
    ...WOODPECKER, kind: 'a plate from a book whose record holds a copyright notice',
    line: (say: Say) => scanLine(say, WOODPECKER.scanBy, ARCHIVE), word: RIGHTS_NOTICE,
  },
]) {
  test(`on a card's own address the credit follows a language file that arrives after it (${bird.kind})`,
    async ({ page, context, baseURL, request }) => {
      const words = await wordsOf(request, 'de')
      for (const text of [CREDITS_NAME, BEAK_NOTE, bird.word, bird.ground])
        expect(words(text), `the German for "${text}"`).not.toBe(text)
      await setLanguage(context, baseURL, 'de')
      await context.addCookies([{ name: 'assetPack', value: 'plates', domain: new URL(baseURL).hostname, path: '/wingsearch' }])
      let letThrough: () => void
      const held = new Promise<void>(resolve => { letThrough = resolve })
      await page.route(/\/assets\/data\/i18n\/de\.json$/, async route => {
        await held
        await route.fallback()
      })

      await page.goto(`card/${bird.id}`)
      const dialog = page.getByRole('dialog')
      const lines = (say: Say) => [bird.credit, bird.line(say), say(bird.ground) + bird.detail, ...bird.facts.map(fact => fact(say))]
      await expect(facts(dialog)).toHaveText(lines(text => text))
      await expect(credit(dialog).locator('.note')).toHaveText(BEAK_NOTE)
      await expect(credit(dialog).getByRole('button')).toHaveText(CREDITS_NAME)
      await expect(dialog.locator('app-bird-card .title')).toHaveText(bird.names.en)

      // The credit is on the page while the language file arrives.
      letThrough()
      await expect(dialog.locator('app-bird-card .title')).toHaveText(bird.names.de)
      await expect(facts(dialog)).toHaveText(lines(words))
      await expect(credit(dialog).locator('.note')).toHaveText(words(BEAK_NOTE))
      await expect(credit(dialog).getByRole('link')).toHaveText(bird.source)
      await expect(credit(dialog).getByRole('button')).toHaveText(words(CREDITS_NAME))
    })
}

/** A visitor who has answered the cookie question, chosen the plates and reads the site in `language`. */
async function withPlates(context: BrowserContext, baseURL: string, language = 'en') {
  const { hostname } = new URL(baseURL)
  const cookies = { consent: 'denied', assetPack: 'plates', ...(language === 'en' ? {} : { language }) }
  await context.addCookies(Object.entries(cookies).map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

/** Opens a card by its own address and waits for the credit under its page's plate. */
async function openCard(page: Page, id: number) {
  await page.goto(`card/${id}`)
  const dialog = page.getByRole('dialog')
  await expect(credit(dialog)).toBeVisible()
  await expect(dialog.locator('.rail.links-pending')).toHaveCount(0)
  return dialog
}

test('a field the record does not hold is left out, and a hummingbird\'s credit has no note about a beak', async ({
  page, context, baseURL,
}) => {
  await withPlates(context, baseURL)
  const bird = await openCard(page, OYSTERCATCHER.id)
  // Artist and year, with one separator between them and no empty place for the book.
  await expect(facts(bird).first()).toHaveText(OYSTERCATCHER.credit)
  await expect(credit(bird).locator('.note')).toHaveText(BEAK_NOTE)

  const hummingbird = await openCard(page, WOODSTAR.id)
  await expect(hummingbird.locator('app-hummingbird-card .title')).toHaveText(WOODSTAR.name)
  await expect(facts(hummingbird)).toHaveCount(3)
  await expect(credit(hummingbird).locator('.note')).toHaveCount(0)
  await expect(credit(hummingbird).getByRole('button', { name: CREDITS_NAME })).toBeVisible()
})

test('a library that asks to be named with its shelf mark is named so, before the source', async ({ page, context, baseURL }) => {
  await withPlates(context, baseURL)
  const dialog = await openCard(page, TOUCAN.id)
  await expect(facts(dialog).nth(1)).toHaveText(TOUCAN.scan)
  await expect(credit(dialog).getByRole('link')).toHaveText('Wikimedia Commons')
})

// The record of a plate is the site's own, so a plate need not be one the pack has. The made-up
// plate of e2e/made-up-plate.mjs is from a book at the Internet Archive: test/plates.test.mjs puts
// its record through the import, and this test serves what the import wrote, and a picture made
// here, in the place of a real plate's.
test('a made-up plate from a book shows its picture; its credit names who scanned it and the source, with a link to the leaf', async ({
  page, context, baseURL,
}) => {
  await withPlates(context, baseURL)
  await page.route(/\/assets\/data\/plates\.json$/, route => route.fulfill({ json: { plates: { [MADE_UP_ID]: MADE_UP_CREDIT } } }))
  await page.route(new RegExp(`/assets/cards/birds-plates/${MADE_UP_ID}\\.webp$`),
    route => route.fulfill({ contentType: 'image/webp', body: flatPicture() }))
  const dialog = await openCard(page, Number(MADE_UP_ID))

  // The card and the page's plate are painted with the picture this test made: one flat colour, the size of a plate.
  await expect(art(dialog)).toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${MADE_UP_ID}\\.webp`))
  await pagePlate(dialog).locator('.frame').scrollIntoViewIfNeeded()
  const whole = pagePlate(dialog).getByRole('img')
  await expect(whole).toHaveAttribute('src', new RegExp(`assets/cards/birds-plates/${MADE_UP_ID}\\.webp$`))
  await expect(whole).toHaveAccessibleName('American Bittern: Ann Example · A Made-Up History of Shore Birds · 1862')
  const drawn = await whole.evaluate(async (picture: HTMLImageElement) => {
    await picture.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const context2d = canvas.getContext('2d')
    context2d.drawImage(picture, 200, 300, 1, 1, 0, 0, 1, 1)
    return [picture.naturalWidth, picture.naturalHeight, ...context2d.getImageData(0, 0, 1, 1).data]
  })
  expect(drawn).toEqual([446, 684, 176, 164, 140, 255])

  await expect(facts(dialog)).toHaveText([
    'Ann Example · A Made-Up History of Shore Birds · 1862',
    'Scan: Example Town Library, via Internet Archive',
    'Public domain: the artist died more than 100 years ago (Ann Example, 1890)',
  ])
  const leaf = credit(dialog).getByRole('link')
  await expect(leaf).toHaveText('Internet Archive')
  await expect(leaf).toHaveAttribute('href', 'https://archive.org/details/madeuphistoryofshorebirds/page/n123/mode/1up')
  await expect(leaf).toHaveAttribute('target', '_blank')

  // The list of every credit names it the same way.
  await credit(dialog).getByRole('button', { name: CREDITS_NAME }).click()
  const row = creditsList(page).locator('li')
  await expect(creditsList(page).getByRole('heading', { name: CREDITS_NAME })).toContainText('(1)')
  await expect(row).toHaveCount(1)
  await expect(row.locator('.bird')).toHaveText('American Bittern')
  await expect(row.locator('.credit')).toHaveText('Ann Example · A Made-Up History of Shore Birds · 1862')
  await expect(row.locator('.source')).toHaveText('Scan: Example Town Library, via Internet Archive')
  await expect(row.getByRole('link')).toHaveText('Internet Archive')
  await expect(row.getByRole('link')).toHaveAttribute('href', 'https://archive.org/details/madeuphistoryofshorebirds/page/n123/mode/1up')
})

// The second made-up plate has what no plate of the pack has today: a ground that rests on the
// year of publication beside a painter who died less than 100 years ago. The credit says when he
// died, and that the source states no rights, each in a sentence of its own, under the plate and
// in the list, in the visitor's language.
for (const language of ['en', 'de'] as const) {
  test(`a made-up plate whose painter died less than 100 years ago: the credit says the year beside the ground (${language})`,
    async ({ page, context, baseURL, request }) => {
      const words = await wordsOf(request, language)
      const died = words(ARTIST_DIED).replace('{artist}', 'Ben Example').replace('{year}', '1927')
      if (language !== 'en')
        for (const text of [ARTIST_DIED, RIGHTS_NONE]) expect(words(text), `the German for "${text}"`).not.toBe(text)
      await withPlates(context, baseURL, language)
      await page.route(CREDITS, route => route.fulfill({ json: { plates: { [MADE_UP_ID]: MADE_UP_FACTS_CREDIT } } }))
      await page.route(new RegExp(`/assets/cards/birds-plates/${MADE_UP_ID}\\.webp$`),
        route => route.fulfill({ contentType: 'image/webp', body: flatPicture() }))
      const dialog = await openCard(page, Number(MADE_UP_ID))
      await expect(credit(dialog).getByRole('button')).toHaveText(words(CREDITS_NAME))

      await expect(facts(dialog)).toHaveText([
        'Ben Example · A Made-Up Book of Marsh Birds · 1918',
        scanLine(words, 'Example Town Library', ARCHIVE),
        words('Public domain: published in the United States before 1929'),
        died,
        words(RIGHTS_NONE),
      ])
      await expect(credit(dialog).locator('.fact')).toHaveText([died, words(RIGHTS_NONE)])
      await expect(credit(dialog)).not.toContainText(/[{}]/)
      await expect(credit(dialog).getByRole('link')).toHaveAttribute(
        'href', 'https://archive.org/details/madeupbookofmarshbirds/page/n45/mode/1up')

      await credit(dialog).getByRole('button', { name: words(CREDITS_NAME) }).click()
      const row = creditsList(page).locator('li')
      await expect(row).toHaveCount(1)
      await expect(row.locator('.ground')).toHaveText(
        [words('Public domain: published in the United States before 1929'), died, words(RIGHTS_NONE)])
    })
}

// The plates from books at the Internet Archive, as the build ships them: one for each way such a
// credit says why its plate is in the public domain, one whose source states no rights, one whose
// plate names no artist and one whose book gives the bird a name that was first another bird's.
// Under the plate on the bird's page and in the bird's row of the list, the same words, in both
// languages.
for (const language of ['en', 'de'] as const) {
  test(`a plate from a book at the Internet Archive: its credit says why it is public domain, on its page and in the list (${language})`,
    async ({ page, context, baseURL, request }) => {
      test.setTimeout(180_000)
      const words = await wordsOf(request, language)
      if (language !== 'en')
        for (const text of [CROW.ground, RIGHTS_NOTICE, RIGHTS_NONE, NAME_OF_ANOTHER])
          expect(words(text), `the German for "${text}"`).not.toBe(text)
      const seen = watch(context)
      await withPlates(context, baseURL, language)

      const birds = [OWL, CROW, WOODPECKER, BUNTING, FINCH, CORMORANT]
      for (const bird of birds) {
        const dialog = await openCard(page, bird.id)
        await expect(credit(dialog).getByRole('button')).toHaveText(words(CREDITS_NAME))
        // The card is painted with the plate, and the page shows it whole: one of the site's own files.
        await expect(art(dialog)).toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${bird.id}\\.webp`))
        await pagePlate(dialog).locator('.frame').scrollIntoViewIfNeeded()
        const whole = pagePlate(dialog).getByRole('img')
        await expect(whole).toHaveAttribute('src', await pageSrc(page, bird.id))
        await expect.poll(() => whole.evaluate(drawnFile)).toMatch(pageFile(bird.id))

        const ground = [words(bird.ground) + bird.detail, ...bird.facts.map(fact => fact(words))]
        await expect(facts(dialog)).toHaveText([bird.credit, scanLine(words, bird.scanBy, ARCHIVE), ...ground])
        await expect(credit(dialog).locator('.fact')).toHaveText(bird.facts.map(fact => fact(words)))
        await expect(credit(dialog)).not.toContainText(/[{}]/)
        await expect(credit(dialog)).not.toContainText(`${words('Source')}:`)
        const leaf = credit(dialog).getByRole('link')
        await expect(leaf).toHaveText(ARCHIVE)
        await expect(leaf).toHaveAttribute('href', bird.scan)
        await expect(leaf).toHaveAttribute('target', '_blank')
        await expect(leaf).toHaveAttribute('rel', /\bnoopener\b/)

        // Its row in the list of every credit.
        await credit(dialog).getByRole('button', { name: words(CREDITS_NAME) }).click()
        const row = creditsList(page).locator('li').filter({ has: page.locator(`a[href="${bird.scan}"]`) })
        await expect(row).toHaveCount(1)
        await row.scrollIntoViewIfNeeded()
        await expect(row.locator('.credit')).toHaveText(bird.credit)
        await expect(row.locator('.source')).toHaveText(scanLine(words, bird.scanBy, ARCHIVE))
        await expect(row.locator('.ground')).toHaveText(ground)
        await expect(row.getByRole('link')).toHaveText(ARCHIVE)
        await expect(row.getByRole('link')).toHaveAttribute('target', '_blank')
        await creditsList(page).getByRole('button', { name: words('Close') }).click()
        await expect(creditsList(page)).toHaveCount(0)
      }

      await page.waitForLoadState('networkidle')
      // The list behind each page is painted with plates too, so these are among those that were loaded.
      expect(seen.loaded).toEqual(expect.arrayContaining(birds.map(bird => bird.id)))
      expect(seen.credits.length, 'the credits file is fetched once for each page that was loaded').toBe(birds.length)
      expect(seen.sources, 'requests the page made to the sources of the scans').toEqual([])
    })
}

// A plate whose painted scene was left out: the credit says so, in the line after the artist, the
// work and the year, under the plate on the bird's page and in the bird's row of the list. The
// plates that say it are the ones the file of credits marks, and no other plate says it.
test('a plate whose painted scene was left out says that it was edited, on its page and in the list, and no other plate does', async ({
  page, context, baseURL, request,
}) => {
  test.setTimeout(90_000)
  const manifest = (await (await request.get('assets/data/plates.json')).json()).plates as
    Record<string, { page: string, scene?: string, edited?: string[], licence?: unknown }>
  const without = Object.values(manifest).filter(plate => plate.scene)
  expect(without.length, 'plates whose painted scene was left out').toBeGreaterThan(0)
  expect(without.map(plate => plate.scene), 'what was left out of them').toEqual(without.map(() => 'removed'))
  expect(manifest[COOT.id].scene).toBe('removed')
  expect(manifest[WOODPECKER.id].scene).toBeUndefined()
  // A plate whose scene was left out by the cut can be edited after it (since 11 December 2026). Its credit then has
  // both lines, the scene's and the edit's; where its scan is under a licence, the licence's line says what the edit did.
  const both = without.filter(plate => plate.edited && !plate.licence)
  const seen = watch(context)
  await withPlates(context, baseURL)

  // Under the plate: the line stands between the credit and where the scan comes from.
  const dialog = await openCard(page, COOT.id)
  await expect(facts(dialog)).toHaveText([COOT.credit, scanLine(text => text, COOT.scanBy, ARCHIVE), COOT.ground])
  const line = credit(dialog).locator('.scene-removed')
  await expect(line).toHaveText(SCENE_REMOVED)
  await expect(line).toBeVisible()
  expect(await credit(dialog).evaluate(caption => [...caption.children].slice(0, 3).map(part => part.className)))
    .toEqual(['credit', 'scene-removed', 'source'])
  await expect(credit(dialog).locator('.edited')).toHaveCount(0)
  // It is text of the credit and not smaller than the line about the scan.
  const sizes = await credit(dialog).evaluate(caption => ['.scene-removed', '.source']
    .map(part => parseFloat(getComputedStyle(caption.querySelector(part)).fontSize)))
  expect(sizes[0]).toBeGreaterThanOrEqual(sizes[1])
  // The picture's text alternative is the bird and the credit, as for every plate.
  await pagePlate(dialog).locator('.frame').scrollIntoViewIfNeeded()
  await expect(pagePlate(dialog).getByRole('img')).toHaveAttribute('alt', `${COOT.names.en}: ${COOT.credit}`)

  // In the list: the same line in the bird's row, and in the row of every plate whose scene was left out and of no other.
  await credit(dialog).getByRole('button', { name: CREDITS_NAME }).click()
  const row = creditsList(page).locator('li').filter({ has: page.locator(`a[href="${COOT.scan}"]`) })
  await expect(row).toHaveCount(1)
  await expect(row.locator('.scene-removed')).toHaveText(SCENE_REMOVED)
  expect(await row.evaluate(item => [...item.children].slice(0, 4).map(part => part.className)))
    .toEqual(['bird', 'credit', 'scene-removed', 'source'])
  const said = await creditsList(page).locator('li').evaluateAll(items => items
    .filter(item => item.querySelector('.scene-removed'))
    .map(item => ({
      page: item.querySelector('a').getAttribute('href'),
      words: item.querySelector('.scene-removed').textContent.trim(),
      after: item.querySelectorAll('.edited').length,
    })))
  expect(said.map(item => item.page).sort()).toEqual(without.map(plate => plate.page).sort())
  expect(said.filter(item => item.words !== SCENE_REMOVED)).toEqual([])
  expect(said.filter(item => item.after).map(item => item.page).sort(), 'rows that say "Edited for Wingsearch" twice: the plates that were edited after such a cut, and no other')
    .toEqual(both.map(plate => plate.page).sort())
  await creditsList(page).getByRole('button', { name: 'Close' }).click()
  await expect(creditsList(page)).toHaveCount(0)

  // A plate that was edited after the cut says that in its own line, after the line where the scan is from, and has not this one.
  const after = await openCard(page, WOODPECKER.id)
  await expect(facts(after)).toHaveText([
    WOODPECKER.credit, scanLine(text => text, WOODPECKER.scanBy, ARCHIVE), WOODPECKER.ground, ...inEnglish(WOODPECKER.facts)])
  await expect(credit(after).locator('.scene-removed')).toHaveCount(0)
  await expect(credit(after).locator('.edited')).toHaveText(WOODPECKER.edited)
  await expect(credit(after)).not.toContainText('painted scene')

  // A plate that was cut from its paper and nothing else says nothing of an edit.
  const plain = await openCard(page, ROBIN.id)
  await expect(facts(plain)).toHaveText([ROBIN.credit, sourceLine(text => text), ROBIN.ground + ROBIN.detail])
  await expect(credit(plain).locator('.scene-removed, .edited')).toHaveCount(0)
  await expect(credit(plain)).not.toContainText('Edited')

  await page.waitForLoadState('networkidle')
  expect(seen.sources, 'requests the page made to the sources of the scans').toEqual([])
})

// What these plates add to a page is words and a link: the lines of a credit, one of them new, and
// the way to the leaf of the book. A plate whose painted scene was left out adds one more line, which
// says so, under the artist's line; a plate that was edited after the cut adds one that says what was
// done, after the line where the scan is from. The Acorn Woodpecker's is of the second kind and the
// American Coot's of the first. Two more plates have a sentence after their ground that no plate of
// the pack had before them: the Double-Crested Cormorant's, that the book's name for the bird was
// first given to another bird, and the Orange-Breasted Bunting's, that the source states no rights.
// Each of them is tried on a first visit: at 1280x800, at a width between 850 and 1100px,
// and at 390x844. Every line of the credit under the plate, its
// link and its button, and the lines of the bird's row in the list are hit at their middle, line by
// line, and have to be what is there.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  for (const bird of [
    { ...WOODPECKER, kind: '', scene: [] as string[], after: [WOODPECKER.edited] },
    { ...COOT, kind: ', on a plate whose painted scene was left out', scene: [SCENE_REMOVED], after: [] as string[] },
    { ...CORMORANT, kind: ', on a plate whose book gives the bird another bird\'s name', scene: [] as string[], after: [] as string[] },
    { ...BUNTING, kind: ', on a plate whose source states no rights', scene: [] as string[], after: [] as string[] },
  ]) {
    test(`on a first visit every line of a credit from a book takes a tap at its middle, ${width}px wide${bird.kind}`,
    async ({ page, context, isMobile }) => {
      test.skip(isMobile !== width < 600, 'a phone\'s width on the phone, the others on the desktop')
      await page.setViewportSize({ width, height })
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      // A visitor who has chosen nothing is shown the plates.
      const tile = await find(page, bird.scientific)
      await expect(art(tile)).toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${bird.id}\\.webp`))
      await tile.click()
      const dialog = page.getByRole('dialog')
      await expect(facts(dialog)).toHaveText([
        bird.credit, scanLine(text => text, bird.scanBy, ARCHIVE), bird.ground, ...inEnglish(bird.facts)])
      // A plate that was edited after the cut says so in a line of its own, and so does one whose painted scene was left out.
      await expect(credit(dialog).locator('.edited')).toHaveText(bird.after)
      await expect(credit(dialog).locator('.scene-removed')).toHaveText(bird.scene)
      await page.evaluate(() => document.fonts.ready)
      // A page holds back what it holds until its symbols and its fonts are there, and what is held
      // back is not what a tap lands on: every line would be missed, and none of them by the page's doing.
      await expect(page.locator('.card-page.arriving')).toHaveCount(0)

      /** The parts under `root` that match, each scrolled into view, with the lines of it that a tap at their middle would miss. */
      const missed = (root: Locator, selector: string) => root.evaluate((el, parts) => {
        const found: { part: string, lines: number, missed: string[] }[] = []
        for (const part of el.querySelectorAll(parts)) {
          part.scrollIntoView({ block: 'center', behavior: 'instant' })
          const lines = [...part.getClientRects()].filter(line => line.width > 0 && line.height > 0)
          const missed = lines.map(line => {
            const x = (line.left + line.right) / 2
            const y = (line.top + line.bottom) / 2
            const hit = document.elementFromPoint(x, y)
            const on = hit && (part === hit || part.contains(hit))
            return on && x >= 0 && y >= 0 && x < innerWidth && y < innerHeight
              ? null : `${Math.round(x)},${Math.round(y)}: ${hit ? `${hit.tagName.toLowerCase()}.${hit.className}` : 'nothing'}`
          }).filter(Boolean)
          found.push({ part: part.textContent.replace(/\s+/g, ' ').trim().slice(0, 40), lines: lines.length, missed })
        }
        return found
      }, selector)

      // The credit, that the scene was left out, the scan's line and its link, what was done after the cut, the ground and
      // what it has beside it, the note, the button: eight parts under the Acorn Woodpecker's plate, seven under the American
      // Coot's, the Double-Crested Cormorant's and the Orange-Breasted Bunting's.
      const more = bird.facts.length + bird.scene.length + bird.after.length
      const under = await missed(credit(dialog), '.credit, .scene-removed, .source, .source a, .edited, .ground, .note, button.all')
      expect(under.length, 'the parts of the credit under the plate').toBe(6 + more)
      expect(under.filter(part => !part.lines || part.missed.length), 'parts of the credit a tap would miss').toEqual([])

      // The list of every credit, and the bird's row in it.
      await credit(dialog).getByRole('button', { name: CREDITS_NAME }).click()
      const row = creditsList(page).locator('li').filter({ has: page.locator(`a[href="${bird.scan}"]`) })
      await expect(row.locator('.ground')).toHaveText([bird.ground, ...inEnglish(bird.facts)])
      await expect(row.locator('.edited')).toHaveText(bird.after)
      await expect(row.locator('.scene-removed')).toHaveText(bird.scene)
      const inList = await missed(row, '.bird, .credit, .scene-removed, .source, .source a, .edited, .ground')
      expect(inList.length, 'the parts of the row in the list').toBe(5 + more)
      expect(inList.filter(part => !part.lines || part.missed.length), 'parts of the row a tap would miss').toEqual([])
      await creditsList(page).getByRole('button', { name: 'Close' }).click()
      await expect(creditsList(page)).toHaveCount(0)

      // Nothing was kept.
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      expect(await context.cookies()).toEqual([])
    })
  }
}

// On a phone the plate is the last part of the page. Its `<img>` is put in when its place comes
// into view. The card above is painted with the card's picture, which is asked for once, whether or
// not the visitor scrolls that far. A phone has more device pixels than CSS pixels, so the plate
// itself is the plate's larger picture: one more file, asked for once, and only when the plate's
// place is in view.
test('on a phone the page\'s plate is put in when its place comes into view: the larger picture, asked for once and only then', async ({
  page, context, baseURL, isMobile,
}) => {
  test.skip(!isMobile, 'a phone: on a wide screen the plate is on the first screen')
  await withPlates(context, baseURL)
  const seen = watch(context)
  const dialog = await openCard(page, BARBET)
  await page.waitForLoadState('networkidle')
  await expect(pagePlate(dialog).locator('.frame')).not.toBeInViewport()
  await expect(pagePlate(dialog).locator('img')).toHaveCount(0)
  // One request so far, the card's, and none for the larger picture.
  const larger = (url: string) => LARGER.exec(url)[1] === String(BARBET)
  expect(seen.plates.filter(url => PLATE.exec(url)[1] === String(BARBET)).length).toBe(1)
  expect(seen.larger.filter(larger)).toEqual([])

  await pagePlate(dialog).locator('.frame').scrollIntoViewIfNeeded()
  await expect(pagePlate(dialog).getByRole('img')).toBeVisible()
  await expect.poll(() => pagePlate(dialog).getByRole('img').evaluate(drawnFile)).toMatch(/\/large\//)
  // Still the one request for the card's picture, and one for the larger picture, which is what the plate is drawn from.
  expect(seen.plates.filter(url => PLATE.exec(url)[1] === String(BARBET)).length).toBe(1)
  expect(seen.larger.filter(larger).length).toBe(1)
})

// The file of credits is fetched when the first plate is shown, so on a card's own address it
// arrives after the page is drawn. The plate's place is there from the start, and where the plate
// has a column of its own (from 860px, in the page's container "Bird") the room of its credit is
// too: without the room what stands under the column moved down when the credit came. Below 860px
// the plate comes after the fan art. On most pages nothing is under it there and no room is held;
// a page that goes on with the bird side holds the column's room there too (e2e/bird-side.spec.ts).
for (const [width, height] of [[390, 844], [900, 800], [1200, 800], [1280, 800], [1424, 900], [1920, 1080]]) {
  test(`nothing in a card's page moves when the credit of its plate arrives after the page is drawn, ${width}px wide`,
    async ({ page, context, baseURL, isMobile }) => {
      test.skip(isMobile !== width <= 760, 'a phone\'s width on the phone, the others on the desktop')
      // Each page here is shown at its limit, three seconds after it is opened: it waits for the
      // credit that the test holds back.
      test.setTimeout(90_000)
      await page.setViewportSize({ width, height })
      await withPlates(context, baseURL)
      await page.addInitScript(watchThePage)
      let arrive = () => {}
      await page.route(CREDITS, async route => {
        await new Promise<void>(done => arrive = done)
        await route.continue()
      })
      /** Where every part of the sheet begins and how tall the sheet is, from the sheet's own top. */
      const parts = () => page.locator('.card-page .sheet').evaluate((sheet, partsOfAPage) => {
        const top = sheet.getBoundingClientRect().top
        const at = (el: Element) => Math.round((el.getBoundingClientRect().top - top) * 10) / 10
        return {
          parts: [...sheet.querySelectorAll(partsOfAPage)].map(part => [part.tagName.toLowerCase() + '.' + part.className, at(part)]),
          frame: sheet.querySelector('app-page-plate .frame').getBoundingClientRect().height,
        }
      }, PARTS_OF_A_PAGE)
      const twoFrames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

      // A bird with a short text beside its card, a bird with a long credit, the bird with the
      // longest (a plate from a book, with a sentence after its ground), one whose library is named
      // by a citation, a hummingbird, and the Coppersmith Barbet, whose page has little beside its plate.
      for (const id of [GRACKLE.id, 497, WOODPECKER.id, TOUCAN.id, WOODSTAR.id, BARBET]) {
        await page.goto(`card/${id}`)
        const dialog = page.getByRole('dialog')
        // The page is complete but for the credit: the plate's place is held, with no picture in it.
        await expect(dialog.locator('.rail.links-pending')).toHaveCount(0)
        await expect(dialog.locator('app-bonus-strip li').first()).toBeVisible()
        await expect(pagePlate(dialog).locator('.frame')).toHaveCount(1)
        await expect(credit(dialog)).toBeEmpty()
        await expect(pagePlate(dialog).locator('img')).toHaveCount(0)
        await page.evaluate(() => document.fonts.ready)
        await twoFrames()
        const before = await parts()

        arrive()
        await expect(credit(dialog).locator('.credit')).not.toBeEmpty()
        await twoFrames()
        const after = await parts()
        expect(after, `card ${id}: where the parts of the page are once the credit is there`).toEqual(before)
        const shifts = await page.evaluate(() => (window as unknown as { shifts: { inPage: boolean }[] }).shifts)
        expect(shifts.filter(shift => shift.inPage), `layout shifts inside the page of card ${id}`).toEqual([])
      }
    })
}

// The room held for a credit is the height of the longest one, so no credit may be taller: it
// would push down what is under the column after all. The longest credits, in every language
// that has words for them, in the plate's column, at the least window that has it and at a wide one.
// A page holds that room where it has to be shown before its credit comes, and one that is shown with
// its credit holds none under a plate that something follows (credits-gap.spec.ts): the room is read
// as such a page holds it (credit-room.ts).
//
// A test a language: none is long, and a red one names its language. A language's first card is
// loaded from its address. The page then goes on to each next card the way Back and Forward do,
// and every card is looked at in both columns, the second in the same page with the window made
// the other size (open-page.ts says why those are the same looks as a load for each). A card is
// first seen in the window the card before it was left in, so each column is the first for some
// cards and the second for the others.
const COLUMNS = [[860, 800, 320], [1424, 900, 320]]
for (const language of WORDED) {
  test(`the room held for a credit in the plate's column is enough for the longest credits, at 860px and at 1424px of window (${language})`,
    async ({ page, context, baseURL, request, isMobile }) => {
      test.skip(isMobile, 'a wide screen: on a phone the plate is the last part of the page')
      // 10 s for the language's one load and a second a look, which is a card in a column. On 7 Dec 2026
      // a test took 5.5 to 7.7 s on a busy machine. The two tests it came from, which loaded a page for
      // every look, took 220 s and 225 s there and 366 to 402 s in the workflow: 9 to 14 s there, then.
      test.setTimeout(10_000 + LONGEST.length * COLUMNS.length * 1_000)
      const words = await wordsOf(request, language)
      await withPlates(context, baseURL, language)
      const found: string[] = []
      let window = 0
      await page.setViewportSize({ width: COLUMNS[window][0], height: COLUMNS[window][1] })
      for (const [nth, id] of LONGEST.entries()) {
        if (nth) await goOnTo(page, id, { plate: true })
        else {
          await page.goto(`card/${id}`)
          await shows(page, id, { plate: true })
        }
        const dialog = page.getByRole('dialog')
        await expect(credit(dialog).getByRole('button')).toHaveText(words(CREDITS_NAME))
        for (const second of [false, true]) {
          if (second) {
            window = 1 - window
            await resizeTo(page, COLUMNS[window][0], COLUMNS[window][1])
          }
          const column = COLUMNS[window][2]
          const lateRoom = await roomForALateCredit(page)
          const room = await credit(dialog).evaluate((caption, held) => ({
            held,
            taken: caption.getBoundingClientRect().height,
            lines: Math.max(...[...caption.children].map(line => line.getBoundingClientRect().bottom))
              - caption.getBoundingClientRect().top,
            column: caption.getBoundingClientRect().width,
          }), lateRoom)
          expect(room.column, `the width of the plate's column on the page of card ${id}`).toBe(column)
          expect(room.held, `the room held for the credit of card ${id} in a column ${column}px wide`).toBeGreaterThan(100)
          if (room.taken > room.held + 0.5 || room.lines > room.held + 0.5)
            found.push(`card ${id} in ${language}, in a window ${COLUMNS[window][0]}px wide: `
              + `a credit ${Math.round(room.lines)}px tall in ${room.held}px`)
        }
      }
      expect(found).toEqual([])
    })
}

// On a phone the plate is as wide as the page less its margins, at most 400px: 358px on a 390px
// screen, 288px on a 320px one. The longest credits in the wordiest languages have to fit there:
// every line inside the credit, the credit inside the page, nothing cut, nothing over the link.
for (const [width, height] of [[390, 844], [320, 568]]) {
  for (const language of WORDIEST) {
    test(`on a ${width}px screen the credit under the plate stays inside the page, with nothing cut (${language})`,
      async ({ page, context, baseURL, request, isMobile }) => {
        test.skip(!isMobile, 'a phone\'s screen')
        test.setTimeout(120_000)
        const words = await wordsOf(request, language)
        const manifest = (await (await request.get('assets/data/plates.json')).json()).plates
        await page.setViewportSize({ width, height })
        await withPlates(context, baseURL, language)

        for (const id of LONGEST) {
          const dialog = await openCard(page, id)
          await page.evaluate(() => document.fonts.ready)
          await expect(credit(dialog).getByRole('button')).toHaveText(words(CREDITS_NAME))
          if (id < 2000) await expect(credit(dialog).locator('.note')).toHaveText(words(BEAK_NOTE))
          // The credit and the source's line, the ground where the plate stands on one (a plate that rests on its licence
          // alone has no line of a ground), then a sentence for each thing the ground has beside it and for each note of
          // the credit.
          await expect(facts(dialog)).toHaveCount(2 + (manifest[id].ground ? 1 : 0)
            + (manifest[id].rights ? 1 : 0) + (manifest[id].nameOfAnother ? 1 : 0) + (manifest[id].printedName ? 1 : 0)
            + (manifest[id].notes?.length ?? 0))
          await expect(credit(dialog).locator('.also')).toHaveCount(manifest[id].also ? 1 : 0)
          await credit(dialog).getByRole('button').scrollIntoViewIfNeeded()

          const fit = await credit(dialog).evaluate(caption => {
            const box = caption.getBoundingClientRect()
            const sheet = caption.closest('.sheet').getBoundingClientRect()
            const frame = caption.closest('app-page-plate').querySelector('.frame').getBoundingClientRect()
            type Box = { left: number, right: number, top: number, bottom: number }
            const within = (a: Box, b: Box) =>
              a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5
            // Every line of every text of the credit, by a range around it: where the words are, whatever
            // their box says. Sideways only: the credit is as tall as its lines, and the letters of
            // its font are taller than the line they are set on, so a first line always reaches a
            // pixel above its box.
            const range = document.createRange()
            const cut = [...caption.querySelectorAll('span, a, button')].filter(part => {
              range.selectNodeContents(part)
              return [...range.getClientRects()].some(line => line.left < box.left - 0.5 || line.right > box.right + 0.5)
                || part.scrollWidth > part.clientWidth + 1
            }).map(part => part.textContent.trim())
            // The link, line by line: it is what a finger has to reach. It is brought to the window's middle first:
            // the longest credit is taller than the way from the page's bar to the credit's button on a screen 568px
            // tall, and with the button in view its link was under the bar, which lies over whatever scrolls under it.
            const link = caption.querySelector('a')
            link.scrollIntoView({ block: 'center' })
            const covered = [...link.getClientRects()].filter(line => {
              const at = document.elementFromPoint((line.left + line.right) / 2, (line.top + line.bottom) / 2)
              return !link.contains(at)
            }).length
            return {
              inSheet: within({ left: box.left, right: box.right, top: sheet.top, bottom: sheet.bottom }, sheet),
              underThePlate: box.top >= frame.bottom - 0.5 && Math.abs(box.left - frame.left) < 1 && Math.abs(box.right - frame.right) < 1,
              inScreen: box.left >= 0 && box.right <= innerWidth,
              cut,
              covered,
              pageWider: document.documentElement.scrollWidth - innerWidth,
              sheetWider: caption.closest('.card-page').scrollWidth - caption.closest('.card-page').clientWidth,
            }
          })
          expect(fit, `card ${id} in ${language} at ${width}px`).toEqual({
            inSheet: true, underThePlate: true, inScreen: true, cut: [], covered: 0, pageWider: 0, sheetWider: 0,
          })
        }
      })
  }
}

// The plates are what a visitor is shown without having chosen, so nothing opens to say what they
// are: not on a first visit, and not when the plates or the silhouettes are picked in the list. What
// the pictures are is said in the footer, in one line that ends with the way to the list of every
// plate's credit (counted, so the number is compared with the build's own data here). The note that
// a pack opens when it is chosen is left for a pack that is neither: Robbie's birds, under the
// pack's name. (The plates' own note, with how many birds have a plate, is shown by nothing now;
// asset-pack-dialog.component.spec.ts holds what it says.)
for (const language of ['en', 'de'] as const) {
  test(`the footer says what the painted birds are and leads to the credits list; no note opens for the plates (${language})`,
    async ({ page, context, baseURL, request }) => {
      const words = await wordsOf(request, language)
      const plates = Object.keys((await (await request.get('assets/data/plates.json')).json()).plates).length
      expect(plates).toBeGreaterThan(300)

      await setLanguage(context, baseURL, language)
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(firstPage(page))
      await expect(page.getByRole('dialog')).toHaveCount(0)

      // The silhouettes and the plates, each picked by hand: no note. Robbie's birds: their note.
      // Every name and sentence goes by the build's words for the language, which are the English
      // ones where its file has none.
      await choosePack(page, words('Silhouettes'))
      await expect(packField(page)).toHaveText(words('Silhouettes'))
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await choosePack(page, words(PLATES_NAME))
      await expect(packField(page)).toHaveText(words(PLATES_NAME))
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await choosePack(page, words('Robbie\'s birds'))
      const note = packNote(page)
      await expect(note.getByRole('heading', { level: 2 })).toHaveText(words('Robbie\'s birds'))
      await expect(note).toContainText(words(ROBBIES_NOTE).split('{name}')[0].trim())
      await expect(note.getByRole('heading', { level: 3 })).toHaveText(words(NOT_OFFICIAL))
      await expect(note).not.toContainText(/hidden/i)
      await note.getByRole('button', { name: words('Close') }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)

      // The footer, under a list of one card: the line, and the button that ends it.
      await find(page, BOOBY.scientific)
      const line = page.locator('footer .pictures')
      await line.scrollIntoViewIfNeeded()
      await expect(line).toHaveText(`${words(PICTURES_LINE)} ${words(CREDITS_NAME)}`)
      await line.getByRole('button', { name: words(CREDITS_NAME) }).click()
      await expect(creditsList(page).getByRole('heading', { name: words(CREDITS_NAME) })).toContainText(`(${plates})`)
      await expect(creditsList(page).locator('li')).toHaveCount(plates)
      await creditsList(page).getByRole('button', { name: words('Close') }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
    })
}

// On a card of the list with five or six eggs the marker stands beside the last row of eggs. Under
// the eggs, where it stands on every other card, such a bird left it no room and it ran into the
// power text. A card of the list draws it while a beak filter is on: the address has one that lists the bird.
test('the printed beak direction stays clear of the eggs, the wingspan and the power text on a bird with six eggs', async ({ page }) => {
  await page.goto('./?beak=left')
  await expect(tiles(page)).toHaveCount(firstPage(page))

  const tit = await find(page, COAL_TIT.scientific)
  await expect(art(tit)).toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${COAL_TIT.id}\\.webp`))
  await expect(tit.locator('.egg')).toHaveCount(6)
  const marker = tit.locator('.beak img')
  await expect(marker).toBeVisible()

  const box = async (part: ReturnType<Page['locator']>) => {
    const { x, y, width, height } = await part.boundingBox()
    return { left: x, right: x + width, top: y, bottom: y + height }
  }
  type Box = Awaited<ReturnType<typeof box>>
  const touch = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  const at = await box(marker)
  expect(at.bottom, 'the marker reaches into the power text').toBeLessThanOrEqual((await box(tit.locator('.power-row'))).top + 0.5)
  for (const egg of await tit.locator('.egg img').all()) expect(touch(at, await box(egg)), 'the marker sits on an egg').toBe(false)
  expect(touch(at, await box(tit.locator('.wingspan-value'))), 'the marker sits on the wingspan').toBe(false)
})

// A bird that faces neither way gets both beak icons with a stroke through them. Without a stroke
// that can be seen, two beak icons say "both ways", which scores the opposite.
test('a bird that faces neither way shows both beak icons, faded, under a stroke thick enough to see', async ({ page }) => {
  // A card of the list draws its mark while a beak filter is on: neither beak, which lists this bird.
  await page.goto('./?beak=')
  await expect(tiles(page)).toHaveCount(firstPage(page))

  const owl = await find(page, BARN_OWL.scientific)
  await expect(art(owl)).toHaveAttribute('style', new RegExp(`assets/cards/birds-plates/${BARN_OWL.id}\\.webp`))
  const marker = owl.locator('.beak.neither')
  await expect(marker.locator('img')).toHaveCount(2)
  const look = await marker.evaluate(el => {
    // The stroke is drawn across the two icons themselves.
    const stroke = getComputedStyle(el.querySelector('.icons'), '::after')
    return {
      marker: Number(getComputedStyle(el).opacity),
      icon: Number(getComputedStyle(el.querySelector('img')).opacity),
      stroke: parseFloat(stroke.borderTopWidth),
      strokeStyle: stroke.borderTopStyle,
    }
  })
  expect(look.strokeStyle).toBe('solid')
  expect(look.stroke, 'the stroke through the icons, in px').toBeGreaterThanOrEqual(2)
  expect(look.marker, 'the stroke is not faded with the icons').toBe(1)
  expect(look.icon, 'the icons are faded').toBeLessThan(0.6)
})

// Kept in the `assetPack` cookie, from the pick on. What is stored is a choice that is not what a visitor
// who chose nothing sees: the silhouettes are stored like any other pack, and the plates are not.
test('the choice is remembered on the device, both ways', async ({ page, context }) => {
  await page.goto('./')
  await expect(platesInGrid(page).first()).toBeVisible()
  // The silhouettes: no note, no plate left on the page, and the choice is kept.
  await choosePack(page, 'Silhouettes')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(platesInGrid(page)).toHaveCount(0)
  expect(await storedDisplay(context)).toBe('silhouette')

  // The next visit: silhouettes from the first screen on, and nothing of the pack asked for.
  await page.waitForLoadState('networkidle')
  const seen = watch(context)
  await visitAgain(page)
  await page.waitForLoadState('networkidle')
  await expect(platesInGrid(page)).toHaveCount(0)
  expect(seen.plates, 'plates asked for on a visit with the silhouettes stored').toEqual([])
  await openPackList(page)
  await expect(page.getByRole('option', { selected: true })).toHaveText('Silhouettes')

  // The plates again: no note, the plates on the page, and nothing kept, because the plates are
  // what a visitor with nothing stored is shown.
  await page.getByRole('option', { name: PLATES_NAME, exact: true }).click()
  await expect(page.getByRole('option')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await showList(page)
  await expect(platesInGrid(page).first()).toBeVisible()
  expect(await storedDisplay(context)).toBeUndefined()
  await visitAgain(page)
  // Painted with plates from the first screen on, before anything is clicked.
  await expect(platesInGrid(page).first()).toBeVisible()
  await openPackList(page)
  await expect(page.getByRole('option', { selected: true })).toHaveText(PLATES_NAME)
})

// A choice that was stored while the plates were one pack among others is kept and honoured.
for (const [pack, name, folder] of [['plates', PLATES_NAME, 'birds-plates'], ['robbie', 'Robbie\'s birds', 'birds-robbie']]) {
  test(`a visitor whose stored choice is "${name}" is shown it, with nothing opened and the choice left as it is`, async ({
    page, context, baseURL,
  }) => {
    await chose(context, baseURL, pack)
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(firstPage(page))
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // American Robin has a plate and one of Robbie's drawings.
    const robin = await find(page, ROBIN.scientific)
    await expect(art(robin)).toHaveAttribute('style', new RegExp(`assets/cards/${folder}/${ROBIN.id}\\.webp`))
    await openFilters(page)
    await expect(packField(page)).toHaveText(name)
    expect(await storedDisplay(context)).toBe(pack)
  })
}

// This walks, on a first visit, the way a
// visitor goes through everything the pack adds or moves: the "Bird display" field with Reset beside
// it (and the Fan Art toggle, while the site has that filter: src/app/store/fan-art-filter.ts), the
// three options, the note of Robbie's birds, the cards that show a plate, the page's plate with its
// credit (the link to the scan's page and, where the
// scan is under a licence that asks for credit, the link to the licence's text), the list of
// credits, which the page leads to, with the same links in its rows. (The footer's line about the pictures and its
// button are tried in default-display.spec.ts.) For each it asks the browser what a press would land on, at the part's middle and just
// inside each of its four edges (two things that overlap by a part can each still own their
// middle), as the part stands and again scrolled to the lower edge of the window, which is
// where scrolling down to it, or tabbing to it, leaves it. Then it presses the part there for
// real, at its middle, with the mouse or with a finger.
//
// The page says where each press landed, by a listener that hears a click before anything else
// does. Some presses would end the walk, so that listener stops them once it has heard them: a
// link to a scan's page or to a licence's text would open another site in a new tab. Every other press goes on to do what it does, and the
// walk checks that.
interface Walk {
  describe: (el: Element | null) => string
  /** The part the next press is meant for, and whether the press is stopped once it has been heard. */
  wanted: { part: Element, stopped: boolean } | null
  /** Where the last press landed. */
  landed: { own: boolean, on: string } | null
}
/**
 * A point of a part and what a press there would land on: its middle, a point just inside its left
 * or its right end at the same height (`across`), or one just inside its upper or its lower edge.
 */
interface Hit { x: number, y: number, middle: boolean, across: boolean, onScreen: boolean, own: boolean, on: string }

/** With `E2E_PICTURES=<folder>` the walk leaves a picture of each of its states there. */
const PICTURES = process.env.E2E_PICTURES

async function expectEverythingOfThePackTakesItsPress(page: Page, context: BrowserContext, hasTouch: boolean) {
  await page.addInitScript(() => {
    const walk: Walk = {
      describe: el => !el ? 'nothing'
        : `<${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? ` class="${el.className}"` : ''}>`,
      wanted: null,
      landed: null,
    }
    Object.assign(window, { walk })
    window.addEventListener('click', event => {
      if (!walk.wanted) return
      const { part, stopped } = walk.wanted
      walk.wanted = null
      walk.landed = { own: part.contains(event.target as Node), on: walk.describe(event.target as Element) }
      if (stopped) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }, true)
  })
  /** Parts that had a point on screen as they stood, parts tried at the lower edge, and real presses. */
  const checked = { asItStands: 0, atTheLowerEdge: 0, pressed: 0 }

  /** Waits until `part` stands still: a list or a dialog that is still opening moves under a press. */
  const still = (part: Locator, name: string) => expect.poll(() => part.evaluate(el => new Promise<boolean>(done => {
    const place = () => JSON.stringify(el.getBoundingClientRect())
    const before = place()
    let moving = false
    for (let at = el; at; at = at.parentElement) moving ||= at.getAnimations().some(animation => animation.playState === 'running')
    requestAnimationFrame(() => requestAnimationFrame(() => done(!moving && place() === before)))
  })), `${name} stands still`).toBe(true)

  /**
   * What a press on `part` would land on, where the part is now or scrolled to the lower edge of
   * the window: at its middle, 4px inside its left end, its right end and its upper edge, and 8px
   * inside its lower edge. 8px there, because a button of Material's takes presses 6px above and
   * below its own box: while the filters were a panel, Reset stood right under the "Bird display"
   * field on the two wide screens, and the lowest 6px of the field's empty hint line were Reset's
   * by that. Reset stands in the filters' foot now, and the walk still asks 8px inside. A link in
   * running text can be broken over
   * two lines, and the middle of the box around both is on neither, so such a link is tried line
   * by line, and across each line only: the letters of the lines above and below it reach into a
   * line's own box.
   */
  const hits = (part: Locator, toTheLowerEdge: boolean): Promise<Hit[]> => part.evaluate((el, toTheLowerEdge) => {
    const { describe } = (window as unknown as { walk: Walk }).walk
    if (toTheLowerEdge) el.scrollIntoView({ block: 'end', behavior: 'instant' })
    const inline = getComputedStyle(el).display === 'inline'
    const lines = inline ? [...el.getClientRects()].filter(line => line.width && line.height) : [el.getBoundingClientRect()]
    return lines.flatMap(line => {
      const [midX, midY] = [line.left + line.width / 2, line.top + line.height / 2]
      const [inset, insetBelow] = [(side: number) => Math.min(4, side / 4), Math.min(8, line.height / 4)]
      const points = [[midX, midY], [line.left + inset(line.width), midY], [line.right - inset(line.width), midY]]
      if (!inline) points.push([midX, line.top + inset(line.height)], [midX, line.bottom - insetBelow])
      return points.map(([x, y], point) => {
        const at = document.elementFromPoint(x, y)
        // On screen: in the window, by a whole pixel (asked about a point in the window's last row
        // of pixels, the middle of a part that is half below the screen, the browser answers that
        // nothing is there), and in every box that scrolls the part, as the list of credits does:
        // a row below the lower edge of that list is in the window and not to be seen. A box that
        // is fixed to the window (a dialog's layer, the list of a select) is cut by nothing above it.
        let onScreen = x >= 0 && y >= 0 && x <= innerWidth - 1 && y <= innerHeight - 1
        // Out of sight as well: under the search row, which stays at the window's top, or under the
        // foot of the filters, which stays at their lower edge. What scrolls under one of the two is
        // pressed once it is scrolled out from under it, as what is under the window's edge is.
        const bars = [...document.querySelectorAll('app-search .fieldrow, app-search aside.filters .dock')]
          .filter(bar => !bar.contains(el)).map(bar => bar.getBoundingClientRect())
        // By a whole pixel, as at the window's edge: a box is drawn from the pixel its edge falls in.
        onScreen &&= !bars.some(bar => bar.width > 0 && x >= bar.left - 1 && x <= bar.right + 1 && y >= bar.top - 1 && y <= bar.bottom + 1)
        for (let inner = el; onScreen && inner.parentElement && getComputedStyle(inner).position !== 'fixed'; inner = inner.parentElement) {
          if (getComputedStyle(inner.parentElement).overflowY === 'visible') continue
          const shown = inner.parentElement.getBoundingClientRect()
          onScreen = x >= shown.left && x <= shown.right && y >= shown.top && y <= shown.bottom
        }
        return { x, y, middle: point === 0, across: point < 3, onScreen, own: !!at && el.contains(at), on: describe(at) }
      })
    })
  }, toTheLowerEdge)
  const place = (hit: Hit) => `${Math.round(hit.x)},${Math.round(hit.y)}`

  /** `part` as it stands: wherever one of its points is on screen, a press there is its own. */
  const reachAsItStands = async (part: Locator, name: string) => {
    await still(part, name)
    const standing = (await hits(part, false)).filter(hit => hit.onScreen)
    for (const hit of standing) expect(hit.own, `${name}, as it stands: a press at ${place(hit)} lands on ${hit.on}`).toBe(true)
    if (standing.length) checked.asItStands++
  }
  /**
   * `part` scrolled to the lower edge of the window: its middle and its two ends are on screen, and
   * a press at each of its points that is on screen is its own (the upper edge of a part taller
   * than the window is above it). Returns its middle.
   */
  const reachAtTheLowerEdge = async (part: Locator, name: string) => {
    const lowered = await hits(part, true)
    expect(lowered.length, `${name} has a box`).toBeGreaterThan(0)
    for (const hit of lowered) {
      const where = `${name}, scrolled to the lower edge of the window`
      if (hit.across) expect(hit.onScreen, `${where}: ${place(hit)} is not on screen`).toBe(true)
      if (hit.onScreen) expect(hit.own, `${where}: a press at ${place(hit)} lands on ${hit.on}`).toBe(true)
    }
    checked.atTheLowerEdge++
    return lowered.find(hit => hit.middle)
  }
  const reach = async (part: Locator, name: string) => {
    await reachAsItStands(part, name)
    return reachAtTheLowerEdge(part, name)
  }
  /** Both, and then a real press at the middle, where the part then is: a click of the mouse, or a tap on a touch screen. */
  const press = async (part: Locator, name: string, stopped = false) => {
    const at = await reach(part, name)
    await part.evaluate((el, stopped) => {
      const walk = (window as unknown as { walk: Walk }).walk
      walk.wanted = { part: el, stopped }
      walk.landed = null
    }, stopped)
    if (hasTouch) await page.touchscreen.tap(at.x, at.y)
    else await page.mouse.click(at.x, at.y)
    await expect.poll(() => page.evaluate(() => (window as unknown as { walk: Walk }).walk.landed),
      `${name}: where the press at ${place(at)} landed`).toMatchObject({ own: true })
    checked.pressed++
    // The mouse goes on, as a visitor's does. Left on Reset, or on the Fan Art toggle, it keeps
    // their tooltip up. With Reset at the lower edge of the window its tooltip has no room under
    // it and is drawn above it, over the "Bird display" field, where it takes the field's presses
    // (known: the tooltip goes when the mouse does).
    if (!hasTouch) await page.mouse.move(0, 0)
    // A tap brings such a tooltip up as well, for a tenth of a second: the browser sends a
    // mouse's events after a tap, and the tests' phone has a desktop's user agent, by which
    // Material shows a tooltip to a mouse (with a phone's user agent a tap brings none). The
    // tooltip is on the page before the press is heard, so the walk goes on when none is left.
    await expect(page.locator('mat-tooltip-component')).toHaveCount(0)
  }
  const picture = async (state: string) => {
    if (!PICTURES) return
    const { width, height } = page.viewportSize()
    await page.screenshot({ path: `${PICTURES}/first-visit-${state}-${width}x${height}.png`, scale: 'css' })
  }

  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  // The plates whose scan is under a licence that asks for credit, by the build's own file of
  // credits (the test asks for it, not the page): their credits have a second link, and a third
  // where the credit names the licence the picture is offered under.
  const credits: Record<string, { licence?: { offered?: unknown } }> =
    (await (await page.request.get('assets/data/plates.json')).json()).plates
  const underLicence = Object.keys(credits).filter(id => credits[id].licence)
  const offeredToo = underLicence.filter(id => credits[id].licence.offered)

  // The field, in the open panel, with what stands beside it. It counts as its whole form field:
  // a press on its label is a press on the field. Reset leaves the field where it is and what it
  // says as it is. While the site has the Fan Art Pack filter its toggle stands before the field:
  // it is pressed on, and Reset puts it back. Hidden, it is not in the panel.
  const field = page.locator('.assetPack-select')
  const fanArt = page.locator('.fan-art-toggle')
  await openFilters(page)
  await page.evaluate(() => document.fonts.ready)
  await reach(field, 'the "Bird display" field')
  await picture('field')
  await expect(fanArt, 'the Fan Art toggle is in the panel').toHaveCount(FAN_ART_FILTER ? 1 : 0)
  if (FAN_ART_FILTER) {
    await press(fanArt, 'the Fan Art Pack toggle')
    await expect(fanArt).toHaveAttribute('aria-pressed', 'true')
  }
  await press(page.getByRole('button', { name: 'Reset all filters' }), 'Reset')
  if (FAN_ART_FILTER) await expect(fanArt).toHaveAttribute('aria-pressed', 'false')
  await expect(packField(page)).toHaveText(PLATES_NAME)

  // Its list. Each option is chosen by a press of its own: the silhouettes and the plates open
  // nothing, Robbie's birds open their note.
  const options = page.getByRole('option')
  const note = packNote(page)
  const names = ['Silhouettes', 'Robbie\'s birds', PLATES_NAME]
  for (const name of names) {
    await press(field, 'the "Bird display" field')
    await expect(options).toHaveText(names)
    if (name === names[0]) {
      for (const [at, option] of (await options.all()).entries()) await reach(option, `the option "${names[at]}"`)
      await picture('list')
    }
    await press(page.getByRole('option', { name, exact: true }), `the option "${name}"`)
    await expect(options).toHaveCount(0)
    await expect(packField(page)).toHaveText(name)
    if (name === 'Robbie\'s birds') {
      await expect(note).toContainText('This fan art is drawn by Robbie')
      await reach(note.getByRole('button', { name: 'Close' }), 'the note of Robbie\'s birds: Close')
      await picture('note')
      await press(note.getByRole('button', { name: 'Close' }), 'the note of Robbie\'s birds: Close')
      await expect(note).toHaveCount(0)
    }
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  const list = creditsList(page)

  // The cards, with the filters as a visit begins (closed in a narrow window, where they stand in
  // the list's place while they are open): every card of the first 18 that shows a plate. All of
  // them as they stand first, because scrolling to one moves the others.
  // (No beak filter is on, so no card draws its printed beak direction: e2e/beak-mark.spec.ts
  // presses that mark on a first visit.)
  await showList(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  // A card of the list is painted once it has been near the screen, and on a phone a visit begins
  // with some of the first 18 far from it: of their nine rows five are near, with a card's name
  // under each card. So the cards that still wait are brought near once, by a scroll to the
  // eighteenth, and the page is put back to its top: the walk then has every card of the first 18
  // that has a plate, at every size. The list takes its next cards at that scroll, under the
  // first 18, which stay where they stood.
  const waiting = () => page.locator('.card-grid .card-tile:nth-child(-n+18) .content-wrapper')
    .evaluateAll(cards => cards.filter(card => !/\/cards\/birds/.test(card.getAttribute('style') ?? '')).length)
  if (await waiting()) {
    const tops = () => page.locator('.card-grid .card-tile:nth-child(-n+18)')
      .evaluateAll(tiles => tiles.map(tile => Math.round(tile.getBoundingClientRect().top + scrollY)))
    const stood = await tops()
    await page.locator('.card-grid .card-tile:nth-child(18)').scrollIntoViewIfNeeded()
    await expect.poll(waiting, 'cards of the first 18 that still wait for their picture').toBe(0)
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
    expect(await tops(), 'where the first 18 cards stand, after the scroll to the eighteenth and back').toEqual(stood)
  }
  await expect(platesInGrid(page).first()).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  // Of the first 18, which a visit begins with (the list has grown on the way here where it was
  // scrolled), the cards that are painted with a plate.
  const withPlate = page.locator('.card-grid .card-tile:nth-child(-n+18) mat-card')
    .filter({ has: page.locator('.content-wrapper[style*="birds-plates/"]') })
  const cards = await Promise.all((await withPlate.all()).map(async card => ({
    card,
    name: await card.getAttribute('aria-label'),
    id: /birds-plates\/(\d+)\.webp/.exec(await card.locator('.content-wrapper[style*="birds-plates/"]').getAttribute('style'))[1],
  })))
  expect(cards.length, 'cards of the first 18 that show a plate').toBeGreaterThan(3)
  await picture('cards')
  for (const { card, name } of cards) await reachAsItStands(card, `the card of the ${name}`)
  for (const { card, name } of cards) await reachAtTheLowerEdge(card, `the card of the ${name}`)

  // A press on the card opens the card's page. On the page: the plate, which takes its press and
  // does nothing with it, the link to the scan's page and the button to the list of credits.
  const sheet = page.getByRole('dialog').filter({ has: page.locator('.card-page') })
  const opened = async (name: string) => {
    await expect(sheet.locator('app-bird-card .title')).toHaveText(name)
    await expect(credit(sheet).locator('.credit')).not.toBeEmpty()
    await expect(sheet.locator('.rail.links-pending')).toHaveCount(0)
    await page.evaluate(() => document.fonts.ready)
  }
  await press(cards[0].card, `the card of the ${cards[0].name}`)
  await opened(cards[0].name)
  await press(pagePlate(sheet).locator('.frame'), 'the page: the plate')
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await press(credit(sheet).locator('.source').getByRole('link'), 'the page: the link to the scan\'s page', true)
  await picture('page')
  // The list of credits the page leads to: the links to the scans' pages in its first two rows,
  // which a press must find and must not follow, and Close. A row whose scan is under a licence
  // has a link to the licence's text as well: the list has one for every such credit, and one more
  // for every such credit that names the licence its picture is offered under, and the
  // first of them is pressed the same way.
  await press(credit(sheet).getByRole('button', { name: CREDITS_NAME }), 'the page: "Plate credits"')
  await expect(list.locator('li').nth(1)).toBeVisible()
  await picture('credits')
  for (const row of [0, 1]) {
    await press(list.locator('li').nth(row).locator('.source').getByRole('link'), `the list of credits: the link of row ${row + 1}`, true)
  }
  const licences = list.locator('li .licence').getByRole('link')
  await expect(list.locator('li .licence'), 'rows of the list of credits with a licence\'s line').toHaveCount(underLicence.length)
  await expect(list.locator('li .licence a.offered'), 'links in the list of credits to the licence a picture is offered under')
    .toHaveCount(offeredToo.length)
  await expect(licences, 'links to a licence\'s text in the list of credits').toHaveCount(underLicence.length + offeredToo.length)
  if (underLicence.length) await press(licences.first(), 'the list of credits: the first link to a licence\'s text', true)
  await press(list.getByRole('button', { name: 'Close' }), 'the list of credits over the page: Close')
  await expect(list).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // A second page, opened by a press on the card itself: the first of these cards whose scan is
  // under a licence, where one is, and the last card otherwise. Under such a plate the credit has
  // the link to the licence's text, and after it the link to the licence its picture is offered
  // under where its credit names one.
  const second = cards.find(({ id }) => underLicence.includes(id)) ?? cards[cards.length - 1]
  await press(second.card, `the card of the ${second.name}`)
  await opened(second.name)
  const licence = credit(sheet).locator('.licence').getByRole('link')
  const licensed = underLicence.includes(second.id)
  await expect(licence, `links to a licence's text under the plate of the ${second.name}`)
    .toHaveCount(licensed ? (offeredToo.includes(second.id) ? 2 : 1) : 0)
  if (licensed) {
    await press(licence.first(), 'the page: the link to the licence\'s text', true)
    await picture('licence')
  }
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  expect(context.pages().length, 'tabs: a press on a link to a scan was not followed').toBe(1)
  // The last pick was the plates, which are stored as nothing.
  expect(await context.cookies(), 'cookies kept at the end of the way').toEqual([])
  return checked
}

for (const [width, height] of [[1280, 800], [900, 800], [390, 844]]) {
  test(`on a first visit everything the plates add takes its own press, at ${width}x${height}`,
    async ({ page, context, hasTouch, isMobile }) => {
      test.skip(isMobile !== width < 600, 'a phone\'s screen on the phone, the two wide ones on the desktop')
      test.setTimeout(120_000)
      await page.setViewportSize({ width, height })
      const checked = await expectEverythingOfThePackTakesItsPress(page, context, hasTouch)
      // Enough parts were on screen as they stood for that half of the walk to mean something.
      expect(checked.asItStands, 'parts with a point on screen as they stood').toBeGreaterThanOrEqual(15)
      // (The floor was 40 while the walk also tried the beak mark of every card that shows a plate,
      // some fifteen of them, which a card of the list no longer draws without a beak filter.)
      expect(checked.atTheLowerEdge, 'parts tried at the lower edge of the window').toBeGreaterThanOrEqual(25)
      // One of the presses is the Fan Art toggle's, while the site has that filter. The walk made two
      // presses more while the site asked a cookie question: the question's two buttons.
      expect(checked.pressed, 'real presses').toBeGreaterThanOrEqual(FAN_ART_FILTER ? 18 : 17)
    })
}

// A display option, not a filter: the same cards in the same order, and Reset does not undo it.
test('choosing another display changes no search result, and Reset leaves the choice alone', async ({ page }) => {
  const titles = () => tiles(page).locator('.title').allTextContents()
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  await expect(platesInGrid(page).first()).toBeVisible()
  const before = { titles: await titles(), birds: await birdCount(page) }
  const hawks = async () => {
    await searchBox(page).fill('hawk')
    await expect(tiles(page).first().locator('.title')).toContainText(/hawk/i)
    return { titles: await titles(), birds: await birdCount(page) }
  }
  const hawksBefore = await hawks()

  await choosePack(page, 'Silhouettes')
  expect(await hawks()).toEqual(hawksBefore)
  await searchBox(page).fill('')
  await expect(tiles(page)).toHaveCount(firstPage(page))
  expect({ titles: await titles(), birds: await birdCount(page) }).toEqual(before)
  await expect(platesInGrid(page)).toHaveCount(0)

  await openFilters(page)
  // The form's Reset stands under the window here, so the press first brings the page down to it,
  // past where the list begins. The list then begins anew and the page is brought up to it, which is
  // a scroll near the list's end: the list may take its second page with it. So the list is held to
  // being the whole list from its first card, in whole pages, and not to its first page alone.
  await page.getByRole('button', { name: 'Reset all filters' }).click()
  await expect.poll(async () => (await titles()).slice(0, before.titles.length), 'the list\'s first page after Reset').toEqual(before.titles)
  expect(await birdCount(page), 'birds in the list after Reset').toBe(before.birds)
  expect([firstPage(page), 2 * firstPage(page)], 'cards in the list after Reset: one page, or two').toContain(await tiles(page).count())
  await expect(platesInGrid(page)).toHaveCount(0)
  await expect(packField(page)).toHaveText('Silhouettes')
  await openPackList(page)
  await expect(page.getByRole('option', { selected: true })).toHaveText('Silhouettes')
})

test('the credits list names every plate, with its artist, who made its scan, its source, its ground and its scan\'s page', async ({
  page, context, request,
}) => {
  const manifest = (await (await request.get('assets/data/plates.json')).json()).plates
  const count = Object.keys(manifest).length
  expect(count).toBeGreaterThan(300)

  // A list of one card, of a bird without a plate: the footer is in reach, and no card behind the list shows a plate.
  const seen = watch(context)
  await page.goto(`./?find=${encodeURIComponent(BOOBY.scientific)}`)
  await expect(tiles(page)).toHaveCount(1)
  await footerCredits(page).click()

  const dialog = creditsList(page)
  await expect(dialog.getByRole('heading', { name: CREDITS_NAME })).toContainText(`(${count})`)
  await expect(dialog.locator('li')).toHaveCount(count)
  // What the pictures are, where the scans come from and how they were fetched, and why some are held back.
  await expect(dialog.locator('.plate-credits > p')).toHaveText(LIST_ABOUT)
  // A plate whose page names the library that made the scan: the library, then the source, which is the link.
  const row = dialog.locator('li').filter({ has: page.locator('.bird', { hasText: new RegExp(`^${CONDOR.name}$`) }) })
  await expect(row.locator('.credit')).toHaveText(CONDOR.credit)
  await expect(row.locator('.source')).toHaveText(scanLine(text => text, CONDOR.scanBy))
  await expect(row.locator('.ground')).toHaveText(CONDOR.ground)
  await expect(row.getByRole('link')).toHaveText('Wikimedia Commons')
  await expect(row.getByRole('link')).toHaveAttribute('href', CONDOR.scan)
  // One whose page names nobody: the source alone.
  const byNobody = dialog.locator('li').filter({ has: page.locator('.bird', { hasText: new RegExp(`^${ROBIN.name}$`) }) })
  await expect(byNobody.locator('.source')).toHaveText(sourceLine(text => text))
  await expect(byNobody.locator('.ground')).toHaveText(ROBIN.ground + ROBIN.detail)
  await expect(byNobody.locator('.edited')).toHaveCount(0)
  // A plate that this site edited after the cut: what was done, after where the scan is from and before the ground.
  const byArtist = dialog.locator('li').filter({ has: page.locator('.bird', { hasText: new RegExp(`^${BITTERN.name}$`) }) })
  await expect(byArtist.locator('.source')).toHaveText(scanLine(text => text, BITTERN.scanBy))
  await expect(byArtist.locator('.edited')).toHaveText(BITTERN.edited)
  await expect(byArtist.locator('.ground')).toHaveText(BITTERN.ground + BITTERN.detail)
  await expect(byArtist.locator('span')).toHaveClass(['bird', 'credit', 'source', 'edited', 'ground'])
  // A plate from a book at the Internet Archive: the library its record names, then the Archive,
  // which is the link to the leaf; and after its ground the sentence that ground has beside it.
  const fromABook = dialog.locator('li').filter({ has: page.locator('.bird', { hasText: new RegExp(`^${WOODPECKER.names.en}$`) }) })
  await expect(fromABook.locator('.source')).toHaveText(scanLine(text => text, WOODPECKER.scanBy, ARCHIVE))
  await expect(fromABook.locator('.ground')).toHaveText([WOODPECKER.ground, ...inEnglish(WOODPECKER.facts)])
  await expect(fromABook.locator('.fact'))
    .toHaveText('The source notes a copyright of 1855 in its record of the book and says nothing else about rights.')
  await expect(fromABook.getByRole('link')).toHaveAttribute('href', WOODPECKER.scan)
  // A plate that is held back is not in the list.
  const held = page.locator('.bird', { hasText: new RegExp(`^${HELD_BACK.names.en}$`) })
  await expect(dialog.locator('li').filter({ has: held })).toHaveCount(0)

  // Every row: the bird, who made the plate and when, the source by name with a link to the scan's
  // own page that opens in a new tab, and the ground. The link's text and address are the file's.
  const rows = await dialog.locator('li').evaluateAll(items => items.map(item => ({
    bird: item.querySelector('.bird')?.textContent.trim() ?? '',
    credit: item.querySelector('.credit')?.textContent.trim() ?? '',
    source: item.querySelector('.source a')?.textContent.trim() ?? '',
    line: item.querySelector('.source')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
    ground: item.querySelector('.ground')?.textContent.trim() ?? '',
    // What the row says its plate stands on: its lines of a ground, and the first link of its licence's line.
    grounds: Array.from(item.querySelectorAll('.ground')).map(line => line.textContent.trim())
      .filter(line => line.startsWith('Public domain: ')),
    licence: item.querySelector('.licence a:not(.offered)')?.textContent.trim() ?? '',
    licenceHref: item.querySelector('.licence a:not(.offered)')?.getAttribute('href') ?? '',
    href: item.querySelector('a')?.getAttribute('href') ?? '',
    target: item.querySelector('a')?.getAttribute('target') ?? '',
  })))
  const written = Object.values(manifest) as {
    artist: string, work?: string, year: string, source: string, scan?: string, page: string, rights?: string, noticeYear?: number,
    nameOfAnother?: string, ground?: string, licence?: { name: string, version: string, url: string }, notes?: { kind: string }[]
  }[]
  expect(rows.filter(r => !r.bird)).toEqual([])
  expect(rows.map(r => r.credit).sort()).toEqual(written.map(c => [c.artist, c.work, c.year].filter(Boolean).join(' · ')).sort())
  expect(rows.map(r => r.source).sort()).toEqual(written.map(c => c.source).sort())
  // Who made the scan, in the rows whose credit names one, and in no other.
  expect(written.filter(c => c.scan).length, 'plates whose credit names who made the scan').toBeGreaterThan(0)
  expect(written.filter(c => !c.scan).length, 'plates whose credit names nobody').toBeGreaterThan(0)
  expect(rows.map(r => r.line).sort()).toEqual(written.map(c => c.scan ? `Scan: ${c.scan}, via ${c.source}` : `Source: ${c.source}`).sort())
  expect(rows.map(r => r.href).sort()).toEqual(written.map(c => c.page).sort())
  // Both sources are in the list, and the sentence about rights is in the rows whose credit has it and in no other:
  // that the source notes a copyright of long ago and nothing else, with the year, or that it states no rights.
  for (const source of ['Wikimedia Commons', ARCHIVE])
    expect(written.filter(c => c.source === source).length, `plates from ${source}`).toBeGreaterThan(50)
  const aboutRights = written.filter(c => c.rights)
    .map(c => c.rights === 'notice' ? noticeOf(c.noticeYear)(text => text) : RIGHTS_NONE)
  expect(aboutRights.length, 'plates whose source gives no statement of rights').toBeGreaterThan(0)
  expect(aboutRights.join(' '), 'a notice without its year').not.toMatch(/[{}]|undefined/)
  const sentences = (await dialog.locator('li .fact').allTextContents()).map(text => text.trim())
  const said = sentences.filter(text => / rights\b/.test(text))
  // A note's sentence that speaks of rights is in the rows whose credit has such a note, and in no other.
  expect(said.sort()).toEqual([...aboutRights, ...notesOnRights(written)].sort())
  // And the sentence that a book's name for the bird was first given to another bird, in the rows whose credit names such a name.
  const otherNames = written.filter(c => c.nameOfAnother).map(c => namedAs(c.nameOfAnother)(text => text))
  expect(otherNames.length, 'plates whose book gives the bird a name that was first another bird\'s').toBeGreaterThan(0)
  expect(sentences.filter(text => / another bird\.$/.test(text)).sort()).toEqual(otherNames.sort())
  // What each row says its plate stands on (answered on 14 December 2026), by the build's file of credits: a row
  // whose credit claims a ground states it, and a row whose credit claims none states no ground and names the
  // licence its plate stands on, the licence's name being the link to its text. A credit with neither is none.
  const creditOf = new Map(written.map(c => [c.page, c]))
  const onAGround = rows.filter(r => creditOf.get(r.href)?.ground)
  const onALicenceAlone = rows.filter(r => !creditOf.get(r.href)?.ground)
  expect(onAGround.length, 'plates that stand on a ground').toBeGreaterThan(300)
  expect(onAGround.filter(r => !r.ground.startsWith('Public domain: ') || r.grounds.length !== 1)).toEqual([])
  expect(onALicenceAlone.filter(r => {
    const licence = creditOf.get(r.href)?.licence
    return !licence || r.grounds.length > 0 || r.licence !== `${licence.name} ${licence.version}` || r.licenceHref !== licence.url
  })).toEqual([])
  expect(rows.filter(r => !r.href.startsWith('https://') || r.target !== '_blank')).toEqual([])
  expect(new Set(rows.map(r => r.href)).size, 'one scan per bird').toBe(count)

  await page.waitForLoadState('networkidle')
  // The one card behind the list is of a bird without a plate.
  expect(seen.plates, 'the list is text: it loads no picture').toEqual([])
  expect(seen.sources).toEqual([])
})

// ngsw.json is downloaded by every visitor's service worker. The plates are not in its list of
// hashed files; they are a data group, cached as they are seen.
test('the service worker does not list the plates for every visitor', async ({ request }) => {
  const ngsw = await (await request.get('ngsw.json')).json()
  expect(Object.keys(ngsw.hashTable).filter(url => url.includes('birds-plates'))).toEqual([])
  expect(Object.keys(ngsw.hashTable).some(url => url.includes('/assets/cards/birds/'))).toBe(true)

  const group = ngsw.dataGroups.find(data => data.name === 'plates')
  expect(group, 'a data group for the plates').toBeTruthy()
  expect(group.patterns.some(pattern => new RegExp(pattern).test('/wingsearch/assets/cards/birds-plates/3.webp'))).toBe(true)
  expect(group.patterns.some(pattern => new RegExp(pattern).test('/wingsearch/assets/cards/birds/3.webp'))).toBe(false)
})
