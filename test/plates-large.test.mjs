// The larger pictures of the historical plates, which a card's page draws on a screen with more
// device pixels than CSS pixels.
//
// A plate's picture is cut to the card: 446 by 684 pixels, with at most 355 by 340 of them for the
// bird. The page of a card draws the bird larger than that, and on a phone, which has two or three
// device pixels to a CSS pixel, the bird was soft. So a plate can have a second file,
//   src/assets/cards/birds-plates/large/<id>.webp
// which holds the bird's box alone with more pixels: cut by scripts/plates/cut-plate.py from the
// same scan with the same settings and never enlarged, or, where the scan has too few pixels,
// enlarged by scripts/plates/upscale-plate.py at most twice and held to its cut. The larger picture
// of a plate that was edited after the cut is made by scripts/plates/style/plate_style.py: the same
// edit, from the same scan, operations and masks, at the page's size. The cutter's cut-out alone is
// that plate before its edit, and is refused under such a plate's name.
//
// These have to agree, and nothing but this test makes them:
//   the files of that folder
//   scripts/plates/records.json       "large" in a plate's record: the file's size, bytes and SHA-256,
//                                     the bird's size in the scan, and for an enlarged file the upscaler
//   src/assets/data/plates.json       "large" in a plate's credit, which is how the page knows of the file
//   src/assets/data/plate-boxes.json  the bird's box in the card's picture, which is where the page lays it
//   scripts/plates/cut-plate.py       the rule: the box a larger picture is fitted into, and the bounds
//   scripts/plates/import-plates.py   which refuses a file without a record, a record without its
//                                     file and a picture with more pixels than the rule allows
//   scripts/plates/style/plate_style.py   which makes the larger picture of an edited plate, and in
//                                     its check makes it again
//
// That a file is the cut of its scan needs the scan: with PLATES_FETCHED set to the folder that
// holds the fetched files, test/plates.test.mjs runs `cut-plate.py --check`, which cuts every
// larger picture of a plate that was not edited again and compares the bytes, and this test runs the
// same check on changed copies. That the larger picture of an edited plate is its edit's needs the
// scan and the masks: test/plate-style.test.mjs runs `plate_style.py check`, which makes each again.
// Without the scans a file is held to the bytes its record pins.
//
// A Node test because it lists a directory, hashes files and runs those scripts. Run it with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = path => readFileSync(join(root, path), 'utf8')
const json = path => JSON.parse(read(path))
const sha256 = data => createHash('sha256').update(data).digest('hex')

const packDir = join(root, 'src/assets/cards/birds-plates')
const largeDir = join(packDir, 'large')
const everything = json('scripts/plates/records.json').plates
const held = Object.fromEntries(Object.entries(json('scripts/plates/decisions.json').held).filter(([id]) => id !== 'about'))
const plates = Object.fromEntries(Object.entries(everything).filter(([id]) => !(id in held)))
const credits = json('src/assets/data/plates.json').plates
const boxes = json('src/assets/data/plate-boxes.json').boxes

const onDisk = existsSync(largeDir) ? readdirSync(largeDir) : []
const ids = onDisk.filter(name => name.endsWith('.webp')).map(name => name.slice(0, -'.webp'.length))
const numeric = (a, b) => Number(a) - Number(b)
const difference = (a, b) => a.filter(id => !b.includes(id)).sort(numeric)
const pinned = Object.keys(plates).filter(id => plates[id].large)
const enlarged = pinned.filter(id => plates[id].large.upscaled)
const fromTheScan = pinned.filter(id => !plates[id].large.upscaled)
// Whose picture it is to make: the cutter's, or, for a plate that was edited after the cut, the edit's tool's.
const cutByTheCutter = plate => plate.large && !plate.large.upscaled && !plate.edit

// ---- The rule, as the cutter has it ----------------------------------------------------------------
const cutter = read('scripts/plates/cut-plate.py')
const numberOf = (source, name) => {
    const found = source.match(new RegExp(`^${name} = ([\\d.]+)\\b`, 'm'))
    assert.ok(found, `no ${name}`)
    return Number(found[1])
}
const pairOf = (source, name) => {
    const found = source.match(new RegExp(`^${name} = \\((\\d+), (\\d+)\\)`, 'm'))
    assert.ok(found, `no ${name}`)
    return [Number(found[1]), Number(found[2])]
}
const boundsOf = source => {
    const found = source.match(/^SMALL_AGAIN = (\{[^}]*\})/m)
    assert.ok(found, 'no SMALL_AGAIN')
    return JSON.parse(found[1].replace(/'/g, '"'))
}
const PAGE_BOX = pairOf(cutter, 'PAGE_BOX')
const WORTH = numberOf(cutter, 'WORTH')
const UPSCALE_BELOW = numberOf(cutter, 'UPSCALE_BELOW')
const SMALL_AGAIN = boundsOf(cutter)

// Python's round(): a half goes to the even number. The sizes are made by the cutter, in Python.
const round = x => {
    const floor = Math.floor(x)
    return x - floor > 0.5 ? floor + 1 : x - floor < 0.5 ? floor : floor + floor % 2
}
/** The size of the larger picture for a bird of that size in the scan: fitted into PAGE_BOX, and at most `most` times the scan. */
const pageSize = ([width, height], most = 1) => {
    const scale = Math.min(PAGE_BOX[0] / width, PAGE_BOX[1] / height, most)
    return [Math.max(1, round(width * scale)), Math.max(1, round(height * scale))]
}
/** How much of what PAGE_BOX would take the scan has of the bird. */
const share = ([width, height]) => Math.max(width / PAGE_BOX[0], height / PAGE_BOX[1])

test('the rule can be read: the box, what is worth a second file, where an upscaler may help, and its bounds', () => {
    assert.deepEqual(PAGE_BOX, [644, 1020])
    assert.ok(WORTH > 1 && WORTH < 2, 'WORTH')
    assert.ok(UPSCALE_BELOW > 0.5 && UPSCALE_BELOW < 1, 'UPSCALE_BELOW')
    assert.deepEqual(Object.keys(SMALL_AGAIN).sort(), ['mean', 'worst'])
    assert.ok(SMALL_AGAIN.mean > 0 && SMALL_AGAIN.mean < SMALL_AGAIN.worst && SMALL_AGAIN.worst < 32, 'SMALL_AGAIN')
})

// The box is twice what a phone draws. On a screen 390 CSS pixels wide the plate's frame is 358 wide
// (e2e/plate-large.spec.ts measures it), and the page lays the bird's box into the frame less a margin
// on each side, in a frame that is at most GREATEST eightieths of its width tall (plate-frame.ts).
test('the box the larger pictures are fitted into is twice what a phone 390 pixels wide draws of a bird', () => {
    const frame = read('src/app/page-plate/plate-frame.ts')
    const constant = name => Number(frame.match(new RegExp(`^export const ${name} = ([\\d.]+)$`, 'm'))[1])
    const [margin, steps, greatest] = [constant('MARGIN'), constant('STEPS'), constant('GREATEST')]
    const PHONE_FRAME = 358
    assert.deepEqual(PAGE_BOX, [Math.floor(2 * PHONE_FRAME * (1 - 2 * margin)), Math.floor(2 * PHONE_FRAME * (greatest / steps - 2 * margin))])
})

// ---- Files and records, in both directions ---------------------------------------------------------
test('the folder of the larger pictures holds nothing but <id>.webp', () => {
    assert.deepEqual(onDisk.filter(name => !/^[1-9]\d*\.webp$/.test(name)), [])
})

test('every larger picture has a record that pins it, and every record that pins one has its picture', () => {
    assert.deepEqual(
        { pictureWithoutRecord: difference(ids, pinned), recordWithoutPicture: difference(pinned, ids) },
        { pictureWithoutRecord: [], recordWithoutPicture: [] },
    )
    assert.ok(ids.length > 0, 'there is no larger picture')
    // A plate that is held back has no picture in the pack, and no larger one either.
    for (const id of Object.keys(held))
        assert.ok(!existsSync(join(largeDir, `${id}.webp`)), `${id} ${everything[id].bird}: held back, and its larger picture is in the pack`)
    // A larger picture is the larger picture of a plate: the card's picture is there too.
    for (const id of ids) assert.ok(existsSync(join(packDir, `${id}.webp`)), `${id}: a larger picture and no picture`)
})

test('every larger picture is the file its record pins: its bytes, its SHA-256 and its size', () => {
    for (const id of ids) {
        const data = readFileSync(join(largeDir, `${id}.webp`))
        const { size, bytes, sha256: digest } = plates[id].large
        assert.deepEqual({ bytes: data.length, sha256: sha256(data) }, { bytes, sha256: digest }, `${id}: not the larger picture of the record`)
        // A WebP with alpha has the extended header, whose canvas size is two 24-bit numbers less one. A larger
        // picture is the bird's box alone, so a plate with a ground behind its bird fills it: every pixel is drawn,
        // and the file is plain lossy data, whose frame header has the size as two 14-bit numbers.
        const kind = data.toString('latin1', 0, 4) + data.toString('latin1', 8, 16)
        if (kind === 'RIFFWEBPVP8 ') {
            assert.equal(data.toString('hex', 23, 26), '9d012a', `${id}: not a lossy frame`)
            assert.deepEqual([data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff], size, `${id}: frame`)
        } else {
            assert.equal(kind, 'RIFFWEBPVP8X', `${id}: not a WebP the cutter writes`)
            assert.deepEqual([1 + data.readUIntLE(24, 3), 1 + data.readUIntLE(27, 3)], size, `${id}: canvas`)
        }
    }
})

// ---- What a larger picture may be ------------------------------------------------------------------
const isPair = value => Array.isArray(value) && value.length === 2 && value.every(n => Number.isInteger(n) && n > 0)

test('a larger picture that comes from the scan never has more pixels than the scan has of the bird', () => {
    assert.ok(fromTheScan.length > 0)
    for (const id of fromTheScan) {
        const { size, scan, ...rest } = plates[id].large
        assert.ok(isPair(size) && isPair(scan), `${id}: size and scan`)
        assert.deepEqual(Object.keys(rest).sort(), ['bytes', 'sha256'], `${id}: what the record pins`)
        // A scale of 1 at most, each way: a pixel of the file is a pixel of the scan, or several made into one.
        assert.ok(size[0] <= scan[0] && size[1] <= scan[1], `${id} ${plates[id].bird}: ${size} is more than the scan's ${scan}`)
        assert.deepEqual(size, pageSize(scan), `${id} ${plates[id].bird}: not the scan's ${scan} fitted into ${PAGE_BOX}`)
    }
})

test('a larger picture is worth its file: at least a quarter wider than the bird is in the card\'s picture', () => {
    for (const id of pinned) {
        const [, , width] = boxes[id]
        assert.ok(plates[id].large.size[0] >= WORTH * width, `${id} ${plates[id].bird}: ${plates[id].large.size[0]} wide, and the card's picture has ${width}`)
    }
})

// The upscaler: one network, named with its release and its weight file, and nothing else.
const upscaler = read('scripts/plates/upscale-plate.py')
const named = name => {
    const found = upscaler.match(new RegExp(`^    "${name}": "([^"]+)",$`, 'm'))
    assert.ok(found, `upscale-plate.py names no ${name}`)
    return found[1]
}
const UPSCALER = { by: named('by'), tag: named('tag'), weights: named('weights'), sha256: named('sha256') }
const FACTOR = numberOf(upscaler, 'FACTOR')

test('a larger picture that an upscaler enlarged says by what, is at most twice its cut, and is its cut when made small again', () => {
    assert.equal(FACTOR, 2)
    for (const id of enlarged) {
        const { size, scan, upscaled } = plates[id].large
        const { small, ...by } = upscaled
        assert.deepEqual(by, { ...UPSCALER, factor: FACTOR }, `${id}: the upscaler`)
        // Only where the scan has too little, and never past what the page draws or twice the scan.
        // (the scan has less than UPSCALE_BELOW of the page's box, or too little for a larger picture of its own pixels to be worth a file)
        const tooLittle = share(scan) < UPSCALE_BELOW || pageSize(scan)[0] < WORTH * boxes[id][2]
        assert.ok(tooLittle, `${id} ${plates[id].bird}: the scan has ${share(scan).toFixed(2)} of the page's pixels, enough for a cut`)
        assert.ok(size[0] <= FACTOR * scan[0] && size[1] <= FACTOR * scan[1], `${id}: more than ${FACTOR} times the scan`)
        assert.deepEqual(size, pageSize(scan, FACTOR), `${id} ${plates[id].bird}: not the scan's ${scan} enlarged and fitted into ${PAGE_BOX}`)
        assert.deepEqual(Object.keys(small).sort(), ['mean', 'worst'], `${id}: what it is from its cut`)
        for (const name of ['mean', 'worst'])
            assert.ok(small[name] >= 0 && small[name] <= SMALL_AGAIN[name], `${id} ${plates[id].bird}: ${name} ${small[name]} is past ${SMALL_AGAIN[name]}`)
    }
})

// The third check of an enlarged picture is a look at it beside its cut-out, and a finding of any
// size keeps the picture out. What the look finds, the numbers cannot: the grain of the print, a
// checker of pixels without a direction, drawn as hatching, as bars or as a net. The first look, at
// twice the size, kept 33 plates out and passed 16, which were in the pack for a time; a closer
// look, at eight times, found the same change in every one of the 16. An enlarged picture of one
// of these 49 plates comes back only by a change of this list, which is to say with a new look.
const KEPT_OUT_BY_A_LOOK = {
    first: [40, 54, 63, 67, 72, 97, 115, 130, 134, 146, 157, 161, 175, 200, 201, 221, 225, 234, 246, 310, 328, 358, 369, 454, 473, 480, 506,
        521, 550, 574, 580, 591, 593],
    closer: [7, 28, 44, 69, 73, 105, 123, 153, 183, 189, 254, 257, 279, 476, 496, 518],
}
test('no plate has an enlarged picture that a look kept out, and the README names the same plates', () => {
    const { first, closer } = KEPT_OUT_BY_A_LOOK
    const keptOut = [...first, ...closer]
    assert.equal(new Set(keptOut).size, keptOut.length, 'a plate is in the list twice')
    for (const id of keptOut)
        assert.ok(everything[id], `${id} is no plate`)
    assert.deepEqual(enlarged.filter(id => keptOut.includes(Number(id))), [], 'enlarged pictures of plates a look kept out')
    const listed = cards => `${cards.slice(0, -1).join(', ')} and ${cards.at(-1)}`
    const notes = read('scripts/plates/README.md').replace(/\s+/g, ' ')
    assert.ok(notes.includes(`the first look kept ${first.length} out (cards ${listed(first)})`), 'the README\'s list of the first look')
    assert.ok(notes.includes(`the closer look the ${closer.length} that the first had passed (cards ${listed(closer)}:`), 'the README\'s list of the closer look')
    assert.ok(notes.includes(`**It is the check that kept every picture out that the numbers had passed**, all ${keptOut.length}.`), 'the README\'s count')
})

// The page lays the larger picture where the bird's box of the card's picture lies and has it fill
// that place, so the two have to be one shape: the same cut at two sizes.
test('a larger picture has the shape of the bird\'s box in the card\'s picture', () => {
    for (const id of pinned) {
        const [, , width, height] = boxes[id]
        const [large, tall] = plates[id].large.size
        assert.ok(Math.abs(large / tall / (width / height) - 1) < 0.01, `${id} ${plates[id].bird}: ${large} by ${tall} against a box of ${width} by ${height}`)
    }
})

test('the credits say which plates have a larger picture, and which of those an upscaler enlarged', () => {
    for (const [id, credit] of Object.entries(credits)) {
        const large = plates[id].large
        assert.equal(credit.large, large ? (large.upscaled ? 'upscaled' : 'scan') : undefined, `${id} ${plates[id].bird}`)
    }
    assert.equal(Object.values(credits).filter(credit => credit.large).length, ids.length)
})

// ---- The upscaler's script -------------------------------------------------------------------------
// It is the one place where a picture of the pack gets pixels that are not the scan's, so what it can
// reach is held here: the cutter for the cut, the outline and the bounds; PyTorch; and the two files
// of the network, each by its SHA-256. A weight file can hold a program, so the weights are read as
// numbers only.
test('the upscaler reads its weights as numbers only, knows its two files by their SHA-256 and reaches nothing else', () => {
    const modules = [...new Set([...upscaler.matchAll(/^\s*(?:import|from)\s+([\w.]+)/gm)].map(match => match[1]))].sort()
    assert.deepEqual(modules, ['PIL', 'argparse', 'hashlib', 'importlib.util', 'io', 'json', 'numpy', 'pathlib', 'sys', 'time', 'torch', 'types'])
    assert.doesNotMatch(upscaler, /urlopen|requests|curl|wget|subprocess|socket|http\.client|pickle|hub\.load|download/i)
    const loads = [...upscaler.matchAll(/torch\.load\(([^\n]*)\)/g)].map(match => match[1])
    assert.equal(loads.length, 1)
    assert.match(loads[0], /weights_only=True/)
    // The two files, and the cutter beside this script, are everything it loads as code or weights.
    assert.deepEqual([...upscaler.matchAll(/spec_from_file_location\("(\w+)"/g)].map(match => match[1]).sort(), ['cut_plate', 'network_swin2sr'])
    assert.match(named('sha256'), /^[0-9a-f]{64}$/)
    assert.match(named('networkSha256'), /^[0-9a-f]{64}$/)
    // The outline and the bounds are the cutter's, not a copy.
    for (const name of ['cut.outline(', 'cut.small_again(', 'cut.SMALL_AGAIN', 'cut.page_size(', 'cut.small(', 'cut.quality('])
        assert.ok(upscaler.includes(name), name)
    // Neither the weights nor the network's code are in the repository.
    assert.deepEqual(readdirSync(join(root, 'scripts/plates')).filter(name => /\.(pth|pt|ckpt|safetensors|onnx|bin)$/.test(name) || name === named('network')), [])
})

test('the README names the upscaler as the script has it: the project, the release, the weight file and its SHA-256', () => {
    const readme = read('scripts/plates/README.md')
    for (const word of [named('project'), UPSCALER.tag, UPSCALER.weights, UPSCALER.sha256, named('network'), named('networkSha256'), 'Apache License 2.0'])
        assert.ok(readme.includes(word), `scripts/plates/README.md does not have ${word}`)
})

// ---- The import, which refuses what breaks the rule ------------------------------------------------
const script = 'scripts/plates/import-plates.py'
const python = process.env.PYTHON || 'python3'
const hasPython = spawnSync(python, ['--version']).status === 0
const needsPython = { skip: !hasPython && !process.env.CI && `needs ${python}` }
const run = args => new Promise(resolve => execFile(python, [script, ...args], { cwd: root, timeout: 120000 },
    (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr })))

test('the import has the cutter\'s numbers', () => {
    const source = read(script)
    assert.deepEqual(pairOf(source, 'PAGE_BOX'), PAGE_BOX)
    assert.deepEqual(boundsOf(source), SMALL_AGAIN)
    assert.match(source, new RegExp(`^FACTORS = \\(${FACTOR},\\)`, 'm'))
})

const some = (wanted, what) => {
    const id = Object.keys(plates).find(key => wanted(plates[key]))
    assert.ok(id, `no plate in the pack ${what}`)
    return id
}

/**
 * Runs the import on a folder of its own, which it writes into (`mode` `--list`: writes nothing):
 * these records, with their pictures and larger pictures copied from the pack into a folder that
 * `prepare` may change first.
 */
async function importOf(records, { heldBack = {}, mode = [], prepare = () => {} } = {}) {
    const folder = mkdtempSync(join(tmpdir(), 'plates-large-'))
    try {
        const pictures = join(folder, 'pictures')
        mkdirSync(join(pictures, 'large'), { recursive: true })
        for (const id of Object.keys(records)) {
            if (existsSync(join(packDir, `${id}.webp`))) copyFileSync(join(packDir, `${id}.webp`), join(pictures, `${id}.webp`))
            if (existsSync(join(largeDir, `${id}.webp`))) copyFileSync(join(largeDir, `${id}.webp`), join(pictures, 'large', `${id}.webp`))
        }
        prepare(pictures)
        writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: records }))
        writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: heldBack }))
        const result = await run([...mode, '--records', join(folder, 'records.json'),
            '--decisions', join(folder, 'decisions.json'), '--pictures', pictures, '--out', join(folder, 'out')])
        const out = join(folder, 'out/cards/birds-plates')
        return {
            ...result,
            written: existsSync(out) ? readdirSync(out).sort() : [],
            writtenLarge: existsSync(join(out, 'large')) ? readdirSync(join(out, 'large')).sort() : [],
            credits: existsSync(join(folder, 'out/data/plates.json')) ? JSON.parse(readFileSync(join(folder, 'out/data/plates.json'), 'utf8')).plates : {},
        }
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
}
const changed = (id, change) => {
    const copy = structuredClone(plates[id])
    change(copy)
    return { [id]: copy }
}

test('the import passes a plate with its larger picture and writes both, and the credit says so', needsPython, async () => {
    const plain = some(cutByTheCutter, 'with a larger picture the cutter cut')
    const without = some(plate => !plate.large, 'without a larger picture')
    const result = await importOf({ [plain]: plates[plain], [without]: plates[without] }, { mode: [] })
    assert.equal(result.code, 0, result.stderr)
    // (With the pictures the import writes the list of the files that are offered under a ShareAlike licence.)
    assert.deepEqual(result.written, [`${plain}.webp`, `${without}.webp`, 'large', 'share-alike.txt'].sort())
    assert.deepEqual(result.writtenLarge, [`${plain}.webp`])
    assert.equal(result.credits[plain].large, 'scan')
    assert.equal(result.credits[without].large, undefined)
    assert.match(result.stderr, /^1 larger pictures for a card's page, \d+ bytes, 0 of them enlarged by an upscaler$/m)
})

test('the import refuses a larger picture without a record, a record without its picture, and a picture that is not the one pinned', needsPython, async () => {
    const plain = some(cutByTheCutter, 'with a larger picture the cutter cut')
    const other = some((plate, id) => plate.large && plate !== plates[plain], 'with a second larger picture')

    // A file in the folder, and nothing in the record.
    const noRecord = await importOf(changed(plain, plate => delete plate.large))
    assert.notEqual(noRecord.code, 0)
    assert.match(noRecord.stderr, new RegExp(`^${plain} .*: large/${plain}\\.webp: a larger picture, and the record has no "large" that pins it$`, 'm'))

    // The record pins a file that is not there.
    const noPicture = await importOf({ [plain]: plates[plain] }, { prepare: pictures => rmSync(join(pictures, 'large', `${plain}.webp`)) })
    assert.notEqual(noPicture.code, 0)
    assert.match(noPicture.stderr, new RegExp(`^${plain} .*: the larger picture large/${plain}\\.webp is not there$`, 'm'))

    // Another plate's larger picture under this plate's name: not the bytes the record pins.
    const swapped = await importOf({ [plain]: plates[plain] },
        { prepare: pictures => copyFileSync(join(largeDir, `${other}.webp`), join(pictures, 'large', `${plain}.webp`)) })
    assert.notEqual(swapped.code, 0)
    assert.match(swapped.stderr, new RegExp(`^${plain} .*: (the larger picture is \\(\\d+, \\d+\\), not a WebP of|"large": the bytes and the SHA-256 are not those of the larger picture file)`, 'm'))

    // One byte of the file changed.
    const touched = await importOf({ [plain]: plates[plain] }, {
        prepare: pictures => {
            const path = join(pictures, 'large', `${plain}.webp`)
            const data = readFileSync(path)
            data[data.length - 1] ^= 1
            writeFileSync(path, data)
        },
    })
    assert.match(touched.stderr, new RegExp(`^${plain} .*: "large": the bytes and the SHA-256 are not those of the larger picture file$`, 'm'))

    // A file in the pack's folder for a plate that has no record at all.
    const stray = await importOf({ [plain]: plates[plain] }, {
        mode: ['--list'],
        prepare: pictures => {
            mkdirSync(join(pictures, '../out/cards/birds-plates/large'), { recursive: true })
            copyFileSync(join(largeDir, `${other}.webp`), join(pictures, '../out/cards/birds-plates/large', `${other}.webp`))
        },
    })
    assert.notEqual(stray.code, 0)
    assert.match(stray.stderr, new RegExp(`^large/${other}\\.webp: a picture in the pack that has no record$`, 'm'))
})

test('the import refuses a larger picture with more pixels than the scan, and one that is not the size the rule gives', needsPython, async () => {
    const plain = some(cutByTheCutter, 'with a larger picture the cutter cut')
    const { size, scan } = plates[plain].large

    // A scale above 1: the record says the bird is smaller in the scan than the picture is.
    const above = await importOf(changed(plain, plate => { plate.large.scan = [size[0] - 1, size[1] - 1] }))
    assert.notEqual(above.code, 0)
    assert.match(above.stderr, new RegExp(`^${plain} .*: "large\\.size": ${size[0]} by ${size[1]} is more than the scan has for the bird \\(${size[0] - 1} by ${size[1] - 1}\\): a larger picture is never enlarged$`, 'm'))

    // Not fitted into the box: a scan that has more, and a picture that does not use it. (Shown on a plate whose
    // picture is the scan's own pixels: one that fills the box already would be the same size from a larger scan.)
    const own = some(plate => cutByTheCutter(plate) && plate.large.size.join() === plate.large.scan.join(), 'at the scan\'s own pixels')
    const [wide, tall] = plates[own].large.scan
    const short = await importOf(changed(own, plate => { plate.large.scan = [wide * 3, tall * 3] }))
    assert.notEqual(short.code, 0, 'the picture of a larger scan passed')
    assert.match(short.stderr, new RegExp(`^${own} .*: "large\\.size": .* is not what the rule gives for a bird of ${wide * 3} by ${tall * 3} in the scan`, 'm'))

    // A record that lacks a part.
    for (const name of ['size', 'bytes', 'sha256', 'scan']) {
        const lacking = await importOf(changed(plain, plate => delete plate.large[name]))
        assert.match(lacking.stderr, new RegExp(`^${plain} .*: "large": the size of the larger picture, its bytes and its SHA-256`, 'm'), name)
    }
})

test('the import holds an enlarged picture to its upscaler: named whole, twice at most, and within the bounds', needsPython, async () => {
    // Where the pack has an enlarged picture, that one; and a made-up record of one either way, which
    // is enough for the import: it reads the record and the file's bytes, and no pixel.
    // One of even sides, so that a scan of half its size gives exactly its size again, and of a scan that is under no
    // licence, which an enlarged picture may not be (below).
    const plain = some(plate => cutByTheCutter(plate) && !plate.licence && plate.large.size.every(side => side % 2 === 0),
        'with a larger picture from its scan, of even sides, under no licence')
    const upscaled = { ...UPSCALER, factor: FACTOR, small: { mean: SMALL_AGAIN.mean / 2, worst: SMALL_AGAIN.worst / 2 } }
    const { size } = plates[plain].large
    const half = [Math.ceil(size[0] / 2), Math.ceil(size[1] / 2)]
    const asEnlarged = change => changed(plain, plate => {
        plate.large.upscaled = structuredClone(upscaled)
        plate.large.scan = half
        change?.(plate.large)
    })
    // The size the rule gives for that made-up scan has to be the picture's, or the record is refused for its size alone.
    assert.deepEqual(pageSize(half, FACTOR), size, 'the made-up scan does not give the picture\'s size')

    const passes = await importOf(asEnlarged(), { mode: [] })
    assert.equal(passes.code, 0, passes.stderr)
    assert.equal(passes.credits[plain].large, 'upscaled')
    assert.match(passes.stderr, /^1 larger pictures for a card's page, \d+ bytes, 1 of them enlarged by an upscaler$/m)

    const refused = async (change, message) => {
        const result = await importOf(asEnlarged(change))
        assert.notEqual(result.code, 0, `passed: ${message}`)
        assert.match(result.stderr, message)
    }
    await refused(large => { large.upscaled.factor = 4 }, /"large\.upscaled": the upscaler \("by"\), its release/)
    await refused(large => { large.scan = [half[0] - 2, half[1] - 2] }, /"large\.size": .* is more than 2 times what the scan has for the bird .*: a larger picture is enlarged 2 times at most/)
    await refused(large => { large.upscaled.small.worst = SMALL_AGAIN.worst + 0.01 }, /"large\.upscaled\.small": made small again the enlarged picture is too far from its cut: worst/)
    await refused(large => { large.upscaled.small.mean = SMALL_AGAIN.mean + 0.01 }, /"large\.upscaled\.small": made small again the enlarged picture is too far from its cut: mean/)
    for (const name of ['by', 'tag', 'weights', 'sha256', 'factor', 'small'])
        await refused(large => { delete large.upscaled[name] }, /"large\.upscaled": the upscaler \("by"\), its release/)

    // A plate whose scan is under a licence that asks for credit: its credit says that the picture was cut from the
    // scan and nothing in it redrawn, so it is never enlarged.
    const licensed = some(plate => plate.licence && plate.large && !plate.large.upscaled, 'under a licence, with a larger picture from its scan')
    const underLicence = await importOf(changed(licensed, plate => {
        plate.large.upscaled = structuredClone(upscaled)
        plate.large.scan = [Math.ceil(plate.large.size[0] / 2), Math.ceil(plate.large.size[1] / 2)]
    }))
    assert.notEqual(underLicence.code, 0)
    assert.match(underLicence.stderr, new RegExp(`^${licensed} .*"large\\.upscaled": the picture is under a licence that asks for credit\\. Its credit says what this site changed, and that nothing in it was drawn; an enlarged picture holds pixels that are no pixel of its source: such a plate is not enlarged by an upscaler`, 'm'))
    assert.match(upscaler, /if record\.get\("licence"\) is not None:\n\s+print\([^\n]+\n[^\n]+\n\s+continue/)

    for (const id of enlarged.slice(0, 1)) {
        const real = await importOf({ [id]: plates[id] }, { mode: [] })
        assert.equal(real.code, 0, real.stderr)
        assert.equal(real.credits[id].large, 'upscaled')
    }
})

// A plate that was edited after the cut: what its card shows is the edit's picture, and the cutter's cut-out alone
// is the plate as it was before the edit (with its painted scene, its frame or the hard edge of its perch). So
// the larger picture of such a plate is the edit's tool's: the same edit at the page's size, from the scan's own
// pixels. Until that tool made them, such a plate had none, and the import refused one.
//
// What the import can hold of it is what it holds of any larger picture: the bytes the record pins, the size the
// rule gives for the pixels of the scan the record says it holds, and that no upscaler enlarged it. It reads no
// scan and no mask, so it cannot see whose picture the pinned bytes are: the tool's check makes the picture
// again (test/plate-style.test.mjs runs it where the scans are), and the cutter's check refuses the cut-out
// alone (below, where the scans are).
const editedInThePack = Object.keys(plates).filter(id => plates[id].edit)
const editedWithOne = editedInThePack.filter(id => plates[id].large)

// A larger picture of an edited plate comes into the pack only after a look at it (the folder's README says
// what is looked at). A plate whose larger picture showed a fault has none, and gets one only by a change of
// this list, which is to say with a new look.
// The list is typed as the looks left it. A card of it whose plate gave way to a better picture has that plate kept
// under "replaced" in the records (scripts/plates/swap-plate.py brings it back). While the better picture is in the
// pack the look's plate is no plate of the pack, and the list that the tests below go by, and that the README's
// sentence gives, is the typed list without that card: which of the two plates is in the pack is read from the
// records, so the tests hold with the plate the card had back as well, and the kept plate is held to the look all
// the while (it pins no larger picture, and none of it is kept).
const EDITED_KEPT_OUT_BY_A_LOOK_LIST = [
    2, 4, 12, 14, 30, 32, 33, 34, 40, 47, 49, 64, 77, 79, 81, 83, 89, 92, 93, 96, 132, 136, 141, 144, 146, 148, 161,
    167, 172, 173, 179, 188, 192, 194, 199, 201, 203, 205, 206, 239, 242, 245, 248, 255, 271, 277, 282, 292, 308,
    313, 334, 337, 347, 348, 357, 359, 369, 371, 373, 380, 383, 393, 402, 413, 418, 422, 425, 426, 428, 432, 434,
    444, 453, 463, 466, 471, 473, 484, 487, 488, 497, 507, 539, 546, 551, 553, 564, 567, 580, 582, 592, 599, 615,
    618, 629, 634, 642, 667, 675, 681, 2010, 2015, 2032, 2036,
]
const keptPlates = Object.fromEntries(Object.entries(json('scripts/plates/records.json').replaced ?? {}).filter(([id]) => id !== 'about'))
const gaveWay = (id, kept = keptPlates) => kept[id]?.holds === 'the plate the card had'
const ofThePack = (list, kept = keptPlates) => list.filter(id => !gaveWay(id, kept))
const EDITED_KEPT_OUT_BY_A_LOOK = ofThePack(EDITED_KEPT_OUT_BY_A_LOOK_LIST)

test('the larger picture of a plate that was edited after the cut is pinned like any other, comes from the scan alone, and the credit says it is there', () => {
    assert.ok(editedInThePack.length > 0, 'no plate of the pack was edited after the cut')
    assert.ok(editedWithOne.length > 0, 'no edited plate has a larger picture')
    for (const id of editedWithOne) {
        const { size, scan, ...rest } = plates[id].large
        assert.deepEqual(Object.keys(rest).sort(), ['bytes', 'sha256'], `${id} ${plates[id].bird}: an edited plate's larger picture names no upscaler`)
        assert.deepEqual(size, pageSize(scan), `${id} ${plates[id].bird}: the size the rule gives`)
        assert.equal(credits[id].large, 'scan', `${id} ${plates[id].bird}: the credit`)
        assert.ok(credits[id].edited?.length, `${id} ${plates[id].bird}: the credit of an edited plate says what was done`)
        // It is pinned at the plate's level, beside the edit and not in it: the edit pins the card's picture.
        assert.equal(plates[id].edit.large, undefined)
    }
    // A plate under a licence may be edited like any other, and then has the larger picture of its edit like any
    // other: it names no upscaler (above), and its credit says in the licence's own line what was done.
    for (const id of editedWithOne.filter(key => plates[key].licence))
        assert.ok(credits[id].licence, `${id} ${plates[id].bird}: the credit of a licensed plate names the licence`)
    // A plate that is held back keeps its record and has no file; the record of an edited one may pin a larger picture.
    for (const id of Object.keys(held).filter(key => everything[key].edit))
        assert.ok(!existsSync(join(largeDir, `${id}.webp`)), `${id}: held back`)
})

test('no edited plate has a larger picture that a look kept out, and the README names the same plates', () => {
    assert.equal(new Set(EDITED_KEPT_OUT_BY_A_LOOK_LIST).size, EDITED_KEPT_OUT_BY_A_LOOK_LIST.length, 'a plate is in the list twice')
    for (const id of EDITED_KEPT_OUT_BY_A_LOOK)
        assert.ok(everything[id]?.edit, `${id} is no edited plate`)
    // A plate of the list that gave way to a better picture is kept, and the look holds for it there: the kept record
    // is the edited plate, it pins no larger picture, and no larger picture of it lies in the kept folder.
    for (const id of EDITED_KEPT_OUT_BY_A_LOOK_LIST.filter(id => gaveWay(id))) {
        assert.ok(keptPlates[id].record.edit, `${id}: the plate that is kept for the card is no edited plate`)
        assert.equal(keptPlates[id].record.large, undefined, `${id}: the kept plate pins a larger picture, and a look kept its larger picture out`)
        assert.ok(!existsSync(join(root, 'scripts/plates/replaced/large', `${id}.webp`)), `${id}: a larger picture of the kept plate, which a look kept out`)
    }
    // And the reading goes both ways, on made-up cards: a card whose plate gave way leaves the list, and it is in the
    // list again once the plate it had is back, which the records then say.
    assert.deepEqual(ofThePack([1, 2, 3], { 2: { holds: 'the plate the card had' } }), [1, 3])
    assert.deepEqual(ofThePack([1, 2, 3], { 2: { holds: 'the better picture' } }), [1, 2, 3])
    assert.deepEqual(ofThePack([1, 2, 3], {}), [1, 2, 3])
    assert.deepEqual(editedWithOne.filter(id => EDITED_KEPT_OUT_BY_A_LOOK.includes(Number(id))), [], 'larger pictures of edited plates that a look kept out')
    const notes = read('scripts/plates/README.md').replace(/\s+/g, ' ')
    const listed = cards => cards.length > 1 ? `${cards.slice(0, -1).join(', ')} and ${cards.at(-1)}` : `${cards[0]}`
    const sentence = EDITED_KEPT_OUT_BY_A_LOOK.length
        ? `the look kept ${EDITED_KEPT_OUT_BY_A_LOOK.length} out (card${EDITED_KEPT_OUT_BY_A_LOOK.length > 1 ? 's' : ''} ${listed(EDITED_KEPT_OUT_BY_A_LOOK)})`
        : 'the look kept none out'
    assert.ok(notes.includes(sentence), `the README does not say: ${sentence}`)
    // What the README then says of some of those plates, it says of that many: "Five of the <n> (cards …) were not looked
    // at at that size", "One of the <n> (card …) is on that list" and "Three of the <n> passed both looks" each count the
    // list as the sentence before them does.
    const ofThem = [...notes.matchAll(/\b(?:One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten) of the (\d+) (?:\(cards? [\d, and]+\) )?(?:were not looked at at that size|is on that list|passed both looks)/g)]
    assert.equal(ofThem.length, 3, 'the README says of some of the plates that a look kept out how many they are of, in three sentences')
    for (const said of ofThem)
        assert.equal(Number(said[1]), EDITED_KEPT_OUT_BY_A_LOOK.length, `the README: "${said[0]}", and the look kept ${EDITED_KEPT_OUT_BY_A_LOOK.length} out`)
})

// An edited plate without a larger picture is of one of two kinds: a look kept its larger picture out, and
// the list above names it, or its scan gives none worth its file. The folder's README and the project notes
// count the second kind and, with it, the edited plates that were looked at. Those two numbers once stood
// at an earlier pack's in the project notes, 7 and 149 of 156, while every test was green.
test('the README and the project notes count the edited plates whose scan gives no larger picture worth its file as the records do', () => {
    const without = difference(editedInThePack, editedWithOne)
    const noneWorth = without.filter(id => !EDITED_KEPT_OUT_BY_A_LOOK.includes(Number(id)))
    const looked = editedInThePack.length - noneWorth.length
    // Every edited plate is counted once: with the larger picture of its edit, kept out by a look, or without one worth its file.
    assert.equal(editedWithOne.length + (without.length - noneWorth.length) + noneWorth.length, editedInThePack.length)
    assert.ok(noneWorth.length > 0 && looked > 0, 'the two sentences below are written for a pack that has both kinds')
    const listed = cards => cards.length > 1 ? `${cards.slice(0, -1).join(', ')} and ${cards.at(-1)}` : `${cards[0]}`
    const readme = read('scripts/plates/README.md').replace(/\s+/g, ' ')
    for (const sentence of [
        `Of the ${editedInThePack.length} plates that were edited, ${noneWorth.length} have a scan that gives no larger picture worth its file (card${noneWorth.length > 1 ? 's' : ''} ${listed(noneWorth)})`,
        `each of the other ${looked} was looked at before it came into the pack`,
    ])
        assert.ok(readme.includes(sentence), `scripts/plates/README.md does not say: ${sentence}`)
    const notes = read('CLAUDE.md').replace(/\s+/g, ' ')
    const sentence = `${editedWithOne.length} of the ${editedInThePack.length} plates that were edited after the cut have the larger picture of their edit. `
        + `${noneWorth.length} have a scan that gives none worth its file. **Each of the other ${looked} was looked at before it came in**`
    assert.ok(notes.includes(sentence), `CLAUDE.md does not say: ${sentence}`)
})

test('the import passes an edited plate with the larger picture of its edit, and refuses one that names an upscaler', needsPython, async () => {
    const id = editedWithOne[0]
    const asItIs = await importOf({ [id]: plates[id] }, { mode: [] })
    assert.equal(asItIs.code, 0, asItIs.stderr)
    assert.deepEqual(asItIs.writtenLarge, [`${id}.webp`])
    assert.equal(asItIs.credits[id].large, 'scan')
    assert.ok(asItIs.credits[id].edited.length > 0)

    // An edited plate without one passes as it is, and says nothing of one.
    const without = editedInThePack.find(key => !plates[key].large)
    if (without) {
        const none = await importOf({ [without]: plates[without] }, { mode: [] })
        assert.equal(none.code, 0, none.stderr)
        assert.equal(none.credits[without].large, undefined)
    }

    // An upscaler has no part in the larger picture of an edited plate: refused for that alone.
    const { size } = plates[id].large
    const upscaled = { ...UPSCALER, factor: FACTOR, small: { mean: SMALL_AGAIN.mean / 2, worst: SMALL_AGAIN.worst / 2 } }
    const half = [Math.ceil(size[0] / 2), Math.ceil(size[1] / 2)]
    if (pageSize(half, FACTOR).join() === size.join()) {
        const named = await importOf(changed(id, plate => { plate.large.upscaled = structuredClone(upscaled); plate.large.scan = half }))
        assert.notEqual(named.code, 0, 'the import passed an enlarged picture of an edited plate')
        assert.match(named.stderr, new RegExp(`^${id} .*"large\\.upscaled": the plate was edited after the cut \\("edit"\\)`, 'm'))
        assert.doesNotMatch(named.stderr.replace(new RegExp(`^${id} .*"large\\.upscaled": the plate was edited after the cut.*$`, 'm'), ''), new RegExp(`^${id} `, 'm'),
            'and for something else as well')
    } else {
        const named = await importOf(changed(id, plate => { plate.large.upscaled = structuredClone(upscaled) }))
        assert.match(named.stderr, new RegExp(`^${id} .*"large\\.upscaled": the plate was edited after the cut \\("edit"\\)`, 'm'))
    }

    // The bytes and the size are held as any other's: another plate's larger picture under this plate's name.
    const other = some(plate => cutByTheCutter(plate), 'with a larger picture the cutter cut')
    const swapped = await importOf({ [id]: plates[id] },
        { prepare: pictures => copyFileSync(join(largeDir, `${other}.webp`), join(pictures, 'large', `${id}.webp`)) })
    assert.notEqual(swapped.code, 0)
    assert.match(swapped.stderr, new RegExp(`^${id} .*: (the larger picture is \\(\\d+, \\d+\\), not a WebP of|"large": the bytes and the SHA-256 are not those of the larger picture file)`, 'm'))
    // A part of the scan of another shape: it gives another size whether the picture was made smaller or has the
    // scan's own pixels. (A scan that is larger in the same shape gives the same size to a picture that fills the box.)
    const [wide, tall] = plates[id].large.scan
    const short = await importOf(changed(id, plate => { plate.large.scan = [wide * 3, tall] }))
    assert.notEqual(short.code, 0, 'the picture of another part of the scan passed')
    assert.match(short.stderr, new RegExp(`^${id} .*: "large\\.size": .* is not what the rule gives for a bird of ${wide * 3} by ${tall} in the scan`, 'm'))

    // What it cannot hold: a record that pins another picture of the right size passes here. Whose picture the
    // bytes are is for the tool's check and the cutter's check, which have the scan.
    const picture = readFileSync(join(largeDir, `${id}.webp`))
    const forged = Buffer.concat([picture, Buffer.from([0])])
    const passes = await importOf(changed(id, plate => { plate.large.bytes = forged.length; plate.large.sha256 = sha256(forged) }),
        { prepare: pictures => writeFileSync(join(pictures, 'large', `${id}.webp`), forged) })
    assert.equal(passes.code, 0, 'the import reads no scan: it holds the pinned bytes and the size, and no more')
})

test('a plate that is held back has no larger picture in the pack: the import takes it out, and the check says so', needsPython, async () => {
    const plain = some(cutByTheCutter, 'with a larger picture the cutter cut')
    const line = { [plain]: { bird: plates[plain].bird, why: 'a reason, for this test' } }
    const inThePack = pictures => {
        const out = join(pictures, '../out/cards/birds-plates')
        mkdirSync(join(out, 'large'), { recursive: true })
        copyFileSync(join(packDir, `${plain}.webp`), join(out, `${plain}.webp`))
        copyFileSync(join(largeDir, `${plain}.webp`), join(out, 'large', `${plain}.webp`))
    }
    const check = await importOf({ [plain]: plates[plain] }, { heldBack: line, mode: ['--list'], prepare: inThePack })
    assert.notEqual(check.code, 0)
    assert.match(check.stderr, new RegExp(`^large/${plain}\\.webp: the picture of a plate that is held back is in the pack\\.`, 'm'))

    const taken = await importOf({ [plain]: plates[plain] }, { heldBack: line, mode: [], prepare: inThePack })
    assert.equal(taken.code, 0, taken.stderr)
    assert.match(taken.stderr, new RegExp(`^${plain} .*: held back, its larger picture is taken out of the pack$`, 'm'))
    assert.deepEqual([taken.written.filter(name => name.endsWith('.webp')), taken.writtenLarge], [[], []])
    assert.deepEqual(taken.credits, {})
})

// ---- The cut, with the scans at hand ---------------------------------------------------------------
// Whether a larger picture is the cut of its scan can only be said with the scan. With the folder of
// the fetched files, the cutter's check is run on plates as they are, which pass, and on changed
// copies: a pinned hash that is not the cut's, a picture where the scan has too little for one, and
// an enlarged picture. The pack has none of those, and nothing here can run an upscaler, so the
// test makes a stand-in: the cut-out of a small scan enlarged plainly, with the cutter's own resize,
// under an upscaler's name. The check has to refuse it for its bound alone (a plain enlargement is
// no closer to its cut than a plain enlargement), and then under numbers that are not its own,
// under another picture's bytes, gone, and with an outline that is not the cutter's.
const STAND_IN = `
import hashlib, importlib.util, io, json, sys
sys.dont_write_bytecode = True
from pathlib import Path
from PIL import Image
spec = importlib.util.spec_from_file_location("cut_plate", "scripts/plates/cut-plate.py")
cutter = importlib.util.module_from_spec(spec); spec.loader.exec_module(cutter)
folder, key, out, filled = sys.argv[1:5]
record = json.loads(Path("scripts/plates/records.json").read_text())["plates"][key]
wanted = record["fetched"]["rendition"]["sha256"]
size = next(int(row.split("\\t")[4]) for row in Path("scripts/plates/fetched.tsv").read_text().split("\\n") if row.endswith(wanted))
scan = next(path for path in Path(folder).rglob("*") if path.is_file() and not path.is_symlink() and path.stat().st_size == size
            and hashlib.sha256(path.read_bytes()).hexdigest() == wanted)
ex, _ = cutter.cut_out(scan, record.get("cut"))
crop = cutter.bird(ex)
picture = crop.resize(cutter.page_size(*crop.size, most=2), Image.LANCZOS)
data = cutter.webp_bytes(picture, cutter.quality(picture.size, crop.size))
Path(out).write_bytes(data)
# The same picture with every pixel drawn, also where the cut keeps nothing.
whole = cutter.webp_bytes(picture.convert("RGB"), cutter.quality(picture.size, crop.size))
Path(filled).write_bytes(whole)
print(json.dumps({"large": cutter.pinned(data, ex), "small": cutter.small_again(Image.open(io.BytesIO(data)).convert("RGBA"), ex),
                  "filled": {"bytes": len(whole), "sha256": hashlib.sha256(whole).hexdigest()}}))
`
// The cutter's own larger picture of a plate, the cut-out alone, written to a file, and the entry the cutter pins it with.
const CUT_OUT_ALONE = `
import hashlib, importlib.util, json, sys
sys.dont_write_bytecode = True
from pathlib import Path
spec = importlib.util.spec_from_file_location("cut_plate", "scripts/plates/cut-plate.py")
cutter = importlib.util.module_from_spec(spec); spec.loader.exec_module(cutter)
folder, key, out = sys.argv[1:4]
record = json.loads(Path("scripts/plates/records.json").read_text())["plates"][key]
wanted = record["fetched"]["rendition"]["sha256"]
size = next(int(row.split("\\t")[4]) for row in Path("scripts/plates/fetched.tsv").read_text().split("\\n") if row.endswith(wanted))
scan = next(path for path in Path(folder).rglob("*") if path.is_file() and not path.is_symlink() and path.stat().st_size == size
            and hashlib.sha256(path.read_bytes()).hexdigest() == wanted)
ex, _ = cutter.cut_out(scan, record.get("cut"))
plain = cutter.to_page(ex)
if plain is None:
    sys.exit("the cutter gives this plate no larger picture")
data = cutter.webp_bytes(plain, cutter.quality(plain.size, cutter.bird(ex).size))
Path(out).write_bytes(data)
print(json.dumps(cutter.pinned(data, ex)))
`
const canCut = hasPython && spawnSync(python, ['-c', 'import numpy, PIL, scipy']).status === 0
test('the cutter\'s check fails on a larger picture that is not the cut of its scan', {
    skip: (!process.env.PLATES_FETCHED && 'set PLATES_FETCHED to the folder that holds the fetched files')
        || (!canCut && `needs numpy, pillow and scipy for ${python} (scripts/plates/requirements.txt)`),
    timeout: 1200000,
}, () => {
    const plain = some(cutByTheCutter, 'with a larger picture the cutter cut')
    const without = some(plate => !plate.large && !plate.edit, 'without a larger picture')
    const folder = mkdtempSync(join(tmpdir(), 'plates-large-cut-'))
    const check = (records, large = largeDir) => {
        writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: records }))
        return spawnSync(python, ['scripts/plates/cut-plate.py', '--check', process.env.PLATES_FETCHED, '--records', join(folder, 'records.json'),
            '--large-in', large], { cwd: root, encoding: 'utf8' })
    }
    try {
        const asTheyAre = { [plain]: plates[plain], [without]: plates[without], ...Object.fromEntries(enlarged.slice(0, 1).map(id => [id, plates[id]])) }
        const passes = check(asTheyAre)
        assert.equal(passes.status, 0, passes.stderr)
        assert.match(passes.stdout, new RegExp(`^${Object.keys(asTheyAre).length} pictures are what this script cuts .* and so are 1 larger pictures; ${enlarged.slice(0, 1).length} larger pictures that an upscaler enlarged`))

        const otherHash = check(changed(plain, plate => { plate.large.sha256 = plate.large.sha256.replace(/^./, c => c === '0' ? '1' : '0') }))
        assert.notEqual(otherHash.status, 0)
        assert.match(otherHash.stderr, new RegExp(`^${plain} .*: the larger picture is not what this script cuts from the scan$`, 'm'))

        const otherScan = check(changed(plain, plate => { plate.large.scan = [plate.large.scan[0] + 1, plate.large.scan[1]] }))
        assert.match(otherScan.stderr, new RegExp(`^${plain} .*: "large\\.scan": the bird is \\d+ by \\d+ pixels in the scan`, 'm'))

        // A plate that was edited after the cut, with the larger picture of its edit: not this script's to make
        // again, and it says so. It passes, and is counted apart from the pictures the script cuts.
        const edited = editedWithOne[0]
        const ofAnEdit = check({ [plain]: plates[plain], [edited]: plates[edited] })
        assert.equal(ofAnEdit.status, 0, ofAnEdit.stderr)
        assert.match(ofAnEdit.stdout, /^2 pictures are what this script cuts .* and so are 1 larger pictures; 0 larger pictures that an upscaler enlarged/)
        assert.match(ofAnEdit.stdout, /^1 larger pictures are of plates that were edited after the cut: none of them is the cut-out alone, and style\/plate_style\.py check is what makes them again\.$/m)
        // The planted fault: the cutter's own larger picture of that plate, the cut-out alone, pinned under its
        // name as the cutter pins one. It is the plate before its edit, and the check says so.
        const alone = spawnSync(python, ['-c', CUT_OUT_ALONE, process.env.PLATES_FETCHED, edited, join(folder, 'alone.webp')], { cwd: root, encoding: 'utf8' })
        assert.equal(alone.status, 0, alone.stderr)
        const asTheCutterPinsIt = JSON.parse(alone.stdout)
        assert.notEqual(asTheCutterPinsIt.sha256, plates[edited].large.sha256, 'the cut-out alone is the picture of the edit')
        const ofTheCut = check(changed(edited, plate => { plate.large = asTheCutterPinsIt }))
        assert.notEqual(ofTheCut.status, 0, 'the cutter\'s check passed the cut-out alone as the larger picture of an edited plate')
        assert.match(ofTheCut.stderr, new RegExp(`^${edited} .*: "large": the picture is the cut-out alone, which is the plate before its edit`, 'm'))
        assert.match(ofTheCut.stderr, /^1 problem\(s\)\.$/m)
        // And an upscaler's name on it.
        const named = check(changed(edited, plate => { plate.large.upscaled = { ...UPSCALER, factor: FACTOR } }))
        assert.match(named.stderr, new RegExp(`^${edited} .*: "large\\.upscaled": the larger picture of a plate that was edited after the cut is made by style/plate_style\\.py`, 'm'))

        // The stand-in: a plate with a small scan, its cut-out enlarged plainly and pinned as an upscaler's picture.
        const id = some(plate => cutByTheCutter(plate) && !plate.licence && share(plate.large.scan) < UPSCALE_BELOW, 'with a small scan')
        const elsewhere = join(folder, 'large')
        mkdirSync(elsewhere)
        const standIn = join(folder, 'stand-in.webp')
        const filled = join(folder, 'filled.webp')
        const made = spawnSync(python, ['-c', STAND_IN, process.env.PLATES_FETCHED, id, standIn, filled], { cwd: root, encoding: 'utf8' })
        assert.equal(made.status, 0, made.stderr)
        const { large, small, filled: whole } = JSON.parse(made.stdout)
        assert.deepEqual(large.size, pageSize(plates[id].large.scan, FACTOR), 'the stand-in is not the size an upscaler\'s picture has')
        const enlargedAs = (change = () => {}) => changed(id, plate => {
            plate.large = { ...large, upscaled: { ...UPSCALER, factor: FACTOR, small: structuredClone(small) } }
            change(plate.large)
        })
        // Under its own numbers it is held to the bound, and a plain enlargement is past it: as far from the cut as itself.
        copyFileSync(standIn, join(elsewhere, `${id}.webp`))
        assert.ok(small.mean > SMALL_AGAIN.mean, `the plain enlargement is ${small.mean} of itself`)
        const plainly = check(enlargedAs(), elsewhere)
        assert.notEqual(plainly.status, 0)
        assert.match(plainly.stderr, new RegExp(`^${id} .*: made small again the larger picture is .* from the scan's cut-out beside its plain enlargement, past the bounds`, 'm'))
        assert.match(plainly.stderr, /^1 problem\(s\)\.$/m)
        // Numbers that are not the picture's own.
        const otherNumbers = check(enlargedAs(entry => { entry.upscaled.small.mean -= 0.5 }), elsewhere)
        assert.notEqual(otherNumbers.status, 0)
        assert.match(otherNumbers.stderr, new RegExp(`^${id} .*: "large\\.upscaled\\.small": made small again the picture is`, 'm'))
        // Another picture under its name: here the larger picture of another plate.
        copyFileSync(join(largeDir, `${plain}.webp`), join(elsewhere, `${id}.webp`))
        const otherPicture = check(enlargedAs(), elsewhere)
        assert.notEqual(otherPicture.status, 0)
        assert.match(otherPicture.stderr, new RegExp(`^${id} .*: "large": the size, the bytes or the SHA-256 are not those of the larger picture in the pack$`, 'm'))
        // And no picture at all.
        rmSync(join(elsewhere, `${id}.webp`))
        assert.match(check(enlargedAs(), elsewhere).stderr, /enlarged by an upscaler and is not in the pack to be read/)
        // The same picture with an outline that is not the cutter's: every pixel drawn, also where the cut keeps
        // nothing. The record pins that file, so the outline is what is wrong with it.
        copyFileSync(filled, join(elsewhere, `${id}.webp`))
        const otherOutline = check(enlargedAs(entry => Object.assign(entry, whole)), elsewhere)
        assert.notEqual(otherOutline.status, 0)
        assert.match(otherOutline.stderr, new RegExp(`^${id} .*: the outline of the larger picture is not this cutter's`, 'm'))
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
})

const sourcesOf = folder => readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && /\.(ts|html|scss)$/.test(entry.name) && !/\.spec\.ts$/.test(entry.name))
    .map(entry => join(entry.parentPath, entry.name).slice(root.length))

// ---- Who asks for a larger picture -----------------------------------------------------------------
// The page of a card, for its plate, on a screen with one and a half device pixels to a CSS pixel or
// more. The larger picture lies elsewhere in the frame than the card's picture, so which file is
// drawn and where it lies have to be one answer: the plate's component asks the screen and draws one
// `<img>` from what it is told, an element of its own for each of the two files. Nothing else may choose. A `<source>` with a media condition, a
// `srcset` and a rule of the stylesheet about the screen are each followed by a browser at a moment
// of its own: while the page had a `<source>` and the stylesheet the same condition, a page printed
// from a screen with one device pixel had the card's picture in the place of the larger one, because
// paper counts as a dense screen and the stylesheet knew before the picture did.
test('the plate\'s component alone chooses between the two pictures, and lays the one it chose', () => {
    const condition = read('src/app/page-plate/plate-frame.ts').match(/^export const DENSE_SCREEN = '([^']+)'$/m)?.[1]
    assert.equal(condition, '(min-resolution: 1.5dppx)')
    assert.match(read('src/app/page-plate/plate-screen.ts'), /factory: \(\) => matchMedia\(DENSE_SCREEN\),$/m)

    // The stylesheet has no condition at all, and names no picture.
    const styles = read('src/app/page-plate/page-plate.component.scss').replace(/^\s*\/\/.*$/gm, '')
    assert.doesNotMatch(styles, /@media|@container|@supports|resolution|dppx|image-set|url\(/)
    assert.doesNotMatch(styles, /!important|--box-/, 'the picture\'s place is written in one place, on the element')

    // The template draws one picture: an `<img>` with one address, of the larger picture where the
    // component says so and of the card's picture otherwise, and nothing that offers a second file.
    const template = read('src/app/page-plate/page-plate.component.html').replace(/<!--[\s\S]*?-->/g, '')
    assert.doesNotMatch(template, /<source|<picture|srcset|sizes=|media\b/)
    const pictures = template.match(/<img\b[^>]*>/g)
    assert.equal(pictures.length, 2)
    assert.match(template, /@if \(plate\.credit && picture\(\); as card\) \{\s+@if \(larger; as alone\) \{\s+<img [^>]*>\s+\} @else \{\s+<img [^>]*>\s+\}\s+\}/)
    assert.match(pictures[0], /^<img class="alone" \[src\]="alone" /)
    assert.match(pictures[0], /\[style\]="placed" \(error\)="onLost\(\)">$/)
    assert.match(pictures[1], /^<img \[src\]="card" [^>]*width="446" height="684"[^>]* \[style\]="placed">$/)

    // The component: the file, its place, its size and the credit's line about an upscaler all ask
    // the one getter, which asks the screen, and the plate's larger picture is read nowhere else.
    const component = read('src/app/page-plate/page-plate.component.ts')
    assert.match(component,
        /get larger\(\): string \| null \{\n\s+return this\.plate\.larger && this\.plate\.frame\?\.box && this\.dense\(\) && !this\.lost\(\) \? this\.plate\.larger : null\n/)
    assert.equal(component.match(/this\.plate\.larger/g).length, 2, 'the component reads the plate\'s larger picture in one place')
    assert.match(component, /= this\.larger \? placingBox\(frame\.box, frame\.height\) : placing\(frame\.box, frame\.height\)\n/)
    assert.match(component, /return this\.larger && this\.plate\.credit\?\.large === 'upscaled' \? this\.words\(UPSCALED\) : ''\n/)
    assert.equal(component.match(/this\.larger\b/g).length, 2, 'the place and the credit\'s line ask the same getter as the template')
    // The screen is asked in one place, and not while the page is on its way to paper.
    assert.match(component, /private readonly dense = signal\(this\.screen\.matches\)\n/)
    assert.match(component, /if \(!this\.printing\)\n\s+this\.dense\.set\(this\.screen\.matches\)\n/)
    assert.equal(component.match(/this\.dense\.set\(/g).length, 1)
    assert.match(component, /@HostListener\('window:beforeprint'\)\n\s+toPaper\(\): void \{\n\s+this\.printing = true\n/)
    assert.match(component, /@HostListener\('window:afterprint'\)\n\s+fromPaper\(\): void \{\n\s+this\.printing = false\n/)
    assert.doesNotMatch(component, /devicePixelRatio|matchMedia|currentSrc/)

    // And nothing else under the plate's folder, or in the page around it, has a condition about device pixels.
    const about = sourcesOf('src/app').filter(path => /dppx|min-resolution|devicePixelRatio|image-set/.test(read(path)))
    assert.deepEqual(about, ['src/app/page-plate/plate-frame.ts'])
})

test('nothing but the plate of a card\'s page names a larger picture', () => {
    // One place makes the address, and one place asks the pack for it.
    const naming = sourcesOf('src/app').filter(path => /birds-[^'"`]*\/large\//.test(read(path)))
    assert.deepEqual(naming, ['src/app/plates/plates.service.ts'])
    const asking = sourcesOf('src/app').filter(path => /\.larger\(/.test(read(path)))
    assert.deepEqual(asking, ['src/app/page-plate/page-plates.service.ts'])
    // The cards, the tiles and the daily puzzle take a picture's address from here, and it names the pack's own folder.
    const packs = read('src/app/store/asset-packs.ts')
    assert.doesNotMatch(packs, /large/)
    assert.doesNotMatch(read('src/app/daily/daily-picture.ts'), /large/)
})

test('no visitor is sent a larger picture ahead of the page that draws it: no preload, and no list of the service worker', () => {
    const index = read('src/index.html')
    assert.doesNotMatch(index, /birds-plates/)
    assert.deepEqual([...index.matchAll(/<link[^>]+rel="(?:preload|prefetch)"[^>]*>/g)].filter(([link]) => /cards\//.test(link)), [])
    const config = json('ngsw-config.json')
    // The asset groups leave the whole folder of the pack out, the larger pictures with it.
    for (const group of config.assetGroups) {
        const files = group.resources.files ?? []
        assert.deepEqual(files.filter(pattern => !pattern.startsWith('!') && /birds-plates|\/large\b/.test(pattern)), [], group.name)
        if (files.some(pattern => pattern === '/assets/**')) assert.ok(files.includes('!/assets/cards/birds-plates/**'), group.name)
    }
    // They are kept as they are seen, with the cards' pictures, and the group has room for both of every plate.
    const group = config.dataGroups.find(data => data.urls.includes('/assets/cards/birds-plates/**'))
    assert.equal(group?.cacheConfig.strategy, 'freshness')
    assert.ok(group.cacheConfig.maxSize >= Object.keys(plates).length + ids.length, 'the data group has no room for every plate in both sizes')
})

// ---- The numbers the notes give --------------------------------------------------------------------
// The bound of the larger pictures together: 45 MB (answered on 17 December 2026). It was 40 MB until then; the
// qualities were chosen for 40 MB when the pack was weighed, and they stay as they are.
const LARGER_BOUND = 45e6
const boundProblems = bytes => bytes < LARGER_BOUND ? [] : [`the larger pictures are ${bytes} bytes, and their bound is ${LARGER_BOUND / 1e6} MB`]
test('the numbers the README and the project notes give for the larger pictures are the records\'', () => {
    const bytes = ids.reduce((sum, id) => sum + plates[id].large.bytes, 0)
    const megabytes = (bytes / 1e6).toFixed(1)
    const without = Object.keys(plates).length - pinned.length
    for (const path of ['scripts/plates/README.md', 'CLAUDE.md']) {
        const text = read(path).replace(/\s+/g, ' ')
        assert.ok(text.includes(`${pinned.length} of the ${Object.keys(plates).length} plates have a larger picture`), `${path}: ${pinned.length} of the ${Object.keys(plates).length}`)
        assert.ok(text.includes(`${fromTheScan.length} from the scan's own pixels`), `${path}: ${fromTheScan.length} from the scan`)
        assert.ok(text.includes(`${enlarged.length || 'none'} enlarged by an upscaler`), `${path}: ${enlarged.length} enlarged`)
        assert.ok(text.includes(`${without} keep the card's picture`), `${path}: ${without} without`)
        assert.ok(text.includes(`${megabytes} MB`), `${path}: ${megabytes} MB`)
        const edited = `${editedWithOne.length} of the ${editedInThePack.length} plates that were edited after the cut have the larger picture of their edit`
        assert.ok(text.includes(edited), `${path}: ${edited}`)
    }
    // Under 45 MB in all. The quality was chosen for 40 MB, which was the bound when the pack was weighed.
    assert.deepEqual(boundProblems(bytes), [])
    // And the rule can fail: the pack filled with pictures of its own mean for as long as the bound has room, and
    // then with one picture more, which takes it past the bound.
    const mean = Math.round(bytes / ids.length)
    const past = bytes + Math.ceil((LARGER_BOUND - bytes) / mean) * mean
    assert.deepEqual(boundProblems(past - mean), [])
    assert.deepEqual(boundProblems(past), [`the larger pictures are ${past} bytes, and their bound is 45 MB`])
})

// The guide says how much room is left under that bound, in one sentence of two numbers: what a larger picture
// weighs, in kilobytes, and how many more of that weight the pack has room for. The first is the pack's mean, rounded
// to a kilobyte; the second is the bytes that are left under the bound over a picture of that many kilobytes, rounded
// to a whole picture, which is how the sentence stood for every pack it was written for (76.60 of a picture of 77 kB
// was "seventy-seven"). A plate that brings a larger picture moves both, and the sentence was once written with a
// room that was rounded down. No other test reads it.
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
    'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const inWords = n => n < 20 ? UNITS[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? `-${UNITS[n % 10]}` : '') : String(n)
const roomProblems = (guide, sizes, bound = LARGER_BOUND) => {
    const bytes = sizes.reduce((sum, size) => sum + size, 0)
    const kilobytes = Math.round(bytes / sizes.length / 1000)
    const room = Math.round((bound - bytes) / (kilobytes * 1000))
    // The sentence's first words name the bound.
    const said = guide.replace(/\s+/g, ' ').match(new RegExp(`\\*\\*When the ${bound / 1e6} MB are full\\.\\*\\* A larger picture is about (\\d+) kB, so the pack has room for about ([a-z-]+|\\d+) more\\.`))
    if (!said) return [`the guide does not say how much room is left under the ${bound / 1e6} MB`]
    return [
        ...(Number(said[1]) === kilobytes ? [] : [`the guide says that a larger picture is about ${said[1]} kB, and the pack's mean is ${kilobytes} kB`]),
        ...(said[2] === inWords(room) ? [] : [`the guide says that the pack has room for about ${said[2]} more, and it is ${inWords(room)} (${room}) at ${kilobytes} kB a picture`]),
    ]
}
test('the guide\'s sentence on the room that is left under the 45 MB has the pack\'s two numbers', () => {
    const guide = read('scripts/plates/README.md')
    const sizes = ids.map(id => plates[id].large.bytes)
    assert.deepEqual(roomProblems(guide, sizes), [])
    // And the rule can fail: with a picture of the pack's mean more, which leaves room for one fewer, with pictures
    // that are heavier by a tenth, without the sentence, and with the bound the sentence named until 17 December 2026
    // in its first words.
    const mean = Math.round(sizes.reduce((sum, size) => sum + size, 0) / sizes.length)
    assert.match(roomProblems(guide, [...sizes, mean]).join('\n'), /the guide says that the pack has room for about [a-z-]+ more, and it is [a-z-]+ \(\d+\) at \d+ kB a picture$/)
    assert.equal(roomProblems(guide, sizes.map(size => Math.round(size * 1.1))).length, 2)
    assert.deepEqual(roomProblems(guide.replace('When the 45 MB are full', 'When the pack is full'), sizes), ['the guide does not say how much room is left under the 45 MB'])
    assert.deepEqual(roomProblems(guide.replace('When the 45 MB are full', 'When the 40 MB are full'), sizes), ['the guide does not say how much room is left under the 45 MB'])
    // The rule is the sentence's own, by two packs it was written for, under the bound of their day, 40 MB: 441
    // pictures of 34,101,610 bytes, and 442 of 34,150,772, each with the mean it then said, 77 kB.
    const made = (kilobytes, room) => `**When the 40 MB are full.** A larger picture is about ${kilobytes} kB, so the pack has room for about ${room} more.`
    const pack = (count, bytes) => [...Array(count - 1).fill(Math.floor(bytes / count)), bytes - Math.floor(bytes / count) * (count - 1)]
    assert.deepEqual(roomProblems(made(77, 'seventy-seven'), pack(441, 34101610), 40e6), [])
    assert.deepEqual(roomProblems(made(77, 'seventy-six'), pack(442, 34150772), 40e6), [])
})

// The cutter and the upscaler each say in a comment what the sample gave, to say why a bound is what
// it is. The table of that sample is in the folder's README, and the comments once gave the numbers
// of an earlier sample beside it.
test('what the cutter and the upscaler say of the sample in their comments is the README\'s table', () => {
    const readme = read('scripts/plates/README.md')
    const rows = [...readme.matchAll(/^\| ([^|]+?) \| ([\d.]+) to ([\d.]+) \| ([\d.]+) to ([\d.]+) \| ([\d.]+) to ([\d.]+) \|$/gm)]
        .map(([, name, ...cells]) => ({ name, cells }))
    const plain = rows.find(row => row.name === 'the cut-out made twice as large plainly')?.cells
    const taken = rows.find(row => row.name.endsWith('(taken)'))?.cells
    const others = rows.filter(row => row.cells !== plain && row.cells !== taken).map(row => row.cells)
    assert.ok(plain && taken, 'the README\'s table of the sample has a row for the plain enlargement and one for the network that was taken')
    assert.equal(others.length, 3, 'and three for the networks that were not')
    const least = others.map(cells => cells[0]).sort((a, b) => a - b)[0]

    // A comment's lines as one line.
    const said = path => read(path).replace(/\n# /g, ' ')
    const cutter = said('scripts/plates/cut-plate.py')
    for (const words of [
        `the network that was taken came to ${taken[0]} to ${taken[1]} and to ${taken[2]} to ${taken[3]} there`,
        `three networks that were not taken to ${least} and more`,
        `twice as large first, to ${plain[3]} in its worst block`,
    ]) assert.ok(cutter.includes(words), `cut-plate.py does not say: ${words}`)
    // And the bounds stand where the comment says the sample puts them.
    const [, mean, worst] = /^SMALL_AGAIN = \{"mean": ([\d.]+), "worst": ([\d.]+)\}$/m.exec(read('scripts/plates/cut-plate.py')).map(Number)
    assert.ok(taken[1] < mean && least > mean, 'the bound on the mean is between the network that was taken and the others')
    assert.ok(taken[3] < worst && plain[3] < worst, 'the bound on the worst block is above the plain enlargement\'s and the taken network\'s')

    const upscaler = said('scripts/plates/upscale-plate.py')
    const under = /1 was not clearly sharper \(card \d+: ([\d.]+)\)/.exec(readme.replace(/\s+/g, ' '))?.[1]
    for (const words of [
        `on the sample of eight plates the network gave ${taken[4]} to ${taken[5]}`,
        `that stayed under the bound came to ${under}.`,
    ]) assert.ok(upscaler.includes(words), `upscale-plate.py does not say: ${words}`)
    const helps = Number(/^HELPS = ([\d.]+)$/m.exec(read('scripts/plates/upscale-plate.py'))[1])
    assert.ok(taken[4] >= helps && under < helps)
})
