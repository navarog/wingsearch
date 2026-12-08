// Where the bird is in each picture of the historical plates, and how tall the frame is that a
// card's page draws around it.
//
// A plate's picture is the card's picture box, 446 by 684 pixels, and the bird fills a part of it.
// The page frames the bird and not the whole picture (src/app/page-plate/plate-frame.ts), and for
// that scripts/plates/plate-boxes.mjs measures every picture and writes two files:
// src/assets/data/plate-boxes.json, the box around the drawn pixels of each, and
// src/app/page-plate/plate-frames.json, the height of each frame, which is in the bundle.
//
// This holds the two files to the pictures. It reads every picture of the pack again, from the
// file's own bytes (scripts/plates/webp-alpha.mjs: no package and no browser), so a number that is
// not the picture's fails here, and so does a picture that was added, taken out or cut again
// without the script being run. e2e/plate-frame.spec.ts asks a browser for the same boxes, and
// src/app/page-plate/plate-frame.spec.ts holds the page's copy of the rule to the same heights.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  GREATEST, LEAST, MARGIN, PICTURE, STEPS, boxesText, frameHeight, framesFileText, measure,
} from '../scripts/plates/plate-boxes.mjs'
import { alphaOf, drawnBox } from '../scripts/plates/webp-alpha.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = file => readFileSync(join(root, file), 'utf8')
const PACK = 'src/assets/cards/birds-plates'
const BOXES = 'src/assets/data/plate-boxes.json'
const FRAMES = 'src/app/page-plate/plate-frames.json'
const SCRIPT = 'scripts/plates/plate-boxes.mjs'

const boxes = JSON.parse(read(BOXES)).boxes
const heights = JSON.parse(read(FRAMES)).heights
// The cards that have a plate, as the site knows them, and the pictures that are there.
const plates = Object.keys(JSON.parse(read('src/assets/data/extra-assets.json')).plates)
const pictures = readdirSync(join(root, PACK)).filter(name => name.endsWith('.webp')).map(name => name.slice(0, -5))
  .sort((a, b) => a - b)
// Every picture of the pack, read again.
const measured = measure(join(root, PACK))

test('every plate has a box, and nothing else has one', () => {
  assert.ok(plates.length > 400, `the pack has ${plates.length} plates`)
  assert.deepEqual(pictures, plates, 'the pictures in the folder are not the plates of extra-assets.json')
  assert.deepEqual(Object.keys(boxes), plates, `${BOXES} does not have exactly the plates`)
})

test('every box is four whole numbers and lies inside the picture', () => {
  for (const [id, box] of Object.entries(boxes)) {
    assert.ok(Array.isArray(box) && box.length === 4 && box.every(Number.isInteger), `${id}: ${JSON.stringify(box)} is not four whole numbers`)
    const [left, top, width, height] = box
    assert.ok(left >= 0 && top >= 0 && width >= 1 && height >= 1, `${id}: ${JSON.stringify(box)} is no box`)
    assert.ok(left + width <= PICTURE.width && top + height <= PICTURE.height,
      `${id}: ${JSON.stringify(box)} reaches out of the picture's ${PICTURE.width} by ${PICTURE.height}`)
  }
})

test('every box is the box of its picture\'s drawn pixels', () => {
  const wrong = plates.filter(id => String(boxes[id]) !== String(measured[id]))
    .map(id => `${id}: ${JSON.stringify(boxes[id])} in the file, ${JSON.stringify(measured[id])} in the picture`)
  assert.deepEqual(wrong, [], `run node ${SCRIPT}`)
  // The box touches a drawn pixel on each of its four sides and leaves none out: said again in the
  // plainest way, on the alpha of three pictures, so that the reading above is not its own proof.
  for (const id of [plates[0], '140', plates[plates.length - 1]]) {
    const { width, height, alpha } = alphaOf(readFileSync(join(root, PACK, `${id}.webp`)))
    assert.deepEqual([width, height], [PICTURE.width, PICTURE.height])
    const [left, top, wide, tall] = boxes[id]
    const drawn = (x, y) => alpha[y * width + x] > 0
    const column = x => Array.from({ length: height }, (_, y) => y).some(y => drawn(x, y))
    const row = y => Array.from({ length: width }, (_, x) => x).some(x => drawn(x, y))
    assert.ok(column(left) && column(left + wide - 1) && row(top) && row(top + tall - 1), `${id}: a side of the box touches nothing`)
    for (let x = 0; x < width; x++) assert.ok(x >= left && x < left + wide || !column(x), `${id}: column ${x} is drawn and outside the box`)
    for (let y = 0; y < height; y++) assert.ok(y >= top && y < top + tall || !row(y), `${id}: line ${y} is drawn and outside the box`)
  }
})

test('both files are what the script writes for the pictures, byte for byte', () => {
  assert.equal(read(BOXES), boxesText(measured), `${BOXES}: run node ${SCRIPT}`)
  assert.equal(read(FRAMES), framesFileText(measured), `${FRAMES}: run node ${SCRIPT}`)
})

test('the frames\' heights are one character for each plate, in the order of the cards, by the rule', () => {
  assert.equal(heights.length, plates.length, 'one character for each plate')
  plates.forEach((id, place) => {
    const height = heights.charCodeAt(place)
    assert.equal(height, frameHeight(boxes[id]), `${id}: the frame is ${height} eightieths tall and its box ${JSON.stringify(boxes[id])}`)
    assert.ok(height >= LEAST && height <= GREATEST, `${id}: ${height} is no height a frame has`)
    // The bird has the margin on all four sides of a frame of that height, and the frame is no
    // step taller than that takes, unless it is the lowest or the tallest there is.
    const [, , wide, tall] = boxes[id]
    const needed = ((1 - 2 * MARGIN) * tall / wide + 2 * MARGIN) * STEPS
    if (height > LEAST) assert.ok(height - 1 < needed - 1e-9, `${id}: a step lower would do`)
    if (height < GREATEST) assert.ok(height >= needed - 1e-9, `${id}: the bird does not have its margin above and below`)
  })
  // Every character is one that prints, from `(` to `z`.
  assert.match(heights, /^[(-z]+$/)
})

test('the script and the page have the same rule', () => {
  const page = read('src/app/page-plate/plate-frame.ts')
  const script = read(SCRIPT)
  const constant = (text, name) => text.match(new RegExp(`export const ${name} = ([^\\n]+)`))?.[1]
  for (const [name, value] of Object.entries({ MARGIN, STEPS, LEAST, GREATEST })) {
    assert.equal(Number(constant(page, name)), value, `${name} in plate-frame.ts`)
    assert.equal(constant(script, name), constant(page, name), `${name} is not written the same in the two files`)
  }
  assert.equal(constant(page, 'PICTURE'), `{ width: ${PICTURE.width}, height: ${PICTURE.height} }`)
  // The two lines that are the rule stand in both files, letter for letter.
  for (const line of [
    'const needed = ((1 - 2 * MARGIN) * height / width + 2 * MARGIN) * STEPS',
    'return Math.min(GREATEST, Math.max(LEAST, Math.ceil(needed - 1e-9)))',
  ]) {
    assert.ok(page.includes(line), `plate-frame.ts no longer has the line: ${line}`)
    assert.ok(script.includes(line), `${SCRIPT} no longer has the line: ${line}`)
  }
  // The lowest frame is twice as wide as tall, and the tallest is the last step under the picture's own shape.
  assert.equal(LEAST / STEPS, 0.5)
  assert.ok(GREATEST / STEPS <= PICTURE.height / PICTURE.width && (GREATEST + 1) / STEPS > PICTURE.height / PICTURE.width)
  assert.equal(frameHeight([73, 195, 355, 152]), LEAST)
  assert.equal(frameHeight([73, 160, 355, 222]), 54)
  assert.equal(frameHeight([148, 101, 150, 340]), GREATEST)
})

// ---- the script ----

const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8' })

test('the script\'s check passes on the files as they are, and writes nothing', () => {
  const before = [read(BOXES), read(FRAMES)]
  const check = run('--check')
  assert.equal(check.status, 0, check.stderr)
  assert.match(check.stderr, new RegExp(`^${plates.length} boxes are what the pictures give\\. Frames at the lowest step: \\d+, at the tallest: \\d+\\.\n$`))
  assert.deepEqual([read(BOXES), read(FRAMES)], before)
})

// A pack of three of the plates in a folder of its own, with the two files the script writes for
// it: the script is tried on these, so that a run reads three pictures and not all of them.
const SOME = ['2', '229', '2023']
function small() {
  const folder = mkdtempSync(join(tmpdir(), 'plate-boxes-'))
  for (const id of SOME) copyFileSync(join(root, PACK, `${id}.webp`), join(folder, `${id}.webp`))
  const paths = ['--pictures', folder, '--boxes', join(folder, 'boxes.json'), '--frames', join(folder, 'frames.json')]
  return { folder, paths, written: join(folder, 'boxes.json'), frames: join(folder, 'frames.json') }
}

test('the script measures a folder of pictures and writes the two files for it, and only those', () => {
  const { folder, paths, written, frames } = small()
  try {
    // A file that is no card's picture is left alone.
    writeFileSync(join(folder, 'README.md'), 'not a picture')
    const before = [read(BOXES), read(FRAMES)]
    const made = run(...paths)
    assert.equal(made.status, 0, made.stderr)
    assert.equal(made.stderr, '3 boxes measured and written. Frames at the lowest step: 1, at the tallest: 1.\n')
    assert.deepEqual(JSON.parse(readFileSync(written, 'utf8')).boxes, Object.fromEntries(SOME.map(id => [id, boxes[id]])))
    assert.equal(JSON.parse(readFileSync(frames, 'utf8')).heights, SOME.map(id => heights[plates.indexOf(id)]).join(''))
    assert.deepEqual([read(BOXES), read(FRAMES)], before, 'the files of the site were written to')
    assert.deepEqual(readdirSync(folder).sort(), ['2.webp', '2023.webp', '229.webp', 'README.md', 'boxes.json', 'frames.json'])
    assert.equal(run('--check', ...paths).status, 0)
  } finally {
    rmSync(folder, { recursive: true })
  }
})

test('the script\'s check fails on one changed number, and names the card', () => {
  const { folder, paths, written, frames } = small()
  try {
    assert.equal(run(...paths).status, 0)
    const [boxesAsWritten, framesAsWritten] = [readFileSync(written, 'utf8'), readFileSync(frames, 'utf8')]
    const quoted = box => JSON.stringify(box).replace(/[[\]]/g, '\\$&')
    // Each of the four numbers of a box in turn, one more and one less.
    for (const place of [0, 1, 2, 3]) {
      for (const by of [1, -1]) {
        const file = JSON.parse(boxesAsWritten)
        file.boxes['229'][place] += by
        writeFileSync(written, boxesText(file.boxes))
        const check = run('--check', ...paths)
        assert.equal(check.status, 1, `number ${place} of card 229 changed by ${by} and the check passed`)
        assert.match(check.stderr,
          new RegExp(`^229: the box is ${quoted(file.boxes['229'])} in the file, and the picture's is ${quoted(boxes['229'])}$`, 'm'))
        assert.match(check.stderr, /^2 problem\(s\)\. Run node scripts\/plates\/plate-boxes\.mjs, which measures the pictures and writes both files\.$/m)
      }
    }
    // A check writes nothing: the changed file is still the changed file.
    assert.notEqual(readFileSync(written, 'utf8'), boxesAsWritten)
    writeFileSync(written, boxesAsWritten)

    // One height changed: the file of heights is not what the pictures give.
    const text = JSON.parse(framesAsWritten).heights
    writeFileSync(frames, JSON.stringify({ heights: String.fromCharCode(text.charCodeAt(0) + 1) + text.slice(1) }) + '\n')
    const check = run('--check', ...paths)
    assert.equal(check.status, 1)
    assert.equal(check.stderr.split('\n')[0], `${frames} is not what the pictures give`)
    writeFileSync(frames, framesAsWritten)

    // A picture more: the check names it. A picture less: the check names its box. And no file at all.
    copyFileSync(join(root, PACK, '4.webp'), join(folder, '4.webp'))
    assert.match(run('--check', ...paths).stderr, /^4: a picture and no box$/m)
    rmSync(join(folder, '4.webp'))
    rmSync(join(folder, '2023.webp'))
    assert.match(run('--check', ...paths).stderr, /^2023: a box and no picture$/m)
    rmSync(written)
    const none = run('--check', ...paths)
    assert.equal(none.status, 1)
    assert.match(none.stderr, /^229: a picture and no box$/m)
  } finally {
    rmSync(folder, { recursive: true })
  }
})

// ---- the reader ----

// A file as the reader takes it, put together here: the picture's size, its alpha written plainly
// (one byte a pixel, with one of the format's four filters), and where the colours would be, which
// the reader does not open, four bytes that are no picture. No program that draws would show it.
function madeUp(width, height, alpha, filter = 0) {
  const chunk = (name, data) => {
    const head = Buffer.alloc(8)
    head.write(name, 'latin1')
    head.writeUInt32LE(data.length, 4)
    return Buffer.concat([head, data, Buffer.alloc(data.length & 1)])
  }
  const size = Buffer.alloc(10)
  size[0] = 0x10
  size.writeUIntLE(width - 1, 4, 3)
  size.writeUIntLE(height - 1, 7, 3)
  // The filter, as the format's specification has it: each byte less a guess from its neighbours.
  const clamp = value => Math.max(0, Math.min(255, value))
  const stored = alpha.map((value, at) => {
    const [x, y] = [at % width, Math.floor(at / width)]
    const [left, above, corner] = [alpha[at - 1], alpha[at - width], alpha[at - width - 1]]
    const guess = !filter || !x && !y ? 0 : !y ? left : !x ? above : filter === 1 ? left : filter === 2 ? above : clamp(left + above - corner)
    return value - guess & 255
  })
  const body = Buffer.concat([
    Buffer.from('WEBP', 'latin1'), chunk('VP8X', size), chunk('ALPH', Buffer.from([filter << 2, ...stored])), chunk('VP8 ', Buffer.alloc(4)),
  ])
  const head = Buffer.alloc(8)
  head.write('RIFF', 'latin1')
  head.writeUInt32LE(body.length, 4)
  return Buffer.concat([head, body])
}

test('the reader finds the box of the pixels that are not fully transparent, whatever filter the alpha was written with', () => {
  const [width, height] = [9, 7]
  // A soft shape from (2,1) to (6,4): its edge pixels are almost transparent, and count.
  const alpha = Array.from({ length: width * height }, (_, at) => {
    const [x, y] = [at % width, Math.floor(at / width)]
    return x < 2 || x > 6 || y < 1 || y > 4 ? 0 : x === 2 || x === 6 || y === 1 || y === 4 ? 1 : 40 * x + 3 * y
  })
  for (const filter of [0, 1, 2, 3]) {
    const file = madeUp(width, height, alpha, filter)
    assert.deepEqual(Array.from(alphaOf(file).alpha), alpha, `filter ${filter}`)
    assert.deepEqual(drawnBox(file), { width, height, box: [2, 1, 5, 4] }, `filter ${filter}`)
  }
  // One pixel, in the last corner; and nothing at all.
  const corner = new Array(width * height).fill(0)
  corner[width * height - 1] = 255
  assert.deepEqual(drawnBox(madeUp(width, height, corner)).box, [8, 6, 1, 1])
  assert.equal(drawnBox(madeUp(width, height, new Array(width * height).fill(0))).box, null)
})

test('the script refuses a picture that is not a plate\'s size, one with nothing drawn, and a file it cannot read', () => {
  const folder = mkdtempSync(join(tmpdir(), 'plate-boxes-'))
  try {
    const paths = ['--pictures', folder, '--boxes', join(folder, 'boxes.json'), '--frames', join(folder, 'frames.json')]
    writeFileSync(join(folder, '7.webp'), madeUp(9, 7, new Array(63).fill(255)))
    writeFileSync(join(folder, '8.webp'), madeUp(PICTURE.width, PICTURE.height, new Array(PICTURE.width * PICTURE.height).fill(0)))
    writeFileSync(join(folder, '9.webp'), 'not a picture, whatever its name')
    const cut = readFileSync(join(root, PACK, '140.webp'))
    writeFileSync(join(folder, '10.webp'), cut.subarray(0, cut.length - 2000))
    const refused = run(...paths)
    assert.equal(refused.status, 1)
    assert.deepEqual(refused.stderr.trim().split('\n').map(line => line.replace(/(cannot be read): .*/, '$1')), [
      '7.webp: 9 by 7, not a plate\'s 446 by 684',
      '8.webp: every pixel is transparent',
      '9.webp: the picture cannot be read',
      '10.webp: the picture cannot be read',
    ])
    assert.deepEqual(readdirSync(folder).sort(), ['10.webp', '7.webp', '8.webp', '9.webp'], 'a file was written all the same')
  } finally {
    rmSync(folder, { recursive: true })
  }
})

test('the script and the reader need Node and nothing else, and ask no server for anything', () => {
  for (const file of [SCRIPT, 'scripts/plates/webp-alpha.mjs']) {
    const text = read(file)
    const imports = [...text.matchAll(/^import .* from '([^']+)'$/gm)].map(([, from]) => from)
    assert.ok(imports.every(from => from.startsWith('node:') || from === './webp-alpha.mjs'), `${file} imports ${imports.join(', ')}`)
    assert.ok(!/\bimport\(|\brequire\(|\bfetch\(|https?:\/\//.test(text), `${file} loads something, or names an address`)
    for (const module of ['node:http', 'node:https', 'node:net', 'node:child_process', 'node:dns', 'node:tls'])
      assert.ok(!imports.includes(module), `${file} imports ${module}`)
  }
})

// ---- where the two files are ----

// As Angular's builder reads the patterns of ngsw-config.json (test/card-page.test.mjs has the same reading).
function patternToRegex(glob) {
  const parts = glob.split('/')
  const name = part => part.replace(/[.+^${}()|[\]\\*?]/g, m => m === '*' ? '[^/]*' : m === '?' ? '[^/]' : `\\${m}`)
  return new RegExp('^' + parts.map((part, i) => {
    const last = i === parts.length - 1
    if (part === '**') return last ? '.*' : '(?:.+\\/)?'
    return name(part) + (last ? '' : '\\/')
  }).join('') + '$')
}
const matcher = patterns => file => patterns.reduce((is, p) =>
  p.startsWith('!') ? is && !patternToRegex(p.slice(1)).test(file) : is || patternToRegex(p).test(file), false)

test('the boxes are a file that a visitor asks for with the credits, and the heights are in the bundle and nowhere else', () => {
  const service = read('src/app/plates/plates.service.ts')
  // The page asks for the boxes at the address the script writes them to, beside the credits.
  assert.equal(service.match(/boxes: '([^']+)'/)?.[1], BOXES.replace('src/', ''))
  assert.equal(service.match(/credits: '([^']+)'/)?.[1], 'assets/data/plates.json')
  // The heights are read into the bundle from a file that is not among the files the site serves.
  assert.match(service, /^import PlateFrames from '\.\.\/page-plate\/plate-frames\.json'$/m)
  assert.ok(!FRAMES.startsWith('src/assets/'))
  // Nothing else in the app reads the file of boxes into the bundle: only a visitor who opens the
  // page of a card that has a plate needs the boxes, whatever they chose for the cards.
  const walk = folder => readdirSync(join(root, folder), { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? walk(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`])
  const readers = walk('src').filter(file => /\.ts$/.test(file) && !/\.spec\.ts$/.test(file) && /import [^\n]*plate-boxes\.json/.test(read(file)))
  assert.deepEqual(readers, [], 'the file of boxes is imported into the bundle')

  // The worker fetches it for nobody ahead of time, and keeps it, as a file, once a visit has asked for it.
  const { assetGroups, dataGroups = [] } = JSON.parse(read('ngsw-config.json'))
  const address = '/' + BOXES.replace('src/', '')
  for (const group of assetGroups.filter(group => group.installMode === 'prefetch'))
    assert.equal(matcher(group.resources.files)(address), false, `the ${group.name} group would fetch ${address} for every visitor`)
  assert.ok(assetGroups.some(group => group.installMode === 'lazy' && matcher(group.resources.files)(address)), `no group keeps ${address}`)
  assert.ok(!dataGroups.some(group => matcher(group.urls)(address)), `${address} is in a data group too`)
  // The control: the same reading does find what the worker fetches by itself.
  assert.ok(assetGroups.some(group => group.installMode === 'prefetch' && matcher(group.resources.files)('/assets/icons/png/point.webp')))
})
