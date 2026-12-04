// What the tests know about the AI-made picture pack, which only a local build has
// (src/ai-pack/, and the `ai-pack` configuration in angular.json). Used by test/ai-pack.test.mjs,
// which reads the source, and by tools/card-pages/ai-pack.test.mjs, which reads a build.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** The pack's name: the value of the `assetPack` cookie, and the end of its folder's name. */
export const PACK = 'diffusion'

/** Where the pack's pictures are in the repository. */
export const PICTURES = 'src/assets/cards/birds-diffusion'

/** A text that names the pack, its folder or the model that made it. */
export const NAMES_THE_PACK = /diffusion/i

/** A text that names the switch: the configuration, its npm scripts, its entry file. */
export const NAMES_THE_SWITCH = /ai[-_]?pack/i

/** Every file under `dir`, as paths from `dir` with forward slashes. */
export function walk(dir, under = '') {
  return readdirSync(join(dir, under), { withFileTypes: true }).flatMap(entry => {
    const path = under ? `${under}/${entry.name}` : entry.name
    return entry.isDirectory() ? walk(dir, path) : [path]
  })
}

export const sha256 = file => createHash('sha256').update(readFileSync(file)).digest('hex')

/** The SHA-256 of each of the pack's pictures in the repository, with the picture's file name. */
export function pictureHashes(root) {
  const dir = join(root, PICTURES)
  return new Map(readdirSync(dir).map(name => [sha256(join(dir, name)), name]))
}
