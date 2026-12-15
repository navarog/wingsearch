// The plates of the historical-plates pack that were edited after the cut.
//
// Some plates are edited for the site once the cutter has cut them: a frame or a painted background is
// taken away, a straight cut edge fades to nothing. scripts/plates/style holds the tool that does it
// (plate_style.py), the masks it reads and the rules it works by. An edited plate says so in its record:
//
//   scripts/plates/records.json        "picture" stays what the cutter makes from the scan; "edit" holds
//                                      the outcome, the operations, the masks with their hashes, the words
//                                      the credit adds and the edited picture's size and hash
//   scripts/plates/style/masks         the masks, <card id>.<name>.png, 1-bit PNGs
//   src/assets/cards/birds-plates      the pack's file of an edited plate is its edited picture
//   src/assets/data/plates.json        "edited": what was done, in the tool's fixed words, for the credit
//
// What this test fails on, whatever is installed: a picture of the pack that is not its record's (an
// edited picture without an "edit", or an "edit" that pins another picture), a mask whose hash is not the
// record's, a mask no record names, a credit that is not what the operations make, an operation the pack
// does not take, and an edit on a plate whose scan is under a licence. Each of those is planted further
// down, in a copy of what was read, and has to be found.
//
// Whether an edited picture is what the tool makes from its scan, its operations and its masks needs the
// scans, which are not in the repository, and the cutter's three packages. With PLATES_FETCHED=<folder>
// set to where the fetched files are kept, and numpy, pillow and scipy installed in the versions of
// scripts/plates/requirements.txt, this test runs `plate_style.py check`, which makes every edited
// picture again and compares the bytes, and plants three faults for it in a copy of the pack.
//
// A removed background may keep a scene, or the water a swimming bird sits on, inside an oval. The tool's
// ground check holds such an oval in five ways, and the last part of this file tries each on two plates it
// draws itself, green and with its fault planted; that part needs the cutter's three packages and no scan.
//
// No model runs in any of this. The masks were made once, by scripts/plates/style/make_masks.py with a
// segmentation model, and are files of the repository; nothing here, in a build or in CI runs that step.
//
// Run it with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = path => readFileSync(join(root, path), 'utf8')
// The page that has the whole account of the plates, which the front README links to.
const PLATES_PAGE = 'docs/plates.md'
const json = path => JSON.parse(read(path))
const sha256 = data => createHash('sha256').update(data).digest('hex')
const numeric = (a, b) => Number(a) - Number(b)

const packDir = 'src/assets/cards/birds-plates'
const styleDir = 'scripts/plates/style'
const maskDir = `${styleDir}/masks`

// What the tool calls things. The words of a credit and their order are the tool's; the import writes
// them into plates.json from the operations, and the site prints them.
const CREDIT = 'Edited for Wingsearch: '
const WORDS = [['recut', 'recut'], ['frame removed', 'remove-frame'], ['background removed', 'remove-background'], ['edges softened', 'fade']]
// The outcomes that make a picture, and the operations each may have. "levels", the one operation of
// the tool that changes a colour, is not among them: the site says of its plates that nothing was recoloured.
const OUTCOMES = {
    fade: ['fade', 'remove-frame'],
    'remove-background': ['remove-background', 'fade', 'remove-frame'],
    recut: ['recut', 'remove-frame', 'remove-background', 'fade'],
}
const EDIT_KEYS = ['outcome', 'why', 'ops', 'masks', 'maskModel', 'prompts', 'credit', 'picture']
// The model the masks were made with, and its weights' SHA-256, as the folder's README gives them.
const MASK_MODEL = { name: 'HQ-SAM ViT-B', weights: '14a9d662cd6f5a9c2dba6d40ab0058d88d287e4a18fd6fdc6ad5fb1a3fdeaa57' }

// A ground patch that a removed background keeps has a soft rim, which is a softened edge too.
const wordsOf = ops => {
    const done = new Set(ops.flatMap(op => op.op === 'remove-background' && op.ground ? [op.op, 'fade'] : [op.op]))
    return WORDS.filter(([, op]) => done.has(op)).map(([words]) => words)
}

/** Everything the rule reads, so that a fault can be planted in a copy of it. */
const state = () => {
    const pack = Object.fromEntries(readdirSync(join(root, packDir)).filter(name => name.endsWith('.webp')).map(name => {
        const data = readFileSync(join(root, packDir, name))
        return [name.slice(0, -'.webp'.length), { bytes: data.length, sha256: sha256(data) }]
    }))
    const masks = Object.fromEntries(readdirSync(join(root, maskDir)).map(name => {
        const data = readFileSync(join(root, maskDir, name))
        // A PNG's header: the signature, then IHDR with the bit depth and the colour type at bytes 24 and 25.
        const oneBit = data.subarray(0, 8).toString('latin1') === '\x89PNG\r\n\x1a\n' && data[24] === 1 && data[25] === 0
        return [name, { sha256: sha256(data), oneBit }]
    }))
    return {
        records: json('scripts/plates/records.json').plates,
        held: Object.keys(json('scripts/plates/decisions.json').held).filter(id => id !== 'about'),
        credits: json('src/assets/data/plates.json').plates,
        pack,
        masks,
    }
}

/** What is wrong with the edited plates, as sentences that begin with the card's id or the file's name. */
const problems = ({ records, held, credits, pack, masks }) => {
    const found = []
    const named = new Set()
    for (const [id, plate] of Object.entries(records)) {
        const edit = plate.edit
        const file = pack[id]
        const same = (a, b) => a?.bytes === b?.bytes && a?.sha256 === b?.sha256

        // The pack's file: the cutter's picture, or, where the plate was edited, the edited picture.
        if (file && !edit && !same(file, plate.picture))
            found.push(`${id}: the pack's file is not the picture the cutter makes, and the record has no "edit": a picture that was edited after the cut needs its edit`)
        if (file && edit && !same(file, edit.picture))
            found.push(`${id}: the pack's file is not the edited picture the record pins ("edit.picture")`)
        if (!held.includes(id) && credits[id] && (credits[id].edited !== undefined) !== (edit !== undefined))
            found.push(`${id}: the credit ${edit ? 'does not say' : 'says'} that the plate was edited, and the record ${edit ? 'has' : 'has no'} "edit"`)
        if (!edit) continue

        const unknown = Object.keys(edit).filter(key => !EDIT_KEYS.includes(key))
        if (unknown.length) found.push(`${id}: "edit" has ${unknown.join(', ')}, which is no part of an edit`)
        if (!(edit.outcome in OUTCOMES)) found.push(`${id}: "edit.outcome" is ${edit.outcome}: an edit is a fade, a remove-background or a recut`)
        if (!edit.why?.trim()) found.push(`${id}: "edit.why": one sentence on what the picture needed`)
        const ops = Array.isArray(edit.ops) ? edit.ops : []
        if (ops.length === 0) found.push(`${id}: "edit.ops": an edit has operations`)
        for (const op of ops) {
            if (op.op === 'levels') found.push(`${id}: "edit.ops" has a levels operation, which changes the picture's colours: the pack takes no such plate`)
            else if (!(OUTCOMES[edit.outcome] ?? Object.values(OUTCOMES).flat()).includes(op.op))
                found.push(`${id}: "edit.ops": ${op.op} is not an operation of a ${edit.outcome}`)
        }
        if (same(edit.picture, plate.picture)) found.push(`${id}: "edit.picture" is the cutter's picture: an edit that changes nothing is no edit`)

        // The credit: the tool's words for the operations, in the tool's order, in the record and on the site.
        const words = wordsOf(ops)
        if (edit.credit !== CREDIT + words.join(', '))
            found.push(`${id}: "edit.credit" is "${edit.credit}", and the operations make "${CREDIT}${words.join(', ')}"`)
        if (credits[id] && JSON.stringify(credits[id].edited) !== JSON.stringify(words))
            found.push(`${id}: the credit the site shows says "${(credits[id].edited ?? []).join(', ')}", and the operations make "${words.join(', ')}"`)

        // The masks: each is a file of the masks folder with the hash its record pins, and each mask an
        // operation keeps is one the record has. A mask from the model names the model and its prompts.
        const theirs = edit.masks ?? {}
        for (const [name, mask] of Object.entries(theirs)) {
            const expected = `${id}.${name}.png`
            named.add(mask.file)
            if (mask.file !== expected) found.push(`${id}: "edit.masks.${name}.file" is ${mask.file}, not ${expected}`)
            else if (!masks[expected]) found.push(`${id}: ${maskDir}/${expected} is not there`)
            else if (masks[expected].sha256 !== mask.sha256) found.push(`${id}: ${maskDir}/${expected} is not the mask the record pins ("edit.masks.${name}.sha256")`)
            else if (!masks[expected].oneBit) found.push(`${id}: ${maskDir}/${expected} is not a 1-bit PNG`)
            if (!Array.isArray(edit.prompts?.[name]) || edit.prompts[name].length === 0)
                found.push(`${id}: "edit.prompts.${name}": the boxes and points the mask was made from`)
        }
        for (const kept of ops.flatMap(op => op.keep ?? []))
            if (!(kept in theirs)) found.push(`${id}: an operation keeps the mask "${kept}", and "edit.masks" has none of that name`)
        if (Object.keys(theirs).length > 0) {
            if (edit.maskModel?.name !== MASK_MODEL.name || edit.maskModel?.weights !== MASK_MODEL.weights)
                found.push(`${id}: "edit.maskModel": ${MASK_MODEL.name} and the SHA-256 of its weights, as ${styleDir}/README.md gives them`)
            // The mask step keeps nothing outside a prompt box and says how far the bird's mask ran along one.
            const cut = theirs.bird?.cut_at_box
            if (theirs.bird && !(cut && ['left', 'top', 'right', 'bottom'].every(side => Number.isFinite(cut[side]))))
                found.push(`${id}: "edit.masks.bird.cut_at_box": how far the bird's mask was cut at its prompt box, for each side`)
        }
    }
    for (const name of Object.keys(masks).sort())
        if (!named.has(name)) found.push(`${name}: a file in ${maskDir} that no record names`)
    return found
}

const now = state()
const edited = Object.keys(now.records).filter(id => now.records[id].edit).sort(numeric)

test('every edited plate has its edit, its masks and its credit, and no other picture of the pack was edited', () => {
    assert.deepEqual(problems(now), [])
    assert.ok(edited.length > 0, 'no plate of the pack is edited')
    // The cutter's picture of an edited plate is still in its record, and it is another picture.
    for (const id of edited) assert.notEqual(now.records[id].picture.sha256, now.records[id].edit.picture.sha256, id)
})

// Three plates were looked at when the first plates were edited and are good as they are. An unchanged
// plate has no edit, and its file is the file it was.
const AS_THEY_WERE = {
    498: { bird: 'Alpine Swift', bytes: 17302, sha256: 'bfa9c99eb451e33105e9af661419ea07152aa09955cbf9ab89846b90949b5f76' },
    6: { bird: 'American Crow', bytes: 46022, sha256: '57f1d9540cedcb61234b4198ae13823af6539b8dcf6bde59ed70b92835d84e3a' },
    11: { bird: 'American Robin', bytes: 22802, sha256: '83de25c6e7da0ca3bd49b12a142ddbd5e238bf6c8c8c65c35cc07f69d980a587' },
}

test('the three plates that were looked at and left as they are have no edit and are the files they were', () => {
    for (const [id, { bird, ...file }] of Object.entries(AS_THEY_WERE)) {
        assert.equal(now.records[id].bird, bird, id)
        assert.equal(now.records[id].edit, undefined, `${id} ${bird}: an edit`)
        assert.deepEqual(now.pack[id], file, `${id} ${bird}: not the file it was`)
        assert.deepEqual(now.records[id].picture, file, `${id} ${bird}: not the picture it was`)
        assert.equal(now.credits[id].edited, undefined, `${id} ${bird}: its credit says it was edited`)
    }
})

// Each thing the rule is there to catch, planted in a copy of what was read. A planted fault that is
// not found fails; so does one that is found for another reason than its own.
test('a planted fault is found: a picture without its edit, another picture, a mask, a credit, an operation', () => {
    const [first] = edited
    const withMasks = edited.find(id => Object.keys(now.records[id].edit.masks ?? {}).length > 0)
    assert.ok(withMasks, 'no edited plate has a mask')
    const [maskName] = Object.keys(now.records[withMasks].edit.masks)
    const maskFile = `${withMasks}.${maskName}.png`
    const unedited = Object.keys(now.records).find(id => !now.records[id].edit && now.pack[id])
    const licensed = Object.keys(now.records).find(id => now.records[id].licence && now.pack[id])
    const planted = (change, expected) => {
        const copy = structuredClone(now)
        change(copy)
        const found = problems(copy)
        assert.ok(found.length > 0, `not found: ${expected}`)
        assert.match(found.join('\n'), expected)
        return found
    }

    // An edited picture without an edit: the record's edit taken out, and an edited file put on a plate that has none.
    planted(({ records }) => { delete records[first].edit }, new RegExp(`^${first}: the pack's file is not the picture the cutter makes, and the record has no "edit"`, 'm'))
    planted(({ pack }) => { pack[unedited] = pack[first] }, new RegExp(`^${unedited}: the pack's file is not the picture the cutter makes, and the record has no "edit"`, 'm'))
    // An edit that pins another picture than the pack's file: the cutter's own picture left in the pack, and a changed pin.
    planted(({ pack, records }) => { pack[first] = records[first].picture }, new RegExp(`^${first}: the pack's file is not the edited picture the record pins`, 'm'))
    planted(({ records }) => { records[first].edit.picture.bytes += 1 }, new RegExp(`^${first}: the pack's file is not the edited picture the record pins`, 'm'))
    planted(({ records, pack }) => { records[first].edit.picture = records[first].picture; pack[first] = records[first].picture },
        new RegExp(`^${first}: "edit.picture" is the cutter's picture`, 'm'))
    // A mask: another file than the record pins, a file that is gone, a file no record names, and a mask an operation keeps and no record has.
    planted(({ masks }) => { masks[maskFile].sha256 = sha256('another mask') }, new RegExp(`^${withMasks}: ${maskDir}/${maskFile} is not the mask the record pins`, 'm'))
    planted(({ records }) => { records[withMasks].edit.masks[maskName].sha256 = sha256('another mask') }, new RegExp(`^${withMasks}: ${maskDir}/${maskFile} is not the mask the record pins`, 'm'))
    planted(({ masks }) => { delete masks[maskFile] }, new RegExp(`^${withMasks}: ${maskDir}/${maskFile} is not there`, 'm'))
    planted(({ masks }) => { masks['9999.bird.png'] = masks[maskFile] }, /^9999\.bird\.png: a file in scripts\/plates\/style\/masks that no record names/m)
    planted(({ masks }) => { masks[maskFile].oneBit = false }, new RegExp(`^${withMasks}: ${maskDir}/${maskFile} is not a 1-bit PNG`, 'm'))
    planted(({ records }) => { records[first].edit.ops.push({ op: 'remove-background', keep: ['shadow'] }) }, new RegExp(`^${first}: an operation keeps the mask "shadow"`, 'm'))
    planted(({ records }) => { delete records[withMasks].edit.maskModel }, new RegExp(`^${withMasks}: "edit.maskModel"`, 'm'))
    planted(({ records }) => { delete records[withMasks].edit.prompts[maskName] }, new RegExp(`^${withMasks}: "edit.prompts.${maskName}"`, 'm'))
    // A credit that is not what the operations make: in the record, on the site, and an operation added without its words.
    planted(({ records }) => { records[first].edit.credit = `${CREDIT}background removed` }, new RegExp(`^${first}: "edit.credit" is "Edited for Wingsearch: background removed", and the operations make`, 'm'))
    planted(({ credits }) => { credits[first].edited = ['recut'] }, new RegExp(`^${first}: the credit the site shows says "recut", and the operations make`, 'm'))
    planted(({ credits }) => { delete credits[first].edited }, new RegExp(`^${first}: the credit does not say that the plate was edited`, 'm'))
    planted(({ credits }) => { credits[unedited].edited = ['edges softened'] }, new RegExp(`^${unedited}: the credit says that the plate was edited, and the record has no "edit"`, 'm'))
    planted(({ records }) => { records[first].edit.ops.unshift({ op: 'remove-frame', box: [0, 0, 10, 10] }) }, new RegExp(`^${first}: "edit.credit" is `, 'm'))
    // What the pack does not take: a change of colour, an outcome that makes no picture.
    planted(({ records }) => { records[first].edit.ops.push({ op: 'levels', white: [240, 236, 220] }) }, new RegExp(`^${first}: "edit.ops" has a levels operation`, 'm'))
    planted(({ records }) => { records[first].edit.outcome = 'no-change' }, new RegExp(`^${first}: "edit.outcome" is no-change`, 'm'))
    planted(({ records }) => { records[first].edit.checks = {} }, new RegExp(`^${first}: "edit" has checks, which is no part of an edit`, 'm'))
    // A plate under a licence that asks for credit may be edited as any other may (since 9 December 2026): the
    // rules above hold it like every edited plate, and a change of colour is found on it too.
    assert.ok(licensed, 'no plate of the pack is under a licence')
    const asEdited = ({ records, pack, credits }) => {
        records[licensed].edit = structuredClone(records[first].edit)
        for (const mask of Object.values(records[licensed].edit.masks ?? {})) mask.file = mask.file.replace(/^\d+\./, `${licensed}.`)
        pack[licensed] = records[licensed].edit.picture
        credits[licensed].edited = credits[first].edited
    }
    const withALicence = structuredClone(now)
    asEdited(withALicence)
    assert.deepEqual(problems(withALicence).filter(line => line.startsWith(`${licensed}: `) && !/scripts\/plates\/style\/masks/.test(line)), [],
        'an edit beside a licence is a fault to this test')
    planted(state => { asEdited(state); state.records[licensed].edit.ops.push({ op: 'levels', white: [240, 236, 220] }) },
        new RegExp(`^${licensed}: "edit.ops" has a levels operation`, 'm'))
})

// ---- The import, which writes the credit -------------------------------------------------------------
//
// scripts/plates/import-plates.py holds the form of an edit by itself, and writes "edited" into
// plates.json. It reads no mask and no scan. Here it is run on one edited plate of the pack, as it is
// and with each fault in turn; the message has to name the field.
const python = process.env.PYTHON || 'python3'
const hasPython = spawnSync(python, ['--version']).status === 0
const needsPython = { skip: !hasPython && !process.env.CI && `needs ${python}` }

const importOf = (records, { mode = ['--list'], pictures = join(root, packDir) } = {}) => {
    const folder = mkdtempSync(join(tmpdir(), 'plate-style-'))
    try {
        writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: records }))
        writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: {} }))
        const run = spawnSync(python, ['scripts/plates/import-plates.py', ...mode, '--records', join(folder, 'records.json'),
            '--decisions', join(folder, 'decisions.json'), '--pictures', pictures, '--out', join(folder, 'out')], { cwd: root, encoding: 'utf8' })
        const written = run.status === 0 && mode.length === 0 ? JSON.parse(readFileSync(join(folder, 'out/data/plates.json'), 'utf8')).plates : undefined
        return { ...run, written }
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
}

test('the import takes an edited plate, writes what was done into its credit, and refuses an edit that is not whole', needsPython, () => {
    const id = edited.find(key => now.records[key].edit.ops.length > 1) ?? edited[0]
    const plate = now.records[id]
    const good = importOf({ [id]: plate }, { mode: [] })
    assert.equal(good.status, 0, good.stderr)
    assert.deepEqual(good.written[id].edited, wordsOf(plate.edit.ops))
    assert.match(good.stderr, /^1 plates pass: .*; 1 edited; /m)

    const refused = (change, expected) => {
        const changed = structuredClone(plate)
        change(changed)
        const run = importOf({ [id]: changed })
        assert.notEqual(run.status, 0, `passed: ${expected}`)
        assert.match(run.stderr, expected)
    }
    // An edited picture without its edit, and an edit whose picture is not the pack's file.
    refused(record => { delete record.edit }, new RegExp(`^${id} [^\\n]*"picture": the size and SHA-256 are not those of the picture file \\(a picture that was edited after the cut needs its "edit"\\)`, 'm'))
    refused(record => { record.edit.picture.bytes += 1 }, new RegExp(`^${id} [^\\n]*"edit\\.picture": the size and SHA-256 are not those of the picture file`, 'm'))
    // A credit that is not what the operations make.
    refused(record => { record.edit.credit = `${CREDIT}recut` }, new RegExp(`^${id} [^\\n]*"edit\\.credit": "${CREDIT}${wordsOf(plate.edit.ops).join(', ')}", which is what the operations did`, 'm'))
    refused(record => { record.edit.ops = [{ op: 'fade', edge: 'bottom', width: 28 }, { op: 'levels', white: [240, 236, 220] }] }, new RegExp(`^${id} [^\\n]*"edit\\.ops": [^\\n]*levels`, 'm'))
    refused(record => { record.edit.outcome = 'hold' }, new RegExp(`^${id} [^\\n]*"edit\\.outcome"`, 'm'))
    refused(record => { delete record.edit.why }, new RegExp(`^${id} [^\\n]*"edit\\.why"`, 'm'))
    refused(record => { record.edit.masks = { bird: { file: 'bird.png', sha256: 'none' } } }, new RegExp(`^${id} [^\\n]*"edit\\.masks"`, 'm'))
    // A plate under a licence that asks for credit is edited as any other is: the import takes this plate's edit on
    // a licensed plate's record, with the edited picture as the pack's file, and writes what was done into its credit,
    // which the site says in the licence's own line. A change of colour is refused on it as on every plate.
    const licensed = Object.keys(now.records).find(key => now.records[key].licence && now.pack[key])
    const masks = Object.fromEntries(Object.entries(plate.edit.masks ?? {}).map(([name, mask]) => [name, { ...mask, file: mask.file.replace(/^\d+\./, `${licensed}.`) }]))
    const underLicence = { ...now.records[licensed], edit: { ...structuredClone(plate.edit), masks, picture: now.records[licensed].picture } }
    const taken = importOf({ [licensed]: underLicence }, { mode: [] })
    assert.equal(taken.status, 0, taken.stderr)
    assert.deepEqual(taken.written[licensed].edited, wordsOf(plate.edit.ops))
    assert.deepEqual(taken.written[licensed].licence, now.credits[licensed].licence, 'the licence\'s entry is what it was')
    const recoloured = structuredClone(underLicence)
    recoloured.edit.ops.push({ op: 'levels', white: [240, 236, 220] })
    assert.match(importOf({ [licensed]: recoloured }).stderr, new RegExp(`^${licensed} [^\\n]*"edit\\.ops": [^\\n]*levels`, 'm'))
})

// ---- The tool ----------------------------------------------------------------------------------------
//
// What makes an edited picture is plain code: plate_style.py, with the pack's cutter loaded as a module.
// It can ask no server and has no model in it. make_masks.py is the one file that runs a model, by hand,
// and what it writes is masks and a record; its weights and the model's code are not in the repository.
const importsOf = source => [...new Set([...source.matchAll(/^\s*(?:import\s+([\w.]+)|from\s+([\w.]+)\s+import\b)/gm)].map(match => match[1] ?? match[2]))].sort()
const MODEL_WORDS = /\btorch\b|segment_anything|\bonnx|tensorflow|diffusers|transformers|\.predict\(|\.generate\(|sam_model_registry/

test('the tool that edits a picture is plain code with the cutter loaded into it, and only the mask step names a model', () => {
    const style = read(`${styleDir}/plate_style.py`)
    assert.deepEqual(importsOf(style), ['PIL', 'argparse', 'contextlib', 'hashlib', 'importlib.util', 'io', 'json', 'numpy', 'pathlib', 'scipy', 'sys'])
    assert.doesNotMatch(style, /__import__|urlopen|requests|curl|wget|subprocess|socket/)
    assert.doesNotMatch(style, MODEL_WORDS)
    // importlib is there for one thing: the pack's cutter, which is loaded from its own file and not copied.
    assert.deepEqual([...style.matchAll(/spec_from_file_location\(([^\n]*)/g)].map(match => match[1]), ['"cut_plate", PLATES / "cut-plate.py")'])
    assert.equal(existsSync(join(root, styleDir, 'cut-plate.py')) || existsSync(join(root, styleDir, 'cut_plate.py')), false, 'a second copy of the cutter')
    // It never mirrors a picture, and the one resampling it does is the scaling to the card.
    assert.doesNotMatch(style, /FLIP_|ImageOps|TRANSVERSE|\.mirror\(/)

    const view = read(`${styleDir}/plate_view.py`)
    assert.deepEqual(importsOf(view), ['PIL', 'argparse', 'io', 'json', 'math', 'numpy', 'pathlib', 'plate_style', 'scipy', 'sys'])
    assert.doesNotMatch(view, /__import__|importlib|urlopen|requests|curl|wget|subprocess|socket/)
    assert.doesNotMatch(view, MODEL_WORDS)

    // The mask step: the model is imported inside the one function that loads it, its weights are a file
    // named on the command line and pinned by hash, and the only pictures it saves are 1-bit masks.
    const masks = read(`${styleDir}/make_masks.py`)
    assert.deepEqual(importsOf(masks), ['PIL', 'argparse', 'hashlib', 'json', 'numpy', 'pathlib', 'scipy', 'segment_anything_hq', 'sys', 'torch'])
    assert.doesNotMatch(masks, /__import__|importlib|urlopen|requests|curl|wget|subprocess|socket|from_pretrained|hf_hub_download/)
    assert.match(masks, new RegExp(`^WEIGHTS_SHA256 = "${MASK_MODEL.weights}"$`, 'm'))
    assert.match(masks, /weights_only=True/)
    assert.deepEqual([...masks.matchAll(/\.save\(([^\n]*)/g)].map(match => match[1]), ['record_path.with_name(file), optimize=False)'])
    assert.match(masks, /Image\.fromarray\(total\)\.convert\("1"\)\.save\(/)
    assert.ok(read(`${styleDir}/README.md`).includes(MASK_MODEL.weights), 'the README no longer gives the SHA-256 of the weights')

    // Nothing else under scripts/plates names a model, but for the upscaler's script: that one enlarges the cut of a
    // plate whose scan is small, makes no picture of the pack today, and is held by test/plates-large.test.mjs
    // (it reads its weights as numbers only and reaches nothing but the cutter). And nothing that a build, a test
    // run or CI installs or runs names the mask step or what it needs.
    const others = readdirSync(join(root, 'scripts/plates'), { recursive: true }).map(String)
        .filter(name => /\.(?:py|mjs|sh)$/.test(name) && !name.endsWith('make_masks.py') && !name.endsWith('test_plate_style.py')
            && name !== 'upscale-plate.py')
    assert.ok(others.length > 5)
    for (const name of others) assert.doesNotMatch(read(`scripts/plates/${name}`), MODEL_WORDS, `scripts/plates/${name}`)
    const workflows = readdirSync(join(root, '.github/workflows')).map(name => read(`.github/workflows/${name}`))
    // What a requirements file asks for is its lines that are not notes.
    const asked = path => read(path).split('\n').filter(line => !line.trimStart().startsWith('#')).join('\n')
    for (const text of [read('package.json'), asked('scripts/requirements.txt'), asked('scripts/plates/requirements.txt'), ...workflows])
        assert.doesNotMatch(text, /make_masks|requirements-mask|segment-anything|\btorch/)
})

test('the folder holds the tool, the rules and the masks, and no weights or model code', () => {
    const files = readdirSync(join(root, styleDir), { recursive: true }).map(String).filter(name => statSync(join(root, styleDir, name)).isFile())
    const kinds = name => name.startsWith('masks/') ? /^masks\/[1-9]\d*\.[a-z]+\.png$/.test(name) : /^[\w-]+\.(?:py|md|txt)$/.test(name)
    assert.deepEqual(files.filter(name => !kinds(name)), [], 'a file of another kind')
    assert.deepEqual(files.filter(name => name.endsWith('.py')).sort(), ['make_masks.py', 'plate_style.py', 'plate_view.py', 'test_plate_style.py'])
    // The weights are 379 MB and a mask is a few kB: nothing here is large.
    for (const name of files) assert.ok(statSync(join(root, styleDir, name)).size < 200_000, `${name} is large`)
})

test('the tool\'s tests and the README\'s commands leave no bytecode beside the tool', () => {
    // Python writes a __pycache__ beside a module it loads. git ignores such a folder and the test above does not:
    // after a run of the tool's tests that left one, it failed on "a file of another kind". The tests start the tool
    // and its viewer as child processes, and the README's commands load the tool as a module.
    const tests = read(`${styleDir}/test_plate_style.py`)
    assert.match(tests, /^PYTHON = \[sys\.executable, "-B"\]$/m, 'the Python the tests start a child with')
    assert.equal(tests.match(/sys\.executable/g).length, 1, 'a child is started with another Python than PYTHON, which has -B')
    const started = [...tests.matchAll(/subprocess\.\w+\(\s*\[\s*([^,\]]+)/g)].map(match => match[1])
    assert.ok(started.length >= 3, 'the children the tests start were not found')
    assert.deepEqual(started.filter(first => first !== '*PYTHON'), [], 'a child that is started without -B')

    const commands = read(`${styleDir}/README.md`).match(/```sh\nS=scripts\/plates\/style\n(.*?)\n```/s)
    assert.ok(commands, 'the README\'s block of commands was not found')
    const lines = commands[1].split('\n')
    const first = lines.findIndex(line => /^(?:cd \S+ && )?python\b/.test(line))
    const set = lines.findIndex(line => /^export PYTHONDONTWRITEBYTECODE=1(?:\s|$)/.test(line))
    assert.ok(first > 0, 'the README\'s first command that starts Python was not found')
    assert.ok(set >= 0 && set < first, 'the README starts Python before it has said that no bytecode is written')
})

// The tool's files point a reader to its notes by their file names (the rules, the two READMEs). A
// name that is no file of the repository leaves that reader with nothing: the tool once said that
// a `SPEC.md` has where its limits come from, and no folder has such a file.
test('a note that a file of the tool names is a file of the repository', () => {
    const files = readdirSync(join(root, styleDir)).filter(name => /\.(?:py|md|txt)$/.test(name))
    const named = files.flatMap(file => [...read(`${styleDir}/${file}`).matchAll(/[\w./-]*[\w-]\.md\b/g)].map(match => [file, match[0]]))
    assert.ok(named.some(([file, name]) => file === 'plate_style.py' && name === 'RULES.md'), 'the tool no longer says where its limits come from')
    // Beside the file, by its place from there (../README.md), or by its path from the root.
    const there = name => [styleDir, ''].some(folder => existsSync(join(root, folder, name)))
    assert.deepEqual(named.filter(([, name]) => !there(name)).map(([file, name]) => `${file} names ${name}, which is not there`), [])
})

// The words a credit adds are written in three places that cannot read each other: the tool, the
// import, and the site's strings. They are the same words in the same order.
test('the tool, the import and the site have the same words for what was done, in the same order', () => {
    const style = read(`${styleDir}/plate_style.py`)
    assert.match(style, new RegExp(`^CREDIT = "${CREDIT}"$`, 'm'))
    const tool = [...style.slice(style.indexOf('def credit_words'), style.indexOf('def edit(')).matchAll(/\("([a-z ]+)", /g)].map(match => match[1])
    assert.deepEqual(tool, [...WORDS.map(([words]) => words), 'levels matched'])
    const theImport = read('scripts/plates/import-plates.py')
    assert.match(theImport, new RegExp(`^EDITED = '${CREDIT}'$`, 'm'))
    const table = /^EDITED_WORDS = \(((?:[^\n]*\n)*?[^\n]*)\)\n\n/m.exec(theImport)?.[1] ?? ''
    assert.deepEqual([...table.matchAll(/\('([a-z ]+)', '([a-z-]+)'\)/g)].map(match => [match[1], match[2]]), WORDS)
    assert.doesNotMatch(table, /levels/)
    // The site: the line and the words are keys of the translation sheets, so each is written out in
    // the service that puts the line together, and listed in strings.json in the same order.
    const service = read('src/app/plates/plates.service.ts')
    assert.match(service, new RegExp(`^export const EDITED_LINE = '${CREDIT}\\{what\\}'$`, 'm'))
    const site = /^export const EDITED_WORDS = \[([^\]\n]*)\]$/m.exec(service)?.[1] ?? ''
    assert.deepEqual([...site.matchAll(/'([a-z ]+)'/g)].map(match => match[1]), WORDS.map(([words]) => words))
    const listed = Object.keys(json('scripts/plates/strings.json').strings)
    assert.deepEqual(listed.slice(listed.indexOf(`${CREDIT}{what}`)).slice(0, 1 + WORDS.length), [`${CREDIT}{what}`, ...WORDS.map(([words]) => words)])
})

// The list of all credits tells a visitor what was done to some plates and how. Each of its
// sentences is about the pack, so the records are held to it here: a plate that is edited in
// another way, or a background that was taken away without the bird's mask, fails until the
// sentence says so (scripts/plates/strings.json, and its key in the credits list).
test('what the list of all credits says about the edited plates is true of them', () => {
    const strings = Object.keys(json('scripts/plates/strings.json').strings)
    const says = words => assert.ok(strings.some(string => string.includes(words)), `no string says "${words}"`)
    const done = Object.fromEntries(edited.map(id => [id, wordsOf(now.records[id].edit.ops)]))
    assert.ok(edited.length > 0, 'the list speaks of edited plates, and the pack has none')

    // "Each was cut to the card from the scan or the picture its credit links to. On some, this site
    // cut the plate again, took away a frame or a painted background, or softened a cut edge; the
    // credit of such a plate says so."
    // The four words a credit can add are the four things the sentence names, and each is true of
    // a plate. A plate that was only cut again is one of them: until the sentence named a new cut,
    // every edited plate had to have one of the other three.
    says('Each was cut to the card from the scan or the picture its credit links to. On some, this site cut the plate again, took away a frame or a painted background, '
        + 'or softened a cut edge; the credit of such a plate says so.')
    const named = ['recut', 'frame removed', 'background removed', 'edges softened']
    assert.deepEqual(named, WORDS.map(([words]) => words), 'the list names other things than a credit can say')
    for (const id of edited) {
        assert.deepEqual(done[id].filter(words => !named.includes(words)), [], `${id}: edited in a way the list does not name`)
        assert.ok(done[id].length > 0, `${id}: an edited plate to which nothing was done`)
        assert.deepEqual(now.credits[id]?.edited ?? (now.held.includes(id) ? done[id] : undefined), done[id], `${id}: its credit does not say so`)
    }
    for (const words of named)
        assert.ok(edited.some(id => done[id].includes(words)), `the list says "${words}" of some plate, and it is true of none`)

    // "Where a background was taken away, a program marked the bird's outline and plain code
    // removed the rest." The program's outline is the mask named "bird", which the record pins
    // with the model that made it and the boxes and points it was made from (the rule above holds
    // those); the operation that takes the background away keeps it, and what the operation does
    // with it is the tool's plain code (the test of the tool's imports above).
    says("Where a background was taken away, a program marked the bird's outline and plain code removed the rest.")
    // One kind of operation keeps no mask: inside a small rectangle that the record names, where the program's
    // outline took a piece of the scene with the bird, plain code clears that piece as well. Such a plate has an
    // operation that keeps the bird's mask too, the rectangle is a small part of the scan, and the plates are named
    // here, so that the next one is looked at: the Wood Stork's (card 256), a piece of bank under the tip of a toe.
    const clearsARectangle = op => op.keep?.length === 0 && Array.isArray(op.region) && op.region.length === 4 && !op.ground && !op.take
    const CLEARED = ['256']
    const withARectangle = edited.filter(id => now.records[id].edit.ops.some(op => op.op === 'remove-background' && clearsARectangle(op)))
    assert.deepEqual(withARectangle, CLEARED, 'the plates with a rectangle that plain code cleared inside the program\'s outline')
    for (const id of withARectangle) {
        const { ops, masks } = now.records[id].edit
        assert.ok(ops.some(op => op.op === 'remove-background' && op.keep?.includes('bird')), `${id}: no operation keeps the bird's mask`)
        for (const { region: [left, top, right, bottom] } of ops.filter(clearsARectangle))
            assert.ok((right - left) * (bottom - top) < masks.bird.pixels / 100, `${id}: the cleared rectangle is no small part of the bird's mask`)
    }
    for (const id of edited) {
        const edit = now.records[id].edit
        for (const op of edit.ops.filter(op => op.op === 'remove-background')) {
            assert.ok(op.keep?.includes('bird') || clearsARectangle(op), `${id}: a background was taken away without the bird's mask`)
            assert.ok(edit.masks?.bird && edit.maskModel?.name === MASK_MODEL.name && edit.prompts?.bird?.length > 0,
                `${id}: the bird's mask is not one the record says a program made`)
        }
    }

    // The sentence speaks of the outline only where a background was taken away. The guide says the
    // rest: a plate whose edge only fades uses the bird's mask as well, to keep the fade off the bird.
    // It says so of no number of plates, because the number moves with every plate that is edited,
    // and it is true of each such plate: its record pins the bird's mask. The guide says that the
    // folder's README says it too, and the README does.
    const guide = read('CLAUDE.md')
    assert.match(guide, /A plate whose perch or ground only fades uses the bird's mask as well, to keep the fade off the bird/)
    assert.doesNotMatch(guide, /\b(?:two|\d+) plates whose perch only fades\b/, 'CLAUDE.md counts the plates whose edge only fades')
    assert.match(read('scripts/plates/README.md').replace(/\s+/g, ' '),
        /A `fade` reads the bird's mask as well, also on a plate where nothing else is taken away/,
        'scripts/plates/README.md does not say that a fade reads the bird\'s mask')
    for (const id of edited) {
        const edit = now.records[id].edit
        if (edit.ops.some(op => op.op === 'fade') && !edit.ops.some(op => op.op === 'remove-background'))
            assert.ok(edit.masks?.bird, `${id}: an edge fades and the edit names no mask of the bird`)
    }

    // "Nothing was drawn, filled, repainted, recoloured or mirrored." An edit is made of the tool's
    // operations and of nothing else, and the pack takes all of them but the one that changes a
    // colour. With the scans at hand the tool's own check holds each picture to its scan's pixels
    // (the last two tests); here the operations are held to the list.
    says('Nothing was drawn, filled, repainted, recoloured or mirrored.')
    assert.match(read(`${styleDir}/plate_style.py`), /^OPS = \("recut", "remove-frame", "remove-background", "fade", "levels"\)$/m)
    for (const id of edited)
        assert.deepEqual(now.records[id].edit.ops.map(op => op.op).filter(op => !WORDS.some(([, known]) => known === op)), [], `${id}: an operation the pack does not take`)
})

// The front README says that plates were edited, and the folder's README says which. They are the
// pack's. The front README gives no number of them: every batch of edits would have to change it,
// and two batches that are made side by side would change the same word.
test('the plates the READMEs name as edited are the edited plates of the pack, each with the words its credit adds', () => {
    const shown = edited.filter(id => !now.held.includes(id))
    const front = /\. (\w+) were then edited for the site: /.exec(read(PLATES_PAGE))?.[1]
    assert.equal(front, shown.length ? 'Some' : undefined, `${PLATES_PAGE}: that plates were edited for the site, without their number`)

    const readme = read('scripts/plates/README.md')
    const section = readme.slice(readme.indexOf('\n## The edit\n'), readme.indexOf('\n## The frame on a card\'s page\n'))
    const rows = [...section.matchAll(/^\| [^|(]+ \((\d+)\) \|[^|]*\| ([a-z, ]+) \|$/gm)].map(match => [match[1], match[2]])
    assert.deepEqual(rows.sort(([a], [b]) => numeric(a, b)), edited.map(id => [id, wordsOf(now.records[id].edit.ops).join(', ')]),
        'scripts/plates/README.md, the table of the plates that were edited')
    for (const id of Object.keys(AS_THEY_WERE))
        assert.match(section, new RegExp(`\\(${id}\\)`), `scripts/plates/README.md no longer names the plate ${id} that was left as it is`)
})

// The folder's README and CLAUDE.md say, in one sentence each, how many plates from Wikimedia Commons
// whose bird stood in a painted scene have had that scene taken away since. Every batch of edits
// moves that number and nothing else read it, so it is held to the records here: the edited plates
// of the pack from that source from which a background was taken away. It is written as a word or
// in figures.
const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
    'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const inWords = n => n < 20 ? SMALL[n]
    : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? `-${SMALL[n % 10]}` : '')
    : `${SMALL[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${inWords(n % 100)}` : ''}`

test('the number of plates the notes say have had their painted scene taken away is the records\'', () => {
    const taken = edited.filter(id => !now.held.includes(id) && now.records[id].source.name === 'Wikimedia Commons'
        && now.records[id].edit.ops.some(op => op.op === 'remove-background'))
    assert.ok(taken.length > 0 && taken.length < 1000, 'the sentence is about plates whose background was taken away, and the pack has none')
    for (const file of ['scripts/plates/README.md', 'CLAUDE.md']) {
        const said = [...read(file).replace(/\s+/g, ' ').matchAll(/([A-Za-z0-9 -]+) plates of that kind have had their scene taken away/g)]
            .map(match => match[1].trim().toLowerCase())
        assert.equal(said.length, 1, `${file}: one sentence says how many plates have had their scene taken away`)
        assert.ok([inWords(taken.length), String(taken.length)].includes(said[0]),
            `${file} says "${said[0]}" plates have had their scene taken away; ${taken.length} edited plates from Wikimedia Commons `
            + `have had a background taken away (${taken.join(', ')})`)
    }
})

// The same two texts go on to the plates from books: "… plates from books had their scene taken away the same way:"
// in the folder's README, each plate with its card, and "So have … plates from books," in CLAUDE.md, each by its
// bird. The number is the number of the plates the sentence names, each a leaf of a book whose edit took a background
// away, and the two texts name the same plates. A plate that is held back later keeps its name there, so the number
// is the names' and not the pack's. A plate once came into both sentences with its name and without the number, and
// nothing read either.
const fromBooksProblems = (guide, notes) => {
    const ofABook = id => now.records[id] && now.records[id].source.name === 'Internet Archive'
        && now.records[id].edit && now.records[id].edit.ops.some(op => op.op === 'remove-background')
    const inGuide = guide.replace(/\s+/g, ' ').match(/([A-Z][a-z-]+|\d+) plates from books had their scene taken away the same way: (.*?); and the rows of two more plates from books/)
    const inNotes = notes.replace(/\s+/g, ' ').match(/So have ([a-z-]+|\d+) plates from books, (.*?), and a painted landscape and a block of painted water were taken away from two more/)
    if (!inGuide || !inNotes) return [`${inGuide ? 'CLAUDE.md' : 'scripts/plates/README.md'} does not say how many plates from books have had their scene taken away`]
    const cards = [...inGuide[2].matchAll(/the ([A-Z][A-Za-zāō' -]+?) \((\d+)\)/g)].map(([, bird, id]) => ({ id, bird }))
    const birds = inNotes[2].split(/, | and /).map(name => name.replace(/^the /, '').replace(/'s$/, ''))
    const count = said => [inWords(said), String(said)]
    return [
        ...(count(cards.length).includes(inGuide[1].toLowerCase()) ? [] : [`scripts/plates/README.md says "${inGuide[1]}" plates from books and names ${cards.length}`]),
        ...(count(birds.length).includes(inNotes[1].toLowerCase()) ? [] : [`CLAUDE.md says "${inNotes[1]}" plates from books and names ${birds.length}`]),
        ...cards.filter(({ id, bird }) => !ofABook(id) || now.records[id].bird !== bird)
            .map(({ id, bird }) => `scripts/plates/README.md names the ${bird} (${id}), which is no plate from a book of that name whose edit took a background away`),
        ...birds.filter(bird => !cards.some(card => card.bird === bird)).map(bird => `CLAUDE.md names the ${bird}'s, and the folder's README does not`),
        ...cards.filter(({ bird }) => !birds.includes(bird)).map(({ bird }) => `the folder's README names the ${bird}, and CLAUDE.md does not`),
    ]
}
test('the plates from books the notes say have had their scene taken away are the plates each sentence names', () => {
    const [guide, notes] = [read('scripts/plates/README.md'), read('CLAUDE.md')]
    assert.deepEqual(fromBooksProblems(guide, notes), [])
    const said = guide.replace(/\s+/g, ' ').match(/([A-Z][a-z-]+|\d+) plates from books had their scene taken away the same way: /)
    // the number that the sentence's word names, as inWords() writes one: twenty and more are no words of SMALL
    const named = Array.from({ length: 100 }, (_, n) => inWords(n)).indexOf(said[1].toLowerCase())
    assert.ok(named >= 10, 'the sentence names ten plates or more, by a word')
    // And the rule can fail: with the number one short, as it once stood, in either text; with a name less in one
    // text; and with a plate that is no plate from a book.
    const fewer = inWords(named - 1)
    const Fewer = fewer[0].toUpperCase() + fewer.slice(1)
    const short = text => text.replace(/\s+/g, ' ').replace(`${said[1]} plates from books had their scene`, `${Fewer} plates from books had their scene`)
        .replace(`So have ${said[1].toLowerCase()} plates from books,`, `So have ${fewer} plates from books,`)
    assert.notEqual(short(guide), guide.replace(/\s+/g, ' '))
    assert.notEqual(short(notes), notes.replace(/\s+/g, ' '))
    assert.deepEqual(fromBooksProblems(short(guide), notes), [`scripts/plates/README.md says "${Fewer}" plates from books and names ${named}`])
    assert.deepEqual(fromBooksProblems(guide, short(notes)), [`CLAUDE.md says "${fewer}" plates from books and names ${named}`])
    const flat = notes.replace(/\s+/g, ' ')
    assert.ok(flat.includes("the Tundra Swan's, "))
    assert.deepEqual(fromBooksProblems(guide, flat.replace("the Tundra Swan's, ", '')),
        [`CLAUDE.md says "${said[1].toLowerCase()}" plates from books and names ${named - 1}`, "the folder's README names the Tundra Swan, and CLAUDE.md does not"])
    assert.match(fromBooksProblems(guide.replace(/\s+/g, ' ').replace('the Tundra Swan (567)', 'the Acorn Woodpecker (2)'), notes).join('\n'),
        /names the Acorn Woodpecker \(2\), which is no plate from a book of that name whose edit took a background away/)
})

// The rules' fade is 28 pixels of the card wide. A plate may have a wider one on an edge where 28 does
// not give what the rules ask for, and its row of the README's table then names the width, so that a
// reader of the table knows which plates depart from the rule, and by how much.
const FADE = 28
const fadeProblems = (readme, records) => {
    const section = readme.slice(readme.indexOf('\n## The edit\n'), readme.indexOf('\n## The frame on a card\'s page\n'))
    const found = []
    for (const id of Object.keys(records).filter(id => records[id].edit)) {
        const row = new RegExp(`^\\| [^|(]+ \\(${id}\\) \\|([^|]*)\\|`, 'm').exec(section)?.[1] ?? ''
        const said = [...row.matchAll(/over (\d+) pixels of the card/g)].map(match => Number(match[1])).filter(width => width !== FADE)
        const has = [...new Set(records[id].edit.ops.filter(op => op.op === 'fade' && op.width !== FADE).map(op => op.width))]
        for (const width of has)
            if (!said.includes(width)) found.push(`${id} ${records[id].bird}: a fade over ${width} pixels of the card, which its row of the table does not name`)
        for (const width of said)
            if (!has.includes(width)) found.push(`${id} ${records[id].bird}: its row of the table names a fade over ${width} pixels of the card, which it does not have`)
    }
    return found
}

test('a fade is 28 pixels of the card wide, and a plate with another width names it in its row of the README\'s table', () => {
    const readme = read('scripts/plates/README.md')
    assert.deepEqual(fadeProblems(readme, now.records), [])
    assert.match(readme.replace(/\s+/g, ' '), new RegExp(`fades to nothing over ${FADE} pixels of the card, or over a width that the plate's row of the table below names`),
        'scripts/plates/README.md no longer says how wide a fade is')

    // The rule finds a wider fade that no row names, and a row that names a width its plate does not have.
    const id = edited.find(id => now.records[id].edit.ops.some(op => op.op === 'fade' && op.width === FADE))
    const wider = structuredClone(now.records)
    wider[id].edit.ops.find(op => op.op === 'fade').width = 60
    assert.deepEqual(fadeProblems(readme, wider), [`${id} ${now.records[id].bird}: a fade over 60 pixels of the card, which its row of the table does not name`])
    const row = new RegExp(`^(\\| [^|(]+ \\(${id}\\) \\|[^|]*)(\\|)`, 'm')
    assert.deepEqual(fadeProblems(readme.replace(row, '$1, over 60 pixels of the card $2'), now.records),
        [`${id} ${now.records[id].bird}: its row of the table names a fade over 60 pixels of the card, which it does not have`])
})

// A fade never reaches the bird: the tool makes none without the bird's mask, also on a plate where nothing
// else is taken away. The list of credits speaks of the program that marked a bird's outline only where a
// background was taken away, so the notes say the rest, and say it of no number of plates.
const fadeMaskProblems = records => Object.entries(records)
    .filter(([, plate]) => plate.edit?.ops.some(op => op.op === 'fade') && !plate.edit.masks?.bird)
    .map(([id, plate]) => `${id} ${plate.bird}: an edge fades and the edit names no mask of the bird`)

test('a plate with an edge that fades has the bird\'s mask, and the notes say that a fade reads it', () => {
    assert.deepEqual(fadeMaskProblems(now.records), [])
    assert.match(read('scripts/plates/README.md').replace(/\s+/g, ' '),
        /A `fade` reads the bird's mask as well, also on a plate where nothing else is taken away/,
        'scripts/plates/README.md no longer says that a fade reads the bird\'s mask')
    const guide = read('CLAUDE.md')
    assert.match(guide, /A plate whose perch or ground only fades uses the bird's mask as well, to keep the fade off the bird/)
    assert.doesNotMatch(guide, /\b(?:two|\d+) plates whose perch only fades\b/, 'CLAUDE.md counts the plates whose edge only fades')

    // The rule finds a plate that fades without the mask.
    const id = edited.find(id => now.records[id].edit.ops.some(op => op.op === 'fade'))
    const without = structuredClone(now.records)
    delete without[id].edit.masks.bird
    assert.deepEqual(fadeMaskProblems(without), [`${id} ${now.records[id].bird}: an edge fades and the edit names no mask of the bird`])
})

// A later pass over the plates looks at more of them than it edits. The folder's README names, between
// two pairs of marks, the plates that were looked at and are good as they are, and the plates that are
// faulted and could not be mended and so stay as they were. Such a plate has no edit: its file is the
// picture the cutter makes, and its credit says nothing of an edit. A plate that is edited later
// leaves its list in the same commit.
const LEFT_LISTS = ['left', 'not mended']
const leftRows = text => LEFT_LISTS.map(mark => {
    const from = text.indexOf(`<!-- ${mark} -->`), to = text.indexOf(`<!-- /${mark} -->`)
    assert.ok(from >= 0 && to > from, `scripts/plates/README.md has no list between <!-- ${mark} --> and <!-- /${mark} -->`)
    return [mark, text.slice(from + `<!-- ${mark} -->`.length, to).split('\n').filter(line => line.trim())]
})
const leftProblems = (text, { records, credits, pack }) => {
    const found = []
    const seen = new Set()
    for (const [mark, rows] of leftRows(text)) {
        for (const row of rows) {
            const named = /^- ([^()]+) \((\d+)\): \S/.exec(row)
            if (!named) { found.push(`the list "${mark}": a row that is not "- Bird (card): why": ${row}`); continue }
            const [, bird, id] = named
            if (seen.has(id)) found.push(`${id} ${bird}: named twice`)
            seen.add(id)
            if (records[id]?.bird !== bird) { found.push(`${id}: the record's bird is ${records[id]?.bird}, not ${bird}`); continue }
            if (records[id].edit) found.push(`${id} ${bird}: the list "${mark}" names a plate that has an edit`)
            if (pack[id]?.bytes !== records[id].picture.bytes || pack[id]?.sha256 !== records[id].picture.sha256)
                found.push(`${id} ${bird}: the list "${mark}" names it, and its file is not the picture the cutter makes`)
            if (credits[id]?.edited !== undefined) found.push(`${id} ${bird}: the list "${mark}" names it, and its credit says it was edited`)
        }
    }
    return found
}

test('a plate the README lists as looked at and left, or as not mended, has no edit and is the cutter\'s own picture', () => {
    const readme = read('scripts/plates/README.md')
    assert.deepEqual(leftProblems(readme, now), [])

    // The rule finds each fault: a listed plate that has an edit, one whose file is another picture, one whose
    // credit speaks of an edit, a row under another bird's name, a row that is no row, and a plate named twice.
    const [[, [first]]] = leftRows(readme).filter(([, rows]) => rows.length)
    assert.ok(first, 'neither list names a plate')
    const [, bird, id] = /^- ([^()]+) \((\d+)\):/.exec(first)
    const planted = change => { const copy = structuredClone({ records: now.records, credits: now.credits, pack: now.pack }); change(copy); return leftProblems(readme, copy) }
    assert.match(planted(copy => { copy.records[id].edit = { outcome: 'fade' } }).join('\n'), new RegExp(`^${id} ${bird}: the list "[a-z ]+" names a plate that has an edit$`, 'm'))
    assert.match(planted(copy => { copy.pack[id].sha256 = '0'.repeat(64) }).join('\n'), new RegExp(`^${id} ${bird}: the list "[a-z ]+" names it, and its file is not the picture the cutter makes$`, 'm'))
    assert.match(planted(copy => { copy.credits[id].edited = ['recut'] }).join('\n'), new RegExp(`^${id} ${bird}: the list "[a-z ]+" names it, and its credit says it was edited$`, 'm'))
    assert.match(leftProblems(readme.replace(first, first.replace(bird, 'Another Bird')), now).join('\n'), new RegExp(`^${id}: the record's bird is ${bird}, not Another Bird$`, 'm'))
    assert.match(leftProblems(readme.replace(first, `${first}\n- a row without a card`), now).join('\n'), /a row that is not "- Bird \(card\): why"/)
    assert.match(leftProblems(readme.replace(first, `${first}\n${first}`), now).join('\n'), new RegExp(`^${id} ${bird}: named twice$`, 'm'))
    // And a plate of either list is in no row of the table of the edited plates.
    for (const [, rows] of leftRows(readme))
        for (const row of rows) assert.ok(!edited.includes(/\((\d+)\)/.exec(row)[1]), `${row}: listed as left, and edited`)
})

// ---- With the scans at hand: every edited picture, made again ------------------------------------------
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
const canEdit = hasPython && spawnSync(python, ['-c', 'import numpy, PIL, scipy']).status === 0
const withScans = {
    skip: (!process.env.PLATES_FETCHED && 'set PLATES_FETCHED to the folder that holds the fetched files')
        || (!canEdit && `needs numpy, pillow and scipy for ${python} (scripts/plates/requirements.txt)`),
    timeout: 1200000,
}
const check = (...where) => spawnSync(python, [`${styleDir}/plate_style.py`, 'check', '--scans', process.env.PLATES_FETCHED, ...where],
    { cwd: root, encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } })

// The larger picture of an edited plate, for a card's page on a screen with more device pixels, is the tool's
// too: the same edit, scaled to the page's size where the card's picture is scaled to the card. The cutter's
// cut-out alone would be the plate before its edit. So the same run makes every one of them again.
const withLarger = edited.filter(key => now.records[key].large)

test('every edited picture is what the tool makes of its scan, its operations and its masks, byte for byte, and so is every larger picture of one', withScans, () => {
    const run = check()
    assert.equal(run.status, 0, run.stderr)
    assert.match(run.stdout, new RegExp(`^${edited.length} edited plates: every picture is made again byte for byte from its scan, its operations and its masks, is the pack's file`, 'm'))
    assert.ok(withLarger.length > 0, 'no edited plate has a larger picture')
    assert.match(run.stdout, new RegExp(`^${withLarger.length} of them have a larger picture for a card's page: each is made again byte for byte from the same scan, operations and masks, `
        + `is the size the pack's rule gives for the part of the plate its card shows, and is the pack's file\\.$`, 'm'))
})

test('the tool finds an edit whose picture is not what it makes, a changed mask, another file in the pack, and a larger picture that is not the edit\'s', withScans, () => {
    // A copy of the pack's record with a few edited plates, of their pictures, their larger pictures and their masks:
    // the plates the faults are planted in. The whole pack is made again in the test above.
    const folder = mkdtempSync(join(tmpdir(), 'plate-style-pack-'))
    try {
        const [id] = edited
        const withMasks = edited.find(key => Object.keys(now.records[key].edit.masks ?? {}).length > 0)
        const larger = withLarger.find(key => key !== id) ?? withLarger[0]
        const without = edited.find(key => !now.records[key].large)
        const some = [...new Set([id, withMasks, larger, without])].filter(key => key !== undefined)
        const records = Object.fromEntries(some.map(key => [key, now.records[key]]))
        const write = changed => writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: changed }))
        const named = key => new Set(Object.values(records[key].edit.masks ?? {}).map(mask => mask.file))
        mkdirSync(join(folder, 'masks'))
        mkdirSync(join(folder, 'pack', 'large'), { recursive: true })
        for (const key of some) {
            for (const mask of named(key)) cpSync(join(root, maskDir, mask), join(folder, 'masks', mask))
            cpSync(join(root, packDir, `${key}.webp`), join(folder, 'pack', `${key}.webp`))
            if (records[key].large) cpSync(join(root, packDir, 'large', `${key}.webp`), join(folder, 'pack', 'large', `${key}.webp`))
        }
        const where = ['--pack-records', join(folder, 'records.json'), '--pack', join(folder, 'pack'), '--masks', join(folder, 'masks')]
        write(records)
        const good = check(...where)
        assert.equal(good.status, 0, good.stderr)
        assert.match(good.stdout, new RegExp(`^${some.length} edited plates: `, 'm'))
        assert.match(good.stdout, new RegExp(`^${some.filter(key => records[key].large).length} of them have a larger picture for a card's page: `, 'm'))

        // An operation's number changed, and the picture left as it was: the edit's picture is not what the tool makes.
        const changed = structuredClone(records)
        const fade = changed[id].edit.ops.find(op => op.op === 'fade') ?? changed[id].edit.ops[0]
        if (fade.op === 'fade') fade.width += 4
        else fade.feather = (fade.feather ?? 0) + 3
        write(changed)
        assert.match(check(...where).stderr, new RegExp(`^${id} [^\\n]*: the picture made now is not the one the record pins$`, 'm'))
        write(records)

        // A mask with other bytes than the record pins.
        const mask = Object.values(records[withMasks].edit.masks)[0].file
        const bytes = readFileSync(join(folder, 'masks', mask))
        writeFileSync(join(folder, 'masks', mask), Buffer.concat([bytes, Buffer.from([0])]))
        assert.match(check(...where).stderr, new RegExp(`^${withMasks} [^\\n]*: not the mask the record pins: ${mask.replaceAll('.', '\\.')}$`, 'm'))
        writeFileSync(join(folder, 'masks', mask), bytes)

        // The cutter's own picture in the pack, where the record has an edit.
        const edit = readFileSync(join(folder, 'pack', `${id}.webp`))
        writeFileSync(join(folder, 'pack', `${id}.webp`), 'not the edited picture')
        assert.match(check(...where).stderr, new RegExp(`^${id} [^\\n]*: the pack's picture is not the edited picture the record pins$`, 'm'))
        writeFileSync(join(folder, 'pack', `${id}.webp`), edit)

        // The larger picture. Another file in its place in the pack.
        assert.ok(larger, 'no edited plate has a larger picture')
        const name = `${larger} ${records[larger].bird}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const file = join(folder, 'pack', 'large', `${larger}.webp`)
        const picture = readFileSync(file)
        writeFileSync(file, Buffer.concat([picture, Buffer.from([0])]))
        assert.match(check(...where).stderr, new RegExp(`^${name}: the pack's larger picture is not the one the record pins$`, 'm'))
        rmSync(file)
        assert.match(check(...where).stderr, new RegExp(`^${name}: the pack's larger picture is not the one the record pins$`, 'm'))
        writeFileSync(file, picture)

        // A record that pins another picture than the edit's at the page's size: here the cutter's own larger
        // picture of the plate, the cut-out alone, which is the plate before its edit. The file is that picture
        // too, so the pack and the record agree, and only making the picture again finds it.
        const alone = spawnSync(python, ['-c', CUT_OUT_ALONE, process.env.PLATES_FETCHED, larger, file], { cwd: root, encoding: 'utf8' })
        assert.equal(alone.status, 0, alone.stderr)
        const asTheCutterPinsIt = JSON.parse(alone.stdout)
        assert.notEqual(asTheCutterPinsIt.sha256, records[larger].large.sha256, 'the cut-out alone is the picture of the edit')
        write({ ...records, [larger]: { ...records[larger], large: asTheCutterPinsIt } })
        assert.match(check(...where).stderr, new RegExp(`^${name}: (the larger picture made now is not the one the record pins: it is the edit's picture at the page's size`
            + `|its "large" is \\[\\d+, \\d+\\] for \\[\\d+, \\d+\\] px of the scan, and the rule gives )`, 'm'))
        // The same size and the same pixels of the scan, and other bytes.
        write({ ...records, [larger]: { ...records[larger], large: { ...records[larger].large, sha256: '0'.repeat(64) } } })
        assert.match(check(...where).stderr, new RegExp(`^${name}: the larger picture made now is not the one the record pins: it is the edit's picture at the page's size`, 'm'))
        // An upscaler's name.
        write({ ...records, [larger]: { ...records[larger], large: { ...records[larger].large, upscaled: { by: 'an upscaler' } } } })
        assert.match(check(...where).stderr, new RegExp(`^${name}: its "large" names an upscaler`, 'm'))
        write(records)
        writeFileSync(file, picture)

        // A larger picture in the pack that no record pins.
        const { large: _, ...unpinned } = records[larger]
        write({ ...records, [larger]: unpinned })
        assert.match(check(...where).stderr, new RegExp(`^${name}: large/${larger}\\.webp is in the pack, and the plate's record has no "large" that pins it$`, 'm'))
        write(records)

        // A record that pins a larger picture of a plate the rule gives none: the scan has too few pixels of it.
        if (without) {
            write({ ...records, [without]: { ...records[without], large: records[larger].large } })
            const none = check(...where).stderr
            assert.match(none, new RegExp(`^${without} [^\\n]*: (its record pins a larger picture, and the rule gives it none|its "large" is \\[\\d+, \\d+\\] for )`, 'm'))
            write(records)
        }

        // An edit that changes and leaves its larger picture as it was: both are named.
        write(changed)
        const both = check(...where).stderr
        assert.match(both, new RegExp(`^${id} [^\\n]*: the picture made now is not the one the record pins$`, 'm'))
        if (records[id].large) assert.match(both, new RegExp(`^${id} [^\\n]*: (the larger picture made now is not the one the record pins|its "large" is )`, 'm'))
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
})

// ---- An oval: a scene, or the water a swimming bird sits on, kept inside an ellipse --------------------
//
// A removed background may keep a ground. A ground that names no kind is a patch under the feet, held to
// a patch's two limits (no wider than the birds together, no taller than a quarter of their height). A
// ground that says "kind": "oval" is the same ellipse, drawn the same way, for a painted scene that stays
// behind the bird: solid in its middle, clear at its rim. The tool's ground check holds it in five ways,
// and each is tried here on a plate the test draws itself (a dark bird on a post, before a painted block of
// sky and water, on paper), through the tool's own commands: green as it should be, and red with its fault planted.
// A second plate has no painted block: a bird on a mound with a twig, on bare paper, as most old plates are.
// It holds the check to telling what a scene draws from a side that cuts the scene.
// No scan of the pack is needed, only the cutter's three packages.
//
// Each plate, its mask, a pack of its own with the cutter's cut of it, and a record with nothing decided.
const MADE_UP = `
import json, sys
sys.dont_write_bytecode = True
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, "scripts/plates/style")
import plate_style as ps

W, H = 620, 820
BLOCK = (60, 60, 560, 760)      # the painted scene: a block with straight sides, on the page's paper


def draw(folder, lower=BLOCK[3], tilt=0):
    """The plate. lower: where the scene's lower side lies. At 820 the scene runs to the scan's own lower side.
    tilt: by how many degrees that side is turned about its middle, as on a page that lay askew on the scanner."""
    folder = Path(folder)
    rng = np.random.default_rng(11)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    img = np.ones((H, W, 3), np.float32) * np.array([236, 228, 205], np.float32) + rng.normal(0, 1.5, (H, W, 3))
    x0, y0, x1, y1 = BLOCK[:3] + (int(lower),)
    block = (xx >= x0) & (xx < x1) & (yy >= y0) & (yy < y1 + np.tan(np.radians(float(tilt))) * (xx - (x0 + x1) / 2))
    sky = block & (yy < 470)
    img[sky] = np.array([120, 160, 170]) + rng.normal(0, 4, (int(sky.sum()), 3))
    water = block & (yy >= 470)
    img[water] = np.array([70, 105, 120]) + 12 * np.sin(yy[water] / 5)[:, None] + rng.normal(0, 4, (int(water.sum()), 3))
    # a post in the water, on which the bird stands: it runs down to 3 px above the block's lower side
    post = (np.abs(xx - 300) < 16) & (yy >= 540) & (yy < y1 - 3) & block
    img[post] = np.array([120, 90, 60]) + rng.normal(0, 8, (int(post.sum()), 3))
    bird = ((xx - 300) / 105) ** 2 + ((yy - 400) / 150) ** 2 < 1
    img[bird] = np.array([70, 50, 40]) + 25 * np.sin(xx[bird] / 9)[:, None] + rng.normal(0, 6, (int(bird.sum()), 3))
    scan = folder / "scan.png"
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(scan)
    work, pack = folder / "work", folder / "pack"
    work.mkdir()
    pack.mkdir()
    Image.fromarray(bird).convert("1").save(work / "7.bird.png")
    Image.fromarray(post & ~bird).convert("1").save(work / "7.perch.png")
    cut = ps.cutter.cut(scan, {"threshold": 38})
    (pack / "7.webp").write_bytes(cut)
    pin = {"bytes": len(cut), "sha256": ps.sha256(cut)}
    theirs = {"bird": "Made-up Bird", "fetched": {"rendition": {"sha256": ps.sha256(scan)}}, "picture": pin, "cut": {"threshold": 38}}
    # the pack's record, as the pack writes it: one plate a line
    (folder / "records.json").write_text('{\\n"plates": {\\n "7": ' + json.dumps(theirs) + '\\n}\\n}\\n')
    record = {"id": 7, "bird": "Made-up Bird", "scan": {"sha256": ps.sha256(scan), "bytes": scan.stat().st_size}, "base": pin,
              "outcome": "remove-background", "why": "the bird stands before a painted block of sky and water", "cut": {"threshold": 38},
              "ops": [], "picture": dict(pin), "prompts": {},
              "masks": {name: {"file": f"7.{name}.png", "sha256": ps.sha256(work / f"7.{name}.png")} for name in ("bird", "perch")}}
    (work / "7.json").write_text(json.dumps(record, indent=2) + "\\n")


def vignette(folder, cut=0):
    """A second plate, as old plates mostly are: no painted block, but a bird on a mound with a twig
    beside it, on bare paper. The mound's upper outline runs straight for a stretch, tilted by 6
    degrees, and so do the twig's two edges, 10 degrees from upright: drawn things, and no side of a
    scene. cut: if not 0, the mound does not end below in a round outline but in a straight side that
    is tilted by this many degrees, as the side of a painted scene does on a page that lay askew."""
    folder = Path(folder)
    rng = np.random.default_rng(12)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    img = np.ones((H, W, 3), np.float32) * np.array([236, 228, 205], np.float32) + rng.normal(0, 1.5, (H, W, 3))
    # the upper outline is straight from under the bird to 385, and falls away in a round shoulder at either end
    upper = 558 + np.tan(np.radians(6.0)) * (xx - 330) + 0.02 * (np.clip(xx - 385, 0, None) ** 2 + np.clip(250 - xx, 0, None) ** 2)
    lower = 640 + np.tan(np.radians(float(cut))) * (xx - 320) if float(cut) else 730 - 0.004 * (xx - 330) ** 2
    mound = (yy >= upper) & (yy < lower)
    img[mound] = np.array([125, 100, 70]) + 10 * np.sin(xx[mound] / 7)[:, None] + rng.normal(0, 5, (int(mound.sum()), 3))
    twig = (np.abs(xx - 205 + np.tan(np.radians(10.0)) * (592 - yy)) < 5) & (yy >= 525) & (yy < 592)
    img[twig] = np.array([90, 75, 50]) + rng.normal(0, 5, (int(twig.sum()), 3))
    bird = ((xx - 290) / 95) ** 2 + ((yy - 420) / 150) ** 2 < 1
    img[bird] = np.array([70, 50, 40]) + 25 * np.sin(xx[bird] / 9)[:, None] + rng.normal(0, 6, (int(bird.sum()), 3))
    scan = folder / "scan.png"
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(scan)
    work, pack = folder / "work", folder / "pack"
    work.mkdir()
    pack.mkdir()
    Image.fromarray(bird).convert("1").save(work / "7.bird.png")
    cut_ = ps.cutter.cut(scan, {"threshold": 38})
    (pack / "7.webp").write_bytes(cut_)
    pin = {"bytes": len(cut_), "sha256": ps.sha256(cut_)}
    theirs = {"bird": "Made-up Bird", "fetched": {"rendition": {"sha256": ps.sha256(scan)}}, "picture": pin, "cut": {"threshold": 38}}
    (folder / "records.json").write_text('{\\n"plates": {\\n "7": ' + json.dumps(theirs) + '\\n}\\n}\\n')
    record = {"id": 7, "bird": "Made-up Bird", "scan": {"sha256": ps.sha256(scan), "bytes": scan.stat().st_size}, "base": pin,
              "outcome": "remove-background", "why": "the bird stands on a mound with a twig beside it, on bare paper", "cut": {"threshold": 38},
              "ops": [], "picture": dict(pin), "prompts": {},
              "masks": {"bird": {"file": "7.bird.png", "sha256": ps.sha256(work / "7.bird.png")}}}
    (work / "7.json").write_text(json.dumps(record, indent=2) + "\\n")


def sliver(folder, level):
    """The record's picture with a fault painted into its opacity before the scaling: along the right
    half of the oval's rim the scene keeps a sliver of opacity. The rim is worked out here, from the
    record's box, and the colours are the scan's own."""
    work = Path(folder) / "work"
    record = json.loads((work / "7.json").read_text())
    state = ps.edit(record, Path(folder) / "scan.png", work)
    x0, y0, x1, y1 = next(op["ground"] for op in record["ops"] if op.get("ground"))["box"]
    ox, oy = state["base"]["origin"]
    h, w = state["alpha"].shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.sqrt(((xx + ox - (x0 + x1) / 2) / ((x1 - x0) / 2)) ** 2 + ((yy + oy - (y0 + y1) / 2) / ((y1 - y0) / 2)) ** 2)
    arc = (r > 0.96) & (r < 1.0) & (xx + ox > (x0 + x1) / 2)
    alpha = np.where(arc, np.maximum(state["alpha"], float(level) / 255.0), state["alpha"])
    (Path(folder) / "sliver.webp").write_bytes(ps.webp(ps.to_card(state["rgb"], alpha, state["box"])))


{"draw": draw, "vignette": vignette, "sliver": sliver}[sys.argv[1]](*sys.argv[2:])
`
const withTheTool = { skip: !canEdit && `needs numpy, pillow and scipy for ${python} (scripts/plates/requirements.txt)`, timeout: 600000 }
const quiet = { cwd: root, encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } }
const tool = (...args) => spawnSync(python, ['-B', `${styleDir}/plate_style.py`, ...args], quiet)

// The limits the oval is held to, as the tool has them and as the rules state them.
const OVAL_LIMITS = { rim: 3, run: 34, line: 80, shows: 0.05, step: 3, tilt: 15 }
// The scene's block is 60 to 560 by 60 to 760 px of the made-up scan, the bird 195 to 405 by 250 to 550, and
// the cutter's window 13 to 607 by 16 to 804. This oval lies 10 px inside the block all round.
const BOX = [70, 70, 550, 750]
const oval = (box = BOX, more = {}) => ({ op: 'remove-background', keep: ['bird'], ground: { box, kind: 'oval' }, ...more })

/** A made-up plate in a folder of its own, drawn by `how` of MADE_UP with what follows. */
const drawnPlate = (how, ...more) => {
    const folder = mkdtempSync(join(tmpdir(), 'plate-style-oval-'))
    const record = join(folder, 'work', '7.json'), scan = join(folder, 'scan.png')
    const python_ = (...args) => spawnSync(python, ['-B', '-c', MADE_UP, ...args], quiet)
    const drawn = python_(how, folder, ...more)
    assert.equal(drawn.status, 0, drawn.stderr)
    const where = ['--pack-records', join(folder, 'records.json'), '--pack', join(folder, 'pack'), '--masks', join(folder, 'masks')]
    const withOps = ops => writeFileSync(record, JSON.stringify({ ...JSON.parse(readFileSync(record, 'utf8')), ops }, null, 2))
    /** The checks of the record with these operations, as `measure` prints them; `status` is 1 where a check is red. */
    const measure = (ops, ...more) => {
        withOps(ops)
        const run = tool('measure', '--record', record, '--scan', scan, ...more)
        assert.ok(run.stdout.startsWith('{'), `measure printed no numbers: ${run.stderr}`)
        const numbers = JSON.parse(run.stdout)
        const red = Object.keys(numbers).filter(check => numbers[check]?.ok === false)
        assert.equal(run.status, red.length ? 1 : 0, 'the exit code of measure says whether a check is red')
        return { numbers, red, ground: numbers.ground }
    }
    const apply = (ops, out = 'made') => {
        withOps(ops)
        const run = tool('apply', '--record', record, '--scan', scan, '--out', join(folder, out), '--write')
        assert.equal(run.status, 0, run.stderr)
        return { ...run, picture: join(folder, out, '7.webp') }
    }
    const pin = picture => tool('pin', '--record', record, '--scan', scan, '--picture', picture, ...where)
    return { folder, record, scan, where, python_, withOps, measure, apply, pin, close: () => rmSync(folder, { recursive: true, force: true }) }
}

/** The made-up plate. `lower`: where the scene's lower side lies, if not at 760, and by how many degrees it is tilted. */
const madeUpPlate = (...lower) => drawnPlate('draw', ...lower)
/** The second made-up plate: a bird on a mound with a twig, on bare paper. `cut`: by how many degrees the mound's lower side is a tilted cut. */
const vignettePlate = (...cut) => drawnPlate('vignette', ...cut)
const NO_RUN = { bottom: 0, top: 0, right: 0, left: 0 }

test('the oval\'s limits are the tool\'s, and the rules state them', () => {
    const style = read(`${styleDir}/plate_style.py`)
    assert.match(style, /^OVAL = "oval" /m)
    assert.match(style, new RegExp(`^OVAL_RIM_MAX = ${OVAL_LIMITS.rim} `, 'm'))
    assert.match(style, new RegExp(`^OVAL_SHOWS = ${OVAL_LIMITS.shows} `, 'm'))
    assert.match(style, new RegExp(`^OVAL_TILT_MAX = ${OVAL_LIMITS.tilt} `, 'm'))
    assert.match(style, new RegExp(`^OVAL_BIRD_STEP = ${OVAL_LIMITS.step} `, 'm'))
    assert.match(style, new RegExp(`^HARD_RUN_MAX = ${OVAL_LIMITS.run} `, 'm'))
    assert.match(style, new RegExp(`^OVAL_LINE_RUN_MAX = ${OVAL_LIMITS.line} `, 'm'))
    // The limits of a patch are what they were, and so is the limit on what shows beside a bird.
    assert.match(style, /^GROUND_HEIGHT_MAX = 0\.25 /m)
    assert.match(style, /^GROUND_WIDTH_MAX = 1\.0 /m)
    assert.match(style, /^REST_MAX = 7\.0 /m)
    const rules = read(`${styleDir}/RULES.md`)
    const row = /^\| ground \|([^|\n]*)\|([^|\n]*)\|$/m.exec(rules)
    assert.ok(row, 'RULES.md, the table of checks: the row "ground"')
    assert.match(row[2], /^ 1\.0; 0\.25\. For an oval: 1; inside; 3 levels of 255; 34 card px in one row or column, 80 along a line; 0 $/)
    assert.match(row[1], /where the oval's own opacity is above a twentieth/)
    assert.match(row[1], /and along one straight line that is tilted by up to 15 degrees/)
    assert.match(row[1], /made clearer by more than 3 levels/)
})

test('an oval keeps a painted scene behind a bird: green where a patch of its size is red, and the same picture', withTheTool, () => {
    const plate = madeUpPlate()
    try {
        const kept = plate.measure([oval()])
        assert.deepEqual(kept.red, [], 'an oval inside its scene, round a bird its mask keeps')
        assert.deepEqual(kept.ground, { kind: 'oval', grounds: 1, box: BOX, window: [13, 16, 607, 804], inside_the_window: true,
            width_to_birds: 2.3, height_to_birds: 2.27, rim: 0, cut_by_a_side: NO_RUN, cut_along_a_line: NO_RUN, birds_lowered: 0, ok: true })
        // Every other check ran on it as on any edit, the limit on what shows beside the bird among them.
        for (const check of ['whole_bird', 'size', 'colours', 'paint', 'halo', 'edges', 'frame']) assert.equal(kept.numbers[check].ok, true, check)
        assert.equal(kept.numbers.size.rest_max, 7)
        assert.equal(kept.numbers.paint.opacity_off, 0)

        // The same box without the kind is a patch: red by a patch's two limits, as it always was, and by nothing else.
        const asAPatch = plate.measure([{ op: 'remove-background', keep: ['bird'], ground: { box: BOX } }])
        assert.deepEqual(asAPatch.red, ['ground'])
        assert.deepEqual(asAPatch.ground, { width_to_birds: 2.3, height_to_birds: 2.27, ok: false })
        // Each of the two limits by itself: too wide for the bird (209 px), too tall for it (299 px); and a patch inside both.
        assert.deepEqual(plate.measure([{ op: 'remove-background', keep: ['bird'], ground: { box: [180, 520, 420, 590] } }]).ground,
            { width_to_birds: 1.15, height_to_birds: 0.23, ok: false })
        assert.deepEqual(plate.measure([{ op: 'remove-background', keep: ['bird'], ground: { box: [200, 500, 400, 590] } }]).ground,
            { width_to_birds: 0.96, height_to_birds: 0.3, ok: false })
        const patch = plate.measure([{ op: 'remove-background', keep: ['bird'], ground: { box: [200, 520, 400, 590] } }])
        assert.deepEqual(patch.red, [])
        assert.deepEqual(patch.ground, { width_to_birds: 0.96, height_to_birds: 0.23, ok: true })

        // The kind changes how the ground is held and not what is drawn: the two pictures are the same bytes.
        const withTheKind = readFileSync(plate.apply([oval()], 'oval').picture)
        const without = readFileSync(plate.apply([{ op: 'remove-background', keep: ['bird'], ground: { box: BOX } }], 'patch').picture)
        assert.ok(withTheKind.equals(without), 'an oval is drawn another way than a patch')
        // And a ground of another kind is no ground: the tool makes no picture of it.
        plate.withOps([{ op: 'remove-background', keep: ['bird'], ground: { box: BOX, kind: 'square' } }])
        const refused = tool('measure', '--record', plate.record, '--scan', plate.scan)
        assert.notEqual(refused.status, 0)
        assert.match(refused.stderr, /^square: not a kind of ground$/m)
    } finally {
        plate.close()
    }
})

test('an oval whose box reaches past the cut\'s window is red', withTheTool, () => {
    const plate = madeUpPlate()
    try {
        // The window ends at 607: this box ends 3 px past it, so the scan's side would cut the ellipse.
        const { ground, red } = plate.measure([oval([70, 70, 610, 750])])
        assert.equal(ground.inside_the_window, false)
        assert.equal(ground.ok, false)
        assert.ok(red.includes('ground'))
        // A box that ends on the window's side is inside it. (Here the scene's own side then cuts the oval: the fault below.)
        assert.equal(plate.measure([oval([70, 70, 607, 750])]).ground.inside_the_window, true)
    } finally {
        plate.close()
    }
    // On that plate the scene's own side cuts such an oval as well. So the same on a plate whose scene runs down to
    // the scan's lower side (820), past the cut's window, which ends at 804: the cutter leaves the scan's margin out.
    // An oval that ends on the window's side is green. One that reaches 16 px past it is cut by that side where it
    // shows next to nothing: its rim lies outside the window and is clear, no straight run is counted where it
    // shows so little, and no bird is lowered. The window alone says that a side cuts the ellipse.
    const toTheSide = madeUpPlate('820')
    try {
        const within = toTheSide.measure([oval([70, 70, 550, 804])])
        assert.deepEqual(within.red, [])
        assert.equal(within.ground.inside_the_window, true)
        const past = toTheSide.measure([oval([70, 70, 550, 820])])
        assert.deepEqual(past.red, ['ground'])
        assert.deepEqual(past.ground, { kind: 'oval', grounds: 1, box: [70, 70, 550, 820], window: [13, 16, 607, 804], inside_the_window: false,
            width_to_birds: 2.3, height_to_birds: 2.51, rim: 0, cut_by_a_side: NO_RUN, cut_along_a_line: NO_RUN, birds_lowered: 0, ok: false })
    } finally {
        toTheSide.close()
    }
})

test('an oval whose rim is not clear is red: a scene left standing at the rim, and a sliver of opacity along it', withTheTool, () => {
    const plate = madeUpPlate()
    try {
        // The operation is held to the left of the plate, so right of it the scene stands as it was, across the oval's rim.
        const standing = plate.measure([oval(BOX, { region: [0, 0, 400, 820] })])
        assert.equal(standing.ground.rim, 255)
        assert.equal(standing.ground.ok, false)
        assert.ok(standing.red.includes('ground'))
        // A picture that claims to be the oval's, with a sliver of 40 levels of opacity along the right half of the rim.
        plate.withOps([oval()])
        const painted = plate.python_('sliver', plate.folder, '40')
        assert.equal(painted.status, 0, painted.stderr)
        // A perch that its mask keeps is no exception: the post runs down to the scene's lower side, across the rim,
        // and kept by its mask it stands there at full strength. Not kept, it fades with the oval (the oval above).
        const post = plate.measure([oval(BOX, { keep: ['bird', 'perch'] })])
        assert.equal(post.ground.rim, 255)
        assert.equal(post.ground.ok, false)
        const sliver = plate.measure([oval()], '--picture', join(plate.folder, 'sliver.webp'))
        // (The scaling to the card overshoots a little at so thin a line: the rim reads a few levels more than 40.)
        assert.ok(sliver.ground.rim >= 35 && sliver.ground.rim <= 50, `the rim reads ${sliver.ground.rim}`)
        assert.equal(sliver.ground.ok, false)
        assert.deepEqual(sliver.ground.cut_by_a_side, { bottom: 0, top: 0, right: 0, left: 0 })
        // A sliver of 8 levels, a thirtieth of full opacity, is still found; one of 2 levels is clear by the limit of 3.
        assert.equal(plate.python_('sliver', plate.folder, '8').status, 0)
        const thin = plate.measure([oval()], '--picture', join(plate.folder, 'sliver.webp'))
        assert.ok(thin.ground.rim > OVAL_LIMITS.rim, `the rim reads ${thin.ground.rim}`)
        assert.equal(thin.ground.ok, false)
        assert.equal(plate.python_('sliver', plate.folder, '2').status, 0)
        const faint = plate.measure([oval()], '--picture', join(plate.folder, 'sliver.webp'))
        assert.ok(faint.ground.rim <= OVAL_LIMITS.rim, `the rim reads ${faint.ground.rim}`)
        assert.equal(faint.ground.ok, true)
    } finally {
        plate.close()
    }
})

test('an oval that a side of the picture cuts is red: the scene\'s lower side, and its right side', withTheTool, () => {
    const plate = madeUpPlate()
    try {
        // The scene ends at 760 in a straight line. This oval reaches down to 800, inside the window: the scene's
        // lower side crosses it where it still shows, and the oval ends there in a straight line.
        const below = plate.measure([oval([70, 200, 550, 800])])
        assert.deepEqual(below.red, ['ground'], 'no other check sees a straight end at part strength')
        assert.equal(below.ground.inside_the_window, true)
        assert.equal(below.ground.rim, 0)
        assert.ok(below.ground.cut_by_a_side.bottom > OVAL_LIMITS.run, `the run at the bottom reads ${below.ground.cut_by_a_side.bottom}`)
        assert.equal(below.numbers.edges.ok, true)
        assert.deepEqual(below.numbers.edges.hard_run, { bottom: 0, top: 0, right: 0, left: 0 })
        // An oval that reaches less far below the scene, to 790: the side under it is shorter, 56 card px. That is
        // over the limit of a run in one row and under the length from which a run along a line counts: a level
        // side is held to the shorter limit.
        const less = plate.measure([oval([70, 200, 550, 790])])
        assert.deepEqual(less.red, ['ground'])
        const { cut_by_a_side: level, cut_along_a_line: line } = less.ground
        assert.ok(level.bottom > OVAL_LIMITS.run && line.bottom <= OVAL_LIMITS.line, `in one row the run reads ${level.bottom}, along a line ${line.bottom}`)
        // The same at the right: the scene ends at 560, the oval at 600.
        const beside = plate.measure([oval([70, 70, 600, 750])])
        assert.deepEqual(beside.red, ['ground'])
        assert.ok(beside.ground.cut_by_a_side.right > OVAL_LIMITS.run)
        assert.deepEqual({ ...beside.ground.cut_by_a_side, right: 0 }, { bottom: 0, top: 0, right: 0, left: 0 })
    } finally {
        plate.close()
    }
})

test('an oval that a side of the scene cuts is red also where that side is not level: it is followed along its own line', withTheTool, () => {
    // A page does not have to lie square on the scanner. Here the scene's lower side is turned about its middle,
    // by 3 degrees and by 10, and the same oval reaches below it. In one row of the picture such a side is a
    // stair of short runs, each well under the limit (24 card px at 3 degrees, 7 at 10): read that way the oval
    // is green and ends in a plain slanted line. Along the side's own line it is as long as the level one (86 and
    // 91 card px), which is over the length from which a run along a line counts as a side of the scene.
    for (const tilt of ['3', '10']) {
        const plate = madeUpPlate('760', tilt)
        try {
            const below = plate.measure([oval([70, 200, 550, 800])])
            assert.deepEqual(below.red, ['ground'], `a lower side tilted by ${tilt} degrees`)
            const { cut_by_a_side: level, cut_along_a_line: line } = below.ground
            assert.ok(level.bottom <= OVAL_LIMITS.run, `tilted by ${tilt} degrees, the run in one row reads ${level.bottom}: the row alone does not see it`)
            assert.ok(line.bottom > OVAL_LIMITS.line, `tilted by ${tilt} degrees, the run along the line reads ${line.bottom}`)
            assert.deepEqual([{ ...level, bottom: 0 }, { ...line, bottom: 0 }], [NO_RUN, NO_RUN])
            assert.deepEqual([below.ground.inside_the_window, below.ground.rim, below.ground.birds_lowered], [true, 0, 0])
            if (tilt !== '3') continue
            // pin writes no such edit.
            const refused = plate.pin(plate.apply([oval([70, 200, 550, 800])], 'tilted').picture)
            assert.notEqual(refused.status, 0)
            assert.match(refused.stderr, /^7 Made-up Bird: red: ground\nnothing pinned\.$/m)
            // An oval that ends above the tilted side is green: it is the side under the oval that counts, not the tilt.
            const above = plate.measure([oval([70, 200, 550, 740])])
            assert.deepEqual(above.red, [])
            assert.deepEqual([above.ground.cut_by_a_side, above.ground.cut_along_a_line], [NO_RUN, NO_RUN])
        } finally {
            plate.close()
        }
    }
})

test('what a scene draws against bare paper is no side of the scene: an oval round a bird on a mound is green, and red once a tilted side cuts the mound', withTheTool, () => {
    // Most old plates have no painted block. The bird stands on a mound, a twig beside it, and the rest is bare
    // paper. The mound's upper outline and the twig's edges run straight for a stretch (53, 44 and 59 card px
    // here) and are tilted, so along a line they read as a tilted side reads. They are shorter than a side that
    // crosses an oval, and the length from which a run along a line counts is set between the two.
    const box = [100, 220, 560, 690]
    const honest = vignettePlate()
    try {
        const { red, ground } = honest.measure([oval(box)])
        assert.deepEqual(red, [], 'the honest oval is green')
        const { cut_by_a_side: level, cut_along_a_line: line } = ground
        assert.ok(Math.max(...Object.values(level)) <= OVAL_LIMITS.run, `in one row or column: ${JSON.stringify(level)}`)
        // The drawn outlines are longer than a level side may be, and shorter than a tilted one has to be.
        for (const side of ['top', 'left', 'right']) {
            assert.ok(line[side] > OVAL_LIMITS.run && line[side] <= OVAL_LIMITS.line, `the drawn outline at the ${side} reads ${line[side]} along a line`)
        }
        assert.equal(line.bottom, 0, 'the mound ends below in a round outline that fades with the oval')
        assert.deepEqual([ground.inside_the_window, ground.rim, ground.birds_lowered, ground.ok], [true, 0, 0, true])
        // pin takes it.
        const pinned = honest.pin(honest.apply([oval(box)], 'honest').picture)
        assert.equal(pinned.status, 0, pinned.stderr)
    } finally {
        honest.close()
    }
    // The same plate, but the mound ends below in a straight side that is tilted, by 5 degrees and by 10: red,
    // by the run along that side alone. In one row it reads 11 and 6 card px. The edge of such a side is a pixel
    // softer than a level one, which is why a run along a line takes an edge that falls within three pixels.
    for (const cut of ['5', '10']) {
        const plate = vignettePlate(cut)
        try {
            const { red, ground } = plate.measure([oval(box)])
            assert.deepEqual(red, ['ground'], `the mound cut by a side tilted by ${cut} degrees`)
            const { cut_by_a_side: level, cut_along_a_line: line } = ground
            assert.ok(Math.max(...Object.values(level)) <= OVAL_LIMITS.run, `in one row or column: ${JSON.stringify(level)}`)
            assert.ok(line.bottom > 2 * OVAL_LIMITS.line, `the run along the cut reads ${line.bottom}`)
            for (const side of ['top', 'left', 'right']) assert.ok(line[side] <= OVAL_LIMITS.line, `the drawn outline at the ${side} reads ${line[side]}`)
            assert.deepEqual([ground.inside_the_window, ground.rim, ground.birds_lowered], [true, 0, 0])
            if (cut !== '5') continue
            const refused = plate.pin(plate.apply([oval(box)], 'cut').picture)
            assert.notEqual(refused.status, 0)
            assert.match(refused.stderr, /^7 Made-up Bird: red: ground\nnothing pinned\.$/m)
            // An oval that ends above the cut is green again.
            const above = plate.measure([oval([100, 220, 560, 600])])
            assert.deepEqual(above.red, [])
            assert.equal(above.ground.cut_along_a_line.bottom, 0)
        } finally {
            plate.close()
        }
    }
})

test('an oval that lowers a bird\'s pixels is red, also where the whole-bird check does not see it', withTheTool, () => {
    const plate = madeUpPlate()
    try {
        // The bird's mask is not kept, so the bird shows through the oval alone: its outer parts lie where the oval
        // has begun to fall. They lose up to a twentieth of their opacity, which is under the step of the whole-bird check.
        const faded = plate.measure([{ op: 'remove-background', keep: [], ground: { box: BOX, kind: 'oval' } }])
        assert.deepEqual(faded.red, ['ground'])
        assert.equal(faded.numbers.whole_bird.lost_to_the_edit, 0)
        assert.ok(faded.ground.birds_lowered > 0, 'no pixel of the bird was counted as lowered')
        assert.equal(faded.ground.ok, false)
        // Kept by its own mask the bird loses nothing, wherever in the oval it lies.
        assert.equal(plate.measure([oval()]).ground.birds_lowered, 0)
        // Nor where it reaches out of the oval, as a swimming bird reaches out of its water: this oval begins at 380
        // and the bird's head is at 250. Kept by its mask the bird crosses the rim whole, and the rim is clear beside it.
        const swimming = plate.measure([oval([100, 380, 500, 700])])
        assert.deepEqual(swimming.red, [])
        assert.deepEqual([swimming.ground.rim, swimming.ground.birds_lowered], [0, 0])
        // Without its mask the oval cuts that bird off: the whole-bird check says so as well.
        const cutOff = plate.measure([{ op: 'remove-background', keep: [], ground: { box: [100, 380, 500, 700], kind: 'oval' } }])
        assert.deepEqual(cutOff.red, ['whole_bird', 'ground'])
        assert.ok(cutOff.ground.birds_lowered > 10000, `${cutOff.ground.birds_lowered} pixels of the bird are lowered`)
    } finally {
        plate.close()
    }
})

test('a record with two ovals, or with an oval and a patch, is red: what is kept is one oval', withTheTool, () => {
    const plate = madeUpPlate()
    try {
        const two = plate.measure([oval(), oval([150, 200, 470, 650])])
        assert.equal(two.ground.grounds, 2)
        assert.equal(two.ground.ok, false)
        assert.deepEqual(two.red, ['ground'])
        const withAPatch = plate.measure([oval(), { op: 'remove-background', keep: ['bird'], ground: { box: [200, 520, 400, 590] } }])
        assert.equal(withAPatch.ground.grounds, 2)
        assert.equal(withAPatch.ground.ok, false)
        // Two patches, each inside a patch's limits, are what they were: no oval, no count.
        const patches = plate.measure([{ op: 'remove-background', keep: ['bird'], ground: { box: [200, 520, 300, 590] } },
            { op: 'remove-background', keep: ['bird'], ground: { box: [300, 520, 400, 590] } }])
        assert.deepEqual(patches.ground, { width_to_birds: 0.48, height_to_birds: 0.23, ok: true })
    } finally {
        plate.close()
    }
})

test('a ground whose box is written backwards is refused, with the kind and without: it would read as under every limit', withTheTool, () => {
    const plate = madeUpPlate()
    try {
        // The scene's size, as a patch: red by both limits. Written from its far corner to its near one the same
        // ellipse would be drawn, and its width and height would read as less than nothing.
        assert.deepEqual(plate.measure([{ op: 'remove-background', keep: ['bird'], ground: { box: BOX } }]).ground,
            { width_to_birds: 2.3, height_to_birds: 2.27, ok: false })
        const [x0, y0, x1, y1] = BOX
        for (const box of [[x1, y1, x0, y0], [x1, y0, x0, y1], [x0, y1, x1, y0], [x0, y0, x0, y1]]) {
            for (const ground of [{ box }, { box, kind: 'oval' }]) {
                plate.withOps([{ op: 'remove-background', keep: ['bird'], ground }])
                for (const command of ['measure', 'apply']) {
                    const refused = tool(command, '--record', plate.record, '--scan', plate.scan, ...(command === 'apply' ? ['--out', join(plate.folder, 'backwards'), '--write'] : []))
                    assert.notEqual(refused.status, 0, `${command} took the ground ${JSON.stringify(ground)}`)
                    assert.equal(refused.stdout, '')
                    assert.ok(refused.stderr.includes(`[${box.join(', ')}]: a ground's box has a width and a height`), refused.stderr)
                }
            }
        }
        assert.equal(existsSync(join(plate.folder, 'backwards')), false, 'a picture was made of a ground that was refused')
    } finally {
        plate.close()
    }
})

// The refusal above moves no plate: no ground of the pack is written that way. (No Python is needed for this one.)
test('every ground an edited plate of the pack keeps has a box with a width and a height', () => {
    const grounds = edited.flatMap(key => now.records[key].edit.ops.filter(op => op.ground).map(op => [key, op.ground]))
    assert.ok(grounds.length > 0, 'no edited plate of the pack keeps a ground')
    for (const [key, { box }] of grounds) {
        assert.ok(Array.isArray(box) && box.length === 4 && box.every(Number.isFinite), `plate ${key}: its ground's box is ${JSON.stringify(box)}`)
        assert.ok(box[0] < box[2] && box[1] < box[3], `plate ${key}: its ground's box ${JSON.stringify(box)} is written backwards`)
    }
})

test('pin takes an oval whose checks are green, and refuses one with a red check, as it refuses every red check', withTheTool, () => {
    const plate = madeUpPlate()
    try {
        const before = readFileSync(join(plate.folder, 'records.json'), 'utf8')
        const cut = readFileSync(join(plate.folder, 'pack', '7.webp'))
        // Red: the scene's lower side cuts the oval. apply writes the picture and says FAIL; pin writes nothing.
        const bad = plate.apply([oval([70, 200, 550, 800])], 'bad')
        assert.match(bad.stdout, /^7 Made-up Bird: \d+ bytes, checks FAIL$/m)
        const refused = plate.pin(bad.picture)
        assert.notEqual(refused.status, 0)
        assert.match(refused.stderr, /^7 Made-up Bird: red: ground\nnothing pinned\.$/m)
        assert.equal(readFileSync(join(plate.folder, 'records.json'), 'utf8'), before, 'pin wrote the pack\'s record')
        assert.ok(readFileSync(join(plate.folder, 'pack', '7.webp')).equals(cut), 'pin wrote the pack\'s picture')
        assert.equal(existsSync(join(plate.folder, 'masks')), false, 'pin wrote a mask')
        // A ground of the oval's size that names no kind is refused in the same way, by the patch's limits.
        const large = plate.apply([{ op: 'remove-background', keep: ['bird'], ground: { box: BOX } }], 'large')
        assert.match(plate.pin(large.picture).stderr, /^7 Made-up Bird: red: ground\nnothing pinned\.$/m)
        assert.equal(readFileSync(join(plate.folder, 'records.json'), 'utf8'), before)

        // Green: the oval inside its scene. It is pinned, and the pack is then held to it like every edited plate.
        const good = plate.apply([oval()], 'good')
        assert.match(good.stdout, /^7 Made-up Bird: \d+ bytes, checks pass$/m)
        const pinned = plate.pin(good.picture)
        assert.equal(pinned.status, 0, pinned.stderr)
        assert.match(pinned.stdout, /^7 Made-up Bird: pinned\. \d+ bytes, Edited for Wingsearch: background removed, edges softened\. /m)
        const edit = JSON.parse(readFileSync(join(plate.folder, 'records.json'), 'utf8')).plates['7'].edit
        assert.deepEqual(edit.ops, [oval()])
        assert.equal(edit.credit, `${CREDIT}background removed, edges softened`)
        assert.deepEqual(wordsOf(edit.ops), ['background removed', 'edges softened'])
        assert.ok(readFileSync(join(plate.folder, 'pack', '7.webp')).equals(readFileSync(good.picture)))
        const held = tool('check', '--scans', plate.folder, ...plate.where, '--green')
        assert.equal(held.status, 0, held.stderr)
        assert.match(held.stdout, /^1 edited plates: every picture is made again byte for byte from its scan, its operations and its masks, is the pack's file, and its credit says what its operations did; every check is green\.$/m)
        // The pinned oval with its box moved in the pack's record: the picture is no longer the record's, and check says so.
        const moved = JSON.parse(readFileSync(join(plate.folder, 'records.json'), 'utf8'))
        moved.plates['7'].edit.ops[0].ground.box = [70, 200, 550, 800]
        writeFileSync(join(plate.folder, 'records.json'), JSON.stringify(moved))
        assert.match(tool('check', '--scans', plate.folder, ...plate.where).stderr, /^7 Made-up Bird: the picture made now is not the one the record pins$/m)
    } finally {
        plate.close()
    }
})

// What the credit of a plate with an oval says is the import's to write, from the operations, and the
// import reads no kind of a ground: an oval's soft rim is a softened edge, as a patch's is. Here the
// import is run on a plate of the pack whose edit keeps a patch, with that patch named an oval; the
// picture is the same picture, because the same ellipse is drawn.
test('the import writes for an oval the words it writes for a patch', needsPython, () => {
    const id = edited.find(key => now.records[key].edit.ops.some(op => op.op === 'remove-background' && op.ground) && !now.held.includes(key))
    assert.ok(id, 'no edited plate of the pack keeps a ground')
    const plate = structuredClone(now.records[id])
    for (const op of plate.edit.ops) if (op.ground) op.ground.kind = 'oval'
    const taken = importOf({ [id]: plate }, { mode: [] })
    assert.equal(taken.status, 0, taken.stderr)
    assert.deepEqual(taken.written[id].edited, wordsOf(plate.edit.ops))
    assert.deepEqual(taken.written[id].edited, now.credits[id].edited)
})
