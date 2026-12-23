// The page of a card (src/app/bird-card/bird-card-detail) has three things that no spec in the
// browser can hold, because they are about files beside the app:
//
// - Its words. Every string the page hands to the translation is a row of the `Other` sheet in
//   every language's workbook, so a translator is shown it; and the heading over what the card
//   says, "The card in words", is translated in every language. The bar hands over five ("Back", the
//   pair's two buttons and the pair's name, and the name of its link to the list), and the sign of
//   a page that waits one, its line.
// - Its plate. Where the site has a historical plate for a card, the page shows it to every
//   visitor, whatever they chose for the cards, and asks for the picture only when it comes into
//   view (page-plate.spec.ts). The service worker must not fetch plates ahead of time either: they
//   are a picture for each card, like the birds' own, and are kept once a visit has shown them.
//   This is held on the addresses the page asks for, for a bird and a hummingbird card. The words
//   of a plate's credit are rows that come with the plates: they are asked for while the site has
//   one.
// - Its inks. Every colour of the page's frame and of the parts that are dressed with it is a token
//   of the site's look, and none is written out. A component's stylesheet cannot read another's, so
//   each part of the page that sets running text writes the page's measure again, and each is held
//   to the page's value here.
// Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const LANGUAGES = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''));
const other = language => JSON.parse(read(`src/assets/data/i18n/${language}.json`)).other;

// ---- the words ----

// What the page draws its words with: a text a template of the page hands to the lookup
// (`appWords="…"` and the other ways of src/app/words.directive.ts, or `words('…')`), the power's
// opening words, which the page takes from a table by the power's colour, and the line of the sign
// a page shows while it waits, which the sign takes from a constant.
const BAR = 'src/app/bird-card/card-page-bar/card-page-bar.component.html';
const SIGN = 'src/app/bird-card/card-page-sign/card-page-sign.component.html';
const TEMPLATES = [
  'src/app/bird-card/bird-card-detail/bird-card-detail.component.html',
  BAR,
  // The head: the kind of card, its set and the card's name.
  'src/app/bird-card/card-page-head/card-page-head.component.html',
  SIGN,
  'src/app/bird-card/card-tiles/card-tiles.component.html',
  // The line about the beak of a bird's Fan Art Pack card, under what the card says in words.
  'src/app/bird-card/pack-beak/pack-beak.component.html',
  // The "Fan art" part.
  'src/app/fan-art/fan-art.component.html',
];
const PLATE_TEMPLATE = 'src/app/page-plate/page-plate.component.html';
const wordsOf = file => [
  ...[...read(file).matchAll(/words\('((?:[^'\\]|\\.)+)'\)/g)].map(([, text]) => text.replace(/\\'/g, '\'')),
  ...[...read(file).matchAll(/\sapp(?:Words|Alt|Label|Tip|Sentence)="([^"]+)"/g)].map(([, text]) => text),
];
const powerTitles = [...read('src/app/store/card-words.ts').match(/POWER_TITLES[^=]*=\s*\{([^}]+)\}/)[1].matchAll(/'([A-Z ]+)'/g)].map(([, text]) => text);
const signLine = read('src/app/bird-card/card-page-sign/card-page-sign.component.ts').match(/export const LOADING = '((?:[^'\\]|\\.)+)'/)?.[1];
const WORDS = [...new Set([...TEMPLATES.flatMap(wordsOf), ...powerTitles, signLine])];

// The words of a plate's credit: the ones its template hands over, and the grounds, which it takes
// from a table whose texts are marked `phrase('…')`.
const plateService = read('src/app/plates/plates.service.ts');
const grounds = [...plateService.match(/GROUND_TEXT[^=]*=\s*\{([\s\S]+?)\n\}/)[1].matchAll(/:\s*(?:phrase\()?((?:'(?:[^'\\]|\\.)*'\s*\+?\s*)+)/g)]
  .map(([, joined]) => [...joined.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(([, part]) => part).join(''));
// And the six sentences a ground can have after it, which the credit takes from six constants.
const facts = [...plateService.matchAll(/export const (?:RIGHTS_NONE|RIGHTS_NOTICE|ARTIST_DIED|NAME_OF_ANOTHER|PRINTED_NAME|SHOWS_FEMALE) = (?:phrase\()?'((?:[^'\\]|\\.)+)'/g)]
  .map(([, text]) => text);
// And the sentences of a credit's notes, which say what is not known of a plate and how a name is tied, from their
// constants. Some have an apostrophe, which the code writes with a backslash before it.
const notes = [...plateService.matchAll(/export const NOTE_[A-Z_]+ =\s+phrase\('((?:[^'\\]|\\.)+)'\)/g)].map(([, text]) => text.replace(/\\(.)/g, '$1'));
const PLATE_WORDS = [...new Set([...wordsOf(PLATE_TEMPLATE), ...grounds, ...facts, ...notes])];
// Whether the site has plates: the entry of extra-assets.json the page reads.
const hasPlates = 'plates' in JSON.parse(read('src/assets/data/extra-assets.json'));

test('the page takes its words from the translation, and the test finds them', () => {
  assert.equal(LANGUAGES.length, JSON.parse(read('i18n/languages.json')).length - 1, 'a language file for every language of the list but English');
  for (const word of ['The card in words', 'Back', 'Card', 'Bird', 'Loading…', 'Beak direction', 'Neither', 'Fan Art card', 'Regular card',
    'The beak filter uses the regular card.', 'Fan art', 'No fan art for this bird yet.', 'WHEN ACTIVATED', 'GAME END'])
    assert.ok(WORDS.includes(word), `"${word}" is no longer among the page's words: ${WORDS.join(' | ')}`);
  for (const word of ['Source', 'Also on the plate', 'Public domain: the artist died more than 100 years ago',
    'Public domain: published more than 140 years ago, and the source states that its author died more than 70 years ago'])
    assert.ok(PLATE_WORDS.includes(word), `"${word}" is no longer among the words of a plate's credit: ${PLATE_WORDS.join(' | ')}`);
  assert.equal(grounds.length, 8, `the eight grounds: ${grounds.join(' | ')}`);
  assert.deepEqual(facts, ['The source states no rights in its record of the book.',
    'The source notes a copyright of {year} in its record of the book and says nothing else about rights.', '{artist} died in {year}.',
    'The book names this bird {name}, a name that was first given to another bird.', 'The plate names this bird {name}.',
    'The plate shows the female.'],
    'the six sentences a ground can have after it');
  assert.deepEqual(notes, ['The page of this plate says that it shows another bird than this card\'s: {bird}.',
    'The scan ends before the bird does, and what is beyond its edge is not shown: {part}.',
    'The plate shows the female alone, which was read from her plumage because neither the plate nor its page says so.',
    'The print names its maker in a line that could not be read for certain, so the credit names the {role} its page gives.',
    'The print names its maker in a line that could not be read for certain, so the credit names the {role} its page gives; the letters that two readings of that line are both sure of fit none of the names in the credit.',
    'The sheet letters a male and a female, and nothing that was read says which of the two this picture shows.',
    'The print\'s small lettering where a print names its maker could not be read, so the credit names the {role} its page gives.',
    'Beside the line that names who drew it, the print has small lettering where such a print names its {craft}. The name in it could not be read for certain and is not given, so the credit names only the one who drew the plate.',
    'The plate letters this bird {name}, a name that Wikispecies, which volunteers write, lists for this card\'s bird.',
    'The plate letters this bird {name}, and the page of this plate gives it this card\'s scientific name.',
    'The plate letters this bird {name}, and the page of this plate files it under this card\'s bird.',
    'The plate letters this bird {name}, and its own book also gives it this card\'s scientific name.',
    'The plate bears no name. Its book names the bird {name}, which Wikispecies, written by volunteers, lists for this card\'s bird.',
    'The plate letters this bird {name}, and Wikispecies, which volunteers write, lists for this card\'s bird the name {listed}, which differs from the plate\'s by one letter at its end.',
    'The page of this plate names it {older}, which Wikispecies, which volunteers write, lists for this card\'s bird.',
    'The page of this plate names it {older}, which Wikispecies, which volunteers write, lists for this card\'s bird and says was also used for another bird, {another}.',
    'No signature and no maker\'s line was found on the picture, so the credit names the {role} its page gives.',
    'No signature and no maker\'s line was found on the picture. The credit names the one its page names, and that page does not say who drew it.',
    'The picture shows a painting and comes from a later publication, which its page names as its source; the page names nobody who made this picture of the painting.',
    'The date in the credit is that of the {of} the plate is from, as its page gives it; when the plate itself was printed was not read.',
    'The date in the credit is that of the {of} the plate is from, as its page gives it, and the plate\'s public-domain ground rests on it; when the plate itself was printed was not read.',
    'The date in the credit is that of the {of} the plate is from, as its page gives it; the plate letters a year of its own, which two readings do not give alike.',
    'The page of this plate gives a second year, {other}, beside the one in the credit, and nothing that was read says which of the two is the plate\'s own.',
    'The plate letters no name of a bird. Its page names the bird {name}, and Wikispecies, which volunteers write, gives that name and this card\'s scientific name for one species.',
    'The plate letters no name of a bird. Its page names the bird {name}, and only categories of Wikimedia Commons, which volunteers keep, tie that name to this card\'s scientific name.',
    'The print\'s caption is no name of this card\'s bird. A name written by hand on its mount, {name}, is set equal to this card\'s scientific name by the page of another file of Wikimedia Commons; the page of this plate gives other names: {names}.',
    'The print letters "{line}" for its {did}. No page that was read names that one, and the credit names the one the page of this plate gives.',
    'The print letters the species alone, {name}, and shows that species. This card is one race of it, and nothing that was read says which race the painted bird is.',
    'The print letters the species alone, under an older name, {older}, which Wikispecies, which volunteers write, lists for {name}, and shows that species. This card is one race of it, and nothing that was read says which race the painted bird is.',
    'The plate letters this bird {name}, and its own book names it {book}. The page of another file of Wikimedia Commons, which volunteers write, gives that name as an older name of the bird it names by this card\'s scientific name; the tie rests on that one page.',
    'The plate letters this bird {name}, and its own book names it {book}. The page of another file of Wikimedia Commons, which volunteers write, gives {older}, which differs from the book\'s name by one letter at its end, as an older name of the bird it names by this card\'s scientific name; the tie rests on that one page.',
    'The plate letters no name of a bird, only its number, {number}. The text of its own book names the bird of that plate {book}. The page of another file of Wikimedia Commons, which volunteers write, gives that name as an older name of the bird it names by this card\'s scientific name; the tie rests on that one page.',
    'The plate letters no name of a bird, only its number, {number}. The text of its own book names the bird of that plate {book}. The page of another file of Wikimedia Commons, which volunteers write, gives {older}, which differs from the book\'s name by one letter at its end, as an older name of the bird it names by this card\'s scientific name; the tie rests on that one page.',
    'The plate shows a young bird, which was read from its plumage because neither the plate nor its page says so.',
    'The plate letters this bird {word} and a second word, which could not be read for certain and is not the second word of this card\'s scientific name; the page of this plate gives it this card\'s scientific name.',
    'The plate letters this bird {name}. A second book lists this plate under that name, beside the name {older}, whose second word is the second word of this card\'s scientific name. This card\'s scientific name as it is written today stands in neither book.',
    'The title under the picture was read only in part: {pieces}. The page of this scan names no bird. The name in full is from the page of another file of Wikimedia Commons, which volunteers write; that page gives its source as {source}.',
    'The page of this scan names no artist, and the line under the picture where such a print names who drew it could not be read. The credit\'s artist and the year of that artist\'s death are from the page of another file of Wikimedia Commons, which volunteers write; that page gives its source as {source}.',
    'The plate letters this bird {name}. Its own book gives {earlier} as the bird\'s earlier name, and Wikispecies, which volunteers write, lists that name for this card\'s bird; neither the plate nor its book has this card\'s scientific name.',
    'The plate letters {name} as its {did}. The years in the credit are those that Wikimedia Commons, which volunteers write, gives for the person the credit names, whose page there lists the lettered name as another name of that person; no page of the plate\'s book says that the two are one person.',
    'The plate letters its {did} and nobody as having drawn it; who drew the picture is not said.',
    'The plate letters its {did} and nobody as having drawn it; who drew the picture and who coloured the print is not said.',
    'The plate letters this bird {name}. The page of this plate files it under this card\'s bird, and its structured data, which says of itself that it was inferred, says that it shows that bird; no page that was read says in a sentence that the lettered name is this card\'s bird.',
    'The plate letters this bird {name}. The page of this plate files it under this card\'s bird, and its structured data, which says of itself that it was inferred, says that it shows that bird; the same data also names another bird, {another}, under the lettered name, and no page that was read says in a sentence that the lettered name is this card\'s bird.',
    'The plate bears small initials {where}. Two readings do not give them alike, so they are not quoted here, and whose they are is not known.',
    'The plate letters this bird {name} and no scientific name. What ties it to this card\'s bird is one category: the page that Wikimedia Commons, which volunteers write, has for a picture of this same leaf of the book is filed under this card\'s scientific name. Nothing in print that was read gives the bird this card\'s name.',
    'The page of this plate gives its year with a day and an hour that are those of the data stored in the picture file; the plate\'s own year was read nowhere else.',
    'The page of this plate shows data stored in the picture file ({rows}) and says nothing of a change to the picture.',
    'The data stored in the picture file name {file}; they were read from the file itself, since the page of this plate shows no table of them, and that page says nothing of a change to the picture.',
    'The plate letters this bird {name}. A printed catalogue of bird names has a name of this print in one list of names with {first}, which Wikispecies gives as the name this card\'s species was first described under. The page of the scan names another species for the print, {other}. The catalogue is quoted as a machine read its scan, the last step rests on Wikispecies, which volunteers write, and no present-day authority was asked.',
    'The page of this plate dates the print only between {from} and {to}, and the one year is not known. The year in this credit is no year of the print: it is the year the page gives for the death of {who}, whom it names as an artist.',
    'The page of this plate names no one who drew it. The drawing is signed {name}, and the credit names the one of that name whose own page at Wikimedia Commons was read for who that was and for the year of death.',
    'The page of this plate states a dedication to the public domain (CC0) by {holder}, the institution the file comes from. The plate does not stand on that dedication: it stands on its own ground, which this credit gives.',
    'The page of this plate states {stated} in its licence box, and the review of the file there says that this licence was confirmed at the place the file came from. The description that came with the file names another version, {described}. This credit gives the licence of the box and of the review.',
    'Beside the line of the one this credit names, the print letters its {did} in small lines that were each read with a letter in doubt. The credit names nobody from those lines.',
    'The print has two small lines under its picture, and neither was read for certain; one of them is its {did}\'s. The credit names the one whom the page of this plate names as having drawn it.',
    'The date in the credit is the one its page gives; that page does not say whether it is the year of the plate itself or of the volume the plate is in, and the print letters no year.',
    'This picture is figure {figure} of the {figures} on its sheet; the print letters the others with other names, and it was not read which of them are races of this card\'s bird and which are another kind of bird.',
    'The page of this plate names {author} as its author and describes that one as "{called}"; it does not say what that one did for this plate. A small line on the print, which two readings take for a printer\'s line, could not be read for certain. Who drew the bird is not known.',
    'The sheet shows two birds of two kinds and letters a name for each, on two lines without figure numbers. The picture shows the {figure} bird, which is taken for this card\'s bird by the order of the two lines alone: no word that was read says which figure is which. The other bird is not in the picture.',
    'The sheet shows birds of two kinds, and its lettering does not say which figure is which. The picture shows the {figure} bird, which the page of this plate names as this card\'s bird. The other bird is not in the picture.',
    'The sheet shows {birds} birds of {kinds} kinds and letters their names without figure numbers. The picture shows the {figure} bird, which is taken for this card\'s bird by the order of the names and of the figures alone: nothing else on the sheet says which figure is which. The other birds are not in the picture.',
    'The print letters {maker} as its maker, and the credit names that one. The plate\'s own book says that its stones were drawn either by that maker or under that maker\'s direction, so whose hand drew the stone of this plate is not said.',
    'The print letters {maker} as its maker, and the credit names that one. The plate\'s own book says that its stones were drawn either by that maker or under that maker\'s direction, and thanks that maker and an assistant, so whose hand drew the stone of this plate is not said.',
    'The plate letters this bird {name}. The list of names in its own book\'s account of the bird has {under}: the species word of this card\'s scientific name, under another genus and in another spelling. The list was read in the text of the scan as a machine read it; the printed page itself was not read.',
    'The plate\'s own book says that the plate figures a male and a female. The sheet letters neither word, and nothing that was read says which bird is which.',
    'The sheet shows this card\'s bird under the title {title} and, under a title of its own, {other}, a bird of another kind. That bird was left out of this picture.',
    'The plate letters this bird {name}, with the title {title}, and the page of this plate files it under this card\'s bird.',
    'The year in the credit is the one its page gives; that page names, in words, no volume, part or plate number of the work, and none is lettered on the scan, so which part of the work the plate came out in was not read.',
    'The year in the credit is the one its page gives, and the plate\'s public-domain ground rests on it; that page names, in words, no volume, part or plate number of the work, and none is lettered on the scan, so which part of the work the plate came out in was not read.',
    'The sheet shows two birds, by its own legend an adult and a young one. This card names no age and no sex, and which bird is which was not read for certain.',
    'The library\'s record of the scanned book says: "{says}". It does not say which plates, so whether this plate is one of them is not known.',
    'The artist\'s name in this credit is the name its page gives for whoever drew the unsigned sheets of an album; it is not the name of a known person, and who drew this sheet is not known.',
    'The date in the credit is the span of years its page gives for the album the sheet is from; the year in which this sheet was drawn was read nowhere.',
    'A printed catalogue enters this plate under {name}, the name its own book gives it, in the list of names under the heading of one species. The same list has {first}, which Wikispecies gives as the name this card\'s species was first described under. The catalogue is quoted as a machine read its scan, the last step rests on Wikispecies, which volunteers write, and no present-day authority was asked.',
    'The scan cuts off the name printed under this plate, and what is left of its letters settles no word. The leaf of text beside the plate in its own book is headed {heading} and says of its plate: “{says}” The book\'s list of plates has that name as plate {plate}. The book is quoted as a machine read its scan, and the plate\'s own title was not read.',
    'The scan ends in the plate\'s lower margin and cuts off the small line where the plates of this book name who drew them and put them on stone. No letter of it could be read, so the credit names no artist.',
    'The plate letters this bird {name}. A printed catalogue enters this plate under that name in the list of names under the heading of one species, and the same list has {card}, this card\'s scientific name. The plate bears no number: its number is from its volume\'s list of plates. The catalogue is quoted as a machine read its scan, and no present-day authority was asked.',
    'The plate letters this bird {name}. A printed catalogue has that name in the list of names under the heading of one species and cites this plate\'s work there, with its volume {volume}; the same list has {card}, this card\'s scientific name. The plate bears no number, and the number of the plate that the catalogue cites was held against none. The catalogue is quoted as a machine read its scan, and no present-day authority was asked.',
    'The plate also letters the imprint of a firm, {firm}, which put it on stone and coloured it. No year of death was read for the firm, which has none, and who of the firm worked on this stone was read nowhere; so the plate does not stand on the ground of makers who died more than 100 years ago.',
    'The page of this scan names no bird: the scan is page {page} of its book. Beside the figure the print letters the number {number} alone; the text of that number on the same page names the bird {race}, the name of a race of this card\'s species, broken over two lines, and the book\'s table of its birds gives that name with that page. The credit names the card\'s bird and does not say the race.',
    'The figure bears no signature. The credit names the one whom the book\'s title, as the page of this scan gives it, names for the book\'s drawings; the page\'s author field names the one who wrote the book before that one.',
    'The page of this scan gives no date. The year in the credit is the one that the page of the book\'s category at Wikimedia Commons and the record of a scan of a copy of the book at the Internet Archive give for the book; which printing of the book the scan shows was not read.',
    'The data inside the scan\'s file name {library} as the file\'s provider, its source and its author, and hold two addresses on that library\'s site, under the words {under}. The plate is shown on the ground its credit names.',
    'The print\'s small line names the maker as the one who drew the plate and put it on stone. Of the two initials before the name in that line, the second could not be read for certain. The credit names the maker whom the record of the book names with both initials.',
    'The page of this scan says of rights only that no copyright restrictions are known: it does not say that the plate is in the public domain, and it names no licence. The plate is shown because the record of the volume it is from gives its year and its place of publication, in the United States before 1929.',
    'The plate shows {figures} numbered figures of birds. This card\'s bird is the one the print numbers {figure}, the figure that was cut out for this picture; the plate\'s legend calls it “{legend}”.',
    'The picture bears a signature {where}. Two readings of the scan, made apart, did not read it for certain, so it is not quoted, and the credit names nobody.',
    'The plate letters this bird {name}. Its own book gives the plate\'s figures under this card\'s English name, {english}, and calls the bird by either name. The book\'s scientific name for the bird is under another genus, and neither the plate nor its book has this card\'s scientific name. The book is quoted as a machine read its scan.',
    'The record of this plate\'s book states no rights. The print of the journal\'s number that the plate is in carries a copyright line of the volume\'s year, as a machine read its scan. The record of the book names one publisher, and the volume\'s own title page prints another; both give a place in the United States.',
    'The print letters one line of a maker: a firm, {firm}, which put it on stone and coloured it. It letters nobody who drew the bird, so the credit says artist not named, and who drew the bird is not known.',
    'The print letters no word of a sex. The record says that the plate shows the female because the explanation of the plates in its own volume gives the specimen figured under the name the plate letters, {name}, as a female. The entry is taken for this plate\'s by the lettered name and not by the plate\'s number, and the book is quoted as a machine read its scan.',
    'The plate letters this bird {name} and no scientific name. The index of its own book sets that name beside one scientific name, which the text of the scan, as a machine read it, has with a slip in the genus. The picture of the index\'s leaf prints it as this card\'s scientific name; that printed line was read once.',
    'The picture bears a signature {where}. Two readings of the scan, made apart, give pieces of it alike, letter for letter, and each doubts other letters, so it is not given whole. That the picture is by the one the credit names rests on the text of the plate\'s own book, as a machine read its scan, and on the record of that book.',
    'The record of this plate\'s book states that the book is not in copyright. It says in further fields that this rests on a notice of copyright that was seen, with the stated date {date}, and that it is said for the region {region}. The plate itself is shown on the ground its credit names.',
    'The record of this plate\'s book names the book\'s author beside the painter, with the author\'s years, {years}: the author died later than {after}. By the book\'s title page, as a machine read it, the author wrote the book and its illustrations in colour are the painter\'s. Nothing that was read says that the author drew or painted for the book, and the plate\'s ground counts those who painted or drew the plate.',
    'The print letters this bird {name}, which is this card\'s English name, and that name is what ties the plate to its card. The text of the plate\'s own volume gives the bird of that name another scientific name than this card\'s, {latin}, and calls it one of two races of one species. This card\'s scientific name stands nowhere in that volume, as a machine read its scan, and no page that was read says that the volume\'s name is this card\'s bird.',
    'The picture bears a signature {where}. Two readings of the scan, made apart, do not give it alike, so no letter of it is quoted. The credit\'s name rests on lines of the text of the plate\'s own book, as a machine read its scan, which name that one; the record of that book does not.',
    'The plate letters this bird {name}, and no Latin name. A second book and a printed catalogue each enter this plate, by its work, its number and its caption, under this card\'s scientific name, {under}; both give another volume\'s number than the record of the scan. They are quoted as a machine read their scans, and no present-day authority was asked.',
    'The print bears one small word {where}, where such a print names its maker. One of two readings of the scan, made apart, gives it for certain and the other doubts one letter of it, so the word is not quoted. The credit names the one whom the record of the plate\'s book names as the maker of its plates.',
    'The year in the credit is the one the record of the scanned volume gives. The record does not say whether it is the year of this volume or of the beginning of the work, which was issued in parts, and the year in which the plate itself was printed was read nowhere. The plate\'s ground holds under every year that was read.',
    'Under its title the plate letters a second name of two words. Its second word is {word}, the second word of this card\'s scientific name; its first word could not be read for certain, is not the first word of this card\'s scientific name, and is not given.',
    'The picture is signed {name}, and the Introduction of its book, as a machine read its scan, names {called} as the author of its plates. The name and the years in the credit are those that Wikimedia Commons, which volunteers write, gives for the painter; no page of the plate\'s book says that the two are one person.',
    'The plate letters this bird {name}: this card\'s scientific name and, after it, the name of a race. Which race of today the plate\'s bird is was read nowhere.',
    'The book says that its plates were printed as lithographs and coloured by one of two colourists, and does not say which of the two coloured this plate. Neither is lettered on it.',
    'The plate\'s own account in the same volume is headed {name}, the name the plate letters. It says that the bird is the species that was described under this card\'s scientific name, lists that name among its names, and holds the lettered name to be wider than this card\'s bird. The account was read in the text of a scan of the volume as a machine read it; the printed page itself was not read.',
    'The page of this plate states the public domain and no licence. Its Source field links a scan of the volume at the Internet Archive, and the record of that scan states the licence {licence} for the scan and names {library} as the library the scan is from. The plate is made from the file of Wikimedia Commons alone, and its ground rests on what that file\'s own page gives.',
    'Under the picture the print letters “{line}”. The page of this plate names the one this credit names as its author, and the plate\'s own account in the same volume, read as a machine read its scan, names the one who took the drawing by the same surname. A second small line stands {where}. Two readings of the scan, made apart, did not read it for certain, so nothing of it is quoted, and the credit names nobody from it.',
    'Beside the bird of this picture the sheet has a small second figure {where}, with no lettering beside it. Nothing that was read says what that figure is, and this record names no second species.',
    'A small sign stands {where}. Two readings of the scan, made apart, did not settle its form, so it is not quoted. The plate\'s own account in the same volume, read as a machine read its scan, says that the birds that died turned out to be males and that the drawing was taken from one of them. This record says nothing of a sex.',
    'The page of this plate lists {versions} versions of its file. By its own entry in the file history the current one is the first version again, with the first one\'s size. No sentence of the page says that the picture itself was changed.',
    'The scan that this plate is made from was read for lettering twice, apart, and each reading found none: the scan shows no line that names a maker. Nothing is quoted, and the credit therefore names nobody.',
    'The page of this plate names {author} as its author and describes that one as "{called}"; it does not say what that one did for this plate. Who drew the bird is not known.',
    'The sheet shows birds of more than one kind, and the scan bears no caption that names any of them. Which figure is this card\'s bird is said by the page of this plate alone, in a note laid on the picture: the box of that note lies in the {figure} half of the sheet.',
    'Nothing lettered on the scan and nothing that was read on the page of this plate says the sex or the age of the bird drawn.',
    'The plate letters this bird {lettered}. The page of this plate files it under {filed}, which the site\'s own species file takes for this card\'s bird. Against that tie: this card\'s scientific name stands nowhere on that page; of that name the species file says “{says}”; and one category alone ties the lettered name to that species, a category of a wiki that volunteers write.',
    'The plate letters this card\'s English name, {name}, and that name is what ties the plate to this card. Beside it the plate letters another Latin name, {latin}, of which one word was read with a doubt. The page of this plate gives it no name of a bird: its fields, its tags and its categories hold neither this card\'s English name nor its scientific name, and a tag that is a word for birds or one word of this card\'s English name names no one bird by itself. No page that was read gives this card\'s scientific name for the plate.',
    'The year in the credit is from the library\'s record of the volume that this plate\'s page names, and the plate\'s public-domain ground rests on it. The title page of that volume prints no year, and this plate\'s page gives the year with a mark of doubt, as {doubted}. The library\'s record does not say whether its year is that of this volume or of the whole work.',
    'The plate\'s own book names this bird {name} and takes that name wider than this card\'s bird is taken today: Wikipedia, which volunteers write, says that {split} has since been separated from this card\'s species. Which of the two the painted bird is was read nowhere.',
    'The plate\'s own book names this bird {name} and takes that name wider than this card\'s bird is taken today: Wikipedia, which volunteers write, says that {split} has since been separated from this card\'s species. Which of the two the painted bird is was read nowhere. The book says that {drawn}.',
    'The book says that its plates are coloured by hand and that their colouring was entrusted to {group}. It names none of them, does not say who of them coloured this plate, and none is lettered on it.',
    'The plate letters this bird {name}. Its own book gives {earlier} as the bird\'s earlier name, and Wikispecies, which volunteers write, lists {listed} for this card\'s bird; the book spells the name\'s second word otherwise than the list does, by one letter, and the two are taken for one word. Neither the plate nor its book has this card\'s scientific name.'],
    'the sentences of a credit\'s notes, some of them the second wording of a kind');
  // A word written into a template as plain text would be English for everyone
  // (test/interface-words.test.mjs holds every template to that; this holds the page's to the pipe).
  for (const file of [...TEMPLATES, PLATE_TEMPLATE]) {
    assert.doesNotMatch(read(file), /\|\s*translate\b/, `${file}: the pipe is pure and does not run again when the language file arrives; say it with appWords`);
  }
});

// The bar's words: "Back", which leaves the card; the two buttons of the pair of a bird's page and
// the pair's name for a screen reader; and the name of the link to the list, which stands for the
// logo's bird and the site's name beside it. The site's name is a name, the same in every language,
// and is the one thing the bar's template prints as it is. The ways back the bar had before it had
// one control were words of their own: "All cards" was a row until the daily puzzle's page lost its
// link of that name to the band's door "Cards", and is out of the sheets since (scripts/daily);
// "Back to the question" is a row that no page shows any more, and it stays in the sheets; and "Back to {name}", which read "Back to Birdle" on a card that was opened
// from the puzzle, was a row that nothing else read, so it is taken out of every workbook and
// every language file (scripts/card-page/strings.py), and nothing the site is built from may ask
// for it again.
test('the bar hands over "Back", the pair\'s words and the name of its link to the list, and no other word', () => {
  assert.deepEqual(wordsOf(BAR), ['Go to a part of this page', 'Wingsearch: all cards', 'Back', 'Card', 'Bird']);
  const plain = read(BAR).replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '').replace(/\{\{[\s\S]*?\}\}/g, '')
    .replace(/@(?:if|else|for)\b[^{]*\{|\}/g, '');
  assert.equal(plain.replace(/\s+/g, ''), 'Wingsearch', 'what the bar\'s template prints beside the card\'s name is the site\'s name');
  // One way back, and it is a button: no cross, and no icon in its place.
  const bar = read(BAR).replace(/<!--[\s\S]*?-->/g, '');
  assert.equal(bar.split('(click)="left.emit($event)"').length - 1, 1, 'the bar has one control that leaves the card');
  assert.match(bar, /<button type="button" class="back" appWords="Back"[^>]*\(click\)="left\.emit\(\$event\)"><\/button>/);
  assert.doesNotMatch(bar, /×|mat-icon|appLabel="Close"/, 'the bar has a cross again');
  for (const file of TEMPLATES)
    assert.doesNotMatch(read(file).replace(/<!--[\s\S]*?-->/g, ''), /All cards|Back to/, `${file} still has a way back in more words than "Back"`);
});

test('the row of the way back from the puzzle is gone from every language file, and from what the site is built from', () => {
  const GONE = 'Back to {name}';
  assert.match(read('scripts/card-page/strings.py'), /^GONE = \['Back to \{name\}'\]$/m, 'the row scripts/card-page/strings.py takes out');
  for (const language of LANGUAGES)
    assert.ok(!(GONE in other(language)), `${language}.json has the row "${GONE}" again: run scripts/card-page/strings.py`);
  // Every file under src/app, the specs left out: a spec may say what is gone.
  const files = fs.readdirSync(path.join(root, 'src/app'), { recursive: true })
    .filter(file => /\.(ts|html)$/.test(file) && !/\.spec\.ts$/.test(file)).map(file => `src/app/${file}`);
  assert.ok(files.length > 100, `the files of the app, found ${files.length}`);
  for (const file of files) assert.ok(!read(file).includes(GONE), `${file} asks for "${GONE}", which has no row`);
});

// The sign's line is the one string this page added to the sheets. It is drawn while the page
// waits, which on a card's own address is before the language file can be here, so it is read
// through the component and not through the pipe; and a screen reader is told it, so it is a text
// of the page like any other.
test('the sign of a page that waits has its line from the translation, and no other word', () => {
  assert.equal(signLine, 'Loading…');
  const template = read(SIGN).replace(/<!--[\s\S]*?-->/g, '');
  assert.match(template, /\{\{\s*loading\s*\}\}/, 'the sign draws its line from the component\'s `loading`');
  const plain = template.replace(/<[^>]*>/g, '').replace(/\{\{[\s\S]*?\}\}/g, '');
  assert.doesNotMatch(plain, /\p{L}/u, `a word written into the sign's template: ${plain.replace(/\s+/g, ' ').trim()}`);
});

// A tile is a label and, under it, the card's own symbols and numbers. Every label is a row of the
// translators' sheet, said through the lookup: the names the filters give the same things, two
// rows that came with the page's look ("Egg limit", "Continents ({n})"), and over the power's text
// the name of the power's colour, which the tiles take from a table by that colour. Under that
// label the row is the card's power in the card's own words: its text from the card, and the words
// that open it from the table of the five kinds, which the card itself is drawn with.
test('the tiles say their labels through the lookup and write no word of their own', () => {
  const tiles = 'src/app/bird-card/card-tiles/card-tiles.component.html';
  assert.deepEqual(wordsOf(tiles).sort(), ['Beak direction', 'Continents ({n})', 'Egg limit', 'Habitat', 'Neither', 'Nest', 'Points', 'Wingspan', 'food cost']);
  // Each of the eight values has its label, and the power has one more.
  const template = read(tiles).replace(/<!--[\s\S]*?-->/g, '');
  assert.equal(template.split('<dt ').length - 1, 9, 'a label for each of the eight tiles and for the power');
  assert.equal(template.split('<dd>').length - 1, 9);
  assert.match(template, /<dt \[appWords\]="powerLabel"><\/dt>/, 'the power\'s label is the name of its colour');
  const component = read('src/app/bird-card/card-tiles/card-tiles.component.ts');
  const labels = [...component.match(/const POWER_LABELS[^=]*=\s*\{([^}]+)\}/)[1].matchAll(/: '([a-z ]+)'/g)].map(([, text]) => text);
  assert.deepEqual(labels.sort(), ['brown power', 'pink power', 'teal power', 'white power', 'yellow power']);
  for (const language of LANGUAGES)
    for (const label of labels) assert.ok(label in other(language), `${language}.json has no row "${label}"`);
  assert.match(template, /\{\{powerTitle\}\}/, 'the power\'s row no longer opens with the words of its kind');
  assert.match(component, /this\.words\(POWER_TITLES\[this\.card\.Color\]\)/,
    'the words that open the power are no longer the table\'s, read through words()');
  // Nothing written between the tags either: what is left of the template without its tags, its
  // comments and its `{{ }}` and `@` blocks has no letter in it.
  const plain = template.replace(/<[^>]*>/g, '').replace(/\{\{[\s\S]*?\}\}/g, '')
    .replace(/@(?:if|else|for)\b[^{]*\{|\}/g, '');
  assert.doesNotMatch(plain, /\p{L}/u, `a word written into the tiles' template: ${plain.replace(/\s+/g, ' ').trim()}`);
});

test('every word of the page is a row of the Other sheet in every language', () => {
  const missing = [];
  for (const language of LANGUAGES) {
    const rows = other(language);
    for (const word of WORDS) if (!(word in rows)) missing.push(`${language}: "${word}"`);
  }
  assert.deepEqual(missing, [], 'for the sign\'s line run scripts/card-page/strings.py; for another word add the row to the Other sheet of '
    + 'i18n/template.xlsx, run scripts/transform/sync-i18n-sheets.py, then the language notebook');
});

// The site has no plate until the pack arrives, and the pack brings these rows with it: the same
// words are what its own credit is written in. Until then nobody is shown them, and a row here
// would be a second copy of the pack's. From the day the site has a plate, they have to be rows.
test('the words of a plate\'s credit are rows of the Other sheet once the site has plates', { skip: !hasPlates && 'the site has no plates' }, () => {
  const missing = [];
  for (const language of LANGUAGES) {
    const rows = other(language);
    for (const word of PLATE_WORDS) if (!(word in rows)) missing.push(`${language}: "${word}"`);
  }
  assert.deepEqual(missing, [], 'the plates are there and these words of their credit on a card\'s page have no row');
});

test('the heading over what the card says in words is translated in every language', () => {
  const rows = Object.fromEntries(LANGUAGES.map(language => [language, other(language)['The card in words']]));
  const lines = Object.fromEntries(Object.entries(rows).map(([language, row]) => [language, row?.Translated ?? null]));
  for (const [language, line] of Object.entries(lines)) {
    assert.ok(line && line.trim(), `${language} has no translation of "The card in words"`);
    assert.notEqual(line, 'The card in words', `${language} repeats the English line`);
  }
  // A line that translators wrote into a workbook is one language's: the same line in two workbooks is
  // a line that was copied into the wrong one. A machine's line (`m`) can be the line of a sister
  // language letter for letter, as Danish, Norwegian and Swedish say this one alike.
  const typed = Object.entries(lines).filter(([language]) => !rows[language].m);
  assert.equal(new Set(typed.map(([, line]) => line)).size, typed.length,
    `two workbooks share one line: ${typed.map(([language, line]) => `${language} "${line}"`).join(', ')}`);
});

// ---- the plate ----

// `**` is any number of folders, `*` any run of characters inside one name, `?` one character; a
// pattern that begins with `!` takes files out again, in the order written. This is how Angular's
// builder reads ngsw-config.json (@angular/service-worker/config: globToRegex).
function patternToRegex(glob) {
  const parts = glob.split('/');
  const name = part => part.replace(/[.+^${}()|[\]\\*?]/g, m => m === '*' ? '[^/]*' : m === '?' ? '[^/]' : `\\${m}`);
  return new RegExp('^' + parts.map((part, i) => {
    const last = i === parts.length - 1;
    if (part === '**') return last ? '.*' : '(?:.+\\/)?';
    return name(part) + (last ? '' : '\\/');
  }).join('') + '$');
}
const matcher = patterns => file => patterns.reduce((is, p) =>
  p.startsWith('!') ? is && !patternToRegex(p.slice(1)).test(file) : is || patternToRegex(p).test(file), false);

// The addresses the page asks for, read from the one place that writes them.
const service = plateService;
const pack = read('src/app/store/asset-packs.ts').match(/export const PLATES = '([^']+)'/)?.[1];
const pictureOf = id => '/' + service.match(/picture: id => `([^`]+)`/)[1].replace('${PLATES}', pack).replace('${id}', id);
const credits = '/' + service.match(/credits: '([^']+)'/)[1];
// A stand-in pack of two cards: a bird and a hummingbird card.
const STAND_IN = [pictureOf(2), pictureOf(2000), credits];

test('the plate\'s addresses are the ones the test holds', () => {
  assert.equal(pack, 'plates');
  assert.deepEqual(STAND_IN, ['/assets/cards/birds-plates/2.webp', '/assets/cards/birds-plates/2000.webp', '/assets/data/plates.json']);
});

// "Kept" is one of two things. A group of files the worker fetches on request (`lazy`) keeps a file
// once a request for it has passed through the worker, and lists every file with its hash in
// ngsw.json, which every visitor's worker downloads. A data group keeps an answer as it is seen and
// lists nothing. The plates' pictures are a data group for that reason (a line for each of several
// hundred pictures that most visitors never ask for), and must then be in no group of files, or
// the lines would be there all the same.
test('the service worker fetches no plate and no credit ahead of time, and keeps them once a visit has asked for them', () => {
  const { assetGroups, dataGroups = [] } = JSON.parse(read('ngsw-config.json'));
  const ahead = assetGroups.filter(group => group.installMode === 'prefetch');
  const onRequest = assetGroups.filter(group => group.installMode === 'lazy');
  assert.ok(ahead.length && onRequest.length, 'ngsw-config.json has groups of both kinds');
  for (const file of STAND_IN) {
    for (const group of ahead)
      assert.equal(matcher(group.resources.files)(file), false, `the ${group.name} group would fetch ${file} for every visitor`);
    const asFile = onRequest.some(group => matcher(group.resources.files)(file));
    const asData = dataGroups.some(group => matcher(group.urls)(file));
    assert.ok(asFile || asData, `no group keeps ${file} once it has been shown`);
    assert.ok(!(asFile && asData), `${file} is in a group of files and in a data group: the first answers, and lists it in ngsw.json`);
  }
  // The pictures are kept as data, the file of credits as a file: one line in ngsw.json, not hundreds.
  assert.ok(dataGroups.some(group => matcher(group.urls)(STAND_IN[0])), 'the plates\' pictures are no longer a data group');
  assert.ok(onRequest.some(group => matcher(group.resources.files)(credits)), 'the file of credits is no longer kept as a file');
  // The control: the same reading does find what the worker fetches by itself.
  assert.ok(ahead.some(group => matcher(group.resources.files)('/assets/icons/png/point.webp')), 'the matcher finds nothing at all');
});

// ---- the inks ----

// The page's frame and the parts that are dressed with it take every colour from the tokens of the
// site's look (src/_tokens.scss): none writes a colour out. The parts that set running text name
// how wide a block of it gets, `$measure`, as the page's stylesheet does: a component's stylesheet
// cannot read another's, so the value is written again in each, and each is held to the page's here.
test('the page\'s frame and its dressed parts write no colour of their own, and a part that names the page\'s measure has the page\'s value', () => {
  const DRESSED = [
    'src/app/bird-card/card-page-frame.scss',
    'src/app/bird-card/bird-card-detail/bird-card-detail.component.scss',
    'src/app/bird-card/card-page-bar/card-page-bar.component.scss',
    'src/app/bird-card/card-page-head/card-page-head.component.scss',
    'src/app/bird-card/card-page-sign/card-page-sign.component.scss',
    'src/app/bird-card/card-tiles/card-tiles.component.scss',
    'src/app/bird-card/pack-beak/pack-beak.component.scss',
    'src/app/bonus-card/bonus-strip/bonus-strip.component.scss',
    'src/app/bonus-card/bonus-card-detail/bonus-card-detail.component.scss',
  ];
  for (const file of DRESSED) {
    const rules = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
    assert.doesNotMatch(rules, /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/, `${file} writes a colour out: take it from the tokens`);
    for (const [, name] of rules.matchAll(/var\(--(ws-[a-z0-9-]+)/g))
      assert.ok(read('src/_tokens.scss').includes(`--${name}:`), `${file} names --${name}, which is no token`);
    assert.ok(/var\(--ws-/.test(rules), `${file} takes nothing from the tokens`);
  }
  const named = file => Object.fromEntries([...read(file).matchAll(/^\$([a-z-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value.trim()]));
  const page = named('src/app/bird-card/bird-card-detail/bird-card-detail.component.scss');
  assert.deepEqual(page, { measure: '540px' }, 'the test reads the page\'s names');
  const PARTS = [
    'src/app/bird-card/pack-beak/pack-beak.component.scss',
    'src/app/bonus-card/bonus-card-detail/bonus-card-detail.component.scss',
    'src/app/fan-art/fan-art.component.scss',
    'src/app/bird-page-forms/propose-page.component.scss',
  ];
  for (const file of PARTS)
    assert.equal(named(file).measure, page.measure, `${file}: how wide a block of running text gets`);
});
