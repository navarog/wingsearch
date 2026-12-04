// The service worker fetches a list of pictures by itself, with every version of the site: the
// `first-screen-pictures` group of ngsw-config.json. They are what any screen of cards is drawn
// with: the symbols on the cards and in their dialogs, the filter panel's icons, the page's
// backgrounds. Everything else under assets/ and media/ the worker keeps only once a page has
// asked for it through the worker, and a first visit asks before the worker exists. So a picture
// that is missing from the list is a broken picture for a visitor who comes back without a
// connection, and for one who already has the worker when a new version starts to use it.
//
// This holds the list to the source: every picture a template, a component or a stylesheet can
// draw is in it, except the bird pictures (too many to fetch for everyone) and the few that are
// named below with the reason; every line of the list names a file; nothing in it is drawn by
// nothing; and no group the worker fetches by itself reaches the big things.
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
  ['/media/consent-background.webp', 'the cookie question: only a visitor who has not answered it sees it'],
  ['/media/falcon.webp', 'the cookie question: only a visitor who has not answered it sees it'],
]);
// The pictures of the birds, in the regular art and in each pack: one per card. A visitor keeps
// the ones their own visits have shown, and a card without its picture is drawn without one.
const BIRD_PICTURE = /^\/assets\/cards\/birds[^/]*\//;
// The list is fetched in full by a visitor who already has the worker, so it is kept small.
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
function patternToRegex(glob) {
  const parts = glob.split('/');
  return new RegExp('^' + parts.map((part, i) => {
    const last = i === parts.length - 1;
    if (part === '**') return last ? '.*' : '(?:.+\\/)?';
    return part.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + (last ? '' : '\\/');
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

// The build copies src/assets to assets/, without the files angular.json leaves out.
const angular = JSON.parse(read(path.join(root, 'angular.json')));
const copied = angular.projects.wingsearch.architect.build.options.assets.filter(a => typeof a === 'object' && a.input === 'src/assets');
const ships = file => copied.some(a => patternToRegex(a.glob).test(file) && !(a.ignore || []).some(i => patternToRegex(i).test(file)));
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
function pagePictures(text) {
  const clean = withoutComments(text).replace(/\{\{[^}]*\}\}|\$\{[^}]*\}|\$\d/g, m => '*' + m.replace(/[^\n]/g, ''));
  return [...clean.matchAll(/(?<![\w./*-])(?:\.\/|\/)?(assets\/[\w./*-]+\.(?:webp|svg|png|jpe?g|gif|avif))(?![\w*])/gi)]
    .map(m => ({ line: clean.slice(0, m.index).split('\n').length, pattern: `/${m[1]}` }));
}
const drawn = () => [
  ...pages.flatMap(file => pagePictures(read(file)).map(use => ({ ...use, file: rel(file), files: served.filter(f => patternToRegex(use.pattern).test(f)) }))),
  ...sheets.flatMap(file => sheetPictures(read(file)).map(use => ({ line: use.line, pattern: use.path, file: rel(file), files: served.includes(use.path) ? [use.path] : [] }))),
];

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
  const wrong = [];
  for (const use of uses) {
    if (use.files.length === 0) wrong.push(`${use.file}:${use.line} draws ${use.pattern}, and the build serves no such file`);
    for (const f of use.files) {
      if (kept(f) || takenOut(f) || BIRD_PICTURE.test(f) || LEFT_TO_THE_VISIT.has(f)) continue;
      wrong.push(`${use.file}:${use.line} can draw ${f}, which the worker does not fetch by itself: ${HOW}`);
    }
  }
  assert.deepEqual([...new Set(wrong)], []);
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
// a card; or in a template, in full.
const DATA = path.join(root, 'src/assets/data');
const texts = [
  ...['master.json', 'bonus.json', 'hummingbirds.json', 'general.json', 'parameters.json'].map(f => read(path.join(DATA, f))),
  ...fs.readdirSync(path.join(DATA, 'i18n')).filter(f => f.endsWith('.json')).map(f => read(path.join(DATA, 'i18n', f))),
].join('\n');
const code = pages.map(file => withoutComments(read(file))).join('\n');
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

test('the worker fetches nothing big by itself', () => {
  // What a group that is fetched in full must never reach: a bird's picture in any art, the
  // link-preview pictures, the pages written at build time, the card data and translations.
  const big = [...served.filter(f => BIRD_PICTURE.test(f) || f.startsWith('/assets/data/')), '/preview/11.jpg', '/card/11.html', '/sitemap.xml'];
  assert.ok(big.length > 700, 'the bird pictures were not found in src/assets');
  for (const g of assetGroups.filter(g => g.installMode !== 'lazy')) {
    assert.deepEqual(big.filter(matcher(g.resources.files)), [], `the ${g.name} group is fetched by every visitor, and reaches these`);
  }
  const bytes = served.filter(kept).reduce((n, f) => n + size.get(f), 0);
  assert.ok(bytes <= MOST_BYTES, `the ${GROUP} group comes to ${bytes} bytes, over ${MOST_BYTES}: `
    + 'a visitor who already has the worker downloads all of it. Leave a large picture to the visit that shows it (LEFT_TO_THE_VISIT)');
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
  // And the patterns are read as the builder reads them.
  const fits = (list, file) => matcher(list)(file);
  assert.ok(fits(['/assets/icons/**/*.webp'], '/assets/icons/png/egg.webp'));
  assert.ok(fits(['/assets/icons/**/*.webp'], '/assets/icons/png/expansion-indicators/core.webp'));
  assert.ok(!fits(['/assets/icons/**/*.webp'], '/assets/icons/pwa/72x72.png'));
  assert.ok(!fits(['/assets/icons/*.webp'], '/assets/icons/png/egg.webp'));
  assert.ok(!fits(['/assets/icons/**/*.webp', '!/assets/icons/png/egg.webp'], '/assets/icons/png/egg.webp'));
  assert.ok(fits(['!/assets/icons/png/egg.webp', '/assets/icons/**/*.webp'], '/assets/icons/png/egg.webp'));
  assert.ok(!fits(['/media/teal.webp'], '/media/tealXwebp'));
  assert.ok(fits(['/assets/**'], '/assets/cards/birds/11.webp'));
});
