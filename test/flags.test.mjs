// The flag pictures that came into src/assets/icons/i18n with their source on record, and the
// record, scripts/flags/flags.json. A flag stands in two files, <code>.webp and <code>.jpg, and
// the record says of each flag which country's it is, the file page of Wikimedia Commons it is
// from, what that page states about its rights, the file that was fetched (address, time, size,
// SHA-256) and the two pictures made of it.
//
// This holds, from the files of the repository alone:
// - every flag of the record has both its files, each the size the record gives (80 px high, the
//   width by the proportions of the fetched file) and each the file the record pins;
// - a code has the flag of the country this file names for it;
// - a flag file that is in the folder has its entry, or is one of the twenty-four files that were
//   there before the record, of which no file says where they are from: this file names those
//   twelve codes and holds each file to being the file it was, so that no picture comes in under
//   them;
// - an entry names a file page of Wikimedia Commons, the file of that page as it was uploaded,
//   words of the page that say public domain, and the two lines about rights of the page's
//   structured data;
// - what an entry says of its page is what was read there: this file has a mark of each entry's
//   words, and a changed word fails until the words were held to the fetched page again;
// - an entry whose page says something else than public domain in its structured data is named
//   here, with the words;
// - the check of scripts/flags/flags.mjs, which is the same rule, finds each fault planted in a
//   copy, and so do the readers it goes by (a picture's size from its own header, a page's words,
//   its licence boxes, its notices and its structured data, what an SVG holds that could run or
//   fetch);
// - the table of scripts/flags/README.md is the record's, row for row;
// - a record that is not in order, a record that is no record and a folder that is not there
//   each end the script with what is wrong, by name.
// The fetched pages and files are not in the repository. With FLAGS_FETCHED=<folder> the last two
// tests run the script on a folder that holds them. The first holds every entry to its page and
// its file. The second is about the pictures, which are made again byte for byte only by the
// ImageMagick the record names: on a machine with another it is skipped and says so. It also
// looks at what the making leaves in the folder of temporary files, which is nothing.
// Which flag a build ships is not this file's: test/languages.test.mjs holds the folder to the
// list of languages and to the build (a flag whose language is not in the list is copied by no build).
// Run with `npm run test:data`.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  FOLDER, GROUNDS, HEIGHT, RECORD, STRUCTURED, faults, pageFaults, pageGrounds, pageNotices, pageStructured, pageWords, pictureSize,
  saysOtherwise, squash, structuredUnread, svgReaches, svgSize, tool, widthFor,
} from '../scripts/flags/flags.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SCRIPT = join(root, 'scripts', 'flags', 'flags.mjs')
const record = JSON.parse(readFileSync(join(root, RECORD), 'utf8'))
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

// The flags that came in with a record: the code a flag's files are named after, the country
// whose flag it is, and a mark of what was read on the flag's page (readMark below). A flag that
// is added or taken out changes its line here, and nothing else of this file.
const CAME_IN = [
  ['bg', 'Bulgaria', '572bfd1a5b7e4946'],
  ['cs', 'Czech Republic', '8836b768dfff25a2'],
  ['el', 'Greece', 'ceac68051a30f6a6'],
  ['et', 'Estonia', '56b46b6c6329475c'],
  ['fi', 'Finland', '77c5f4b76b5336bb'],
  ['hu', 'Hungary', 'ffc066bd56357850'],
  ['id', 'Indonesia', '4b707949af72c26a'],
  ['it', 'Italy', '6acdb2652c15d734'],
  ['ko', 'South Korea', '37892e753ec9459e'],
  ['lv', 'Latvia', '3f9526af6027219d'],
  ['nb', 'Norway', 'c4adaecfc9a5f4b3'],
  ['pt-BR', 'Brazil', 'aa7a0124216f4e3b'],
  ['pt-PT', 'Portugal', '6fcd5a98de81dec6'],
  ['ro', 'Romania', '5f23bcf1f8e0327b'],
  ['sr', 'Serbia', '12f40d0ff35fac02'],
  ['sv', 'Sweden', '443608cef2caa75f'],
  ['zh-Hans', 'People\'s Republic of China', 'a76ae262eb791b6c'],
  ['zh-Hant', 'Republic of China', '28c2b1d05d54d5df'],
  ['th', 'Thailand', 'd6eae9338d6a35fe'],
  ['hi', 'India', '2eca07e4a500a12e'],
]
const CODES = CAME_IN.map(([code]) => code)
// What an entry says of its page, as one mark: the first sixteen figures of the SHA-256 of the
// page's own SHA-256 and the entry's `rights`. Without the fetched pages no check can tell a
// page's words from other words, so a word that is changed, added or taken out fails here.
const readMark = flag => sha256(JSON.stringify([flag.page.sha256, flag.rights])).slice(0, 16)

// The flag files that were in the folder before the record, each by the first sixteen figures of
// its SHA-256: the code, its .webp, its .jpg. No file of the repository says where they are from.
// This list never grows, and a file of it is never another picture: a flag that comes in, or a
// new picture of one of these, comes in with an entry that says where it is from.
const BEFORE = [
  ['da', '06b77d43ccdb6949', '6ff52acdcccc6c47'],
  ['de', '20d6daa58ffaeebc', '5bfdc00cc0c1565f'],
  ['en', 'f7bd699c27723d52', '9d72309cc4750a29'],
  ['es', '0d20cde921cac65a', '2b7fa620694cd708'],
  ['fr', '54a6b85dd969e15a', 'a61e3ed4e94130b3'],
  ['ja', '76904e804116b3d5', 'a3a31f616e184d9b'],
  ['lt', '8c359aa362c18df9', 'e1226b4f31583f1c'],
  ['nl', '8b956be14b7080e6', 'ce3bd42d964e05d1'],
  ['pl', '99860ddad5fdab6f', '0d60b5d93d668706'],
  ['pt', 'ae0d0c565963c345', '35f24fd43f403514'],
  ['tr', 'ba3124eaf8f57bac', 'f61afad6cd5c47d2'],
  ['uk', '2a1dfac6912f16d0', 'd0376db6eb7ae344'],
]

// The entries whose page says something else than public domain in the two lines about rights of
// its structured data, each with the line and the words. Serbia's page has two values under
// "copyright status": "copyrighted, dedicated to the public domain by copyright holder" and
// "copyrighted". Its licence box and its "copyright license" line say public domain. The entry
// quotes all of it, and the check says the second value at every run. A second such page fails
// here until it was looked at and is named.
const SAYS_OTHERWISE = { sr: ['copyright status: copyrighted'] }

// The entries whose page has a licence box that is named neither Public domain, PDM nor CC0, each
// with the names of such boxes as its page gives them. Two names count, by letter and no other:
// `PD-PRC-exempt` and `PD-ROC-exempt`, the boxes that quote an article of the copyright law of the
// People's Republic of China, or of the Republic of China, by which the law does not apply to
// such a work, and that close with the sentence that the work is in the public domain there. Such
// a box counts where the longer name it carries for programs begins with "Public domain" and the
// entry quotes the sentence it closes with. An entry with such a box that is not listed here, or
// a box of a third name, fails here until somebody has looked at its page.
const WITH_AN_EXEMPT_BOX = { 'zh-Hans': ['PD-PRC-exempt'], 'zh-Hant': ['PD-ROC-exempt', 'PD-PRC-exempt'] }
const EXEMPT_BOXES = ['PD-PRC-exempt', 'PD-ROC-exempt']

test('every flag that came in with a record has its entry and its two files, 80 px high', () => {
  assert.equal(HEIGHT, 80)
  assert.deepEqual(record.flags.map(flag => [flag.code, flag.country]), CAME_IN.map(([code, country]) => [code, country]),
    'the entries of the record, in the order of their codes, each the flag of the country this file names for its code')
  for (const flag of record.flags) {
    // The size by this test's own sum, and from each file's own header.
    const wide = Math.round(80 * flag.file.width / flag.file.height)
    assert.deepEqual([flag.pictures.width, flag.pictures.height], [wide, 80], `${flag.code}: the size its entry gives`)
    for (const kind of ['webp', 'jpg']) {
      const path = join(FOLDER, `${flag.code}.${kind}`)
      assert.ok(existsSync(join(root, path)), `${path} is not there`)
      const bytes = readFileSync(join(root, path))
      assert.deepEqual(pictureSize(bytes), { kind, width: wide, height: 80 }, `${path}: what its own header says it is`)
      assert.equal(sha256(bytes), flag.pictures[kind].sha256, `${path} is not the file its entry pins`)
      assert.equal(bytes.length, flag.pictures[kind].bytes, `${path}: its size in bytes`)
    }
  }
})

test('a flag file in the folder has its entry, or is one of the files from before the record, which are the files they were', () => {
  assert.deepEqual(record.before, BEFORE.map(([code]) => code),
    'the files from before the record are these twelve codes and no other: a flag that comes in has an entry that says where it is from')
  const known = new Set([...CODES, ...record.before])
  assert.equal(known.size, CODES.length + record.before.length, 'a code is in the record or among the files from before it, not both')
  for (const [code, ...marks] of BEFORE)
    for (const [at, kind] of ['webp', 'jpg'].entries()) {
      const path = join(FOLDER, `${code}.${kind}`)
      assert.ok(existsSync(join(root, path)), `${path}, a file from before the record, is not there`)
      assert.equal(sha256(readFileSync(join(root, path))).slice(0, 16), marks[at],
        `${path} is not the file that was there before the record: a new picture comes in with an entry that says where it is from`)
    }
  for (const name of readdirSync(join(root, FOLDER))) {
    const [, code, kind] = /^(.*)\.(webp|jpg)$/.exec(name) ?? []
    assert.ok(kind, `${FOLDER}/${name}: a flag is a .webp and a .jpg`)
    assert.ok(known.has(code), `${FOLDER}/${name}: a flag file without an entry in ${RECORD}`)
  }
})

test('an entry says where its flag is from and what the page states about its rights', () => {
  for (const flag of record.flags) {
    const name = flag.page.address.split('File:')[1]
    assert.match(flag.page.address, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:[^?#]+$/, `${flag.code}: a file page of Wikimedia Commons`)
    assert.equal(flag.page.title, `File:${name.replace(/_/g, ' ')}`, `${flag.code}: the title of that page`)
    assert.match(flag.page.title, /^File:Flag of /, `${flag.code}: the page of a flag`)
    assert.ok(flag.page.title.includes(flag.country), `${flag.code}: the flag of ${flag.country}`)
    assert.match(flag.file.address, /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/[^/?#]+$/,
      `${flag.code}: the file as it was uploaded, not a rendition and not an older version`)
    // A page's address and its file's can write one letter of the name two ways (an apostrophe, and its escape).
    assert.ok(decodeURIComponent(flag.file.address).endsWith(`/${decodeURIComponent(name)}`), `${flag.code}: the file of that page`)
    for (const fetched of [flag.page, flag.file]) {
      assert.match(fetched.fetched, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/, `${flag.code}: the time of the request`)
      assert.match(fetched.sha256, /^[0-9a-f]{64}$/, `${flag.code}: the SHA-256 of what came`)
      assert.ok(Number.isInteger(fetched.bytes) && fetched.bytes > 0, `${flag.code}: the size of what came`)
    }
    assert.ok(flag.page.fetched < flag.file.fetched, `${flag.code}: the page was read before its file was asked for`)
    const exempt = flag.rights.named.filter(name => !GROUNDS.includes(name))
    assert.deepEqual(exempt, WITH_AN_EXEMPT_BOX[flag.code] ?? [],
      `${flag.code}: every licence box of the page is one of ${GROUNDS.join(', ')}, or a box that this file names for the entry (WITH_AN_EXEMPT_BOX)`)
    assert.ok(flag.rights.named.length && exempt.every(name => EXEMPT_BOXES.includes(name)), `${flag.code}: a box of another name than ${EXEMPT_BOXES.join(' and ')}`)
    assert.ok(flag.rights.states.some(words => /public domain|CC0/i.test(words)), `${flag.code}: words of the page that say public domain`)
    assert.ok(Array.isArray(flag.rights.also), `${flag.code}: the notices the page has beside its statement`)
    assert.deepEqual(Object.keys(flag.rights.structured), ['copyright status', 'copyright license'], `${flag.code}: the two lines about rights of the page's structured data`)
    assert.ok(Object.values(flag.rights.structured).every(values => Array.isArray(values)), `${flag.code}: each line as the list of its values`)
  }
  assert.deepEqual(STRUCTURED, ['copyright status', 'copyright license'])
  assert.deepEqual(Object.keys(WITH_AN_EXEMPT_BOX).filter(code => !record.flags.some(flag => flag.code === code)), [], 'WITH_AN_EXEMPT_BOX names an entry the record does not have')
  assert.deepEqual(faults(root), [], 'the check of scripts/flags/flags.mjs on the repository')
})

test('what an entry says of its page is what was read there, and a page that says something else than public domain is named', () => {
  for (const [at, [code, , mark]] of CAME_IN.entries()) {
    const flag = record.flags[at]
    assert.equal(readMark(flag), mark, `${code}: the entry's page.sha256 or its rights are not what was read on the page. `
      + 'Run `node scripts/flags/flags.mjs --check <folder>` on a folder that holds the fetched pages, which looks the words up on the page, '
      + `and then put the mark ${readMark(flag)} into this file's line of ${code}`)
  }
  const otherwise = Object.fromEntries(record.flags.filter(flag => saysOtherwise(flag).length).map(flag => [flag.code, saysOtherwise(flag)]))
  assert.deepEqual(otherwise, SAYS_OTHERWISE, 'the entries whose page says something else than public domain in its structured data, with the words')
  // The reader of that: a value says public domain or CC0, or it is listed.
  const made = values => ({ rights: { structured: { 'copyright status': values, 'copyright license': [] } } })
  assert.deepEqual(saysOtherwise(made(['public domain', 'copyrighted, dedicated to the public domain by copyright holder', 'Creative Commons CC0 License'])), [])
  assert.deepEqual(saysOtherwise(made(['copyrighted', 'public domain'])), ['copyright status: copyrighted'])
  assert.deepEqual(saysOtherwise({ rights: { structured: { 'copyright status': [], 'copyright license': ['Creative Commons Attribution-ShareAlike 4.0 International'] } } }),
    ['copyright license: Creative Commons Attribution-ShareAlike 4.0 International'])
  assert.deepEqual(saysOtherwise({}), [])
})

/** A copy of the record and of the folder of flags, to plant a fault in. */
function copy(t) {
  const folder = mkdtempSync(join(tmpdir(), 'flags-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  mkdirSync(join(folder, dirname(RECORD)), { recursive: true })
  copyFileSync(join(root, RECORD), join(folder, RECORD))
  cpSync(join(root, FOLDER), join(folder, FOLDER), { recursive: true })
  return folder
}

test('the check finds a fault that is planted, and names where it is', t => {
  const clean = copy(t)
  assert.deepEqual(faults(clean), [], 'a copy with nothing changed')

  const changed = change => at => {
    const path = join(at, RECORD)
    const copied = JSON.parse(readFileSync(path, 'utf8'))
    change(copied, code => copied.flags.find(flag => flag.code === code))
    writeFileSync(path, JSON.stringify(copied, null, 2) + '\n')
  }
  const flag = (at, name) => join(at, FOLDER, name)
  // Each fault: what is done to a copy, and what a finding of it has to say.
  const PLANTED = [
    ['an entry taken out', changed(all => { all.flags = all.flags.filter(one => one.code !== 'et') }), /i18n\/et\.(webp|jpg): a flag file without an entry/],
    ['a .webp missing', at => unlinkSync(flag(at, 'fi.webp')), /fi: .*fi\.webp is not there/],
    ['a .jpg missing', at => unlinkSync(flag(at, 'fi.jpg')), /fi: .*fi\.jpg is not there/],
    ['a .webp of another size', at => copyFileSync(flag(at, 'hu.webp'), flag(at, 'it.webp')), /it: .*it\.webp is 160 by 80 px, and its entry says 120 by 80/],
    ['a .jpg of another size', at => copyFileSync(flag(at, 'hu.jpg'), flag(at, 'it.jpg')), /it: .*it\.jpg is 160 by 80 px, and its entry says 120 by 80/],
    ['a file that was encoded again', at => writeFileSync(flag(at, 'sv.webp'), Buffer.concat([readFileSync(flag(at, 'sv.webp')), Buffer.from([0])])), /sv: .*sv\.webp is not the file its entry pins/],
    ['a .jpg under a .webp\'s name', at => copyFileSync(flag(at, 'ro.jpg'), flag(at, 'ro.webp')), /ro: .*ro\.webp is not a WebP picture/],
    ['a file that is no picture', at => writeFileSync(flag(at, 'lv.jpg'), 'not a picture'), /lv: .*lv\.jpg is not a JPEG picture/],
    ['a flag file without an entry', at => copyFileSync(flag(at, 'it.webp'), flag(at, 'ga.webp')), /i18n\/ga\.webp: a flag file without an entry/],
    ['a third kind of file', at => writeFileSync(flag(at, 'it.png'), 'x'), /i18n\/it\.png: a flag is a \.webp and a \.jpg/],
    ['an entry twice', changed((all, of) => all.flags.push(of('bg'))), /^bg: two entries$/],
    ['a code that is also among the files from before', changed(all => all.before.push('cs')), /^cs: an entry, and also listed under "before"$/],
    ['a height that is not the rule\'s', changed((all, of) => { of('el').pictures.height = 81 }), /el: pictures\.height is 81, not 80/],
    ['a width that is not the proportions\'', changed((all, of) => { of('nb').pictures.width = 120 }), /nb: pictures\.width is 120: a flag of 22 by 16 is 110 px wide/],
    ['a page under a licence', changed((all, of) => { of('sr').rights.named = ['CC BY-SA 4.0'] }), /sr: rights\.named is \["CC BY-SA 4\.0"\]/],
    ['a public-domain box and a licence beside it', changed((all, of) => of('sr').rights.named.push('CC BY 4.0')), /sr: rights\.named is \["Public domain","CC BY 4\.0"\]/],
    ['no word of the page about its rights', changed((all, of) => { of('id').rights.states = [] }), /id: rights\.states does not quote/],
    ['words that do not say public domain', changed((all, of) => { of('id').rights.states = ['This file is licensed.'] }), /id: rights\.states quotes no words that say public domain or CC0/],
    ['a page that is not on Wikimedia Commons', changed((all, of) => { of('hu').page.address = 'https://example.org/wiki/File:Flag_of_Hungary.svg' }), /hu: page\.address is not a file page of Wikimedia Commons/],
    ['a page with a query', changed((all, of) => { of('hu').page.address += '?action=raw' }), /hu: page\.address is not a file page of Wikimedia Commons/],
    ['a page whose address cannot be read', changed((all, of) => { of('hu').page.address = 'https://commons.wikimedia.org/wiki/File:Flag_of_%ZZ.svg' }), /hu: page\.title is not the title of the page at page\.address/],
    ['an entry without what its page states', changed((all, of) => { delete of('lv').rights }), /lv: rights\.states does not quote what the page states about the rights/],
    ['a host that only looks like the file host', changed((all, of) => { of('it').file.address = of('it').file.address.replace('upload.wikimedia.org', 'uploadXwikimedia.org') }), /it: file\.address is not a file of Wikimedia Commons as it was uploaded/],
    ['an older version in the place of the file', changed((all, of) => { of('it').file.address = 'https://upload.wikimedia.org/wikipedia/commons/archive/0/03/20200101000000%21Flag_of_Italy.svg' }), /it: file\.address is not a file of Wikimedia Commons as it was uploaded/],
    ['a rendition in the place of the file', changed((all, of) => { of('pt-BR').file.address = 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/05/Flag_of_Brazil.svg/120px-Flag_of_Brazil.svg.png' }), /pt-BR: file\.address is not a file of Wikimedia Commons as it was uploaded/],
    ['another page\'s file', changed((all, of) => { of('pt-PT').file.address = of('pt-BR').file.address }), /pt-PT: file\.address is not the file of the page at page\.address/],
    ['no time of the request', changed((all, of) => { delete of('cs').file.fetched }), /cs: file\.fetched is not the time of a request/],
    ['no SHA-256 of what came', changed((all, of) => { of('cs').page.sha256 = 'unknown' }), /cs: page\.sha256 is not a SHA-256/],
    ['no country', changed((all, of) => { of('ro').country = '' }), /^ro: no country$/],
    ['no line of the page\'s structured data', changed((all, of) => { delete of('sr').rights.structured }), /sr: rights\.structured does not quote the two lines about rights/],
    ['one line of the two', changed((all, of) => { delete of('sr').rights.structured['copyright license'] }), /sr: rights\.structured does not quote the two lines about rights/],
    ['a line that is no list of values', changed((all, of) => { of('el').rights.structured['copyright status'] = 'public domain' }), /el: rights\.structured does not quote the two lines about rights/],
    ['a record that is not JSON', at => writeFileSync(join(at, RECORD), '{'), /flags\.json is not JSON/],
    ['a record that is the word null', at => writeFileSync(join(at, RECORD), 'null\n'), /flags\.json is not a record: it holds null/],
    ['a record that is a list', at => writeFileSync(join(at, RECORD), '[]\n'), /flags\.json is not a record: it holds \[\]/],
  ]
  for (const [what, plant, finding] of PLANTED) {
    const at = copy(t)
    plant(at)
    const found = faults(at)
    assert.ok(found.some(line => finding.test(line)), `${what}: not found. The check says: ${JSON.stringify(found)}`)
  }
})

// The two boxes that count beside Public domain, PDM and CC0. What each says is typed here as the
// two pages that have them say it: the box's name for programs, the longer name beside it, and the
// sentence the box closes with. No page is fetched for this: the pages are made up, in the form a
// file page writes such a box in.
const PRC = {
  name: 'PD-PRC-exempt',
  longer: 'Public domain in the People\'s Republic of China',
  closes: 'This work is from any of the items above and is in the public domain in mainland China and possibly other jurisdictions.',
}
const ROC = {
  name: 'PD-ROC-exempt',
  longer: 'Public domain in the Republic of China',
  closes: 'This work is from any of the items above and is in the public domain in Taiwan administered by the Republic of China and possibly other jurisdictions.',
}
const INELIGIBLE = 'This image of simple geometry is ineligible for copyright and therefore in the public domain.'
/** The rights of an entry whose page has a plain public-domain box and these boxes after it. */
const withBoxes = (...boxes) => ({
  named: ['Public domain', ...boxes.map(box => box.name)],
  exempt: Object.fromEntries(boxes.map(box => [box.name, { longer: box.longer, closes: box.closes }])),
  states: [INELIGIBLE, ...boxes.map(box => box.closes)],
  also: [],
  structured: { 'copyright status': ['public domain'], 'copyright license': [] },
})

test('a box that says a law of China does not apply to a flag counts where its entry says its longer name and the sentence it closes with', t => {
  const changed = rights => at => {
    const path = join(at, RECORD)
    const copied = JSON.parse(readFileSync(path, 'utf8'))
    Object.assign(copied.flags.find(flag => flag.code === 'sr'), { rights })
    writeFileSync(path, JSON.stringify(copied, null, 2) + '\n')
  }
  const of = rights => {
    const at = copy(t)
    changed(rights)(at)
    return faults(at).filter(line => line.startsWith('sr: '))
  }
  // The two pages: one with the first box, one with both.
  assert.deepEqual(of(withBoxes(PRC)), [], 'an entry whose page has the box PD-PRC-exempt')
  assert.deepEqual(of(withBoxes(ROC, PRC)), [], 'an entry whose page has the boxes PD-ROC-exempt and PD-PRC-exempt')
  assert.deepEqual(of({ ...withBoxes(ROC, PRC), named: ['PD-ROC-exempt', 'PD-PRC-exempt'] }), [], 'the two boxes alone')

  const without = (rights, change) => { const copied = JSON.parse(JSON.stringify(rights)); change(copied); return copied }
  const OUT = [
    ['a box of another name', { ...withBoxes(PRC), named: ['Public domain', 'PD-Other'], exempt: { 'PD-Other': PRC } },
      /^sr: rights\.named is \["Public domain","PD-Other"\]: a flag comes in where every licence box of its page is one of Public domain, PDM, CC0, or one of PD-PRC-exempt, PD-ROC-exempt/],
    ['a name that only begins as the two do', { ...withBoxes(PRC), named: ['Public domain', 'PD-PRC-exempt-2'] }, /^sr: rights\.named is \["Public domain","PD-PRC-exempt-2"\]/],
    ['one of the two boxes beside a box that names a licence', without(withBoxes(PRC), rights => rights.named.push('CC BY-SA 4.0')),
      /^sr: rights\.named is \["Public domain","PD-PRC-exempt","CC BY-SA 4\.0"\]/],
    ['no sentence that the box closes with', without(withBoxes(PRC), rights => { delete rights.exempt['PD-PRC-exempt'].closes }),
      /^sr: rights\.exempt: the sentence the box PD-PRC-exempt closes with is undefined, and such a box counts only where that sentence has the words "public domain"/],
    ['a closing sentence without the words', without(withBoxes(PRC), rights => { rights.states[1] = rights.exempt['PD-PRC-exempt'].closes = 'This work is from any of the items above.' }),
      /^sr: rights\.exempt: the sentence the box PD-PRC-exempt closes with is "This work is from any of the items above\.", and such a box counts only where that sentence has the words "public domain"/],
    ['a closing sentence that the entry does not quote among what the page states', without(withBoxes(PRC), rights => { rights.states = [INELIGIBLE] }),
      /^sr: rights\.exempt: rights\.states does not quote the sentence the box PD-PRC-exempt closes with/],
    ['a longer name that does not begin with "Public domain"', without(withBoxes(PRC), rights => { rights.exempt['PD-PRC-exempt'].longer = 'Exempt from copyright in the People\'s Republic of China' }),
      /^sr: rights\.exempt: the longer name of the box PD-PRC-exempt is "Exempt from copyright in the People's Republic of China", and such a box counts only where that name begins with "Public domain"/],
    ['no longer name', without(withBoxes(PRC), rights => { delete rights.exempt['PD-PRC-exempt'].longer }), /^sr: rights\.exempt: the longer name of the box PD-PRC-exempt is undefined/],
    ['nothing said of the box', without(withBoxes(PRC), rights => { delete rights.exempt }),
      /^sr: rights\.exempt does not say, for the box PD-PRC-exempt, the longer name it carries for programs and the sentence it closes with/],
    ['one of two boxes left unsaid', without(withBoxes(ROC, PRC), rights => { delete rights.exempt['PD-ROC-exempt'] }), /^sr: rights\.exempt does not say, for the box PD-ROC-exempt/],
    ['something said of a box the page does not have', without(withBoxes(PRC), rights => { rights.exempt['PD-ROC-exempt'] = ROC }),
      /^sr: rights\.exempt speaks of PD-ROC-exempt, which rights\.named does not have/],
    ['something said of a box on a page that has neither', { ...withBoxes(), exempt: {} }, /^sr: rights\.exempt is there, and rights\.named has neither PD-PRC-exempt nor PD-ROC-exempt/],
  ]
  for (const [what, rights, finding] of OUT) {
    const found = of(rights)
    assert.ok(found.some(line => finding.test(line)), `${what}: not found. The check says: ${JSON.stringify(found)}`)
  }

  // A page's address and its file's may write one letter of the file's name two ways; another page's file is still named.
  const escaped = copy(t)
  const path = join(escaped, RECORD)
  const copied = JSON.parse(readFileSync(path, 'utf8'))
  const italy = copied.flags.find(flag => flag.code === 'it')
  italy.file.address = italy.file.address.replace('Italy', 'It%61ly')
  writeFileSync(path, JSON.stringify(copied, null, 2) + '\n')
  assert.deepEqual(faults(escaped).filter(line => line.startsWith('it: ')), [], 'a letter of the file\'s name written as its escape')
})

test('a fetched page is held to what an entry says of such a box: its longer name, and the sentence it closes with', () => {
  const entry = rights => ({
    page: { title: 'File:Flag of Nowhere.svg' },
    file: { address: 'https://upload.wikimedia.org/wikipedia/commons/0/00/Flag_of_Nowhere.svg' },
    rights,
  })
  const plain = '<table class="licensetpl" style="display:none"><tbody><tr><td><span class="licensetpl&#95;short">Public domain</span><span class="licensetpl&#95;long">Public domain</span>'
    + '<span class="licensetpl&#95;link&#95;req">false</span></td></tr></tbody></table>'
  // The box as a page sets it: an article of a law, a rule, the sentence it closes with, and under it, not shown, its names for programs.
  const lawBox = ({ name, longer, closes }, { more = ' For works whose copyright has expired, see also <a href="/wiki/Template:PD-China">&#123;&#123;PD-China&#125;&#125;</a>.', linked = true } = {}) => {
    const words = linked ? closes.replace('public domain', '<a href="https://en.wikipedia.org/wiki/en:public_domain" title="w:en:public domain">public domain</a>') : closes
    const long = linked ? longer.replace('Public domain', '<a href="https://en.wikipedia.org/wiki/Public_domain" title="w:Public domain">Public domain</a>') : longer
    return `<table class="layouttemplate"><tbody><tr><td><div class="description en">A law: Article 5; This law shall not apply to:\n<dl><dd>(1) laws and regulations;</dd></dl></div></td></tr>
<tr><td colspan="3">\n<hr />\n<p>${words}${more}\n</p>\n<div style="display: none">\n<p><span class="licensetpl&#95;short">${name}</span>
<span class="licensetpl&#95;long">${long}</span>\n<span class="licensetpl&#95;link">//commons.wikimedia.org/wiki/File:Flag_of_Nowhere.svg</span>\n</p>\n</div>\n</td></tr></tbody></table>`
  }
  const page = (...boxes) => `<html><head><title>File:Flag of Nowhere.svg - Wikimedia Commons</title></head><body>
    <a href="//upload.wikimedia.org/wikipedia/commons/0/00/Flag_of_Nowhere.svg">Original file</a>${plain}<p>${INELIGIBLE}</p>${boxes.join('\n')}
    <h2>Structured data</h2><div id='P6216' data-mw-property='P6216' class='wbmi-entityview-statementsGroup'><div class='wbmi-statement-header'><div class='wbmi-entity-title'><h4 class='wbmi-entity-label'><bdi><a>copyright status</a></bdi></h4></div></div>`
    + '<div class=\'wbmi-content-items-group\'><div class=\'wbmi-item wbmi-item-read\'><div class=\'wbmi-item-container\'><div class=\'wbmi-entity-title\'><h4 class=\'wbmi-entity-label\'><bdi><a>public domain</a></bdi></h4></div></div></div></div></div></body></html>'

  // The two pages, as they say it: the first has one such box, the second both.
  assert.deepEqual(pageFaults(entry(withBoxes(PRC)), page(lawBox(PRC))), [], 'a page with the box PD-PRC-exempt')
  assert.deepEqual(pageFaults(entry(withBoxes(ROC, PRC)), page(lawBox(ROC), lawBox(PRC))), [], 'a page with both boxes')
  assert.deepEqual(pageFaults(entry(withBoxes(PRC)), page(lawBox(PRC, { linked: false, more: '' }))), [], 'the same box without a link in its words')

  const OUT = [
    ['a box of another name on the page', withBoxes(PRC), page(lawBox({ ...PRC, name: 'PD-Other' })), /licence boxes of the fetched page are named \["Public domain","PD-Other"\], and rights\.named says \["Public domain","PD-PRC-exempt"\]/],
    ['a box that the entry does not name', withBoxes(), page(lawBox(PRC)), /licence boxes of the fetched page are named \["Public domain","PD-PRC-exempt"\]/],
    ['a longer name of the page that is not the entry\'s', withBoxes(PRC), page(lawBox({ ...PRC, longer: 'Exempt from copyright in the People\'s Republic of China' })),
      /rights\.exempt: the box PD-PRC-exempt of the fetched page carries the longer name "Exempt from copyright in the People's Republic of China", and the entry says "Public domain in the People's Republic of China"/],
    ['a box that closes with another sentence, while the entry\'s words stand elsewhere on the page', withBoxes(PRC),
      page(lawBox({ ...PRC, closes: 'This work is from any of the items above.' })) + `<p>${PRC.closes}</p>`,
      /rights\.exempt: the box PD-PRC-exempt of the fetched page closes with "This work is from any of the items above\./],
    ['a sentence that only begins as the box\'s closing sentence does', { ...withBoxes(PRC), exempt: { [PRC.name]: { longer: PRC.longer, closes: 'This work is from any of the items above and is in the public domain' } }, states: [INELIGIBLE, 'This work is from any of the items above and is in the public domain'] },
      page(lawBox(PRC)), /rights\.exempt: the box PD-PRC-exempt of the fetched page closes with "This work is from any of the items above and is in the public domain in mainland China/],
    ['a box of the page that the entry says nothing of', { ...withBoxes(PRC), exempt: undefined }, page(lawBox(PRC)),
      /the fetched page has a box PD-PRC-exempt, and rights\.exempt does not say its longer name and the sentence it closes with/],
  ]
  for (const [what, rights, fetched, finding] of OUT) {
    const found = pageFaults(entry(rights), fetched)
    assert.ok(found.some(line => finding.test(line)), `${what}: not found. The check says: ${JSON.stringify(found)}`)
  }
})

test('a picture\'s size is read from its own header', () => {
  for (const name of readdirSync(join(root, FOLDER))) {
    const size = pictureSize(readFileSync(join(root, FOLDER, name)))
    assert.equal(size?.kind, name.split('.').pop(), `${FOLDER}/${name}`)
    assert.ok(size.width > 0 && size.height > 0, `${FOLDER}/${name}`)
  }
  // The three ways a WebP says its size, each in the smallest file that says it.
  const webp = (chunk, body) => Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP' + chunk + '\0\0\0\0', 'latin1'), Buffer.from(body), Buffer.alloc(12)])
  assert.deepEqual(pictureSize(webp('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, 120, 0, 80, 0])), { kind: 'webp', width: 120, height: 80 })
  assert.deepEqual(pictureSize(webp('VP8L', [0x2f, 119, 0xc0, 0x13, 0])), { kind: 'webp', width: 120, height: 80 })
  assert.deepEqual(pictureSize(webp('VP8X', [0, 0, 0, 0, 119, 0, 0, 79, 0, 0])), { kind: 'webp', width: 120, height: 80 })
  assert.equal(pictureSize(webp('ALPH', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), null)
  assert.equal(pictureSize(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), null)
  assert.equal(widthFor(990, 630), 126)
  assert.equal(widthFor(22, 16), 110)
})

test('a page is held to the words an entry quotes, to its licence boxes, to its notices and to its structured data', () => {
  const entry = {
    page: { title: 'File:Flag of Nowhere.svg' },
    file: { address: 'https://upload.wikimedia.org/wikipedia/commons/0/00/Flag_of_Nowhere.svg' },
    rights: {
      named: ['Public domain'],
      states: ['This image of simple geometry is ineligible for copyright and therefore in the public domain.'],
      also: ['The use of such symbols is restricted in many countries.'],
      structured: { 'copyright status': ['copyrighted, dedicated to the public domain by copyright holder', 'public domain'], 'copyright license': [] },
    },
  }
  const box = name => `<table class="licensetpl" style="display:none"><tr><td><span class="licensetpl&#95;short">${name}</span></td></tr></table>`
  // A notice as a page sets it: a table of its own kind, with a table inside it.
  const notice = (words, kind = ' restriction-insignia', head = '<b>Insignia</b>') =>
    `<table class="layouttemplate restrictiontemplate${kind}"><tr><td><table><tr><td>${head}</td></tr></table></td><td>${words}</td></tr></table>`
  // A panel of the structured data, in the two ways a page quotes its attributes.
  const panel = (id, heading, values, q = "'") => {
    const label = words => `<div class=${q}wbmi-entity-title${q}><h4 class=${q}wbmi-entity-label${q}><bdi><a target="_blank" href="https://www.wikidata.org/wiki/Special:EntityPage/Q1">${words}</a></bdi></h4></div>`
    return `<div id=${q}${id}${q} data-mw-property=${q}${id}${q} data-mw-statements=${q}[{&quot;mainsnak&quot;:{}}]${q} class=${q}wbmi-entityview-statementsGroup${q}>`
      + `<div class=${q}wbmi-statement-header${q}>${label(heading)}</div><div class=${q}wbmi-content-items-group${q}>`
      + values.map(value => `<div class=${q}wbmi-item wbmi-item-read${q}><div class=${q}wbmi-item-container${q}>${label(value)}</div></div>`).join('') + '</div></div>'
  }
  const DATA = panel('P180', 'depicts', ['flag']) + panel('P6216', 'copyright status', ['copyrighted, dedicated to the public domain by copyright holder', 'public domain']) + panel('P3575', 'data size', ['1 byte'])
  const page = ({ boxes = box('Public domain'), words = 'This image of <a href="/wiki/x">simple\ngeometry</a> is ineligible for copyright and therefore in the <b>public&nbsp;domain</b>.',
    notices = notice('This image shows a flag. The use of such symbols is <a href="/wiki/y">restricted</a> in many countries.'), data = DATA } = {}) =>
    `<html><head><title>File:Flag of Nowhere.svg - Wikimedia Commons</title><script>var a = "The use of nothing"</script></head><body>
    <a href="//upload.wikimedia.org/wikipedia/commons/0/00/Flag_of_Nowhere.svg">Original file</a>${boxes}
    <p>${words}</p>${notices}<h2>Structured data</h2>${data}</body></html>`
  assert.deepEqual(pageFaults(entry, page()), [], 'a page that says what the entry quotes')
  assert.deepEqual(pageGrounds(page({ boxes: box('Public domain') + box('PDM') + box('Public domain') })), ['Public domain', 'PDM'])
  assert.equal(squash(pageWords('<p title="a tip">one <i>two</i>&amp;three</p><style>p { color: red }</style>')), 'onetwo&threeatip')

  // The structured data, read in both ways a page writes it, each line with its values in the page's order.
  for (const q of ["'", '"'])
    assert.deepEqual(pageStructured(panel('P6216', 'copyright status', ['copyrighted, dedicated to the public domain by copyright holder', 'copyrighted'], q)
      + panel('P275', 'copyright license', ['released into the public domain by the copyright holder'], q) + panel('P8058', 'symbol of', [], q)), {
      'copyright status': ['copyrighted, dedicated to the public domain by copyright holder', 'copyrighted'],
      'copyright license': ['released into the public domain by the copyright holder'],
      'symbol of': [],
    }, `attributes in ${q}`)
  assert.deepEqual(pageStructured('<p>A page without that part.</p>'), {})
  assert.deepEqual(pageFaults(entry, page({ data: DATA.replaceAll("'", '"') })), [], 'the same page with its attributes quoted the other way')
  // A page that writes that part another way is named, and is not read as a page without the lines.
  assert.deepEqual(structuredUnread(page()), [])
  assert.deepEqual(structuredUnread('<p>A page without that part.</p>'), [])
  assert.deepEqual(structuredUnread(page({ data: DATA.replace("id='P6216' data-mw-property='P6216'", "data-mw-property='P6216' id='P6216'") })),
    ['the fetched page marks 3 lines of structured data and 2 were read: the reader of that part (pageStructured) does not know how this page writes it'])
  assert.deepEqual(structuredUnread(page({ data: DATA.replaceAll('data-mw-property', 'data-property') })),
    ['the fetched page has a part "Structured data" and no line of it was read: the reader of that part (pageStructured) does not know how this page writes it'])

  // The notices: a box's own words, with the box inside it, and not the tip on drawing a border.
  const tip = notice('It is easy to put a border around this flag image: <code>[[File:Flag of Nowhere.svg|border|96x176px]]</code>', '', '<img alt="">')
  assert.deepEqual(pageNotices(page({ notices: notice('One.') + '<p>Between.</p>' + tip + notice('Two.', '') })), ['Insignia One.', 'Insignia Two.'])
  assert.deepEqual(pageFaults(entry, page({ notices: notice('This image shows a flag. The use of such symbols is restricted in many countries.') + tip })), [], 'a tip on drawing a border is no notice')

  const withStatus = (...values) => ({ ...entry, rights: { ...entry.rights, structured: { ...entry.rights.structured, 'copyright status': values } } })
  const refused = [
    ['a licence box of another name', entry, page({ boxes: box('CC BY-SA 4.0') }), /licence boxes of the fetched page are named \["CC BY-SA 4\.0"\]/],
    ['a second box, under a licence', entry, page({ boxes: box('Public domain') + box('CC BY 4.0') }), /licence boxes of the fetched page are named \["Public domain","CC BY 4\.0"\]/],
    ['no licence box', entry, page({ boxes: '' }), /no licence box/],
    ['other words about the rights', entry, page({ words: 'This image is under copyright.' }), /rights\.states: these words are not on the fetched page/],
    ['the opposite words about the rights', { ...entry, rights: { ...entry.rights, states: ['This image is not in the public domain.'] } }, page(), /rights\.states: these words are not on the fetched page/],
    ['another page', entry, page().replace('Flag of Nowhere.svg -', 'Flag of Elsewhere.svg -'), /is titled "File:Flag of Elsewhere\.svg/],
    ['a page that does not name the file', entry, page().replace('/0/00/', '/1/11/'), /does not name https:\/\/upload\.wikimedia\.org/],
    ['a notice that the entry does not quote', entry, page({ notices: notice('This image shows a flag. The use of such symbols is restricted in many countries.') + notice('Its use in a trademark is forbidden by law.', '') }),
      /rights\.also quotes nothing of this notice of the fetched page: "Insignia Its use in a trademark is forbidden by law\."/],
    ['no notice quoted at all', { ...entry, rights: { ...entry.rights, also: [] } }, page(), /rights\.also quotes nothing of this notice of the fetched page: "Insignia This image shows a flag\./],
    ['a second copyright status that the entry leaves out', withStatus('copyrighted, dedicated to the public domain by copyright holder'), page(),
      /rights\.structured: the fetched page's structured data says \["copyrighted, dedicated to the public domain by copyright holder","public domain"\] under "copyright status"/],
    ['a copyright status the page does not have', withStatus('public domain'), page({ data: panel('P180', 'depicts', ['flag']) }), /rights\.structured: the fetched page's structured data says \[\] under "copyright status"/],
    ['a line of the page the entry says is empty', entry, page({ data: DATA + panel('P275', 'copyright license', ['Creative Commons Attribution-ShareAlike 4.0 International']) }),
      /structured data says \["Creative Commons Attribution-ShareAlike 4\.0 International"\] under "copyright license", and the entry says \[\]/],
    ['an entry without the lines', { ...entry, rights: { ...entry.rights, structured: undefined } }, page(), /under "copyright status", and the entry says undefined/],
    ['structured data written another way, under an entry that says the page has no such line', withStatus(), page({ data: DATA.replaceAll(" data-mw-property='", " data-property='") }),
      /has a part "Structured data" and no line of it was read/],
    ['one line of the structured data written another way', entry, page({ data: DATA.replace("id='P3575' data-mw-property='P3575'", "data-mw-property='P3575' id='P3575'") }),
      /marks 3 lines of structured data and 2 were read/],
  ]
  for (const [what, held, changed, finding] of refused)
    assert.ok(pageFaults(held, changed).some(line => finding.test(line)), `${what}: not found. The check says: ${JSON.stringify(pageFaults(held, changed))}`)
})

test('an SVG that could run or fetch anything is not drawn, and its size is its own', () => {
  const plain = '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="900" height="600"><defs><path id="a" d="M0 0h9v6H0z"/></defs><use xlink:href="#a" fill="url(#b)"/></svg>'
  assert.deepEqual(svgReaches(plain), [])
  assert.deepEqual(svgSize(plain), { width: 900, height: 600 })
  assert.deepEqual(svgSize('<svg xmlns="http://www.w3.org/2000/svg" version="1.1" viewBox="0 0 22 16"></svg>'), { width: 22, height: 16 })
  assert.equal(svgSize('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), null)
  const planted = [
    ['a script', '<script>fetch("https://example.org")</script>'],
    ['a handler', '<rect onload="alert(1)"/>'],
    ['a picture', '<image xlink:href="#a"/>'],
    ['a foreign object', '<foreignObject><p>x</p></foreignObject>'],
    ['an entity', '<!DOCTYPE svg [<!ENTITY a SYSTEM "file:///etc/hostname">]>'],
    ['an import', '<style>@import "a.css";</style>'],
    ['a link that is not into the file itself', '<use xlink:href="other.svg#a"/>'],
    ['an address in a style', '<rect fill="url(https://example.org/a.svg#b)"/>'],
    ['an instruction', '<?xml-stylesheet href="a.css"?>'],
  ]
  for (const [what, part] of planted)
    assert.ok(svgReaches(plain.replace('<defs>', part + '<defs>')).includes(what), `${what}: not found in ${part}`)
})

test('the script checks the repository from the command line, and asks no server for anything', t => {
  const says = new RegExp(`^${CAME_IN.length} flags, each with its entry and its two pictures 80 px high$`, 'm')
  const run = spawnSync(process.execPath, [SCRIPT, '--check'], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, says)
  // Started by a path that has a link in it, it checks as well: a check that did nothing would end without a word and without a fault.
  const linked = mkdtempSync(join(tmpdir(), 'flags-linked-'))
  t.after(() => rmSync(linked, { recursive: true, force: true }))
  symlinkSync(root, join(linked, 'tree'), 'dir')
  const byLink = spawnSync(process.execPath, [join(linked, 'tree', 'scripts', 'flags', 'flags.mjs'), '--check'], { encoding: 'utf8' })
  assert.equal(byLink.status, 0, byLink.stderr)
  assert.match(byLink.stdout, says, 'started by a path with a link in it, the script says what it checked')
  const source = readFileSync(SCRIPT, 'utf8')
  assert.doesNotMatch(source, /\bfetch\(|node:https?|node:net|node:dgram|XMLHttpRequest|WebSocket|\bcurl\b|\bwget\b/, 'the script makes a request')
  const starts = [...source.matchAll(/execFileSync\('([^']+)'/g)].map(match => match[1])
  assert.deepEqual([...new Set(starts)], ['convert'], 'the one program the script starts is ImageMagick, which draws')
})

test('the folder\'s README lists the flags of the record, each with its country, its page and its size', () => {
  const readme = readFileSync(join(root, 'scripts', 'flags', 'README.md'), 'utf8')
  const rows = [...readme.matchAll(/^\| `([^`]+)` \| ([^|]+) \| \[([^\]]+)\]\(([^)]+)\) \| ([^|]+) \| (\d+) × (\d+) \|$/gm)]
    .map(([, code, country, title, address, named, width, height]) => ({ code, country, title, address, named, size: [Number(width), Number(height)] }))
  assert.deepEqual(rows, record.flags.map(flag => ({
    code: flag.code, country: flag.country, title: flag.page.title, address: flag.page.address,
    named: flag.rights.named.join(', '), size: [flag.pictures.width, flag.pictures.height],
  })), 'the table of scripts/flags/README.md, row for row')
  assert.ok(readme.includes(`\`${record.before.join(' ')}\``), 'the README names the files from before the record as the record does')
  const [, version, rsvg, webp, jpeg] = /^(ImageMagick \S+) .*, librsvg (\S+), libwebp (\S+), libjpeg-turbo (\S+)$/.exec(record.tool)
  for (const part of [version, `librsvg ${rsvg}`, `libwebp ${webp}`, `libjpeg-turbo ${jpeg}`])
    assert.ok(readme.replace(/\s+/g, ' ').includes(part), `the README names the tool as the record does: ${part}`)
  // The front README says, where it says what is under which licence, where these pictures are from.
  const licence = readFileSync(join(root, 'README.md'), 'utf8').split(/^## License$/m)[1] ?? ''
  assert.ok(licence.includes(`(${RECORD})`) && licence.includes(`(${FOLDER})`) && /Wikimedia Commons[^.]*public domain/.test(licence),
    'README.md, "License": the flag pictures are from public-domain files of Wikimedia Commons, and the record is named')
})

test('a record that is not in order is named, and the fetched files are then left alone', t => {
  // The script's own check, from the command line, on a copy: it finds its tree from its own place.
  const at = copy(t)
  const script = join(at, 'scripts', 'flags', 'flags.mjs')
  copyFileSync(SCRIPT, script)
  const path = join(at, RECORD)
  const copied = JSON.parse(readFileSync(path, 'utf8'))
  const entry = copied.flags.find(flag => flag.code === 'lv')
  delete entry.rights
  // A folder that holds a page for that entry, so that a check of the fetched files would read it.
  const fetched = mkdtempSync(join(tmpdir(), 'flags-fetched-'))
  t.after(() => rmSync(fetched, { recursive: true, force: true }))
  const page = Buffer.from('<html><head><title>File:Flag of Latvia.svg - Wikimedia Commons</title></head><body></body></html>')
  writeFileSync(join(fetched, 'page.html'), page)
  Object.assign(entry.page, { bytes: page.length, sha256: sha256(page) })
  writeFileSync(path, JSON.stringify(copied, null, 2) + '\n')
  const named = (args, line) => {
    const run = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' })
    assert.equal(run.status, 1, `${args.join(' ')}: ${run.stderr}`)
    assert.match(run.stderr, line, args.join(' '))
    assert.doesNotMatch(run.stderr, /\bat .*flags\.mjs:\d+|^\s+at /m, `${args.join(' ')}: the script ends with what it found, not with a stack trace`)
  }
  for (const args of [['--check'], ['--check', fetched]]) named(args, /^lv: rights\.states does not quote what the page states about the rights$/m)

  // A record that is no record at all, and a folder that is not there or is a file.
  writeFileSync(path, 'null\n')
  for (const args of [['--check'], ['--check', fetched]]) named(args, /flags\.json is not a record: it holds null$/m)
  copyFileSync(join(root, RECORD), path)
  const nowhere = join(fetched, 'not-there')
  named(['--check', nowhere], /not-there is not a folder: it is to hold the fetched pages and files$/m)
  named(['--check', join(fetched, 'page.html')], /page\.html is not a folder: it is to hold the fetched pages and files$/m)
  // `make` writes nothing before it has read the folder; without ImageMagick it stops sooner, with its own sentence.
  named(['make', nowhere], /not-there does not hold requests\.tsv|is what makes the pictures, and it is not on this machine/)
  // A making that stops before its end, here at a page that is not in the folder, leaves no scratch folder behind.
  const temporary = mkdtempSync(join(tmpdir(), 'flags-temporary-'))
  t.after(() => rmSync(temporary, { recursive: true, force: true }))
  writeFileSync(join(fetched, 'requests.tsv'), 'time_utc\taddress\tstatus\tbytes\n')
  const stopped = spawnSync(process.execPath, [script, 'make', fetched], { encoding: 'utf8', env: { ...process.env, TMPDIR: temporary } })
  assert.equal(stopped.status, 1, stopped.stderr)
  assert.match(stopped.stderr, /^bg: .*Flag_of_Bulgaria\.html is not there$|is what makes the pictures, and it is not on this machine/m)
  assert.deepEqual(readdirSync(temporary), [], 'a making that stops leaves nothing in the folder of temporary files')
  assert.deepEqual(faults(at), [], 'the copy is as it was: nothing was written')
})

// One run of the script on the folder of fetched pages and files, for the two tests that need it,
// with a folder of temporary files of its own, so that what the run leaves there can be looked at.
const FETCHED = process.env.FLAGS_FETCHED
const NOT_SET = 'FLAGS_FETCHED is not set: the fetched pages and files are not in the repository'
let checked
let temporary
const onFetched = () => {
  temporary ??= mkdtempSync(join(tmpdir(), 'flags-temporary-'))
  return (checked ??= spawnSync(process.execPath, [SCRIPT, '--check', FETCHED], { encoding: 'utf8', env: { ...process.env, TMPDIR: temporary } }))
}
after(() => temporary && rmSync(temporary, { recursive: true, force: true }))
// The pictures are made again byte for byte only by the ImageMagick and the libraries the record names.
const sameTool = FETCHED ? tool() === record.tool : false

test('with the fetched pages and files at hand, every entry is what its page and its file say', { skip: FETCHED ? false : NOT_SET }, () => {
  const run = onFetched()
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, /and each entry with its fetched page and file$/m)
  for (const [code, lines] of Object.entries(SAYS_OTHERWISE))
    for (const line of lines) assert.ok(run.stdout.includes(`${code}: the structured data of its page also says, as the entry quotes it, "${line}"`), `the check says it of ${code} at every run`)
})

test('with the fetched files and the ImageMagick the record names, every picture is made again, byte for byte', {
  skip: !FETCHED ? NOT_SET : sameTool ? false : `no picture is compared: the record names ${record.tool}, and this machine has ${tool() ?? 'no ImageMagick'}`,
}, () => {
  const run = onFetched()
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, /^the pictures are made again with ImageMagick /m)
  assert.doesNotMatch(run.stdout, /the pictures are not made again/)
  // ImageMagick leaves a link for every SVG it reads in the folder it keeps its temporary files in.
  // The script hands it its own scratch folder, so the links go when that folder is cleared.
  assert.deepEqual(readdirSync(temporary), [], 'the making leaves nothing in the folder of temporary files: no scratch folder and no link of ImageMagick')
})
