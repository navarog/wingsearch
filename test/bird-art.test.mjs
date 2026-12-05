// Bird art sent by players: the pack, and the parts of scripts/bird-art that need no browser.
//
// The first half is the contract of the community pack: every picture in
// src/assets/cards/birds-community has a record in src/assets/data/community-art.json whose
// sha256 is the file's, every record has its picture, and the record's bird is the card with
// that id in the site's data. It passes on the repository as it is (an empty pack too), and each
// kind of break is made in a copy and shown to fail.
//
// The second half is what the import script does with a stranger's form and a stranger's file
// before any picture is decoded: the answers, the name, the link, the card, the file's header.
// Every picture here is a plain shape drawn by the test; no picture file is read from anywhere
// or kept. e2e/bird-art.spec.ts runs the commands end to end, which needs the browser.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'
import { NO_SANDBOX, run } from '../scripts/bird-art/bird-art.mjs'
import { ASKED_SHAPE, WINDOWS, clearZone, onPicture, shownPart } from '../scripts/bird-art/card-window.mjs'
import {
  LABELS, LICENCES, NAME_MAX, LINK_MAX, NOT_ASKED_ANY_MORE, Refusal, STATEMENTS, checkDate, checkLink, checkName, findCard, loadCards,
  parseIssueBody, show, uploads,
} from '../scripts/bird-art/form.mjs'
import {
  ABOUT, PACK_DIR, RECORD_FILE, RECORD_LICENCES, addPicture, changeCredit, checkPack, pictureFile, readRecords, sha256, writeRecords,
} from '../scripts/bird-art/pack.mjs'
import {
  LIMITS, NEAR, SAME, STORED, background, distance, drawn, fitToCard, inspect, mirrored, scaleDown, sizeAndShape, takeOutBackground,
  thumbnail, underPrint,
} from '../scripts/bird-art/picture.mjs'
import { bareWebp, webpInfo } from '../scripts/bird-art/webp.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const from = (...codes) => String.fromCodePoint(...codes)

// ---------------------------------------------------------------------------------------------
// Things the tests make for themselves

/** A copy of what the script reads of a checkout, with an empty pack, in a temporary folder. */
function checkout(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bird-art-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const data = join(dir, 'src', 'assets', 'data')
  mkdirSync(join(dir, PACK_DIR), { recursive: true })
  mkdirSync(data, { recursive: true })
  for (const file of ['master.json', 'hummingbirds.json', 'i18n']) cpSync(join(root, 'src', 'assets', 'data', file), join(data, file), { recursive: true })
  writeFileSync(join(dir, RECORD_FILE), JSON.stringify({ about: ABOUT, pictures: {} }, null, 2) + '\n')
  return dir
}

/** The container of a WebP of the given size around bytes that are no picture: enough for the pack's checks. */
function webp(width = STORED.width, height = STORED.height, extra = []) {
  const chunk = (type, data) => {
    const head = Buffer.alloc(8)
    head.write(type, 0, 'latin1')
    head.writeUInt32LE(data.length, 4)
    return Buffer.concat([head, data, Buffer.alloc(data.length & 1)])
  }
  const header = Buffer.alloc(10)
  header[0] = 0x10 | (extra.length ? 0x08 : 0)
  header.writeUIntLE(width - 1, 4, 3)
  header.writeUIntLE(height - 1, 7, 3)
  const body = Buffer.concat([chunk('VP8X', header), chunk('ALPH', Buffer.from([0, 1, 2])), chunk('VP8 ', Buffer.from('not a picture')),
    ...extra.map(([type, text]) => chunk(type, Buffer.from(text)))])
  const head = Buffer.alloc(12)
  head.write('RIFF', 0, 'latin1')
  head.writeUInt32LE(body.length + 4, 4)
  head.write('WEBP', 8, 'latin1')
  return Buffer.concat([head, body])
}

const RECORD = {
  bird: 'Acorn Woodpecker', scientific: 'Melanerpes formicivorus', name: 'Jane Example', link: 'https://example.org/jane',
  licence: 'CC-BY-4.0', date: '2026-12-01', issue: 7, changes: 'background taken out, resized, WebP',
}

/** A PNG file of these pixels, with any further chunks before its end. */
function png({ width, height, data }, chunks = []) {
  const chunk = (type, body) => {
    const out = Buffer.alloc(12 + body.length)
    out.writeUInt32BE(body.length, 0)
    out.write(type, 4, 'latin1')
    body.copy(out, 8)
    out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length)
    return out
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 6, 0, 0, 0], 8)
  const lines = Buffer.alloc(height * (1 + width * 4))
  for (let y = 0; y < height; y++) Buffer.from(data.buffer, y * width * 4, width * 4).copy(lines, y * (1 + width * 4) + 1)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header),
    ...chunks.map(([type, body]) => chunk(type, Buffer.from(body))), chunk('IDAT', deflateSync(lines)), chunk('IEND', Buffer.alloc(0))])
}

/** The header of a JPEG of the given size, up to where its data would begin, with any further parts. */
function jpegHeader(width, height, parts = []) {
  const part = (marker, body) => {
    const head = Buffer.from([0xff, marker, 0, 0])
    head.writeUInt16BE(body.length + 2, 2)
    return Buffer.concat([head, body])
  }
  const frame = Buffer.from([8, 0, 0, 0, 0, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1])
  frame.writeUInt16BE(height, 1)
  frame.writeUInt16BE(width, 3)
  return Buffer.concat([Buffer.from([0xff, 0xd8]), part(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
    ...parts.map(([marker, body]) => part(marker, Buffer.from(body, 'latin1'))), part(0xc0, frame),
    part(0xda, Buffer.from([3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0])), Buffer.from([0xff, 0xd9])])
}

/** A picture of one ground with an ellipse on it. `ground` and `colour` are [red, green, blue, alpha]. */
function shape(width, height, { ground = [255, 255, 255, 255], colour = [40, 90, 160, 255], cx = 0.5, cy = 0.45, rx = 0.3, ry = 0.24, paint } = {}) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inside = ((x + 0.5) / width - cx) ** 2 / rx ** 2 + ((y + 0.5) / height - cy) ** 2 / ry ** 2 <= 1
      data.set(inside ? colour : paint ? paint(x / width, y / height) : ground, (y * width + x) * 4)
    }
  }
  return { width, height, data }
}

/** The address GitHub gives a file that was dragged into a text box of an issue. */
const UPLOADED = 'https://github.com/user-attachments/assets/1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed'

/** The text of an issue as the form writes it, with any answer or tick changed. */
function issueBody(changes = {}) {
  const answers = {
    bird: 'Acorn Woodpecker (Melanerpes formicivorus)',
    card: '_No response_',
    picture: `![picture.png](${UPLOADED})`,
    name: 'Jane Example',
    link: '_No response_',
    licence: Object.keys(LICENCES)[0],
    statements: STATEMENTS.map((statement, index) => `- [${(changes.unticked ?? []).includes(index) ? ' ' : 'X'}] ${statement}`).join('\n'),
    ...changes.answers,
  }
  return Object.keys(LABELS).map(key => `### ${LABELS[key]}\n\n${answers[key]}\n`).join('\n')
}

const refuses = (work, pattern) => assert.throws(work, error => error instanceof Refusal && pattern.test(error.message),
  `expected a refusal that says ${pattern}`)

// ---------------------------------------------------------------------------------------------
// The pack: picture, record and index held together

test('the pack in the repository holds together: every picture has its record, every record its picture and its bird', () => {
  assert.deepEqual(checkPack(root), [])
})

test('the credit file is the index: its keys are the cards that have a picture, and it says whose the pictures are', () => {
  const file = JSON.parse(readFileSync(join(root, RECORD_FILE), 'utf8'))
  assert.deepEqual(Object.keys(file), ['about', 'pictures'])
  assert.equal(file.about, ABOUT)
  assert.match(file.about, /not under the licence of the rest of the repository/)
  const pictures = readdirSync(join(root, PACK_DIR)).filter(name => name.endsWith('.webp')).map(name => name.slice(0, -5))
  assert.deepEqual(Object.keys(file.pictures).sort(), pictures.sort())
})

// Angular leaves a .gitkeep out of a build by itself only at the top of an assets folder, and
// this one is two folders down. Without the line the build ships the empty file and the service
// worker's list names it. (e2e/bird-art.spec.ts looks at the build itself; this says it sooner.)
test('the build takes the pack\'s folder without the empty file that keeps it in the repository', () => {
  assert.ok(existsSync(join(root, PACK_DIR, '.gitkeep')), 'the folder is kept by a .gitkeep')
  const builds = Object.values(JSON.parse(readFileSync(join(root, 'angular.json'), 'utf8')).projects).map(project => project.architect.build)
  // A configuration that has a list of its own replaces the list of the build options whole, so
  // each list is held to it by itself.
  const lists = builds.flatMap(build => [build.options, ...Object.values(build.configurations ?? {})])
    .map(options => options.assets).filter(Boolean)
  assert.ok(lists.length >= 1)
  for (const copied of lists) {
    const whole = copied.filter(entry => entry.input === 'src/assets' && entry.glob === '**/*')
    assert.equal(whole.length, 1, 'one entry copies the assets folder whole')
    assert.ok(whole[0].ignore.includes('**/.gitkeep'), 'that entry leaves out .gitkeep at any depth')
    // And nothing else of the pack is left out: its pictures are .webp, its credit file is .json.
    assert.deepEqual(whole[0].ignore.filter(pattern => /webp|json|birds-community|data\//.test(pattern)), [])
  }
})

test('the README says, where it names the repository\'s licence, that the pack\'s pictures are not under it', () => {
  const licence = readFileSync(join(root, 'README.md'), 'utf8').split(/^## License$/m)[1] ?? ''
  assert.match(licence, /src\/assets\/cards\/birds-community\b[^.]*\bnot under it\./)
  assert.ok(licence.includes('src/assets/data/community-art.json'), 'it names the file that says what each picture\'s artist allowed')
  // That is one of two things and only the first is a licence, so the notice does not say that every picture has one.
  for (const value of RECORD_LICENCES) assert.ok(licence.includes(`\`${value}\``), `it names ${value}`)
  assert.match(licence, /`Wingsearch-only` is no licence/)
  assert.doesNotMatch(licence, /under the licence named for it/)
})

test('where a document says what "Wingsearch only" allows, it says no more than is true of a file in a public repository', () => {
  // GitHub's terms let its users view a public repository and fork it on GitHub, whatever a file's artist allowed.
  // So no document says that nobody else can do anything with such a file: each says what the artist allowed and names the fork.
  const text = file => readFileSync(join(root, file), 'utf8')
  const part = (file, from, to) => text(file).split(from)[1]?.split(to)[0] ?? ''
  const said = {
    'the credit file about itself': ABOUT,
    'README.md, "License"': part('README.md', /^## License$/m, /^## /m),
    'CONTRIBUTING.md, "Sending your own picture"': part('CONTRIBUTING.md', /^### Sending your own picture$/m, /^## /m),
    'the tool\'s README, "The two licences"': part('scripts/bird-art/README.md', /^## The two licences$/m, /^## /m),
    'CLAUDE.md, "Bird art sent by players"': part('CLAUDE.md', /^### Bird art sent by players$/m, /^## /m),
  }
  for (const [where, words] of Object.entries(said)) {
    assert.match(words, /Wingsearch[- ]only/, `${where} speaks of the choice`)
    assert.doesNotMatch(words, /nobody else (?:may|can) use|lets nobody else|use it at all|does not change that/i, where)
    assert.match(words, /GitHub/, `${where} names GitHub`)
    assert.match(words, /\bfork/, `${where} names the fork`)
  }
  // GitHub's own grant holds for everything that is put on GitHub, whichever choice was made. The
  // two documents an artist and a maintainer read quote it, in the words of GitHub's Terms of
  // Service, section D.4, as they stood in a copy of 4 December 2026.
  const grant = '"You grant GitHub and our Affiliates the right to store, host, archive, parse, display, and make copies of Your Content '
    + 'as necessary to provide, develop, and improve the Service, including by training AI Features, and for the purpose of training, '
    + 'developing, and improving artificial intelligence and machine learning models and technologies of our Affiliates."'
  for (const where of ['CONTRIBUTING.md, "Sending your own picture"', 'the tool\'s README, "The two licences"']) {
    const words = said[where].replace(/\s+/g, ' ')
    assert.ok(words.includes(grant), `${where} quotes GitHub's own grant word for word`)
    assert.match(words, /\bD\.4\b/, `${where} says where the words stand`)
    assert.match(words, /4 December 2026/, `${where} says when they were read`)
  }
})

test('a pack with a picture holds together, and each kind of break is found', async t => {
  const dir = checkout(t)
  const picture = webp()
  const restore = () => {
    rmSync(join(dir, PACK_DIR), { recursive: true, force: true })
    mkdirSync(join(dir, PACK_DIR), { recursive: true })
    writeRecords(dir, {})
    addPicture(dir, 2, picture, RECORD)
  }
  const record = changes => writeRecords(dir, { 2: { ...readRecords(dir).pictures[2], ...changes } })
  const rawRecords = pictures => writeFileSync(join(dir, RECORD_FILE), JSON.stringify({ about: ABOUT, pictures }, null, 2) + '\n')
  const moved = id => ({ [id]: readRecords(dir).pictures[2] })
  restore()
  assert.deepEqual(checkPack(dir), [], 'the sound pack')
  assert.equal(readRecords(dir).pictures[2].sha256, sha256(picture))

  const breaks = {
    'a picture without a record': [() => writeFileSync(pictureFile(dir, 3), webp()), /3\.webp has no record/],
    'a record without its picture': [() => rmSync(pictureFile(dir, 2)), /Record 2: its picture .* is missing/],
    'a picture changed after its record was written': [() => writeFileSync(pictureFile(dir, 2), webp(STORED.width, STORED.height, [])
      .fill(1, 60, 61)), /Record 2: its sha256 is not that of/],
    'a record whose bird is not the card with that id': [() => record({ bird: 'American Avocet' }), /Record 2: it is for "American Avocet".*card 2 is Acorn Woodpecker/],
    'a record whose scientific name is another bird\'s': [() => record({ scientific: 'Recurvirostra americana' }), /card 2 is Acorn Woodpecker/],
    'the card ids moved under the pack': [() => {
      rawRecords(moved(3))
      writeFileSync(pictureFile(dir, 3), picture)
      rmSync(pictureFile(dir, 2))
    }, /Record 3: it is for "Acorn Woodpecker".*card 3 is American Avocet/],
    'a record for an id that is no bird': [() => {
      rawRecords(moved(1000))
      writeFileSync(pictureFile(dir, 1000), picture)
      rmSync(pictureFile(dir, 2))
    }, /Record 1000: no bird or hummingbird card of the site has this id/],
    'a licence that is not one of the two': [() => record({ licence: 'CC-BY-NC-4.0' }), /Record 2: its licence is "CC-BY-NC-4.0"/],
    'the repository\'s own licence': [() => record({ licence: 'GPL-3.0' }), /Record 2: its licence/],
    'an issue that is zero': [() => record({ issue: 0 }), /Record 2: its issue is 0, not a positive whole number/],
    'an issue that is negative': [() => record({ issue: -4 }), /Record 2: its issue/],
    'an issue that is a text': [() => record({ issue: '7' }), /Record 2: its issue is "7"/],
    'an issue that is a fraction': [() => record({ issue: 7.5 }), /Record 2: its issue/],
    'a date that is not a day': [() => record({ date: '2026-02-30' }), /Record 2: its date would not be taken/],
    'a name with a line break': [() => record({ name: 'Jane\nExample' }), /Record 2: its name would not be taken/],
    'a link that is not https': [() => record({ link: 'http://example.org/' }), /Record 2: its link would not be taken/],
    'nothing said about changes': [() => record({ changes: '' }), /Record 2: it does not say what was changed/],
    'a field the record does not know': [() => rawRecords({ 2: { ...readRecords(dir).pictures[2], email: 'x@example.org' } }), /Record 2: it has a field the record does not know, "email"/],
    'a field missing': [() => {
      const { licence: _gone, ...rest } = readRecords(dir).pictures[2]
      rawRecords({ 2: rest })
    }, /Record 2: it has no "licence"/],
    'a file in the folder that is not a picture of the pack': [() => writeFileSync(join(dir, PACK_DIR, '2.png'), 'x'), /2\.png is not a picture of the pack/],
    'a picture that is not a WebP': [() => {
      writeFileSync(pictureFile(dir, 2), 'GIF89a')
      record({ sha256: sha256(Buffer.from('GIF89a')) })
    }, /2\.webp is not a WebP/],
    'a picture of another size': [() => {
      writeFileSync(pictureFile(dir, 2), webp(450, 685))
      record({ sha256: sha256(webp(450, 685)) })
    }, /2\.webp is 450 x 685, not the pack's 680 x 1020/],
    'a picture that carries more than the picture': [() => {
      const marked = webp(STORED.width, STORED.height, [['EXIF', 'made with a camera']])
      writeFileSync(pictureFile(dir, 2), marked)
      record({ sha256: sha256(marked) })
    }, /2\.webp carries more than the picture \(EXIF\)/],
    'records out of the order of their ids': [() => {
      addPicture(dir, 10, picture, { ...RECORD, bird: 'American Redstart', scientific: 'Setophaga ruticilla' })
      // Written as text: an object in JavaScript lists whole numbers in their order whatever is done to it.
      const { pictures } = readRecords(dir)
      const text = JSON.stringify({ about: ABOUT, pictures: { later: pictures[10], sooner: pictures[2] } }, null, 2) + '\n'
      writeFileSync(join(dir, RECORD_FILE), text.replace('"later"', '"10"').replace('"sooner"', '"2"'))
    }, /not written the way the script writes it: the records in the order of their card ids/],
    'the fields of a record in another order': [() => {
      const { name, ...rest } = readRecords(dir).pictures[2]
      rawRecords({ 2: { ...rest, name } })
    }, /not written the way the script writes it/],
    'a credit file that says something else about itself': [() => {
      writeFileSync(join(dir, RECORD_FILE), readFileSync(join(dir, RECORD_FILE), 'utf8').replace('not under the licence', 'under the licence'))
    }, /not written the way the script writes it/],
    'a credit file that is not the pack\'s': [() => writeFileSync(join(dir, RECORD_FILE), '{"2": {}}'), /is not \{ "about"/],
    'no credit file': [() => rmSync(join(dir, RECORD_FILE)), /cannot be read/],
    'no folder': [() => rmSync(join(dir, PACK_DIR), { recursive: true }), /birds-community is missing/],
  }
  for (const [name, [make, says]] of Object.entries(breaks)) {
    await t.test(name, () => {
      make()
      const problems = checkPack(dir)
      assert.ok(problems.some(problem => says.test(problem)), `expected ${says}, got: ${problems.join(' | ') || 'no problem'}`)
      restore()
      assert.deepEqual(checkPack(dir), [], 'the break taken out again')
    })
  }
})

test('a record is written with its fields in one order, the ids in order, and nothing the record does not know', t => {
  const dir = checkout(t)
  addPicture(dir, 10, webp(), { ...RECORD, bird: 'American Redstart', scientific: 'Setophaga ruticilla', link: undefined })
  addPicture(dir, 2, webp(), RECORD)
  const file = JSON.parse(readFileSync(join(dir, RECORD_FILE), 'utf8'))
  assert.deepEqual(Object.keys(file.pictures), ['2', '10'])
  assert.deepEqual(Object.keys(file.pictures[2]), ['bird', 'scientific', 'name', 'link', 'licence', 'date', 'issue', 'changes', 'sha256'])
  assert.deepEqual(Object.keys(file.pictures[10]), ['bird', 'scientific', 'name', 'licence', 'date', 'issue', 'changes', 'sha256'])
  assert.deepEqual(checkPack(dir), [])
  refuses(() => addPicture(dir, 2, webp(), RECORD), /Card 2 has a picture already/)
})

test('a record the pack\'s check would find wrong is refused before the picture or the record is written', t => {
  const dir = checkout(t)
  addPicture(dir, 2, webp(), RECORD)
  const before = readFileSync(join(dir, RECORD_FILE), 'utf8')
  const redstart = { ...RECORD, bird: 'American Redstart', scientific: 'Setophaga ruticilla' }
  const wrong = {
    'a link longer than is stored': [{ link: 'https://example.org/' + 'a'.repeat(200) }, /its link would not be taken: The link is 220 characters long/],
    'a link that is not as a browser writes it': [{ link: 'https://example.org/' + from(0x159) }, /its link is not written as a browser reads it/],
    'a name with a line break': [{ name: 'two\nlines' }, /its name would not be taken/],
    'another licence': [{ licence: 'CC-BY-NC-4.0' }, /its licence is "CC-BY-NC-4.0"/],
    'an issue that is no number': [{ issue: '7' }, /its issue is "7"/],
    'a day that is none': [{ date: '2026-02-30' }, /its date would not be taken/],
    'another bird than the card': [{ bird: 'Acorn Woodpecker' }, /card 10 is American Redstart/],
    'no changes named': [{ changes: undefined }, /it has no "changes"/],
  }
  for (const [name, [changes, says]] of Object.entries(wrong)) {
    refuses(() => addPicture(dir, 10, webp(), { ...redstart, ...changes }), new RegExp(`would not hold together, so nothing was written:\\s+Record 10: .*${says.source}`))
    assert.equal(existsSync(pictureFile(dir, 10)), false, `${name}: no picture was written`)
    assert.equal(readFileSync(join(dir, RECORD_FILE), 'utf8'), before, `${name}: the credit file is as it was`)
  }
  // The same for a change to a record that is there.
  refuses(() => changeCredit(dir, 2, { name: 'two\nlines' }), /would not hold together, so nothing was written/)
  refuses(() => changeCredit(dir, 2, { link: 'https://example.org/' + 'a'.repeat(200) }), /would not hold together, so nothing was written/)
  assert.equal(readFileSync(join(dir, RECORD_FILE), 'utf8'), before)
  assert.deepEqual(checkPack(dir), [])
})

test('remove takes the picture and its record out in one step, and rename changes the name and nothing else', async t => {
  const dir = checkout(t)
  addPicture(dir, 2, webp(), RECORD)
  addPicture(dir, 10, webp(), { ...RECORD, bird: 'American Redstart', scientific: 'Setophaga ruticilla' })
  const said = []
  const command = (...argv) => run(argv, { root: dir, out: line => said.push(line) })

  assert.equal(await command('rename', '2', '--name', 'J. E.'), 0)
  assert.deepEqual(readRecords(dir).pictures[2], { ...RECORD, name: 'J. E.', sha256: sha256(webp()) })
  assert.equal(await command('rename', '2', '--no-link'), 0)
  assert.equal('link' in readRecords(dir).pictures[2], false)
  assert.equal(await command('rename', '2', '--link', 'https://example.org/new'), 0)
  assert.equal(readRecords(dir).pictures[2].link, 'https://example.org/new')
  assert.deepEqual(checkPack(dir), [])
  // A name that cannot be taken changes nothing, and neither does a card without a picture.
  await assert.rejects(command('rename', '2', '--name', 'two\nlines'), Refusal)
  await assert.rejects(command('rename', '2', '--link', 'javascript:alert(1)'), Refusal)
  await assert.rejects(command('rename', '3', '--name', 'Nobody'), /Card 3 has no picture/)
  await assert.rejects(command('rename', '2'), /Say what to change/)
  assert.equal(readRecords(dir).pictures[2].name, 'J. E.')
  // A link that is short as typed and too long as it would be stored is refused before anything
  // is written; one that fits is stored as a browser writes it, and the pack holds together.
  const before = readFileSync(join(dir, RECORD_FILE), 'utf8')
  await assert.rejects(command('rename', '2', '--link', 'https://example.org/' + from(0x30ad).repeat(40)),
    error => error instanceof Refusal && /380 as a browser writes it/.test(error.message))
  assert.equal(readFileSync(join(dir, RECORD_FILE), 'utf8'), before)
  assert.equal(await command('rename', '2', '--link', 'https://example.org/um' + from(0x11b) + 'lkyn' + from(0x11b) + '/'), 0)
  assert.equal(readRecords(dir).pictures[2].link, 'https://example.org/um%C4%9Blkyn%C4%9B/')
  assert.deepEqual(checkPack(dir), [])
  assert.equal(await command('rename', '2', '--link', 'https://example.org/new'), 0)
  // What a reader could be misled by is said, and the name is kept as typed.
  said.length = 0
  const turned = 'Jane' + from(0x202e) + 'Doe'
  assert.equal(await command('rename', '2', '--name', turned), 0)
  assert.equal(readRecords(dir).pictures[2].name, turned)
  assert.match(said.join('\n'), /For the eye: the name holds characters that change the direction of text \(U\+202E\)/)
  assert.ok(!said.join('\n').includes(from(0x202e)), 'the character itself is not printed')

  assert.equal(await command('remove', '2'), 0)
  assert.equal(existsSync(pictureFile(dir, 2)), false)
  assert.deepEqual(Object.keys(readRecords(dir).pictures), ['10'])
  assert.deepEqual(checkPack(dir), [])
  await assert.rejects(command('remove', '2'), /Card 2 has no picture in the pack/)
  await assert.rejects(command('remove', '../2'), /A card id is a whole number/)
  // A picture that lost its record goes as well, so a pack that was broken by hand can be mended.
  writeFileSync(pictureFile(dir, 3), webp())
  assert.equal(await command('remove', '3'), 0)
  assert.deepEqual(checkPack(dir), [])
})

// ---------------------------------------------------------------------------------------------
// The form's answers

test('the answers are read from the issue\'s text as the form writes it', () => {
  assert.deepEqual(parseIssueBody(issueBody()), {
    bird: 'Acorn Woodpecker (Melanerpes formicivorus)', pictures: [UPLOADED], name: 'Jane Example', link: '', licence: 'CC-BY-4.0', ticked: 3,
  })
  const other = parseIssueBody(issueBody({ answers: { licence: Object.keys(LICENCES)[1], link: 'https://example.org/jane' } }).replace(/\n/g, '\r\n'))
  assert.equal(other.licence, 'Wingsearch-only')
  assert.equal(other.link, 'https://example.org/jane')
  // The two licences are the two a record can name, and there is no third.
  assert.deepEqual(Object.values(LICENCES), ['CC-BY-4.0', 'Wingsearch-only'])
  assert.deepEqual(RECORD_LICENCES, Object.values(LICENCES))
  // A ticked box is read with a small x as well.
  assert.equal(parseIssueBody(issueBody().replaceAll('- [X]', '- [x]')).ticked, 3)
})

test('a heading and a box are read blind to which apostrophe is written, and to nothing else', () => {
  // The form's file has the straight apostrophe. An editor, a keyboard or GitHub may write the typographic one.
  const straight = issueBody({ answers: { card: '2' } })
  assert.equal(straight.match(/'/g).length, 2, 'one in a heading ("bird\'s") and one in a box ("I\'m 13 or over")')
  const curly = straight.replaceAll('\'', '\u2019')
  assert.deepEqual(parseIssueBody(curly), parseIssueBody(straight))
  // One of the two changed and the other left.
  assert.deepEqual(parseIssueBody(straight.replace('bird\'s', 'bird\u2019s')), parseIssueBody(straight))
  assert.deepEqual(parseIssueBody(straight.replace('I\'m', 'I\u2019m')), parseIssueBody(straight))
  // A box that is not ticked is named as the form has it.
  refuses(() => parseIssueBody(issueBody({ unticked: [2] }).replaceAll('\'', '\u2019')), /^This box is not ticked: "I'm 13 or over"\./)
  // Nothing else is the same as an apostrophe: another quotation mark, a grave accent, a letter, or none at all.
  for (const other of ['\u2018', '\u02bc', '`', '\u00b4', '"', '']) {
    refuses(() => parseIssueBody(straight.replace('bird\'s', `bird${other}s`)), /has no heading "Number of the bird's page on Wingsearch"/)
    refuses(() => parseIssueBody(straight.replace('I\'m', `I${other}m`)), /are not the form's 3, word for word/)
  }
  // And an answer is kept as it was typed, whichever apostrophe it holds.
  assert.equal(parseIssueBody(issueBody({ answers: { name: 'Jane O\u2019Example' } })).name, 'Jane O\u2019Example')
})

test('an issue that still carries a heading the form no longer has is read like any other, and nothing under that heading is read', () => {
  const [old] = NOT_ASKED_ANY_MORE
  assert.ok(!Object.values(LABELS).includes(old), 'the form has no field of that name')
  const plain = parseIssueBody(issueBody())
  const other = UPLOADED.replace('1b9d', '2c8e')
  const under = `### ${old}\n\nOn paper.\n\n![more](${other})\n`
  // Where the form had it, after the picture: its words and its file are not the picture's.
  const was = issueBody().replace('### Name to show with the picture', `${under}\n### Name to show with the picture`)
  assert.ok(was.includes(under))
  assert.deepEqual(parseIssueBody(was), plain)
  assert.deepEqual(parseIssueBody(was).pictures, [UPLOADED])
  // Anywhere else, left empty, or twice: the same.
  assert.deepEqual(parseIssueBody(issueBody() + '\n' + under), plain)
  assert.deepEqual(parseIssueBody(`### ${old}\n\n_No response_\n\n` + issueBody()), plain)
  assert.deepEqual(parseIssueBody(was + '\n' + under), plain)
  // It hides nothing that is asked: a heading of the form under it is still a heading, and is counted.
  refuses(() => parseIssueBody(was.replace('On paper.', 'On paper.\n\n### Licence\n\n' + Object.keys(LICENCES)[1])), /has the heading "Licence" 2 times/)
  // Without the rule the old heading's file would be a second picture of the issue.
  assert.deepEqual(parseIssueBody(was.replace(`### ${old}`, '### My notes')).pictures, [UPLOADED, other])
})

test('the card\'s number is read as a number or as the address of the card\'s page, and is not a reason to refuse', () => {
  const read = card => parseIssueBody(issueBody({ answers: { card } }))
  for (const card of ['2', '#2', 'https://navarog.github.io/wingsearch/card/2', 'navarog.github.io/wingsearch/card/2',
    'https://navarog.github.io/wingsearch/card/2/', 'https://navarog.github.io/wingsearch/card/2?find=heron&kind=bird']) {
    assert.deepEqual([read(card).card, read(card).cardNotRead], [2, undefined], card)
  }
  // Anything else is handed on as it was typed and decides nothing: the name says which bird it is.
  for (const card of ['card 2', '2 or 3', '0', '02', '1234567', 'the woodpecker', 'https://example.org/?x=/card/2', 'javascript:alert(1)/card/2',
    `https://example.org/${'a/'.repeat(120)}card/2`]) {
    assert.deepEqual([read(card).card, read(card).cardNotRead], [undefined, card], card)
  }
  assert.deepEqual([read('_No response_').card, read('_No response_').cardNotRead], [undefined, undefined])
  refuses(() => read('2\n3'), /under "Number of the bird's page on Wingsearch" is more than one line/)
})

test('the files uploaded under "Your picture" are found by GitHub\'s address for them, and nothing else is', () => {
  const read = picture => parseIssueBody(issueBody({ answers: { picture } })).pictures
  assert.deepEqual(read(`![my bird](${UPLOADED})`), [UPLOADED])
  assert.deepEqual(read(`<img width="900" height="1350" alt="Image" src="${UPLOADED}" />`), [UPLOADED])
  assert.deepEqual(read(`Here it is: ${UPLOADED}.`), [UPLOADED])
  // The same file twice is one file; a second file is told.
  assert.deepEqual(read(`![a](${UPLOADED})\n![a](${UPLOADED})\n![b](${UPLOADED.replace('1b9d', '2c8e')})`), [UPLOADED, UPLOADED.replace('1b9d', '2c8e')])
  // Text without an upload, and an address that is not GitHub's for an uploaded file.
  for (const picture of ['I will send it by email.', '![bird](https://example.org/bird.png)', '![bird](http://github.com/user-attachments/assets/1)',
    '![bird](https://github.com.example.org/user-attachments/assets/1)', '![bird](https://github.com/someone/repo/blob/main/bird.png)',
    // An address that begins as an upload's and that a browser reads as another part of github.com.
    '![bird](https://github.com/user-attachments/../someone/repo/raw/main/bird.png)',
    '![bird](https://github.com/user-attachments/assets/../../someone/repo/raw/main/bird.png)',
    '![bird](https://github.com/user-attachments/%2e%2e/someone/repo/raw/main/bird.png)',
    '![bird](https://github.com/user-attachments/%2E%2e/someone/bird.png)',
    '![bird](https://github.com/user-attachments/./assets/1)',
    // An address that ends in dots is a folder to a browser, and so is one that ends in a slash: neither is a file.
    '![bird](https://github.com/user-attachments/assets/..)', '![bird](https://github.com/user-attachments/assets/.)',
    '![bird](https://github.com/user-attachments/assets/1/..)', '![bird](https://github.com/user-attachments/assets/1/%2e.)',
    '![bird](https://github.com/user-attachments/assets/1/)', 'https://github.com/user-attachments/assets/', 'https://github.com/user-attachments/..']) {
    assert.deepEqual(read(picture), [], picture)
  }
  // A file's name with a dot or a written-out space in it is still its address.
  const named = 'https://github.com/user-attachments/files/123456/my%20bird.v2.png'
  assert.deepEqual(read(`[my bird.v2.png](${named})`), [named])
  assert.deepEqual(uploads(''), [])
})

test('a missing tick, a missing or another licence, or a changed box is refused, with a sentence that can be quoted', () => {
  for (let index = 0; index < STATEMENTS.length; index++) {
    refuses(() => parseIssueBody(issueBody({ unticked: [index] })),
      new RegExp(`^This box is not ticked: "${STATEMENTS[index]}"\\. The picture can only be used when all 3 are\\.$`))
  }
  refuses(() => parseIssueBody(issueBody({ unticked: [0, 2] })), /^These boxes are not ticked: "I made this myself", "I'm 13 or over"\. The picture can only/)
  assert.deepEqual(STATEMENTS, ['I made this myself', 'It is not AI-generated', 'I\'m 13 or over'])
  refuses(() => parseIssueBody(issueBody({ answers: { licence: '_No response_' } })), /^No licence is chosen\. The picture can only be used under one of the two the form offers\.$/)
  for (const licence of ['CC BY-NC 4.0', 'CC BY-SA 4.0', 'All rights reserved', 'CC BY 4.0', 'CC-BY-4.0', 'Wingsearch-only',
    'CC0 1.0 (Creative Commons public domain dedication)', 'CC BY 4.0 (Creative Commons Attribution 4.0 International)']) {
    refuses(() => parseIssueBody(issueBody({ answers: { licence } })), /The licence is not one of the two the form offers/)
  }
  const reworded = STATEMENTS.map((statement, index) => `- [X] ${index === 1 ? 'It is AI-generated' : statement}`).join('\n')
  refuses(() => parseIssueBody(issueBody({ answers: { statements: reworded } })), /The boxes under "Your statements" are not the form's 3, word for word/)
  const two = STATEMENTS.slice(0, 2).map(statement => `- [X] ${statement}`).join('\n')
  refuses(() => parseIssueBody(issueBody({ answers: { statements: two } })), /are not the form's 3/)
  const four = [...STATEMENTS, 'I agree to everything'].map(statement => `- [X] ${statement}`).join('\n')
  refuses(() => parseIssueBody(issueBody({ answers: { statements: four } })), /are not the form's 3/)
  refuses(() => parseIssueBody(issueBody({ answers: { statements: 'I agree to everything.' } })), /are not the form's 3/)
  refuses(() => parseIssueBody(issueBody({ answers: { statements: '_No response_' } })), /are not the form's 3/)
})

test('an answer cannot pass itself off as another field', () => {
  // A heading of the form inside the free text of the picture's box, with a licence or ticks of its own under it.
  const smuggled = 'Ink.\n\n### Licence\n\n' + Object.keys(LICENCES)[1]
  refuses(() => parseIssueBody(issueBody({ answers: { picture: smuggled } })), /has the heading "Licence" 2 times/)
  const ticks = 'Ink.\n\n### Your statements\n\n' + STATEMENTS.map(statement => `- [X] ${statement}`).join('\n')
  refuses(() => parseIssueBody(issueBody({ answers: { picture: `![bird](${UPLOADED})\n\n### Name to show with the picture\n\nSomeone Else` } })),
    /has the heading "Name to show with the picture" 2 times/)
  refuses(() => parseIssueBody(issueBody({ answers: { picture: ticks }, unticked: [1] })), /has the heading "Your statements" 2 times/)
  // A heading taken out, or the fields put in another order.
  refuses(() => parseIssueBody(issueBody().replace('### Licence\n', '')), /has no heading "Licence"/)
  const lines = issueBody().split('\n### ')
  refuses(() => parseIssueBody([lines[0], lines[2], lines[1], ...lines.slice(3)].join('\n### ')), /in another order/)
  // One line means one line.
  refuses(() => parseIssueBody(issueBody({ answers: { name: 'Jane\nExample' } })), /under "Name to show with the picture" is more than one line/)
  refuses(() => parseIssueBody(issueBody({ answers: { bird: '_No response_' } })), /names no bird/)
  refuses(() => parseIssueBody('x'.repeat(100_001)), /longer than 100000 bytes/)
  refuses(() => parseIssueBody('Please add my picture, I allow it.'), /has no heading/)
  // Other headings in the free text are the artist's own and change nothing.
  assert.equal(parseIssueBody(issueBody({ answers: { picture: `![bird](${UPLOADED})\n\n### My tools\n\nInk.\n\n#### Licence\n\nnone` } })).licence, 'CC-BY-4.0')
})

// ---------------------------------------------------------------------------------------------
// The name and the link

test('the name is kept exactly as typed, and only what cannot be a name is refused', () => {
  for (const name of ['Jane Example', 'xX_bird_Xx', 'Zoë & co.', '小鳥', 'A'.repeat(NAME_MAX), '<b>Jane</b>', '[Jane](https://example.org)', '$(rm -rf ~)',
    '../../etc/passwd', '"; DROP TABLE birds; --']) {
    assert.equal(checkName(name).name, name)
  }
  assert.equal(NAME_MAX, 80)
  refuses(() => checkName('A'.repeat(NAME_MAX + 1)), /81 characters long; at most 80/)
  refuses(() => checkName(''), /empty/)
  refuses(() => checkName('   '), /empty/)
  for (const code of [0x00, 0x07, 0x08, 0x09, 0x0a, 0x0d, 0x1b, 0x7f, 0x85, 0x9b, 0x2028, 0x2029]) {
    refuses(() => checkName('Jane' + from(code) + 'Example'), /line break or a control character/)
  }
  // A lone half of a surrogate pair is not a character.
  refuses(() => checkName('Jane' + String.fromCharCode(0xd83d)), /control character/)
})

test('what a reader could be misled by in a name is said, for the eye', () => {
  const notes = name => checkName(name).notes.join('; ')
  assert.equal(notes('Jane Example'), '')
  assert.match(notes('Jane' + from(0x202e) + 'elpmaxE'), /change the direction of text \(U\+202E\)/)
  assert.match(notes(from(0x2066) + 'Jane' + from(0x2069)), /direction of text \(U\+2066, U\+2069\)/)
  assert.match(notes('Jane' + from(0x200b) + 'Example'), /are not seen \(U\+200B\)/)
  assert.match(notes('Jane' + from(0xfeff)), /are not seen \(U\+FEFF\)/)
  assert.match(notes(from(0x3164)), /are not seen \(U\+3164\)/)
  assert.match(notes('Jane' + from(0xe000)), /without a fixed meaning \(U\+E000\)/)
  assert.match(notes('Jane' + from(0xa0) + 'Example'), /not the plain space \(U\+00A0\)/)
  assert.match(notes('<script>alert(1)</script>'), /characters of markup/)
  assert.match(notes('[click](https://example.org)'), /characters of markup/)
  // One name after another: what was found in a long name does not hide the same in a short one.
  for (const code of [0x202e, 0x200b, 0xe000, 0xa0]) {
    assert.notEqual(notes('A long name with it at the end' + from(code)), '')
    assert.notEqual(notes(from(code) + 'B'), '', `U+${code.toString(16)} at the start of the next name`)
    assert.notEqual(notes(from(code) + 'B'), '')
  }
})

test('a stranger\'s text is printed in quotes, with what is not plainly seen written out', () => {
  assert.equal(show('Jane'), '"Jane"')
  const shown = show('a' + from(0x1b) + '[31m' + from(0x202e) + 'b' + from(0x07) + from(0xa0) + from(0x200b))
  assert.equal(shown, '"a\\u{1b}[31m\\u{202e}b\\u{7}\\u{a0}\\u{200b}"')
  assert.ok(!/[^\x20-\x7e]/.test(shown))
  assert.equal(show('x'.repeat(200)), `"${'x'.repeat(120)}" (cut: 200 characters in all)`)
})

test('the link is one plain https address, as a browser reads it', () => {
  assert.deepEqual(checkLink('https://example.org/jane'), { href: 'https://example.org/jane', host: 'example.org', notes: [] })
  assert.equal(checkLink('https://example.org').href, 'https://example.org/')
  assert.equal(checkLink('HTTPS://Example.ORG/Jane?a=1#b').href, 'https://example.org/Jane?a=1#b')
  assert.equal(LINK_MAX, 200)
  const refused = {
    'http://example.org/': /does not begin with https/,
    'javascript:alert(1)': /does not begin with https/,
    'data:text/html,<script>alert(1)</script>': /not one plain address/,
    'ftp://example.org/': /does not begin with https/,
    '//example.org/': /does not begin with https/,
    'example.org': /does not begin with https/,
    'https://user:secret@example.org/': /user name or a password/,
    'https://user@example.org/': /user name or a password/,
    'https://example.org@evil.example/': /user name or a password/,
    'https://example.org/a b': /not one plain address/,
    'https://example.org/"onmouseover="alert(1)': /not one plain address/,
    'https://example.org/\'': /not one plain address/,
    'https://example.org\\@evil.example/': /not one plain address/,
    'https://example.org/<script>': /not one plain address/,
    ['https://example.org/\nhttps://evil.example/']: /not one plain address/,
    ['https://example.org/' + from(0x202e) + 'gpj.exe']: /not one plain address/,
    ['https://example.org/' + from(0x200b)]: /not one plain address/,
    'https://': /not an address/,
    'https://localhost/': /does not name a site/,
    'https://192.168.0.1/': /does not name a site/,
    'https://[::1]/': /does not name a site/,
    ['https://example.org/' + 'a'.repeat(200)]: /at most 200/,
    '': /empty/,
  }
  for (const [link, says] of Object.entries(refused)) refuses(() => checkLink(link), says)
  // An address in other letters is taken, and what a browser makes of it is said.
  const other = checkLink('https://' + from(0x43f, 0x440, 0x438, 0x43c, 0x435, 0x440) + '.example/')
  assert.equal(other.href, 'https://xn--e1afmkfd.example/')
  assert.match(other.notes.join(), /not in plain Latin letters/)
  assert.match(checkLink('https://example.org:8443/').notes.join(), /names a port \(8443\)/)
})

test('the limit on a link is on what is stored, which a letter outside the plain Latin ones makes longer', () => {
  // A browser writes such a letter as six or nine characters. What is stored is that form, so
  // that is the one the limit holds; the pack's check reads the stored form with this function.
  const czech = 'https://example.org/um' + from(0x11b) + 'lkyn' + from(0x11b) + '/'
  assert.equal(checkLink(czech).href, 'https://example.org/um%C4%9Blkyn%C4%9B/')
  refuses(() => checkLink(czech + from(0x159).repeat(40)), /The link is 69 characters long as typed and 279 as a browser writes it .* at most 200 are taken/)
  refuses(() => checkLink('https://example.org/' + from(0x30ad).repeat(40)), /60 characters long as typed and 380 as a browser writes it/)
  // The same in the site's name: 196 typed, and 6 more once the name is written in plain letters.
  const named = 'https://' + from(0xe9) + '.example/'
  refuses(() => checkLink(named + 'a'.repeat(178)), /196 characters long as typed and 202 as a browser writes it/)
  assert.equal(checkLink(named + 'a'.repeat(176)).href.length, 200)
  assert.equal(checkLink('https://example.org/' + from(0x159).repeat(30)).href.length, 200)
  // Whatever is taken is stored in a form that is taken again and comes back unchanged.
  for (const link of [czech, czech + '?q=' + from(0x159) + '#' + from(0x10d), named + 'a'.repeat(176), 'HTTPS://Example.ORG/Jane?a=1#b',
    'https://example.org', 'https://' + from(0x43f, 0x440, 0x438, 0x43c, 0x435, 0x440) + '.example/%7e/' + from(0x4e2d)]) {
    const { href } = checkLink(link)
    assert.ok(href.length <= LINK_MAX, href)
    assert.deepEqual(checkLink(href).href, href, `${link} as stored`)
  }
})

test('the date is a day, and not one that has not come', () => {
  const today = new Date('2026-12-04T12:00:00Z')
  assert.equal(checkDate('2026-12-01', today), '2026-12-01')
  assert.equal(checkDate('2026-12-05', today), '2026-12-05', 'a day ahead, for the time zones')
  for (const text of ['2026-12-06', '2026-02-30', '2026-13-01', '1 Dec 2026', '2026-12-1', '', '2026-12-01T10:00']) {
    refuses(() => checkDate(text, today), /date/)
  }
})

// ---------------------------------------------------------------------------------------------
// The card

test('the card is found by the bird the form names', () => {
  const cards = loadCards(root)
  assert.equal(cards.length, cards.filter(card => card.kind === 'Bird' || card.kind === 'Hummingbird').length)
  const id = (answer, options) => findCard(cards, answer, options).card.id
  assert.equal(id('Acorn Woodpecker (Melanerpes formicivorus)'), 2)
  assert.equal(id('Acorn Woodpecker'), 2)
  assert.equal(id('acorn  woodpecker'), 2)
  assert.equal(id('Melanerpes formicivorus'), 2)
  assert.equal(id('Amethyst Woodstar (Calliphlox amethystina)'), 2000)
  // The name printed on a card in another language, and one typed without its accents.
  const translated = JSON.parse(readFileSync(join(root, 'src/assets/data/i18n/pl.json'), 'utf8')).birds[2]['Common name']
  assert.equal(id(translated), 2)
  assert.equal(id(translated.normalize('NFKD').replace(/\p{M}/gu, '')), 2)
  // An id the issue carries, as the address of the card's page or as "card <id>".
  assert.equal(id('Acorn Woodpecker', { title: 'Bird art: Acorn Woodpecker (card 2)' }), 2)
  assert.equal(id('Acorn Woodpecker, https://navarog.github.io/wingsearch/card/2'), 2)
  assert.equal(id('Acorn Woodpecker', { given: 2 }), 2)
  // The form's own field for the card's number, which a link fills in.
  assert.equal(id('Acorn Woodpecker', { written: 2 }), 2)
  assert.equal(id('Amethyst Woodstar', { written: 2000 }), 2000)
})

test('an unknown or ambiguous bird is refused, and an id never overrules the name', () => {
  const cards = loadCards(root)
  refuses(() => findCard(cards, 'Dodo'), /no card of the site goes by that name.*--card/)
  refuses(() => findCard(cards, 'Acorn Woodpeker'), /no card of the site goes by that name/)
  refuses(() => findCard(cards, 'Anatomist'), /no card of the site goes by that name/)
  refuses(() => findCard(cards, 'Acorn Woodpecker (Recurvirostra americana)'), /2 cards go by that name: 2 Acorn Woodpecker, a bird card; 3 American Avocet/)
  refuses(() => findCard(cards, 'Acorn Woodpecker', { given: 3 }), /--card says card 3, American Avocet.*must be the same card/)
  refuses(() => findCard(cards, 'Acorn Woodpecker', { title: 'Bird art: card 3' }), /the issue says card 3/)
  // The form's card number is a stranger's word as well: it must be the card the name says, it
  // does not stand alone, and the person running the script overrules it, not the name.
  refuses(() => findCard(cards, 'Acorn Woodpecker', { written: 3 }), /the form's card number says card 3, American Avocet.*must be the same card/)
  refuses(() => findCard(cards, 'Acorn Woodpecker', { written: 1000 }), /no bird or hummingbird card with the id "1000" \(from the form's card number\)/)
  refuses(() => findCard(cards, 'my bird', { written: 2 }), /no card of the site goes by that name/)
  assert.equal(findCard(cards, 'Acorn Woodpecker', { written: 3, given: 2 }).card.id, 2)
  refuses(() => findCard(cards, 'Acorn Woodpecker', { written: 2, given: 3 }), /--card says card 3/)
  // It is read before a number in the title.
  assert.equal(findCard(cards, 'Acorn Woodpecker', { written: 2, title: 'Bird art: card 3' }).card.id, 2)
  refuses(() => findCard(cards, 'Acorn Woodpecker', { given: 1000 }), /no bird or hummingbird card with the id "1000"/)
  // An id from the issue alone, with a name the site does not know, is a stranger's word.
  refuses(() => findCard(cards, 'my bird, card 2'), /no card of the site goes by that name/)
  // The person running the script may say the card when the name is misspelt; that is told.
  assert.deepEqual(findCard(cards, 'Acorn Woodpeker', { given: 2 }).byName, false)
  // Two cards with one name, as a later expansion may bring: refused until told which.
  const twice = [...cards, { ...cards.find(card => card.id === 2), id: 9000, kind: 'Hummingbird' }]
  refuses(() => findCard(twice, 'Acorn Woodpecker'), /2 cards go by that name.*Say which with --card/)
  assert.equal(findCard(twice, 'Acorn Woodpecker', { given: 9000 }).card.id, 9000)
})

// ---------------------------------------------------------------------------------------------
// The file, before anything decodes it

test('a file is PNG or JPEG by its content, and its name must say the same', () => {
  const small = shape(30, 45)
  assert.deepEqual(pick(inspect(png(small), 'bird.png')), { kind: 'PNG', type: 'image/png', width: 30, height: 45 })
  assert.deepEqual(pick(inspect(png(small), 'BIRD.PNG')), { kind: 'PNG', type: 'image/png', width: 30, height: 45 })
  assert.deepEqual(pick(inspect(jpegHeader(900, 1350), 'bird.jpg')), { kind: 'JPEG', type: 'image/jpeg', width: 900, height: 1350 })
  assert.deepEqual(pick(inspect(jpegHeader(900, 1350), 'bird.jpeg')), { kind: 'JPEG', type: 'image/jpeg', width: 900, height: 1350 })
  refuses(() => inspect(jpegHeader(900, 1350), 'bird.png'), /named as a PNG, but its content is JPEG: the file is not what its name says/)
  refuses(() => inspect(png(small), 'bird.jpg'), /named as a JPEG, but its content is PNG/)
  refuses(() => inspect(png(small), 'bird.webp'), /is not named \.png, \.jpg or \.jpeg/)
  refuses(() => inspect(png(small), 'bird'), /is not named/)
  const others = {
    'GIF89a\x01\0\x01\0': /it is a GIF/,
    'RIFF\x10\0\0\0WEBPVP8 ': /it is a WebP/,
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><image href="https://example.org/x"/></svg>': /an SVG or another text of markup/,
    '<?xml version="1.0"?><svg/>': /an SVG or another text of markup/,
    '<html><script>alert(1)</script></html>': /text of markup/,
    '%PDF-1.7': /it is a PDF/,
    'BM\x36\0\0\0': /it is a BMP/,
    '#!/bin/sh\nrm -rf ~\n': /it is neither \(it begins with the bytes 23212f62696e2f73\)/,
    '': /it is neither/,
  }
  for (const [content, says] of Object.entries(others)) refuses(() => inspect(Buffer.from(content, 'latin1'), 'bird.png'), says)
})

const pick = ({ kind, type, width, height }) => ({ kind, type, width, height })

test('a small file that would unpack to a huge picture is refused from its header', () => {
  // 94 bytes that promise 30,000 x 30,000 pixels: nothing reads further than the header.
  const bomb = png(shape(1, 1))
  bomb.writeUInt32BE(30_000, 16)
  bomb.writeUInt32BE(30_000, 20)
  assert.ok(bomb.length < 100)
  refuses(() => inspect(bomb, 'bomb.png'), /would unpack to 30,000 x 30,000 pixels; nothing above 40,000,000 pixels/)
  const wide = png(shape(1, 1))
  wide.writeUInt32BE(LIMITS.side + 1, 16)
  refuses(() => inspect(wide, 'wide.png'), /12,000 on a side/)
  refuses(() => inspect(jpegHeader(8000, 8000), 'bomb.jpg'), /would unpack to 8,000 x 8,000 pixels/)
  const none = png(shape(1, 1))
  none.writeUInt32BE(0, 16)
  refuses(() => inspect(none, 'none.png'), /no pixels/)
  // The largest that is taken.
  assert.equal(inspect(jpegHeader(5000, 8000), 'large.jpg').width, 5000)
})

test('a broken or animated file is refused', () => {
  const whole = png(shape(4, 6))
  refuses(() => inspect(whole.subarray(0, whole.length - 20), 'cut.png'), /broken PNG/)
  refuses(() => inspect(whole.subarray(0, 40), 'cut.png'), /broken PNG/)
  const lying = Buffer.from(whole)
  lying.writeUInt32BE(0x7fffffff, 33)
  refuses(() => inspect(lying, 'lying.png'), /a chunk runs past the end of the file/)
  refuses(() => inspect(png(shape(4, 6), [['acTL', '\0\0\0\x02\0\0\0\0']]), 'moving.png'), /animated PNG/)
  refuses(() => inspect(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff]), 'cut.jpg'), /broken JPEG/)
  refuses(() => inspect(Buffer.from([0xff, 0xd8, 0xff, 0xda, 0, 2, 0xff, 0xd9]), 'empty.jpg'), /does not say its size/)
  assert.match(inspect(Buffer.concat([whole, Buffer.from('PK\x03\x04 a second file')]), 'two.png').carries.join(), /18 bytes after the picture's end/)
})

test('what the file carries besides the picture is read, and a mark of an AI tool is found', () => {
  const picture = shape(4, 6)
  const carries = (chunks, name = 'bird.png') => inspect(png(picture, chunks), name)
  assert.deepEqual(carries([]).carries, [])
  assert.deepEqual(carries([]).aiMarks, [])

  const settings = 'a small bird\nNegative prompt: blurry\nSteps: 20, Sampler: Euler a, CFG scale: 7, Seed: 12345, Model: sdxl'
  assert.deepEqual(carries([['tEXt', 'parameters\0' + settings]]).aiMarks, ['a Stable Diffusion tool', 'the settings of an image generator (steps, sampler, seed)'])
  assert.deepEqual(carries([['tEXt', 'Software\0Midjourney']]).aiMarks, ['Midjourney'])
  assert.deepEqual(carries([['iTXt', 'XML:com.adobe.xmp\0\0\0\0\0<x DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/>']]).aiMarks,
    ['the IPTC source type "trainedAlgorithmicMedia" (made or changed by an AI model)'])
  const packed = Buffer.concat([Buffer.from('prompt\0\0', 'latin1'), deflateSync(Buffer.from('{"class_type": "KSampler"}'))])
  assert.deepEqual(carries([['zTXt', packed]]).aiMarks, ['a Stable Diffusion tool'])
  assert.deepEqual(carries([['tEXt', 'Comment\0Made with DALL-E 3']]).aiMarks, ['an OpenAI tool'])
  assert.deepEqual(carries([['tEXt', 'Description\0AI generated image']]).aiMarks, ['the words "AI generated" or the like'])

  // A program a picture is drawn in is not a finding, and neither is a word that only looks like one.
  const drawnIn = carries([['tEXt', 'Software\0Krita 5.2'], ['tEXt', 'Comment\0imagen de un pajaro, with a steady hand']])
  assert.deepEqual(drawnIn.aiMarks, [])
  assert.deepEqual(drawnIn.editors, ['krita'])
  assert.deepEqual(drawnIn.carries, ['PNG text "Software"', 'PNG text "Comment"'])

  // The same in a JPEG: Exif, XMP, a comment; text written two bytes a letter is read as well.
  const wide = 'Exif\0\0' + [...'Software: Stable Diffusion'].map(letter => letter + '\0').join('')
  assert.deepEqual(inspect(jpegHeader(900, 1350, [[0xe1, wide]]), 'bird.jpg').aiMarks, ['a Stable Diffusion tool'])
  assert.deepEqual(inspect(jpegHeader(900, 1350, [[0xe1, 'http://ns.adobe.com/xap/1.0/\0<x xmp:CreatorTool="Adobe Photoshop 25.0"/>']]), 'bird.jpg').editors, ['photoshop'])
  assert.deepEqual(inspect(jpegHeader(900, 1350, [[0xfe, 'made with Firefly']]), 'bird.jpg').aiMarks, ['Adobe Firefly'])
  assert.deepEqual(inspect(jpegHeader(900, 1350, [[0xeb, 'JP\0\0c2pa']]), 'bird.jpg').carries, ['content credentials (C2PA)'])

  // Content credentials are where a tool that signs its pictures names itself. They are read in
  // a PNG as they are in a JPEG.
  const signed = 'jumb\0c2pa.assertions digitalSourceType: http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia softwareAgent: OpenAI'
  const marks = ['the IPTC source type "trainedAlgorithmicMedia" (made or changed by an AI model)', 'an OpenAI tool']
  for (const found of [carries([['caBX', signed]]), inspect(jpegHeader(900, 1350, [[0xeb, 'JP\0\0' + signed]]), 'bird.jpg')]) {
    assert.deepEqual(found.aiMarks, marks, found.kind)
    assert.deepEqual(found.carries, ['content credentials (C2PA)'], found.kind)
  }
  assert.deepEqual(carries([['caBX', 'jumb\0c2pa.actions: c2pa.created, softwareAgent: Krita']]).aiMarks, [])
})

test('the size read from a JPEG is the size a decoder will find, and a file made to show the two another is refused', () => {
  const part = (marker, body) => Buffer.concat([Buffer.from([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255]), body])
  const frame = (width, height) => {
    const body = Buffer.from([8, 0, 0, 0, 0, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1])
    body.writeUInt16BE(height, 1)
    body.writeUInt16BE(width, 3)
    return part(0xc0, body)
  }
  const scan = Buffer.concat([part(0xda, Buffer.from([3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0])), Buffer.from([0xff, 0xd9])])
  // A restart marker has no length, and a decoder steps over it to the frame header behind it:
  // 10,000 x 15,000. A reader that takes the next two bytes for a length (ff c0: 65,472) is sent
  // into the comment instead, onto a second frame header that says 900 x 1350.
  const comment = Buffer.alloc(65_533, 0x41)
  const landing = 2 + 2 + 0xffc0 - (2 + 2 + 19 + 4)
  frame(900, 1350).copy(comment, landing)
  part(0xfe, Buffer.alloc(65_533 - landing - 19 - 4, 0x41)).copy(comment, landing + 19)
  const twoSizes = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xd0]), frame(10_000, 15_000), part(0xfe, comment), scan])
  assert.equal(twoSizes.readUInt16BE(2 + 2 + 0xffc0 + 5), 1350, 'the second frame header stands where such a reader lands')
  refuses(() => inspect(twoSizes, 'two-sizes.jpg'), /broken JPEG \(a marker that carries no length stands before the picture's data\)/)
  // Without the restart marker the same file is read as a decoder reads it, and refused for its size.
  refuses(() => inspect(Buffer.concat([twoSizes.subarray(0, 2), twoSizes.subarray(4)]), 'large.jpg'), /would unpack to 10,000 x 15,000 pixels/)

  // Every marker a decoder steps over without a length, and bytes that are no marker.
  const head = Buffer.from([0xff, 0xd8])
  for (const marker of [0x00, 0x01, 0xd0, 0xd7, 0xd8, 0xd9]) {
    refuses(() => inspect(Buffer.concat([head, Buffer.from([0xff, marker]), frame(900, 1350), scan]), 'stepped-over.jpg'), /carries no length/)
  }
  refuses(() => inspect(Buffer.concat([head, frame(900, 1350), Buffer.from([0x41, 0x42]), scan]), 'between.jpg'), /a part does not begin with its marker/)
  // A size said twice: a decoder takes the first or gives up; the script does not choose.
  refuses(() => inspect(Buffer.concat([head, frame(900, 1350), frame(10_000, 15_000), scan]), 'twice.jpg'), /it says its size twice/)
  refuses(() => inspect(Buffer.concat([head, frame(10_000, 15_000), frame(900, 1350), scan]), 'twice.jpg'), /it says its size twice/)
  // Padding before a marker is the format's own, and a progressive picture's frame header is read like any.
  const padded = inspect(Buffer.concat([head, Buffer.from([0xff, 0xff, 0xff]), frame(900, 1350), scan]), 'padded.jpg')
  assert.deepEqual([padded.width, padded.height], [900, 1350])
  const progressive = Buffer.concat([head, frame(1000, 1500), scan])
  progressive[3] = 0xc2
  assert.deepEqual([inspect(progressive, 'progressive.jpg').width, inspect(progressive, 'progressive.jpg').height], [1000, 1500])
})

test('what follows a JPEG\'s picture is said, as it is for a PNG', () => {
  const whole = jpegHeader(900, 1350)
  assert.deepEqual(inspect(whole, 'bird.jpg').carries, [])
  assert.deepEqual(inspect(Buffer.concat([whole, Buffer.from('PK\x03\x04 a second file')]), 'two.jpg').carries, ['18 bytes after the picture\'s end'])
  // The picture's end is its end-of-image marker, and not the same two bytes inside a table
  // between two scans; a stuffed byte, a restart and padding in the data are stepped over.
  const table = Buffer.from([0xff, 0xc4, 0, 6, 0xff, 0xd9, 0x11, 0x22])
  const nextScan = Buffer.from([0xff, 0xda, 0, 4, 0, 0])
  const data = Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56, 0xff, 0xff, 0xd1, 0x78])
  const twoScans = Buffer.concat([whole.subarray(0, whole.length - 2), data, table, nextScan, data, Buffer.from([0xff, 0xd9])])
  assert.deepEqual(inspect(twoScans, 'scans.jpg').carries, [])
  assert.deepEqual(inspect(Buffer.concat([twoScans, Buffer.alloc(5)]), 'scans.jpg').carries, ['5 bytes after the picture\'s end'])
  // A picture without its end says nothing here: whether it can be shown is the decoder's to say.
  assert.deepEqual(inspect(twoScans.subarray(0, twoScans.length - 2), 'open.jpg').carries, [])
  assert.deepEqual(inspect(Buffer.concat([whole.subarray(0, whole.length - 2), Buffer.from([0xff, 0xe1, 0xff])]), 'cut.jpg').carries, [])
})

test('what the file says about itself is printed in quotes, cut, and with nothing a terminal would act on', () => {
  const escape = from(0x1b) + '[2J' + from(0x07)
  const found = inspect(png(shape(4, 6), [
    ['tEXt', `Soft${escape}ware\0x`], ['tEXt', `${'k'.repeat(5000)}\0x`], ['ab' + from(0x1b, 0x07), 'x'], ['zTXt', `${escape}\0\0not packed`],
  ]), 'bird.png')
  assert.deepEqual(found.carries, [
    'PNG text "Soft\\u{1b}[2J\\u{7}ware"', `PNG text "${'k'.repeat(79)}"`, 'a private chunk "ab\\u{1b}\\u{7}"',
    'a packed text "\\u{1b}[2J\\u{7}" that does not unpack within 262,144 bytes (left packed)',
  ])
  const inJpeg = inspect(jpegHeader(900, 1350, [[0xe5, `Tool${escape}\0data`]]), 'bird.jpg')
  assert.deepEqual(inJpeg.carries, ['application data "Tool\\u{1b}[2J\\u{7}"'])
  assert.ok(![...found.carries, ...inJpeg.carries].some(text => /[^\x20-\x7e]/.test(text)))
})

test('a file cut off anywhere, or with any one byte changed, is read or refused: the reader never faults', () => {
  const files = [
    [png(shape(3, 4), [['tEXt', 'Software\0Krita'], ['iTXt', 'XML:com.adobe.xmp\0\0\0\0\0<x/>'], ['zTXt', Buffer.concat([Buffer.from('k\0\0'), deflateSync(Buffer.from('text'))])]]), 'bird.png'],
    [jpegHeader(900, 1350, [[0xe1, 'Exif\0\0MM'], [0xfe, 'a comment'], [0xeb, 'JP\0\0c2pa']]), 'bird.jpg'],
  ]
  let read = 0
  let refused = 0
  const attempt = (bytes, name) => {
    try {
      inspect(bytes, name)
      read++
    } catch (error) {
      assert.ok(error instanceof Refusal, `${name}: ${error.stack}`)
      refused++
    }
  }
  for (const [whole, name] of files) {
    for (let length = 0; length <= whole.length; length++) attempt(whole.subarray(0, length), name)
    for (let at = 0; at < whole.length; at++) {
      for (const value of [0x00, 0xff, whole[at] ^ 0x80]) {
        const changed = Buffer.from(whole)
        changed[at] = value
        attempt(changed, name)
      }
    }
  }
  assert.ok(read > 100 && refused > 100, `${read} read, ${refused} refused`)
})

test('a file with megabytes of text in it is read in the time it takes to read it once', () => {
  // Nine megabytes of words that are nearly an image generator's settings, in 140 parts of a
  // JPEG. A pattern that looked ahead through the text from every position took 18 seconds on
  // 65 kB of this; the limit here is one that only a reader of that kind exceeds.
  const words = 'Exif\0\0' + 'steps sampler seed '.repeat(3400)
  const file = jpegHeader(900, 1350, Array.from({ length: 140 }, () => [0xe1, words]))
  assert.ok(file.length > 9_000_000 && file.length < LIMITS.bytes)
  const start = Date.now()
  const found = inspect(file, 'words.jpg')
  const took = Date.now() - start
  assert.deepEqual(found.aiMarks, [])
  assert.deepEqual(found.carries, ['Exif'])
  assert.ok(took < 60_000, `it took ${took} ms`)
  // The same words as the settings they are: found, wherever in the text each one is.
  const settings = inspect(jpegHeader(900, 1350, [[0xe1, 'Exif\0\0Seed: 7'], [0xfe, 'Sampler: Euler'], [0xe1, 'Exif\0\0Steps: 20']]), 'settings.jpg')
  assert.deepEqual(settings.aiMarks, ['the settings of an image generator (steps, sampler, seed)'])
  assert.deepEqual(inspect(jpegHeader(900, 1350, [[0xfe, 'ten steps: 3 of them up; sampler: none']]), 'steps.jpg').aiMarks, [])
})

test('a packed text in the file is unpacked up to a limit and no further', () => {
  // 8 MB of zeros pack into a few kilobytes. It is left packed, and said.
  const bomb = Buffer.concat([Buffer.from('Comment\0\0', 'latin1'), deflateSync(Buffer.alloc(8 * 1024 * 1024))])
  assert.ok(bomb.length < 16 * 1024)
  const found = inspect(png(shape(4, 6), [['zTXt', bomb]]), 'bird.png')
  assert.match(found.carries.join(), /a packed text "Comment" that does not unpack within 262,144 bytes \(left packed\)/)
  // A file that was not read through says so, which row 5 turns into "for the eye".
  assert.equal(found.unread, true)
  assert.equal(inspect(png(shape(4, 6), [['zTXt', Buffer.concat([Buffer.from('k\0\0'), deflateSync(Buffer.from('text'))])]]), 'bird.png').unread, false)
  assert.equal(inspect(jpegHeader(900, 1350, [[0xfe, 'a comment']]), 'bird.jpg').unread, false)
})

test('the time, the memory and the length of what is said are bounded by the limits, not by what a file can be made to hold', () => {
  // Each limit is one that the reader as it is stays far under, and that the reader as it was
  // did not: so a reader that goes back to any of this fails here within half a minute.
  const within = (limit, work) => {
    const start = Date.now()
    const result = work()
    const took = Date.now() - start
    assert.ok(took < limit, `it took ${took} ms`)
    return result
  }

  // A text of zero bytes with one other byte at its end. Taking the padding off with a pattern
  // started again at every zero: 17 seconds for 160 kB, and four times as long for each doubling.
  const zeros = '\0'.repeat(200_000) + 'x'
  assert.deepEqual(within(10_000, () => inspect(png(shape(4, 6), [['tEXt', 'Comment\0' + zeros]]), 'zeros.png')).carries, ['PNG text "Comment"'])
  const comments = Array.from({ length: 6 }, () => [0xfe, '\0'.repeat(65_000) + 'x'])
  assert.deepEqual(within(10_000, () => inspect(jpegHeader(900, 1350, comments), 'zeros.jpg')).carries, ['JPEG comment'])

  // Packed texts of under 300 bytes that each unpack to the limit of one text. The first four are
  // read, which is the limit for a file; the others stay packed and are counted. A thousand used
  // to be 256 MB of text, and four thousand ended in a fault where a sentence belongs.
  const packed = Buffer.concat([Buffer.from('k\0\0', 'latin1'), deflateSync(Buffer.alloc(LIMITS.text))])
  assert.ok(packed.length < 300 && LIMITS.unpacked === 4 * LIMITS.text)
  const many = count => png(shape(4, 6), Array.from({ length: count }, () => ['zTXt', packed]))
  const thousand = within(10_000, () => inspect(many(1000), 'packed.png'))
  assert.deepEqual(thousand.carries, ['PNG text "k"', '996 more packed texts (left packed: no more than 1,048,576 bytes of a file\'s packed text are unpacked)'])
  assert.equal(thousand.unread, true)
  assert.equal(within(10_000, () => inspect(many(4000), 'packed.png')).carries[1].startsWith('3,996 more packed texts'), true)
  // The texts that are read are still read: a mark in the fifth is not found, one in the fourth is.
  const marked = Buffer.concat([Buffer.from('k\0\0', 'latin1'), deflateSync(Buffer.concat([Buffer.alloc(LIMITS.text - 10), Buffer.from('Midjourney')]))])
  const at = place => png(shape(4, 6), Array.from({ length: 5 }, (_, index) => ['zTXt', index === place ? marked : packed]))
  assert.deepEqual(inspect(at(3), 'packed.png').aiMarks, ['Midjourney'])
  assert.deepEqual(inspect(at(4), 'packed.png').aiMarks, [])
  assert.equal(inspect(at(4), 'packed.png').unread, true)

  // Packed texts that do not unpack at all: a stream that is no stream, one that is cut short,
  // and the same in an international text, each some twenty bytes of the file. Such a text counts
  // for all the room it was given, so four are tried and the others stay packed and are counted.
  // Each used to be tried with the whole room again, and a try that fails keeps about 9 kB until
  // the file has been read: 200,000 of them took 7 seconds and 1.7 GB, and a file the form takes
  // has room for 600,000.
  const grows = (limit, work) => {
    const before = process.memoryUsage().rss
    const result = work()
    const megabytes = Math.round((process.memoryUsage().rss - before) / (1024 * 1024))
    assert.ok(megabytes < limit, `the process grew by ${megabytes} MB`)
    return result
  }
  const cut = Buffer.concat([Buffer.from('k\0\0', 'latin1'), deflateSync(Buffer.alloc(100, 'a')).subarray(0, 6)])
  for (const [type, body] of [['zTXt', 'k\0\0zz'], ['zTXt', cut], ['iTXt', 'k\0\x01\0\0\0zz']]) {
    const flood = png(shape(4, 6), Array.from({ length: 200_000 }, () => [type, body]))
    const found = within(5_000, () => grows(250, () => inspect(flood, 'broken.png')))
    assert.deepEqual(found.carries, ['a packed text "k" that does not unpack within 262,144 bytes (left packed)',
      '199,996 more packed texts (left packed: no more than 1,048,576 bytes of a file\'s packed text are unpacked)'])
    assert.equal(found.unread, true)
    assert.deepEqual(found.texts, [])
  }
  // A text that is whole is still read after three that are not, and not after four.
  const small = Buffer.concat([Buffer.from('k\0\0', 'latin1'), deflateSync(Buffer.from('made with Midjourney'))])
  const after = count => png(shape(4, 6), [...Array.from({ length: count }, () => ['zTXt', 'k\0\0zz']), ['zTXt', small]])
  assert.deepEqual(inspect(after(3), 'broken.png').aiMarks, ['Midjourney'])
  assert.deepEqual(inspect(after(4), 'broken.png').aiMarks, [])
  assert.equal(inspect(after(4), 'broken.png').carries.at(-1).startsWith('1 more packed text (left packed'), true)

  // Parts by the hundred thousand: each kind is named once, and no more than twelve kinds.
  const same = png(shape(4, 6), Array.from({ length: 200_000 }, () => ['prIv', '']))
  assert.deepEqual(within(20_000, () => inspect(same, 'many.png')).carries, ['a private chunk "prIv"'])
  const letters = 'abcdefghijklmnopqrstuvwxyz'
  const kinds = Array.from({ length: 5000 }, (_, index) =>
    ['p' + letters[index % 26] + letters[Math.floor(index / 26) % 26].toUpperCase() + letters[Math.floor(index / 676) % 26], ''])
  const ofManyKinds = within(20_000, () => inspect(png(shape(4, 6), kinds), 'kinds.png'))
  assert.equal(ofManyKinds.carries.length, 13)
  assert.equal(ofManyKinds.carries.at(-1), '4,988 more kinds of part')
  const keywords = Array.from({ length: 5000 }, (_, index) => ['tEXt', `key ${index}\0x`])
  assert.equal(inspect(png(shape(4, 6), keywords), 'keywords.png').carries.at(-1), '4,988 more kinds of part')
  const named = jpegHeader(900, 1350, Array.from({ length: 5000 }, (_, index) => [0xe5, `tool ${index}\0x`]))
  assert.equal(inspect(named, 'named.jpg').carries.at(-1), '4,988 more kinds of part')
  assert.ok(ofManyKinds.carries.join(', ').length < 1000)

  // The answer to "Which bird?" is searched with patterns, and one of them started again at
  // every bracket: 12 seconds for 99,000 of them. A bird's name is short; a longer answer is
  // refused before anything is searched, and a title is read no further than a name.
  const cards = loadCards(root)
  within(5_000, () => {
    refuses(() => parseIssueBody(issueBody({ answers: { bird: '('.repeat(95_000) } })), /is 95000 characters long; a bird's name is at most 200/)
    refuses(() => findCard(cards, '('.repeat(95_000)), /a bird's name is at most 200/)
    assert.equal(findCard(cards, 'Acorn Woodpecker', { title: `${'card '.repeat(50_000)}3` }).card.id, 2)
  })
  assert.equal(findCard(cards, 'Acorn Woodpecker (Melanerpes formicivorus)', { title: `[Bird art] ${'x'.repeat(150)} card 2` }).card.id, 2)
})

test('the file\'s size and shape are those the form asks for', () => {
  assert.deepEqual(sizeAndShape(900, 1350), [])
  assert.deepEqual(sizeAndShape(4000, 6000), [])
  assert.deepEqual(sizeAndShape(2700, 4110), [], 'the shape of the site\'s own 450 x 685 pictures')
  assert.match(sizeAndShape(899, 1350).join(), /smaller than 900 x 1350/)
  assert.match(sizeAndShape(600, 900).join(), /smaller than 900 x 1350/)
  assert.match(sizeAndShape(1350, 900).join(), /not upright/)
  assert.match(sizeAndShape(1400, 1400).join(), /not upright/)
  assert.match(sizeAndShape(1000, 2000).join(), /not 2 wide by 3 tall \(it is 1\.50 wide by 3 tall\)/)
  assert.match(sizeAndShape(1200, 1500).join(), /not 2 wide by 3 tall \(it is 2\.40 wide by 3 tall\)/)
  assert.equal(LIMITS.bytes, 10 * 1024 * 1024)
})

// ---------------------------------------------------------------------------------------------
// What the card prints over the picture

test('the clear zone is the measured one, per card kind', () => {
  const percent = value => Math.round(value * 1000) / 10
  // The site's own pictures, 447 x 685 on a bird card and 450 x 685 on a hummingbird card: the
  // numbers of the panel measurement.
  const bird = 685 / 447
  assert.equal(percent(clearZone('Bird', bird).top), 16.5)
  assert.equal(percent(onPicture('Bird', WINDOWS.Bird.hidden[1], bird).bottom), 10.9)
  assert.equal(percent(clearZone('Bird', bird).bottom), 73.6)
  assert.deepEqual([percent(onPicture('Bird', WINDOWS.Bird.marks[0], bird).left), percent(onPicture('Bird', WINDOWS.Bird.marks[0], bird).right)], [73.5, 91.2])
  const hummingbird = 685 / 450
  assert.equal(percent(clearZone('Hummingbird', hummingbird).top), 18)
  assert.equal(percent(shownPart('Hummingbird', hummingbird).bottom), 86.3)
  assert.deepEqual([percent(shownPart('Hummingbird', hummingbird).left), percent(shownPart('Hummingbird', hummingbird).right)], [7.7, 98.6])
  assert.equal(percent(onPicture('Hummingbird', WINDOWS.Hummingbird.marks[0], hummingbird).right), 32.5)
  // A picture of the asked shape, 2 wide by 3 tall: the name box of a hummingbird card reaches
  // 19.8% of its height, so "the top fifth" is the rule that holds on both cards.
  assert.equal(ASKED_SHAPE, 1.5)
  assert.equal(percent(clearZone('Hummingbird').top), 19.8)
  assert.equal(percent(clearZone('Bird').top), 15.7)
  assert.equal(percent(clearZone('Bird').bottom), 74.1)
  // Nothing is printed over the lower part of a hummingbird card's picture; the card's own lower edge cuts it off.
  assert.equal(percent(clearZone('Hummingbird').bottom), 89.1)
  assert.equal(clearZone('Hummingbird').bottom, shownPart('Hummingbird').bottom)
  assert.ok(clearZone('Hummingbird').top < 0.2 && clearZone('Bird').top < 0.2)
})

test('a drawing under the card\'s print is measured, per card kind', () => {
  const clear = [0, 0, 0, 0]
  const share = (image, kind, options) => {
    const under = underPrint(image, kind, options)
    return Object.fromEntries([...under.hidden, ...under.marks, { what: 'cut', share: under.cut }].filter(box => box.share > 0)
      .map(box => [box.what, Math.round(box.share * 1000) / 10]))
  }
  // In the middle of the picture, clear of everything a bird card prints. A hummingbird card
  // prints its two symbols over the left third, so the same drawing lies a little under them.
  const middle = shape(300, 450, { ground: clear, cy: 0.47, rx: 0.25, ry: 0.22 })
  assert.deepEqual(share(middle, 'Bird'), {})
  assert.deepEqual(Object.keys(share(middle, 'Hummingbird')), ['the two symbols'])
  assert.deepEqual(share(shape(300, 450, { ground: clear, cx: 0.65, cy: 0.5, rx: 0.25, ry: 0.22 }), 'Hummingbird'), {})
  // Touching the clear zone: its top at 17% of the height is clear on a bird card and under the
  // name box of a hummingbird card, which reaches 19.8%.
  const high = shape(300, 450, { ground: clear, cx: 0.6, cy: 0.37, rx: 0.2, ry: 0.2 })
  assert.equal(drawn(high).box.top, Math.round(0.17 * 450))
  assert.deepEqual(share(high, 'Bird'), {})
  assert.deepEqual(Object.keys(share(high, 'Hummingbird')), ['the name box'])
  // Down to 80% of the height: under the power of a bird card; nothing is printed there on a hummingbird card.
  const low = shape(300, 450, { ground: clear, cx: 0.55, cy: 0.6, rx: 0.2, ry: 0.2 })
  assert.deepEqual(Object.keys(share(low, 'Bird')), ['the power'])
  assert.deepEqual(share(low, 'Hummingbird'), {})
  // A bird whose power has no painted band: the drawing shows under the text, which is for the eye.
  assert.deepEqual(Object.keys(share(low, 'Bird', { paintedPower: false })), ['the power\'s text (this card has no painted band)'])
  assert.equal(underPrint(low, 'Bird', { paintedPower: false }).hidden.length, 2)
  // Up against the left edge: a hummingbird card cuts that off and prints its two symbols there.
  const left = shape(300, 450, { ground: clear, cx: 0.12, cy: 0.62, rx: 0.12, ry: 0.1 })
  assert.deepEqual(Object.keys(share(left, 'Hummingbird')).sort(), ['cut', 'the two symbols'])
  assert.deepEqual(share(left, 'Bird'), {})
  // The lower right, where a bird card prints the wingspan.
  const corner = shape(300, 450, { ground: clear, cx: 0.82, cy: 0.68, rx: 0.1, ry: 0.04 })
  assert.deepEqual(Object.keys(share(corner, 'Bird')), ['the wingspan'])
  // A picture that is not quite 2:3 is measured as it will be fitted: in the middle of the frame.
  const narrow = shape(280, 450, { ground: clear, cy: 0.47, rx: 0.25, ry: 0.22 })
  assert.deepEqual(share(narrow, 'Bird'), {})
})

// ---------------------------------------------------------------------------------------------
// The picture's pixels

test('the background is told from the corners: clear, one plain colour, or neither', () => {
  assert.deepEqual(background(shape(60, 90, { ground: [0, 0, 0, 0] })), { kind: 'transparent' })
  assert.deepEqual(background(shape(60, 90)), { kind: 'plain', colour: [255, 255, 255], spread: 0 })
  assert.deepEqual(background(shape(60, 90, { ground: [70, 130, 220, 255] })).colour, [70, 130, 220])
  // A gradient, the way a photographed sheet of paper falls off towards one side.
  const gradient = shape(60, 90, { paint: (x, y) => [255 - 120 * y, 255 - 60 * y, 255, 255] })
  assert.equal(background(gradient).kind, 'uneven')
  assert.ok(background(gradient).spread > 100)
  // Corners a few levels apart are still one colour: a JPEG never saves a colour quite evenly.
  const noisy = shape(60, 90)
  noisy.data.set([250, 252, 255, 255], 0)
  assert.equal(background(noisy).kind, 'plain')
  noisy.data.set([240, 252, 255, 255], 0)
  assert.equal(background(noisy).kind, 'uneven')
  // Transparency of the file's own, with something drawn into a corner.
  const mixed = shape(60, 90, { ground: [0, 0, 0, 0] })
  mixed.data.set([10, 10, 10, 255], 0)
  assert.deepEqual(background(mixed), { kind: 'mixed', clear: 3 })
})

test('a plain background is taken out up to the drawing, and a patch of the same colour inside it stays', () => {
  // A white ring on white: the white inside the ring is not joined to the edge.
  const picture = shape(120, 180)
  const inner = shape(120, 180, { ground: [0, 0, 0, 0], rx: 0.12, ry: 0.1 })
  for (let index = 0; index < picture.data.length; index += 4) {
    if (inner.data[index + 3]) picture.data.set([255, 255, 255, 255], index)
  }
  const { image, removed } = takeOutBackground(picture, [255, 255, 255])
  const at = (x, y) => [...image.data.subarray((y * 120 + x) * 4, (y * 120 + x) * 4 + 4)]
  assert.deepEqual(at(0, 0), [255, 255, 255, 0], 'the corner is clear')
  assert.deepEqual(at(119, 179), [255, 255, 255, 0])
  assert.deepEqual(at(60, 81), [255, 255, 255, 255], 'the white inside the ring is kept')
  assert.deepEqual(at(30, 81), [40, 90, 160, 255], 'the ring is kept')
  assert.equal(drawn(image).edge, 0, 'nothing is left on the picture\'s edge')
  assert.equal(removed, 120 * 180 - drawn(image).count)
  assert.deepEqual(picture.data[3], 255, 'the picture that was given is not changed')
  // Colours near the background's go with it (a JPEG's noise); colours further off do not.
  const near = shape(60, 90, { ground: [250, 250, 250, 255] })
  assert.equal(takeOutBackground(near, [255, 255, 255]).image.data[3], 0)
  const far = shape(60, 90, { ground: [240, 240, 240, 255] })
  assert.equal(takeOutBackground(far, [255, 255, 255]).image.data[3], 255)
})

test('what is drawn is measured: its box, its share, and what lies on the edge', () => {
  const found = drawn(shape(200, 300, { ground: [0, 0, 0, 0], cx: 0.5, cy: 0.5, rx: 0.25, ry: 0.2 }))
  assert.deepEqual(found.box, { left: 50, top: 90, right: 150, bottom: 210 })
  assert.equal(found.edge, 0)
  assert.ok(Math.abs(found.share - Math.PI * 0.25 * 0.2) < 0.005)
  assert.equal(drawn(shape(20, 30, { ground: [0, 0, 0, 0], rx: 0.01, ry: 0.001 })).box, null)
  assert.equal(drawn(shape(20, 30)).edge, 2 * 20 + 2 * 28, 'a picture that is all painted is drawn on its whole edge')
})

test('the picture is fitted to the pack\'s size and shape without stretching it', () => {
  const fitted = fitToCard(shape(900, 1350, { ground: [0, 0, 0, 0] }))
  assert.deepEqual([fitted.width, fitted.height], [STORED.width, STORED.height])
  assert.deepEqual([STORED.width, STORED.height], [680, 1020])
  const box = drawn(fitted).box
  assert.deepEqual([box.left, box.right, box.top, box.bottom], [136, 544, 215, 703], 'the ellipse is where it was, as wide and as tall as it was')
  assert.deepEqual([...fitted.data.subarray(0, 4)], [0, 0, 0, 0])
  // A picture a little narrower than 2:3 gets clear margins left and right, and one a little
  // squarer gets them above and below; neither is stretched or cut.
  const narrow = fitToCard(shape(880, 1350, { ground: [200, 0, 0, 255], rx: 0.5, ry: 0.5, colour: [200, 0, 0, 255] }))
  assert.deepEqual([narrow.width, narrow.height], [680, 1020])
  assert.deepEqual(drawn(narrow).box, { left: 7, top: 0, right: 672, bottom: 1020 })
  const square = fitToCard(shape(900, 1320, { ground: [200, 0, 0, 255], rx: 0.5, ry: 0.5, colour: [200, 0, 0, 255] }))
  assert.deepEqual(drawn(square).box, { left: 0, top: 11, right: 680, bottom: 1008 })
  // A picture smaller than the pack's size is not scaled up.
  const small = fitToCard(shape(300, 450))
  assert.deepEqual([small.width, small.height], [300, 450])
})

test('scaling down averages the area, and a clear pixel\'s colour does not bleed into the drawing', () => {
  // Half red, half fully clear green: the edge pixel is half-opaque red, not brown.
  const data = new Uint8ClampedArray(4 * 2 * 4)
  for (let y = 0; y < 2; y++) {
    data.set([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 0], y * 16)
  }
  const half = scaleDown({ width: 4, height: 2, data }, 2, 1)
  assert.deepEqual([...half.data], [255, 0, 0, 255, 255, 0, 0, 128])
  const third = scaleDown({ width: 3, height: 1, data: Uint8ClampedArray.from([0, 0, 0, 255, 90, 90, 90, 255, 255, 255, 255, 255]) }, 2, 1)
  assert.deepEqual([...third.data], [30, 30, 30, 255, 200, 200, 200, 255])
})

test('the same picture sent again is found after a resize, on another ground, or flipped; another drawing is not', () => {
  const first = shape(900, 1350, { cx: 0.42, cy: 0.5, rx: 0.3, ry: 0.2 })
  const again = [
    ['smaller', shape(450, 675, { cx: 0.42, cy: 0.5, rx: 0.3, ry: 0.2 })],
    ['larger', shape(1300, 1950, { cx: 0.42, cy: 0.5, rx: 0.3, ry: 0.2 })],
    ['on a transparent ground', shape(900, 1350, { ground: [0, 0, 0, 0], cx: 0.42, cy: 0.5, rx: 0.3, ry: 0.2 })],
    ['on a coloured ground', shape(700, 1050, { ground: [250, 240, 200, 255], cx: 0.42, cy: 0.5, rx: 0.3, ry: 0.2 })],
    ['as the pack stores it', fitToCard(takeOutBackground(first, [255, 255, 255]).image)],
  ]
  for (const [how, picture] of again) {
    assert.ok(distance(thumbnail(first), thumbnail(picture)) < SAME / 2, `${how}: ${distance(thumbnail(first), thumbnail(picture))}`)
  }
  // Saved again with the noise a JPEG adds: every pixel a few levels off.
  const noisy = shape(900, 1350, { cx: 0.42, cy: 0.5, rx: 0.3, ry: 0.2 })
  for (let index = 0; index < noisy.data.length; index += 4) {
    const off = (index * 2654435761 >>> 28) - 8
    for (let channel = 0; channel < 3; channel++) noisy.data[index + channel] += off / 2
  }
  assert.ok(distance(thumbnail(first), thumbnail(noisy)) < SAME / 2)
  // Flipped left to right, it is the same picture once one of the two is mirrored.
  const flipped = shape(900, 1350, { cx: 0.58, cy: 0.5, rx: 0.3, ry: 0.2 })
  assert.ok(distance(thumbnail(first), thumbnail(flipped)) > NEAR)
  assert.ok(distance(mirrored(thumbnail(first)), thumbnail(flipped)) < SAME / 2)
  // What it does not find, and what it must not take for the same: a drawing of another shape,
  // and the same shape drawn a little differently (a redrawn copy is not "the same file").
  assert.ok(distance(thumbnail(first), thumbnail(shape(900, 1350, { cx: 0.5, cy: 0.45, rx: 0.2, ry: 0.3 }))) > NEAR)
  assert.ok(distance(thumbnail(first), thumbnail(shape(900, 1350, { cx: 0.46, cy: 0.52, rx: 0.33, ry: 0.18 }))) > NEAR)
  assert.equal(thumbnail(first).length, 24 * 36)
  assert.ok(SAME < NEAR)
})

// ---------------------------------------------------------------------------------------------
// The pack's file format

test('a WebP is stored with nothing but the picture in it', () => {
  const marked = webp(680, 1020, [['ICCP', 'a colour profile'], ['EXIF', 'made with a camera'], ['XMP ', '<x/>']])
  marked[20] |= 0x20 | 0x04
  assert.deepEqual(webpInfo(marked), { chunks: ['VP8X', 'ALPH', 'VP8 ', 'ICCP', 'EXIF', 'XMP '], width: 680, height: 1020 })
  const bare = bareWebp(marked)
  assert.deepEqual(webpInfo(bare), { chunks: ['VP8X', 'ALPH', 'VP8 '], width: 680, height: 1020 })
  assert.equal(bare[20] & (0x20 | 0x08 | 0x04), 0, 'the header no longer says there is a profile, Exif or XMP')
  assert.equal(bare[20] & 0x10, 0x10, 'and still says the picture has transparency')
  assert.equal(bare.readUInt32LE(4), bare.length - 8)
  assert.ok(!bare.includes('camera') && !bare.includes('profile'))
  assert.deepEqual(bareWebp(bare), bare)
  assert.equal(webpInfo(Buffer.from('GIF89a')), null)
  assert.throws(() => bareWebp(Buffer.from('GIF89a, twenty bytes long')), /not a WebP/)
})

// ---------------------------------------------------------------------------------------------
// The commands, where no picture is decoded

test('a command refuses before it opens a picture when the form or the card is wrong', async t => {
  const dir = checkout(t)
  const body = join(dir, 'body.md')
  const picture = join(dir, 'picture.png')
  writeFileSync(picture, png(shape(30, 45)))
  const command = (...argv) => run(argv, { root: dir, out: () => {} })
  const withBody = async (changes, ...argv) => {
    writeFileSync(body, issueBody(changes))
    return command(...argv, '--issue-body', body)
  }
  await assert.rejects(withBody({ unticked: [2] }, 'check', picture), /This box is not ticked: "I'm 13 or over"/)
  await assert.rejects(withBody({ answers: { licence: '_No response_' } }, 'check', picture), /No licence is chosen/)
  await assert.rejects(withBody({ answers: { card: '3' } }, 'check', picture), /the form's card number says card 3, American Avocet.*must be the same card/)
  await assert.rejects(withBody({ answers: { licence: 'CC BY-NC 4.0' } }, 'check', picture), /The licence is not one of the two/)
  await assert.rejects(withBody({ answers: { bird: 'Dodo' } }, 'check', picture), /no card of the site goes by that name/)
  await assert.rejects(withBody({ answers: { name: 'x'.repeat(81) } }, 'check', picture), /at most 80/)
  await assert.rejects(withBody({ answers: { link: 'http://example.org' } }, 'check', picture), /does not begin with https/)
  // A link in other letters that would be stored longer than the limit: said by the check, and an import writes nothing.
  const long = 'https://example.org/um' + from(0x11b) + 'lkyn' + from(0x11b) + '/' + from(0x159).repeat(40)
  await assert.rejects(withBody({ answers: { link: long } }, 'check', picture), /69 characters long as typed and 279 as a browser writes it/)
  await assert.rejects(withBody({ answers: { link: long } }, 'import', picture, '--issue', '7'), /279 as a browser writes it/)
  assert.deepEqual(readRecords(dir).pictures, {})
  assert.deepEqual(readdirSync(join(dir, PACK_DIR)).filter(name => name.endsWith('.webp')), [])
  await assert.rejects(withBody({}, 'check', picture, '--card', '3'), /must be the same card/)
  await assert.rejects(withBody({}, 'check', picture, '--card', '2; rm -rf'), /A card id is a whole number/)
  await assert.rejects(command('check', picture), /--issue-body/)
  await assert.rejects(withBody({}, 'check'), /Give one picture/)
  await assert.rejects(withBody({}, 'import', picture), /--issue <number>/)
  await assert.rejects(withBody({}, 'import', picture, '--issue', '0'), /--issue <number>/)
  await assert.rejects(withBody({}, 'import', picture, '--issue', '7', '--date', 'yesterday'), /YYYY-MM-DD/)
  await assert.rejects(withBody({}, 'import', picture, '--issue', '7', '--accept', '1'), /Only rows 2, 4, 5 can be accepted by eye; not 1/)
  await assert.rejects(withBody({}, 'import', picture, '--issue', '7', '--accept', '10'), /not 10/)
  // The issue's text must be text.
  writeFileSync(body, Buffer.from([0x23, 0x23, 0x23, 0x20, 0xff, 0xfe, 0x00]))
  await assert.rejects(command('check', picture, '--issue-body', body), /cannot be read as UTF-8 text/)
  await assert.rejects(command('check', picture, '--issue-body', join(dir, 'nothing.md')), /cannot be read/)
  // A bird that has a picture is refused before the new one is looked at (decision: the first stays).
  addPicture(dir, 2, webp(), RECORD)
  await assert.rejects(withBody({}, 'import', picture, '--issue', '9'), /Card 2, Acorn Woodpecker, has a picture already \(issue #7, by "Jane Example"\).*--swap/)
  // A pack that does not hold together is not added to.
  rmSync(pictureFile(dir, 2))
  await assert.rejects(withBody({}, 'import', picture, '--issue', '9', '--swap'), /The pack does not hold together, so nothing was changed/)
  await assert.rejects(command('preview', picture), /--card <id>/)
  await assert.rejects(command('preview', picture, '--card', '1000'), /no bird or hummingbird card with the id 1000/)
  await assert.rejects(command('preview', picture, '--card', '2'), /There is no build of the site/)
  await assert.rejects(command('publish'), /bird-art\.mjs check <picture>/)
  // A file over the form's limit is not read at all.
  writeFileSync(picture, Buffer.alloc(LIMITS.bytes + 1))
  await assert.rejects(withBody({}, 'check', picture), /is 10,485,761 bytes; the form takes at most 10,485,760 \(10 MB\)\. It was not read/)
  await assert.rejects(withBody({}, 'check', dir), /is not a file/)
  // A file that is refused by its header is refused before the browser is started: nothing
  // decodes it. (None of the tests in this file starts the browser; where CI runs them it is
  // not installed yet.)
  writeFileSync(picture, jpegHeader(900, 1350))
  await assert.rejects(withBody({}, 'check', picture), /named as a PNG, but its content is JPEG/)
  const bomb = png(shape(1, 1))
  bomb.writeUInt32BE(30_000, 16)
  bomb.writeUInt32BE(30_000, 20)
  writeFileSync(picture, bomb)
  await assert.rejects(withBody({}, 'import', picture, '--issue', '9', '--swap'), /The pack does not hold together/)
  addPicture(dir, 2, webp(), RECORD, { replace: true })
  await assert.rejects(withBody({}, 'import', picture, '--issue', '9', '--swap'), /would unpack to 30,000 x 30,000 pixels/)
  await assert.rejects(withBody({}, 'preview', picture, '--card', '2', '--build', dir), /There is no build of the site/)
})

test('that the browser is not in its sandbox is said before the browser is handed the file, whatever becomes of the file there', async t => {
  // No browser is started here: the command is given a stand-in that says whether it is
  // confined and does with the file what the test tells it to. e2e/bird-art.spec.ts has the
  // same with the browser itself.
  const dir = checkout(t)
  const body = join(dir, 'body.md')
  const picture = join(dir, 'picture.png')
  writeFileSync(body, issueBody())
  writeFileSync(picture, png(shape(30, 45)))
  const tried = async (sandboxed, decode, ...argv) => {
    const said = []
    let opened = 0
    let saidBefore
    let closed = 0
    const open = async () => {
      opened++
      return {
        sandboxed,
        decode: async () => {
          saidBefore = [...said]
          return decode()
        },
        close: async () => { closed++ },
      }
    }
    const ended = await run(argv.length ? argv : ['check', picture, '--issue-body', body], { root: dir, out: line => said.push(line), open })
      .then(code => ({ code }), error => ({ error }))
    return { ...ended, said, saidBefore, opened, closed }
  }
  const undecodable = () => { throw Object.assign(new Error('the browser could not decode the picture'), { code: 'UNDECODABLE' }) }
  const fault = () => { throw new TypeError('a fault of the script\'s') }
  const otherSize = () => ({ natural: { width: 31, height: 45 }, width: 31, height: 45, data: new Uint8ClampedArray(31 * 45 * 4) })
  const ends = [
    [undecodable, error => error instanceof Refusal && /begins as a PNG and cannot be decoded as one/.test(error.message)],
    [fault, error => error instanceof TypeError],
    [otherSize, error => error instanceof Refusal && /header says 30 x 45 pixels and the picture decodes to 31 x 45/.test(error.message)],
  ]
  for (const [decode, expected] of ends) {
    // Not confined: the line is the first thing said, it is said once, and it was said when the file was handed over.
    const without = await tried(false, decode)
    assert.ok(expected(without.error), String(without.error))
    assert.deepEqual(without.said, [NO_SANDBOX])
    assert.deepEqual(without.saidBefore, [NO_SANDBOX])
    assert.deepEqual([without.opened, without.closed], [1, 1])
    // Confined: nothing is said of it.
    const within = await tried(true, decode)
    assert.ok(expected(within.error), String(within.error))
    assert.deepEqual(within.said, [])
    assert.equal(within.closed, 1)
  }
  // The preview hands the file over too.
  mkdirSync(join(dir, 'build'))
  writeFileSync(join(dir, 'build', 'index.html'), '')
  const preview = await tried(false, undecodable, 'preview', picture, '--card', '2', '--build', join(dir, 'build'))
  assert.ok(preview.error instanceof Refusal)
  assert.deepEqual(preview.said, [NO_SANDBOX])
  // A file that is refused by its header is not handed over: no browser is opened, and nothing is said of one.
  writeFileSync(picture, jpegHeader(900, 1350))
  const refused = await tried(false, fault)
  assert.match(refused.error.message, /named as a PNG, but its content is JPEG/)
  assert.deepEqual([refused.opened, refused.said], [0, []])
  assert.match(NO_SANDBOX, /without Chromium's sandbox/)
})
