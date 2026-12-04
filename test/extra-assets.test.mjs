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
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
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

// Every cards/birds-<pack> directory is an art pack; cards/birds itself is the default.
const packsOnDisk = readdirSync(cards)
    .filter(name => name.startsWith('birds-') && statSync(join(cards, name)).isDirectory())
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
