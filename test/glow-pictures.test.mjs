// In the text of a power a card prints some symbols another way than anywhere else: the seed and
// the rodent darker, and on a coloured band every symbol that has one on a soft glow. The pipe that
// writes a symbol (src/app/iconize.pipe.ts) names the pictures for both in its tables: the darker
// pictures, the symbols whose glow is a picture of its own under the symbol (in the folder
// glow-layer/), with the two of them that stand in a square box and the three that are narrower
// than they are high, and the two symbols whose glow and sign are one picture.
//
// A name in a table that has no file is a broken picture on every card that has the symbol, and
// only there, so nothing else would notice it. A glow picture in the folder that no table names is
// fetched by every visitor's service worker for nothing. This holds the tables and the folder to
// each other, the glow pictures to their shape, and the card to asking for both.
// Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const FOLDER = 'src/assets/icons/png';
const LAYERS = `${FOLDER}/glow-layer`;
const has = file => fs.existsSync(path.join(root, file));

// ---- The pipe's tables, as they are written ----

const pipe = read('src/app/iconize.pipe.ts');
/** The entries of a table of the pipe that is written as `NAME = { key: 'value', ... }`. */
function table(name) {
  const found = new RegExp(`${name}[^=\\n]*= \\{([^}]*)\\}`).exec(pipe);
  assert.ok(found, `src/app/iconize.pipe.ts has no table ${name} written as { key: 'value' }`);
  return [...found[1].matchAll(/(?:'([^']+)'|([\w-]+)):\s*'([^']+)'/g)].map(entry => [entry[1] ?? entry[2], entry[3]]);
}
/** The names of a list of the pipe that is written as `NAME = [ 'name', ... ]`. */
function list(name) {
  const found = new RegExp(`${name}[^=\\n]*= \\[([^\\]]*)\\]`).exec(pipe);
  assert.ok(found, `src/app/iconize.pipe.ts has no list ${name} written as [ 'name' ]`);
  return [...found[1].matchAll(/'([^']+)'/g)].map(entry => entry[1]);
}
const DARK = table('DARK_MAP');
const ONE_PICTURE = table('GLOW_MAP');
const ON_A_LAYER = list('GLOW_LAYERS');
const IN_A_SQUARE = list('GLOW_IN_A_SQUARE');
const NARROW = list('GLOW_NARROW');

// ---- The size of a picture, from its own first bytes ----

/** Width and height of a WebP file, in pixels. */
function webpSize(file) {
  const bytes = fs.readFileSync(path.join(root, file));
  assert.equal(bytes.toString('latin1', 0, 4) + bytes.toString('latin1', 8, 12), 'RIFFWEBP', `${file} is no WebP file`);
  const kind = bytes.toString('latin1', 12, 16);
  // The three ways a WebP file begins: with its size written out, as a lossless picture, as a lossy one.
  if (kind === 'VP8X') return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)];
  if (kind === 'VP8L') {
    const bits = bytes.readUInt32LE(21);
    return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)];
  }
  assert.equal(kind, 'VP8 ', `${file} begins in a way this test does not read`);
  return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
}

test('the pipe has its tables, and a symbol is in one of the two for a glow at the most', () => {
  assert.ok(DARK.length > 0 && ONE_PICTURE.length > 0 && ON_A_LAYER.length > 0, 'a table of the pipe was read as empty');
  // A darker picture is what stands on the glow, so a symbol with a darker picture is on a layer by that picture's name.
  const drawn = name => Object.fromEntries(DARK)[name] ?? name;
  const both = ONE_PICTURE.map(([name]) => name).filter(name => ON_A_LAYER.includes(drawn(name)));
  assert.deepEqual(both, [], 'drawn as one picture and on a layer as well');
  assert.equal(new Set(ON_A_LAYER).size, ON_A_LAYER.length, 'a name stands twice in GLOW_LAYERS');
});

test('every picture the pipe can write for a power\'s text is a file, with its .png beside it', () => {
  // The folder keeps a .png beside every .webp: the build ships the .webp alone.
  const wanted = [
    ...DARK.flatMap(([name, dark]) => [[`${FOLDER}/${name}`, `the symbol [${name}]`], [`${FOLDER}/${dark}`, `the darker picture of [${name}]`]]),
    ...ONE_PICTURE.flatMap(([name, file]) => [[`${FOLDER}/${name}`, `the symbol [${name}]`], [`${FOLDER}/${file}`, `[${name}] on its glow`]]),
    ...ON_A_LAYER.flatMap(name => [[`${FOLDER}/${name}`, `the picture that stands on the glow of ${name}`], [`${LAYERS}/${name}`, `the glow under ${name}`]]),
  ];
  const missing = wanted.flatMap(([file, what]) => ['.webp', '.png'].filter(kind => !has(file + kind)).map(kind => `${file}${kind} (${what})`));
  assert.deepEqual(missing, [], 'named in src/app/iconize.pipe.ts, and no file of the repository');
});

test('no glow picture is left in the folder that the pipe does not name', () => {
  const named = new Set([
    ...ONE_PICTURE.flatMap(([, file]) => [`${file}.webp`, `${file}.png`]),
  ]);
  const left = fs.readdirSync(path.join(root, FOLDER)).filter(file => /glow/.test(file) && file !== 'glow-layer' && !named.has(file));
  assert.deepEqual(left, [], `in ${FOLDER}, and no table of the pipe names it: every visitor's service worker would fetch it for nothing`);
  const layers = new Set(ON_A_LAYER.flatMap(name => [`${name}.webp`, `${name}.png`]));
  assert.deepEqual(fs.readdirSync(path.join(root, LAYERS)).filter(file => !layers.has(file)), [],
    `in ${LAYERS}, and GLOW_LAYERS does not name it`);
});

test('a glow picture is a square, as the stylesheet lays it', () => {
  // A glow is laid as a square 2.5 times the symbol's longer side, the symbol's place in its middle
  // (`.icon-glow` and `.icon-on-glow` in src/styles.scss). A picture of another shape would be squeezed.
  for (const file of [...ON_A_LAYER.map(name => `${LAYERS}/${name}.webp`), ...ONE_PICTURE.map(([, file]) => `${FOLDER}/${file}.webp`)]) {
    const [width, height] = webpSize(file);
    assert.ok(width > 0 && width === height, `${file} is ${width} by ${height}`);
  }
});

test('a symbol that stands on its glow in a square box is on a glow, and its picture is no square', () => {
  // The square box is for a picture of another shape: a square picture has it anyway, and an
  // entry for one would say nothing. The stylesheet makes the picture's own box that square and
  // draws the picture into its middle (`.icon-slot-square .icon-image` in src/styles.scss).
  assert.deepEqual(IN_A_SQUARE.filter(name => !ON_A_LAYER.includes(name)), [], 'in GLOW_IN_A_SQUARE and not in GLOW_LAYERS');
  for (const name of IN_A_SQUARE) {
    const [width, height] = webpSize(`${FOLDER}/${name}.webp`);
    assert.notEqual(width, height, `${FOLDER}/${name}.webp is a square: take ${name} out of GLOW_IN_A_SQUARE`);
  }
  assert.match(read('src/styles.scss'), /\.icon-slot-square \.icon-image\s*\{\s*width: 1em;\s*height: 1em;\s*object-fit: contain;\s*\}/,
    'src/styles.scss does not make the picture of .icon-slot-square a square of one em with the picture in its middle');
});

test('the stylesheet lays a glow\'s middle on the middle of its symbol, whatever the symbol\'s width', () => {
  // A glow stands in the line before its symbol and is moved onto it: half of itself and half of the
  // symbol to the right (`.icon-glow` in src/styles.scss). A symbol is 1em high in its line. One that
  // is as wide as it is high, or stands in the square box, is 1em wide, which is the stylesheet's
  // plain rule. One that is narrower than it is high is named in GLOW_NARROW, and the stylesheet has
  // a rule with its picture's own width for it. A picture that is wider than it is high is lower
  // than 1em in its line, which no rule here is written for.
  const sheet = read('src/styles.scss');
  assert.match(sheet, /\.icon-glow\s*\{[^}]*\bleft: calc\(1\.25em \+ 0\.5em\);/, 'src/styles.scss does not move .icon-glow by half of itself and half of a symbol of 1em');
  assert.deepEqual(NARROW.filter(name => !ON_A_LAYER.includes(name)), [], 'in GLOW_NARROW and not in GLOW_LAYERS');
  assert.deepEqual(NARROW.filter(name => IN_A_SQUARE.includes(name)), [], 'in GLOW_NARROW and in GLOW_IN_A_SQUARE');
  for (const name of ON_A_LAYER.filter(name => !IN_A_SQUARE.includes(name))) {
    const [width, height] = webpSize(`${FOLDER}/${name}.webp`);
    const rule = new RegExp(`\\.icon-glow-${name}\\s*\\{([^}]*)\\}`).exec(sheet);
    assert.ok(width <= height, `${FOLDER}/${name}.webp is ${width} by ${height}, wider than it is high: put ${name} into GLOW_IN_A_SQUARE`);
    if (width === height) {
      assert.ok(!NARROW.includes(name), `${FOLDER}/${name}.webp is a square: take ${name} out of GLOW_NARROW`);
      assert.ok(!rule, `${FOLDER}/${name}.webp is a square, and src/styles.scss has a rule of its own for .icon-glow-${name}`);
      continue;
    }
    assert.ok(NARROW.includes(name), `${FOLDER}/${name}.webp is ${width} by ${height}: ${name} is not in GLOW_NARROW, so its glow lies beside its middle`);
    const left = `left: calc(1.25em + ${width}em / ${2 * height});`;
    assert.ok(rule && rule[1].includes(left), `.icon-glow-${name} in src/styles.scss does not say ${left} (${FOLDER}/${name}.webp is ${width} by ${height})`);
  }
});

test('the stylesheet takes the card sign on its glow for as wide as the plain card sign is', () => {
  // A picture that holds glow and sign together is shown 2.5em wide and high. The left and the top
  // margin take back its width and its height, and the right and the lower margin stand in for the
  // plain picture's size, 1em each for a square. For a plain picture that is not a square the right
  // margin and the way to the sign's middle are written with the plain picture's own shape. A
  // browser cuts that margin once and the plain picture's width twice, so such a sign can take up
  // to a thirty-second of a pixel more room in its line than its plain picture (the stylesheet's
  // comment says it), which this test does not see: it reads the rule and no page.
  const sheet = read('src/styles.scss');
  for (const [name] of ONE_PICTURE) {
    const [width, height] = webpSize(`${FOLDER}/${name}.webp`);
    const rule = new RegExp(`\\.icon-on-glow-${name}\\s*\\{([^}]*)\\}`).exec(sheet);
    if (width === height) {
      assert.ok(!rule, `${FOLDER}/${name}.webp is a square, and src/styles.scss has a rule of its own for .icon-on-glow-${name}`);
      continue;
    }
    assert.ok(height > width, `${FOLDER}/${name}.webp is wider than it is high: src/styles.scss lays such a picture by its height`);
    assert.ok(rule, `${FOLDER}/${name}.webp is ${width} by ${height}, and src/styles.scss has no rule .icon-on-glow-${name} for its sides`);
    for (const line of [`margin-right: calc(${width}em / ${height});`, `left: calc(1.25em + ${width}em / ${2 * height});`]) {
      assert.ok(rule[1].includes(line), `.icon-on-glow-${name} in src/styles.scss does not say ${line} `
        + `(${FOLDER}/${name}.webp is ${width} by ${height})`);
    }
  }
  assert.match(sheet, /\.icon-image\.icon-on-glow\s*\{[^}]*\bmargin: -2\.5em 1em 1em -2\.5em;/,
    'src/styles.scss does not give .icon-on-glow the margins that stand in for a plain picture of 1em each way');
});

test('the card asks for the darker pictures in every power\'s text, and for a glow in a coloured one alone', () => {
  // On white the card's glow cannot be seen, and a picture that holds glow and sign together would
  // show its glow there. Nothing but the card's power asks the pipe for either: the cost on a
  // card, the power in words on a card's page and every other text keep the plain pictures.
  const asks = [];
  const walk = dir => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(file);
      else if (/\.(html|ts)$/.test(entry.name) && !/\.spec\.ts$/.test(entry.name)) {
        for (const found of read(file).matchAll(/\|\s*iconize\s*:([^)|"]*)/g)) asks.push(`${file}: iconize:${found[1].trim()}`);
      }
    }
  };
  walk('src/app');
  assert.deepEqual(asks, ['src/app/bird-card/bird-card.component.html: iconize:true:card.Color !== \'white\'']);
});
