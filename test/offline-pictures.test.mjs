// The service worker fetches a list of pictures by itself, with every version of the site: the
// `first-screen-pictures` group of ngsw-config.json. They are what any screen of cards is drawn
// with: the symbols on the cards and in their dialogs, the filter panel's icons, the page's
// backgrounds. Everything else under assets/ and media/ the worker keeps only once a page has
// asked for it through the worker, and a first visit asks before the worker exists. So a picture
// that is missing from the list is a broken picture for a visitor who comes back without a
// connection, and for one who already has the worker when a new version starts to use it.
//
// This holds the list to the source: every picture a template, a component or a stylesheet can
// draw is in it, except the bird pictures (too many to fetch for everyone), the pictures from old
// books on a bird's page (a few birds have them) and the few that are
// named below with the reason; every line of the list names a file; nothing in it is drawn by
// nothing; and no group the worker fetches by itself reaches the big things. An address that
// is put together from pieces when the page runs cannot be followed, so that fails as well.
// e2e/offline-pictures.spec.ts checks the same in the built site, in a browser.
// Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = p => path.relative(root, p).split(path.sep).join('/');
const GROUP = 'first-screen-pictures';
const HOW = `add it to the ${GROUP} group of ngsw-config.json`;

// Pictures the site draws that the worker does not fetch by itself, and why. Each is kept the
// first time a page shows it (src/app/offline-files.ts hands it to the worker).
const LEFT_TO_THE_VISIT = new Map([
  // Not a picture of a page: src/index.html names it for iOS, which takes it for the Home Screen.
  // When Safari asks for the file, on a visit or when the site is added, is in no document that
  // was read. In the list, every visitor's worker would download an icon that no page of the site
  // draws.
  ['/assets/icons/pwa/180-apple-touch-icon-perch.png', 'the Home Screen icon for iOS: no page draws it'],
  // The bar of a card's page draws the logo's bird from it, in a window from 860px wide, beside the
  // site's name in letters. It is an icon of the installed app, and the worker fetches no such
  // icon by itself (tools/card-pages/pwa-icons.test.mjs holds the build to that). Without the
  // picture the bar is the site's name alone, and the link beside it works.
  ['/assets/icons/pwa/192-any-perch.png', 'the logo\'s bird in the bar of a card\'s page: an icon of the installed app'],
]);
// The pictures of the birds, in the regular art and in each pack: one per card. A visitor keeps
// the ones their own visits have shown, and a card without its picture is drawn without one.
const BIRD_PICTURE = /^\/assets\/cards\/birds[^/]*\//;
// A folder of bird pictures that may hold no picture: the players' pack, which the "Fan art" part
// of a bird's page shows (src/app/fan-art). The folder fills and empties as players' pictures are
// taken in and taken down, so it is taken both ways here and nothing in this file changes with a
// picture: a player's first picture can be taken in by one commit. With a picture in it, it is a
// folder of bird pictures like the others. Without one, where an address that fits no file is a
// mistake everywhere else, the folder has to be there and the build has to copy a picture that
// is put into it. `madeUp` is the address of such a picture.
const MAY_BE_EMPTY = new Set(['/assets/cards/birds-community/*.webp']);
const madeUp = pattern => pattern.replaceAll('*', '11');
// The pictures cut from old books that a bird's page shows under "The bird". A few birds have
// them, and a page asks for one only when its place comes near the screen: a visitor keeps the
// ones their own visits have shown, as with the birds' own pictures.
const BOOK_PICTURE = /^\/assets\/bird-side\//;
// The worker of every visitor fetches the whole list. What the page has just loaded is answered
// by the browser's cache; the rest is a download, and at worst all of it is. So the list is
// kept small: past this, raise the number on purpose or leave a large picture to the visit.
const MOST_BYTES = 800_000;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const read = file => fs.readFileSync(file, 'utf8');

// ---- A list of patterns, read the way Angular's builder reads ngsw-config.json ----

// `**` is any number of folders, `*` any run of characters inside one name, `?` one character.
// A pattern that begins with `!` takes files out again; the patterns apply in the order written.
// (node_modules/@angular/service-worker/config: globToRegex and globListToMatcher.)
// angular.json's patterns are read by another library, which also knows [0-9] and the like:
// `classes` keeps those as they are.
function patternToRegex(glob, { classes = false } = {}) {
  const parts = glob.split('/');
  const special = classes ? /\[!?[^\]]+\]|[.+^${}()|[\]\\*?]/g : /[.+^${}()|[\]\\*?]/g;
  const name = part => part.replace(special, m => m === '*' ? '[^/]*' : m === '?' ? '[^/]' : m.length > 1 ? m.replace(/^\[!/, '[^') : `\\${m}`);
  return new RegExp('^' + parts.map((part, i) => {
    const last = i === parts.length - 1;
    if (part === '**') return last ? '.*' : '(?:.+\\/)?';
    return name(part) + (last ? '' : '\\/');
  }).join('') + '$');
}
function matcher(patterns) {
  const compiled = patterns.map(p => p.startsWith('!') ? { positive: false, regex: patternToRegex(p.slice(1)) } : { positive: true, regex: patternToRegex(p) });
  return file => compiled.reduce((is, p) => p.positive ? is || p.regex.test(file) : is && !p.regex.test(file), false);
}

const { assetGroups } = JSON.parse(read(path.join(root, 'ngsw-config.json')));
const group = assetGroups.find(g => g.name === GROUP);
const patterns = group?.resources.files ?? [];
const kept = matcher(patterns);
// The lines that take a file out again. They are for symbols that are in a folder the list
// takes whole and that nothing draws; a test further down holds each of them to that.
const takenOut = matcher(patterns.filter(p => p.startsWith('!')).map(p => p.slice(1)));

// ---- The pictures the build serves, as far as the source can tell ----

// Comments say nothing to a browser. Line breaks are kept, so a place is still the same line.
const blanked = (text, pattern) => text.replace(pattern, match => match.replace(/[^\n]/g, ' '));
const withoutComments = text => blanked(blanked(text, /<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g), /(?<=^|\s)\/\/.*$/gm);

const PICTURE = /\.(webp|svg|png|jpe?g|gif|avif)$/i;
const sources = walk(path.join(root, 'src')).filter(f => !f.startsWith(path.join(root, 'src/assets') + path.sep));
const sheets = sources.filter(f => /\.s?css$/.test(f));
// Templates, and components: a component can write a picture's address too. The specs draw nothing.
const pages = sources.filter(f => /\.(html|ts)$/.test(f) && !/\.spec\.ts$/.test(f));

// A picture a stylesheet names with url() is served from media/, under its own file name.
function sheetPictures(text) {
  const css = withoutComments(text);
  return [...css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)]
    .filter(m => PICTURE.test(m[2]) && !/^(data:|https?:|\/\/)/.test(m[2]))
    .map(m => ({ line: css.slice(0, m.index).split('\n').length, path: `/media/${path.posix.basename(m[2])}`, source: m[2] }));
}

// The build copies src/assets to assets/, without the files angular.json leaves out, and
// without three names the builder never copies.
// (node_modules/@angular/build/src/utils/resolve-assets.js)
const NEVER_COPIED = ['.gitkeep', '**/.DS_Store', '**/Thumbs.db'];
const angular = JSON.parse(read(path.join(root, 'angular.json')));
const copied = angular.projects.wingsearch.architect.build.options.assets.filter(a => typeof a === 'object' && a.input === 'src/assets');
const fits = (glob, file) => patternToRegex(glob, { classes: true }).test(file);
// `lines` are angular.json's. The last test asks with a line more.
const shipsBy = lines => file => lines.some(a => fits(a.glob, file) && ![...NEVER_COPIED, ...(a.ignore || [])].some(i => fits(i, file)));
const ships = shipsBy(copied);
const assets = walk(path.join(root, 'src/assets')).map(f => path.relative(path.join(root, 'src/assets'), f).split(path.sep).join('/')).filter(ships);
const size = new Map(assets.map(f => [`/assets/${f}`, fs.statSync(path.join(root, 'src/assets', f)).size]));
for (const sheet of sheets) {
  for (const use of sheetPictures(read(sheet))) {
    const file = path.resolve(path.dirname(sheet), use.source);
    if (fs.existsSync(file)) size.set(use.path, fs.statSync(file).size);
  }
}
const served = [...size.keys()].sort();

// ---- The pictures the site can draw ----

// Every place a template or a component writes the address of a picture under assets/. Where a
// part of the address is filled in when the page runs ({{ ... }}, ${ ... }, $1), that part is
// `*`: the picture can be any file the rest of the address fits.
const filledIn = text => withoutComments(text).replace(/\{\{[^}]*\}\}|\$\{[^}]*\}|\$\d/g, m => '*' + m.replace(/[^\n]/g, ''));
function pagePictures(text) {
  const clean = filledIn(text);
  return [...clean.matchAll(/(?<![\w./*-])(?:\.\/|\/)?(assets\/[\w./*-]+\.(?:webp|svg|png|jpe?g|gif|avif))(?![\w*])/gi)]
    .map(m => ({ line: clean.slice(0, m.index).split('\n').length, pattern: `/${m[1]}` }));
}

// An address that is put together from pieces ('assets/cards/' + name + '.webp') is not seen by
// the reader above: no piece of it is a whole address. So a template or a component may name
// the assets folder only in a whole address, one that ends in a kind of file the folder holds.
// The card data and the fonts are no pictures, and their folders may be named alone.
const NOT_PICTURES = /^assets\/(data|fonts)\//;
const KINDS = new Set(walk(path.join(root, 'src/assets')).map(f => path.extname(f).slice(1).toLowerCase()).filter(Boolean));
function addressPieces(text) {
  const clean = filledIn(text);
  return [...clean.matchAll(/assets\/[\w./*-]*/g)]
    .filter(m => !KINDS.has(/\.([a-z0-9]+)$/i.exec(m[0])?.[1].toLowerCase()) && !NOT_PICTURES.test(m[0]))
    .map(m => ({ line: clean.slice(0, m.index).split('\n').length, piece: m[0] }));
}
// The same in a stylesheet: url($picture) or url(#{...}) is written out only when the sheet is built.
function sheetPieces(text) {
  const css = withoutComments(text);
  return [...css.matchAll(/url\(\s*([^)]*)\)/g)]
    .filter(m => /\$|#\{/.test(m[1]))
    .map(m => ({ line: css.slice(0, m.index).split('\n').length, piece: m[0] }));
}

// `files` is what the build serves. The last test hands in another list than the repository's.
const drawn = (files = served) => [
  ...pages.flatMap(file => pagePictures(read(file)).map(use => ({ ...use, file: rel(file), files: files.filter(f => patternToRegex(use.pattern).test(f)) }))),
  ...sheets.flatMap(file => sheetPictures(read(file)).map(use => ({ line: use.line, pattern: use.path, file: rel(file), files: files.includes(use.path) ? [use.path] : [] }))),
];

// What is wrong with the pictures the site draws, as drawn() lists them. A folder that may be
// empty and holds no picture is asked two things of the source in place of a file: `folder`,
// whether it is there, and `copies`, whether the build would copy a picture that is put into it.
// The last test asks with other answers than the repository's.
const isFolder = dir => fs.statSync(path.join(root, 'src', dir), { throwIfNoEntry: false })?.isDirectory() ?? false;
const isCopied = (file, by = ships) => by(file.replace(/^\/assets\//, ''));
function wrongPictures(uses, { mayBeEmpty = MAY_BE_EMPTY, folder = isFolder, copies = isCopied } = {}) {
  const wrong = [];
  for (const use of uses) {
    if (use.files.length === 0 && mayBeEmpty.has(use.pattern)) {
      const dir = path.posix.dirname(use.pattern);
      if (!folder(dir)) wrong.push(`${use.file}:${use.line} draws ${use.pattern}, and src${dir} is no folder`);
      else if (!copies(madeUp(use.pattern))) wrong.push(`${use.file}:${use.line} draws ${use.pattern}, and the build would copy no picture of that folder (angular.json)`);
      continue;
    }
    if (use.files.length === 0) wrong.push(`${use.file}:${use.line} draws ${use.pattern}, and the build serves no such file`);
    for (const f of use.files) {
      if (kept(f) || takenOut(f) || BIRD_PICTURE.test(f) || BOOK_PICTURE.test(f) || LEFT_TO_THE_VISIT.has(f)) continue;
      wrong.push(`${use.file}:${use.line} can draw ${f}, which the worker does not fetch by itself: ${HOW}`);
    }
  }
  for (const pattern of mayBeEmpty) {
    // Only a bird's picture is left to the visit by its folder. Any other has to be in the worker's list.
    if (!BIRD_PICTURE.test(pattern)) wrong.push(`${pattern} is in MAY_BE_EMPTY and is no folder of bird pictures`);
    if (!uses.some(use => use.pattern === pattern)) wrong.push(`${pattern} is in MAY_BE_EMPTY and nothing draws it`);
  }
  return [...new Set(wrong)];
}

test('the service worker fetches the pictures by itself, with every version', () => {
  assert.ok(group, `ngsw-config.json has no ${GROUP} group`);
  assert.equal(group.installMode, 'prefetch');
  assert.ok(!group.updateMode || group.updateMode === 'prefetch', 'a new version must fetch them as well');
  // A file belongs to the first group that names it, and the lazy group names all of both folders.
  const at = assetGroups.indexOf(group);
  const lazy = assetGroups.findIndex(g => g.installMode === 'lazy' && ['/assets/**', '/media/**'].every(p => g.resources.files.includes(p)));
  assert.ok(lazy > at, `${GROUP} must come before the lazy group that holds /assets/** and /media/**`);
  assert.equal(new Set(patterns).size, patterns.length, 'a line is written twice');
});

test('every picture a template, a component or a stylesheet can draw is fetched by the worker', () => {
  const uses = drawn();
  assert.ok(uses.length > 40, 'no pictures found in src');
  assert.deepEqual(wrongPictures(uses), []);
});

test('every address of a picture is written in one piece', () => {
  const wrong = [
    ...pages.flatMap(file => addressPieces(read(file)).map(use => `${rel(file)}:${use.line} names ${use.piece} and puts the rest of the address together when the page runs`)),
    ...sheets.flatMap(file => sheetPieces(read(file)).map(use => `${rel(file)}:${use.line} has ${use.piece}, an address that is only written out when the stylesheet is built`)),
  ];
  assert.deepEqual(wrong, [], 'this test cannot tell which pictures such an address reaches. Write it as one string: '
    + 'in a template or a component with {{ }} or ${ } for the part that changes, in a stylesheet in full');
  // The two folders that may be named alone hold no picture the build serves.
  assert.deepEqual(served.filter(f => NOT_PICTURES.test(f.slice(1)) && PICTURE.test(f)), []);
});

test('every line of the list names a file, and every line that takes one out takes out a listed file', () => {
  const wrong = [];
  patterns.forEach((pattern, i) => {
    const before = matcher(patterns.slice(0, i));
    const regex = patternToRegex(pattern.replace(/^!/, ''));
    const files = served.filter(f => regex.test(f));
    if (files.length === 0) wrong.push(`${pattern} fits no file of the build (the builder drops such a line without a word)`);
    else if (pattern.startsWith('!') && !files.some(before)) wrong.push(`${pattern} takes out a file that no line before it lists`);
    else if (!pattern.startsWith('!') && files.every(before)) wrong.push(`${pattern} lists nothing that the lines before it do not`);
  });
  assert.deepEqual(wrong, []);
});

// ---- Nothing in the list is fetched for nothing ----

// Where a template fills in a symbol's name when the page runs, the address fits every file of
// the folder, so the check above cannot tell a symbol that is drawn from one that is only there.
// A symbol is taken as drawn when its name is written somewhere the page gets names from: as
// [name] in a text of a card, a ruling or a translation; in quotes in a component; as a value of
// a card or of the list of languages (a flag is named after its language's code); or in a template,
// in full.
const DATA = path.join(root, 'src/assets/data');
const texts = [
  ...['master.json', 'bonus.json', 'hummingbirds.json', 'general.json', 'parameters.json'].map(f => read(path.join(DATA, f))),
  ...fs.readdirSync(path.join(DATA, 'i18n')).filter(f => f.endsWith('.json')).map(f => read(path.join(DATA, 'i18n', f))),
  read(path.join(root, 'i18n/languages.json')),
].join('\n');
// One file writes names that are not a symbol's: src/app/store/view-address.ts holds the words of
// the address bar (`?fanart=on`, `?promo=uk`), in quotes like every name, and two of them are also
// the file names of symbols that nothing draws. A word of the address draws nothing, so that file
// is left out of the text a symbol's name is looked for in. It is still read like every other file
// for the addresses of pictures, and a test below fails if it ever writes one: the file would then
// be a place the page gets a picture from, and has to come out of this list.
const WORDS_OF_THE_ADDRESS = ['src/app/store/view-address.ts'];
const code = pages.filter(file => !WORDS_OF_THE_ADDRESS.includes(rel(file))).map(file => withoutComments(read(file))).join('\n');
const written = new Set(drawn().filter(use => !use.pattern.includes('*')).map(use => use.pattern));
function named(file) {
  if (written.has(file)) return true;
  const name = path.posix.basename(file).replace(/\.[^.]+$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\[${name}\\]`).test(texts + code) || new RegExp(`(['"\`])${name}\\1`).test(code) || new RegExp(`:\\s*"${name}"`).test(texts);
}

test('every picture the worker fetches by itself is drawn by something', () => {
  const list = served.filter(kept);
  assert.ok(list.length > 0);
  const reach = drawn().flatMap(use => use.files);
  assert.deepEqual(list.filter(f => !reach.includes(f)), [], `in the ${GROUP} group, and no template, component or stylesheet draws it`);
  assert.deepEqual(list.filter(f => !named(f)), [],
    `fetched by every visitor, and nothing names it: take it out with a "!" line in the ${GROUP} group of ngsw-config.json`);
});

test('a picture is left out of the list only for a reason', () => {
  // The lines that take a file out: a symbol that is in the folder and that nothing draws.
  assert.deepEqual(served.filter(takenOut).filter(named), [], 'taken out of the list as drawn by nothing, and it is named: take the "!" line out');
  // And the pictures that are drawn and left to the visit that shows them.
  const reach = drawn().flatMap(use => use.files);
  for (const [file, why] of LEFT_TO_THE_VISIT) {
    assert.ok(served.includes(file) && reach.includes(file), `${file} (${why}) is no longer a picture the site draws: take it out of LEFT_TO_THE_VISIT`);
    assert.ok(!kept(file), `${file} is in the list now: take it out of LEFT_TO_THE_VISIT`);
  }
});

test('a file whose names are not looked at for a symbol writes no picture', () => {
  for (const name of WORDS_OF_THE_ADDRESS) {
    const file = path.join(root, name);
    assert.ok(pages.includes(file), `${name} is not a file of the site: take it out of WORDS_OF_THE_ADDRESS`);
    const text = withoutComments(read(file));
    const how = `${name} names a picture: take it out of WORDS_OF_THE_ADDRESS, so that its names count as the names of symbols`;
    assert.deepEqual(pagePictures(text).map(use => use.pattern), [], how);
    assert.deepEqual(addressPieces(text).map(use => use.piece), [], how);
    assert.deepEqual(text.match(/\.(?:webp|svg|png|jpe?g|gif|avif)\b|\bmedia\//gi) ?? [], [], how);
  }
});

// What a group that is fetched in full must never reach: a bird's picture in any art, a picture
// from a book, the link-preview pictures, the pages written at build time, the card data and
// translations. A folder of bird pictures that may be empty is in it by a made-up picture, so
// that a line which reaches the folder is found before the first picture is.
const big = (files = served) => [...new Set([
  ...files.filter(f => BIRD_PICTURE.test(f) || BOOK_PICTURE.test(f) || f.startsWith('/assets/data/')),
  ...[...MAY_BE_EMPTY].map(madeUp), '/preview/11.jpg', '/card/11.html', '/sitemap.xml',
])];

// What each group that the worker fetches in full reaches of it. The last test asks with a
// made-up group and another list of served files.
const reachedInFull = (files = served, groups = assetGroups) => groups.filter(g => g.installMode !== 'lazy')
  .map(g => ({ group: g.name, reaches: big(files).filter(matcher(g.resources.files)) }));

test('the worker fetches nothing big by itself', () => {
  assert.ok(big().length > 700, 'the bird pictures were not found in src/assets');
  for (const { group, reaches } of reachedInFull()) {
    assert.deepEqual(reaches, [], `the ${group} group is fetched by every visitor, and reaches these`);
  }
  const bytes = served.filter(kept).reduce((n, f) => n + size.get(f), 0);
  assert.ok(bytes <= MOST_BYTES, `the ${GROUP} group comes to ${bytes} bytes, over ${MOST_BYTES}: `
    + 'the worker of every visitor fetches all of it, and what the page has not just loaded is a download. '
    + 'Leave a large picture that is not a symbol to the visit that shows it (LEFT_TO_THE_VISIT), or raise MOST_BYTES on purpose');
});

// The checks above are only worth something if they see a picture in each way it can be written.
test('a picture is noticed in each way the site can write it', () => {
  const at = text => pagePictures(text).map(use => use.pattern);
  assert.deepEqual(at('<img src="assets/icons/png/egg.webp" alt="egg">'), ['/assets/icons/png/egg.webp']);
  assert.deepEqual(at('<img src="./assets/a.webp"> <img src="/assets/b.svg">'), ['/assets/a.webp', '/assets/b.svg']);
  assert.deepEqual(at('<img src="assets/tit-400.webp"\n  srcset="assets/tit-400.webp 400w, assets/tit-800.webp 800w">'),
    ['/assets/tit-400.webp', '/assets/tit-400.webp', '/assets/tit-800.webp']);
  assert.deepEqual(at('<img src="assets/icons/png/{{habitat.toLowerCase()}}.webp">'), ['/assets/icons/png/*.webp']);
  assert.deepEqual(at('<img src="assets/icons/png/expansion-indicators/{{ card.Set }}.webp">'), ['/assets/icons/png/expansion-indicators/*.webp']);
  assert.deepEqual(at('return `url(assets/icons/png/expansion-indicators/${this.card.Set}.webp)`'), ['/assets/icons/png/expansion-indicators/*.webp']);
  assert.deepEqual(at('return `background-image: url(assets/cards/birds-${packName}/${this.card.id}.webp)`'), ['/assets/cards/birds-*/*.webp']);
  assert.deepEqual(at('<img class="icon-image" src="assets/icons/png/$1.webp" alt="$1">'), ['/assets/icons/png/*.webp']);
  assert.deepEqual(at('registry.addSvgIcon(\'x\', sanitizer.bypassSecurityTrustResourceUrl(\'assets/icons/svg/external-link.svg\'))'), ['/assets/icons/svg/external-link.svg']);
  assert.equal(pagePictures('a\nb\n<img src="assets/x.webp">')[0].line, 3);
  assert.equal(pagePictures('<p>{{ a\n}}</p>\n<img src="assets/x.webp">')[0].line, 3);
  // Not a picture the page draws: a comment, the card data, a link preview's address for crawlers.
  assert.deepEqual(at('<!-- <img src="assets/old.webp"> -->\n// assets/icons/png/x.webp\n/* assets/y.webp */'), []);
  assert.deepEqual(at('import BirdCardsJson from \'../../assets/data/master.json\''), []);
  assert.deepEqual(at('<meta property="og:image" content="https://navarog.github.io/wingsearch/assets/ogimage.jpg">'), []);
  const inSheet = text => sheetPictures(text).map(use => use.path);
  assert.deepEqual(inSheet('.a { background-image: url(\'../../assets/powers/brown.webp\'); }\n.b { background: url(assets/background.webp) }'),
    ['/media/brown.webp', '/media/background.webp']);
  assert.deepEqual(inSheet('@font-face { src: url(\'assets/fonts/x.woff2\') format(\'woff2\'); }\n// url(assets/old.webp)\n/* url(assets/older.webp) */'), []);
  // An address in pieces is noticed, whichever piece names the folder; a whole one is not.
  const pieces = text => addressPieces(text).map(use => use.piece);
  assert.deepEqual(pieces('<img [src]="\'assets/cards/backgrounds/\' + kind + \'-background.webp\'">'), ['assets/cards/backgrounds/']);
  assert.deepEqual(pieces('return \'assets/cards/backgrounds/\' + name + \'.webp\''), ['assets/cards/backgrounds/']);
  assert.deepEqual(pieces('const folder = \'assets/icons/png\''), ['assets/icons/png']);
  assert.deepEqual(pieces('return `assets/icons/png/${name}` + \'.webp\''), ['assets/icons/png/*']);
  assert.deepEqual(pieces('return `assets/icons/png/${name}.${kind}`'), ['assets/icons/png/*.*']);
  assert.deepEqual(pieces('return \'assets/cards/v1.5\' + \'/back.webp\''), ['assets/cards/v1.5']);
  assert.equal(addressPieces('a\n<img [src]="\'assets/\' + picture">')[0].line, 2);
  assert.deepEqual(pieces('<img src="assets/icons/png/{{nest}}.webp"> `url(assets/cards/birds-${pack}/${id}.webp)` \'assets/tit-400.webp\''), []);
  assert.deepEqual(pieces('readonly I18N_FOLDER = \'assets/data/i18n/\'\nimport Cards from \'../../assets/data/master.json\''), []);
  assert.deepEqual(pieces('// everything under assets/ and media/\n/** `/assets/**` */\n<!-- assets/fonts/<name> -->'), []);
  const sheetInPieces = text => sheetPieces(text).map(use => use.piece);
  assert.deepEqual(sheetInPieces('$back: \'assets/x.webp\';\n.a { background: url($back) }\n.b { background: url(\'assets/#{$name}.webp\') }'),
    ['url($back)', 'url(\'assets/#{$name}.webp\')']);
  assert.deepEqual(sheetInPieces('.a { background-image: url(\'../../assets/powers/brown.webp\'); }\n// url($old)'), []);
  // And the patterns are read as the builder reads them: the worker's list,
  const listed = (list, file) => matcher(list)(file);
  assert.ok(listed(['/assets/icons/**/*.webp'], '/assets/icons/png/egg.webp'));
  assert.ok(listed(['/assets/icons/**/*.webp'], '/assets/icons/png/expansion-indicators/core.webp'));
  assert.ok(!listed(['/assets/icons/**/*.webp'], '/assets/icons/pwa/72x72.png'));
  assert.ok(!listed(['/assets/icons/*.webp'], '/assets/icons/png/egg.webp'));
  assert.ok(!listed(['/assets/icons/**/*.webp', '!/assets/icons/png/egg.webp'], '/assets/icons/png/egg.webp'));
  assert.ok(listed(['!/assets/icons/png/egg.webp', '/assets/icons/**/*.webp'], '/assets/icons/png/egg.webp'));
  assert.ok(!listed(['/media/teal.webp'], '/media/tealXwebp'));
  assert.ok(listed(['/assets/**'], '/assets/cards/birds/11.webp'));
  // and the files angular.json has the build copy.
  assert.ok(fits('icons/pwa/[0-9]*.png', 'icons/pwa/192x192.png'));
  assert.ok(!fits('icons/pwa/[0-9]*.png', 'icons/pwa/original.png'));
  assert.ok(fits('[!a-c]x', 'dx') && !fits('[!a-c]x', 'ax'));
  assert.deepEqual(['icons/pwa/192x192.png', 'ogimage.jpg', 'tit-400.webp', 'fonts/OFL.txt'].filter(f => !ships(f)), []);
  assert.deepEqual(['icons/pwa/original.png', 'background.png', '.gitkeep', 'fonts/jost-latin-wght-normal.woff2'].filter(ships), []);
});

// The repository is in one of two states at a time: the players' folder holds no picture, or it
// holds some. So the rule is tried here on both, whichever the repository is in, and on the
// faults it has to find in each: with the addresses the site writes, a list of served files that
// is changed for the trial, and answers about the source that are changed one at a time.
test('the players\' folder is taken without a picture and with pictures, and a fault is found either way', () => {
  assert.ok(MAY_BE_EMPTY.size > 0, 'MAY_BE_EMPTY names no folder, so this test tries nothing: it goes with the list');
  for (const pattern of MAY_BE_EMPTY) {
    const dir = path.posix.dirname(pattern);
    const picture = madeUp(pattern);
    const inFolder = patternToRegex(pattern);
    assert.ok(inFolder.test(picture) && BIRD_PICTURE.test(picture), `${picture} is no picture of ${pattern}`);
    const without = served.filter(f => !inFolder.test(f));
    const states = [['without a picture', without], ['with a picture', [...without, picture]]]
      .map(([state, files]) => ({ state, files, uses: drawn(files) }));
    // A picture in the folder changes nothing of what the rule says of the site.
    assert.deepEqual(wrongPictures(states[1].uses), wrongPictures(states[0].uses));
    // The rest is about this folder alone, so that a fault elsewhere fails its own test and not this one.
    const only = { mayBeEmpty: new Set([pattern]) };
    const ofFolder = uses => uses.filter(use => use.pattern === pattern);
    for (const { state, files, uses } of states) {
      assert.ok(ofFolder(uses).length > 0, `nothing draws ${pattern}`);
      // The trial is of the state it says: the rule sees the picture, or sees none.
      for (const use of ofFolder(uses)) assert.deepEqual(use.files, state === 'with a picture' ? [picture] : [], state);
      assert.deepEqual(wrongPictures(ofFolder(uses), only), [], state);
      // No group the worker fetches by itself may reach the folder: one that does is found,
      // before the first picture and after it. A group that keeps what a visit has asked for may.
      const reaching = installMode => [{ name: 'made-up', installMode, resources: { files: [`${dir}/**`] } }];
      assert.deepEqual(reachedInFull(files, reaching('prefetch')), [{ group: 'made-up', reaches: [picture] }], state);
      assert.deepEqual(reachedInFull(files, reaching('lazy')), [], state);
    }
    // An entry of the list that nothing draws.
    assert.deepEqual(wrongPictures([], only), [`${pattern} is in MAY_BE_EMPTY and nothing draws it`]);
    // Without a picture the source is asked: the folder is gone, or the build leaves it out.
    // The second is also what is left of a folder with pictures that the build does not copy.
    // The answers here go by what is asked: it has to be this folder, and a picture of it.
    const empty = ofFolder(states[0].uses);
    const at = [...new Set(empty.map(use => `${use.file}:${use.line}`))];
    const noFolder = at.map(place => `${place} draws ${pattern}, and src${dir} is no folder`);
    const notCopied = at.map(place => `${place} draws ${pattern}, and the build would copy no picture of that folder (angular.json)`);
    assert.deepEqual(wrongPictures(empty, { ...only, folder: d => d === dir, copies: f => f === picture }), []);
    assert.deepEqual(wrongPictures(empty, { ...only, folder: d => d !== dir, copies: f => f === picture }), noFolder);
    assert.deepEqual(wrongPictures(empty, { ...only, folder: d => d === dir, copies: f => f !== picture }), notCopied);
    // And the answers the repository gives are the builder's: the folder is there, a picture put
    // into it is copied, and what angular.json leaves out is not, by a line for every folder
    // or, as it would be with a line more, by one for this folder.
    assert.ok(isFolder(dir) && !isFolder(`${dir}-nowhere`) && !isFolder(picture));
    assert.ok(isCopied(picture) && !isCopied(`${dir}/.gitkeep`) && !isCopied(picture.replace(/\.webp$/, '.png')));
    const leftOut = shipsBy(copied.map(a => ({ ...a, ignore: [...(a.ignore || []), `${dir.replace(/^\/assets\//, '')}/**`] })));
    assert.ok(!isCopied(picture, leftOut), `${picture} is copied by a build that leaves its folder out`);
    assert.deepEqual(wrongPictures(empty, { ...only, copies: f => isCopied(f, leftOut) }), notCopied);
  }
  // Only a folder of bird pictures may be empty: any other picture has to be in the worker's list.
  assert.deepEqual(wrongPictures([], { mayBeEmpty: new Set(['/assets/icons/png/*.webp']) }),
    ['/assets/icons/png/*.webp is in MAY_BE_EMPTY and is no folder of bird pictures', '/assets/icons/png/*.webp is in MAY_BE_EMPTY and nothing draws it']);
  // Every other address is held as before: one that fits no file, and a file that the list lacks.
  const made = (pattern, files) => [{ file: 'src/app/made-up.ts', line: 7, pattern, files }];
  const none = { mayBeEmpty: new Set() };
  assert.deepEqual(wrongPictures(made('/assets/cards/birds-nowhere/*.webp', []), none),
    ['src/app/made-up.ts:7 draws /assets/cards/birds-nowhere/*.webp, and the build serves no such file']);
  assert.deepEqual(wrongPictures(made('/assets/made-up.webp', ['/assets/made-up.webp']), none),
    [`src/app/made-up.ts:7 can draw /assets/made-up.webp, which the worker does not fetch by itself: ${HOW}`]);
  assert.deepEqual(wrongPictures(made('/assets/cards/birds/*.webp', ['/assets/cards/birds/11.webp']), none), []);
});
