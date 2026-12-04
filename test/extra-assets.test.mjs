// The contract between the art packs on disk and their index: src/assets/data/extra-assets.json
// for the packs the site has, and src/ai-pack/pictures.json for the pack that only a local build
// has (the site ships neither that index nor its pictures; test/ai-pack.test.mjs holds it to that).
//
// getBirdSilhouette() in the bird and hummingbird cards loads a pack's image only for
// an id the index lists, and falls back to the silhouette otherwise. So the two can
// drift apart silently in either direction: a drawing missing from the index is never
// shown (the hand-drawn American Redstart, id 10, was missing this way), and an id
// listed without a file paints a card with no bird on it.
//
// This is a Node test rather than a Karma spec because it has to list directories,
// which a spec running in the browser cannot do. Run it with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const cards = join(root, 'src/assets/cards')
const indexPath = join(root, 'src/assets/data/extra-assets.json')
const localIndexPath = join(root, 'src/ai-pack/pictures.json')
const publicIndex = JSON.parse(readFileSync(indexPath, 'utf8'))
const localIndex = JSON.parse(readFileSync(localIndexPath, 'utf8'))
const index = { ...publicIndex, ...localIndex }

// The pictures players sent, cards/birds-community, are not in this index. Their credit file,
// community-art.json, says which cards have one, and test/bird-art.test.mjs holds that file and
// the folder to each other. The folder may be empty, which no pack of this index may be.
const INDEXED_ELSEWHERE = ['birds-community']

// Every other cards/birds-<pack> directory is an art pack; cards/birds itself is the default.
const packsOnDisk = readdirSync(cards)
    .filter(name => name.startsWith('birds-') && !INDEXED_ELSEWHERE.includes(name) && statSync(join(cards, name)).isDirectory())
    .map(name => name.slice('birds-'.length))
    .sort()

const idsOnDisk = pack => readdirSync(join(cards, `birds-${pack}`))
    .filter(name => name.endsWith('.webp'))
    .map(name => name.slice(0, -'.webp'.length))

test('every art pack on disk has an index entry, and every index entry a directory', () => {
    assert.deepEqual(Object.keys(index).sort(), packsOnDisk)
    assert.deepEqual(Object.keys(publicIndex).filter(pack => pack in localIndex), [], 'a pack is in both indexes')
})

for (const pack of packsOnDisk) {
    test(`the ${pack} index lists exactly the ${pack} images on disk`, () => {
        const listed = Object.keys(index[pack] ?? {})
        const onDisk = idsOnDisk(pack)
        assert.ok(onDisk.length > 0, `cards/birds-${pack} has no .webp files`)
        assert.deepEqual(
            {
                onDiskButNotListed: onDisk.filter(id => index[pack]?.[id] !== true).sort(),
                listedButNotOnDisk: listed.filter(id => !onDisk.includes(id)).sort(),
            },
            { onDiskButNotListed: [], listedButNotOnDisk: [] },
        )
    })
}

// The script needs bash and jq. GitHub's ubuntu runners have both, so CI always runs
// this; a machine without jq skips it rather than failing.
const hasJq = (() => {
    try {
        execFileSync('jq', ['--version'], { stdio: 'ignore' })
        return true
    } catch {
        return false
    }
})()

test('scripts/images/index-extra-assets.sh regenerates both committed indexes unchanged',
    { skip: !hasJq && !process.env.CI && 'jq is not installed' }, () => {
        const dir = mkdtempSync(join(tmpdir(), 'extra-assets-'))
        try {
            const out = join(dir, 'extra-assets.json')
            const localOut = join(dir, 'pictures.json')
            execFileSync(join(root, 'scripts/images/index-extra-assets.sh'), [out, localOut], { cwd: dir })
            // Compared as text with line endings normalized, so key order counts too.
            const lf = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
            assert.equal(lf(out), lf(indexPath))
            assert.equal(lf(localOut), lf(localIndexPath))
        } finally {
            rmSync(dir, { recursive: true, force: true })
        }
    })

// A list of the script can be empty: LOCAL_ONLY once no pack is local, the public ones if every
// pack were. Under `set -u` a bash older than 4.4 takes an empty list for a variable that is not
// set, and the script writes its lists so that it does not. This runs it with each list emptied,
// on whatever bash the machine has.
test('scripts/images/index-extra-assets.sh still runs when one of its lists is empty',
    { skip: !hasJq && !process.env.CI && 'jq is not installed' }, () => {
        const script = readFileSync(join(root, 'scripts/images/index-extra-assets.sh'), 'utf8')
        const list = name => script.match(new RegExp(`^${name}=\\((.*)\\)$`, 'm'))[1].split(/\s+/).filter(Boolean)
        const packs = list('PACKS')
        const localOnly = list('LOCAL_ONLY')
        const dir = mkdtempSync(join(tmpdir(), 'extra-assets-'))
        try {
            // The script finds the pictures from its own place, so the copy gets the same place
            // in a folder that has `src`.
            mkdirSync(join(dir, 'scripts/images'), { recursive: true })
            symlinkSync(join(root, 'src'), join(dir, 'src'), 'dir')
            const keysWith = (name, value) => {
                const edited = script.replace(new RegExp(`^${name}=.*$`, 'm'), `${name}=(${value.join(' ')})`)
                assert.notEqual(edited, script, `the script no longer has a line ${name}=(...)`)
                const copy = join(dir, 'scripts/images/index-extra-assets.sh')
                writeFileSync(copy, edited)
                const out = join(dir, 'extra-assets.json')
                const localOut = join(dir, 'pictures.json')
                execFileSync('bash', [copy, out, localOut], { cwd: dir })
                return [out, localOut].map(path => Object.keys(JSON.parse(readFileSync(path, 'utf8'))).sort())
            }
            assert.deepEqual(keysWith('LOCAL_ONLY', []), [[...packs].sort(), []])
            assert.deepEqual(keysWith('PACKS', localOnly), [[], [...localOnly].sort()])
            assert.deepEqual(keysWith('PACKS', []), [[], []])
        } finally {
            rmSync(dir, { recursive: true, force: true })
        }
    })
