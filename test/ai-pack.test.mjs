// The AI-made picture pack is for a local build only.
//
// Stonemaier Games' page of fan projects, which lists this site, allows no AI-generated content,
// so the public site has none: the pack's pictures stay in the repository, and only a build with
// the `ai-pack` configuration of angular.json copies them and starts at the entry file that adds
// the pack to the "Bird display" select (src/ai-pack/main.ts). `npm run build`, the pull-request
// check and the deploy use no such configuration.
//
// This holds the source to that, before anything is built: what the public build copies, what it
// can reach, which commands turn the switch on, and that no workflow runs one of them.
// tools/card-pages/ai-pack.test.mjs is the proof on the build itself, by the pictures' content.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NAMES_THE_PACK, NAMES_THE_SWITCH, PACK, PICTURES, pictureHashes, sha256, walk } from '../tools/ai-pack.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = file => readFileSync(join(root, file), 'utf8')
const json = file => JSON.parse(read(file))

const pictures = walk(join(root, PICTURES))
const hashes = pictureHashes(root)

// ---- The pictures and the two indexes ----

test('the pack\'s pictures are in the repository, each one a different picture', () => {
  assert.ok(pictures.length > 0, `${PICTURES} holds no picture`)
  assert.deepEqual(pictures.filter(name => !/^\d+\.webp$/.test(name)), [], 'a file that is not <card id>.webp')
  assert.equal(hashes.size, pictures.length, 'two of the pictures are the same file')
})

test('the index the site ships does not list the pack, and the local build\'s index lists nothing else', () => {
  assert.ok(!Object.keys(json('src/assets/data/extra-assets.json')).includes(PACK),
    `src/assets/data/extra-assets.json lists "${PACK}": the site would ship the pack's index and ask for its pictures`)
  assert.deepEqual(Object.keys(json('src/ai-pack/pictures.json')), [PACK])
})

test('no other file under src is a copy of one of the pack\'s pictures', () => {
  const copies = walk(join(root, 'src'))
    .filter(file => !`src/${file}`.startsWith(`${PICTURES}/`))
    .filter(file => hashes.has(sha256(join(root, 'src', file))))
    .map(file => `src/${file} is ${PICTURES}/${hashes.get(sha256(join(root, 'src', file)))}`)
  assert.deepEqual(copies, [])
})

// ---- What angular.json copies and where a build starts ----

// A glob of an `assets` entry as a pattern: `**` is any number of folders, `*` any run of
// characters inside one name, `?` one character, `[0-9]` a class as written.
function globToRegex(glob) {
  const name = part => part.replace(/\[!?[^\]]+\]|[.+^${}()|[\]\\*?]/g,
    m => m === '*' ? '[^/]*' : m === '?' ? '[^/]' : m.length > 1 ? m.replace(/^\[!/, '[^') : `\\${m}`)
  const parts = glob.split('/')
  return new RegExp('^' + parts.map((part, i) => {
    const last = i === parts.length - 1
    if (part === '**') return last ? '.*' : '(?:.+\\/)?'
    return name(part) + (last ? '' : '\\/')
  }).join('') + '$')
}
const fits = (glob, file) => globToRegex(glob).test(file)

/** Whether a build with this `assets` list copies the file (a path from the repository's root). */
function copies(assets, file) {
  return assets.some(asset => {
    // A plain string is a file or a folder that is copied whole.
    if (typeof asset === 'string') return file === asset || file.startsWith(`${asset}/`)
    const input = asset.input.replace(/\/$/, '')
    if (!file.startsWith(`${input}/`)) return false
    const inside = file.slice(input.length + 1)
    return fits(asset.glob, inside) && !(asset.ignore || []).some(pattern => fits(pattern, inside))
  })
}

const { build, serve } = json('angular.json').projects.wingsearch.architect
const SWITCH = 'ai-pack'
const withSwitch = build.configurations[SWITCH]
const packFiles = pictures.map(name => `${PICTURES}/${name}`)

test('the public build copies none of the pack\'s pictures', () => {
  assert.deepEqual(packFiles.filter(file => copies(build.options.assets, file)), [])
  // The same list still copies the pictures the site does show.
  for (const file of ['src/assets/cards/birds/2.webp', 'src/assets/cards/birds-robbie/2.webp', 'src/assets/data/extra-assets.json'])
    assert.ok(copies(build.options.assets, file), `${file} is no longer copied`)
})

test('a build with the switch copies what the public build copies, and the pack', () => {
  const expected = build.options.assets.map(asset => typeof asset === 'string' ? asset
    : { ...asset, ...(asset.ignore && { ignore: asset.ignore.filter(pattern => !NAMES_THE_PACK.test(pattern)) }) })
  // The list is written out twice in angular.json, because a configuration replaces a list whole.
  assert.deepEqual(withSwitch.assets, expected,
    'the `assets` of the ai-pack configuration must be the list of the build options without the line that leaves the pack out')
  assert.deepEqual(packFiles.filter(file => !copies(withSwitch.assets, file)), [])
})

test('the switch is one configuration, and no build starts at the pack\'s entry file without it', () => {
  assert.equal(build.options.browser, 'src/main.ts')
  assert.equal(withSwitch.browser, 'src/ai-pack/main.ts')
  assert.ok(existsSync(join(root, withSwitch.browser)))
  assert.equal(build.defaultConfiguration, 'production')
  assert.equal(serve.defaultConfiguration, 'development')
  for (const [target, { configurations }] of Object.entries({ build, serve })) {
    for (const [name, configuration] of Object.entries(configurations)) {
      if (name === SWITCH) continue
      const text = JSON.stringify(configuration)
      assert.ok(!NAMES_THE_SWITCH.test(text) && !NAMES_THE_PACK.test(text), `${target}:${name} names the pack or its switch`)
      assert.ok(!('browser' in configuration) && !('assets' in configuration),
        `${target}:${name} sets the entry file or the copied files: check that it cannot bring the pack in, then list it here`)
    }
  }
  assert.equal(serve.configurations[SWITCH].buildTarget, `wingsearch:build:development,${SWITCH}`)
})

test('a build with the switch goes to a folder of its own, not to the one the deploy publishes', () => {
  const others = [build.options.outputPath.base, ...Object.entries(build.configurations)
    .filter(([name, configuration]) => name !== SWITCH && configuration.outputPath).map(([, configuration]) => configuration.outputPath.base)]
  assert.ok(withSwitch.outputPath.base, 'the ai-pack configuration names no output folder')
  assert.ok(!others.includes(withSwitch.outputPath.base), `${withSwitch.outputPath.base} is another build's folder`)
})

// ---- What the public build can reach ----

const BINARY = /\.(webp|png|jpe?g|gif|ico|otf|ttf|woff2?)$/i
const publicSources = walk(join(root, 'src'))
  .map(file => `src/${file}`)
  .filter(file => !file.startsWith('src/ai-pack/') && !file.startsWith(`${PICTURES}/`) && !BINARY.test(file))

test('nothing outside src/ai-pack reads a file of that folder', () => {
  // An import, a require or a url() whose address leads into the folder.
  const reads = /(?:from|import|require\s*\(|url\s*\()\s*\(?\s*['"][^'"\n]*ai-pack/
  const found = publicSources.flatMap(file => read(file).split('\n')
    .map((line, i) => reads.test(line) ? `${file}:${i + 1}: ${line.trim()}` : null).filter(Boolean))
  assert.deepEqual(found, [])
  for (const line of ['import \'./ai-pack/add\'', 'import { AI_PACK } from "../ai-pack/ai-pack"', 'const p = require(\'./ai-pack/pictures.json\')',
    'await import(\'../ai-pack/main\')'])
    assert.match(line, reads, line)
})

test('nothing outside src/ai-pack names the pack\'s folder or its value', () => {
  const names = new RegExp(`birds-${PACK}|['"\`]${PACK}['"\`]`, 'i')
  // A spec is not part of any build, and one of them has to name the value: it plays a visitor
  // whose browser still stores it.
  const found = publicSources.filter(file => !/\.spec\.ts$/.test(file)).flatMap(file => read(file).split('\n')
    .map((line, i) => names.test(line) ? `${file}:${i + 1}: ${line.trim().slice(0, 120)}` : null).filter(Boolean))
  assert.deepEqual(found, [])
})

test('the pack\'s dialog links to the scripts where they are in the repository', () => {
  const links = [...read('src/ai-pack/ai-pack.ts').matchAll(/https:\/\/github\.com\/navarog\/wingsearch\/(?:tree|blob)\/master\/([^'"\s]+)/g)]
    .map(match => match[1])
  assert.ok(links.length > 0, 'src/ai-pack/ai-pack.ts no longer links to the repository')
  assert.deepEqual(links.filter(path => !existsSync(join(root, path))), [], 'a link to a path that is not in the repository')
})

// ---- The commands that turn the switch on, and who runs them ----

const { scripts } = json('package.json')
const names = text => NAMES_THE_SWITCH.test(text) || NAMES_THE_PACK.test(text)

test('two npm scripts turn the switch on, and no other script does', () => {
  assert.deepEqual(Object.keys(scripts).filter(name => names(name) || names(scripts[name])).sort(), ['build:ai-pack', 'start:ai-pack'])
  assert.match(scripts['start:ai-pack'], /^ng serve --configuration ai-pack$/)
  assert.match(scripts['build:ai-pack'], /^ng build --configuration production,ai-pack /)
})

// The workflows, and anything else under .github that a workflow could run.
const workflowFiles = existsSync(join(root, '.github')) ? walk(join(root, '.github')).filter(file => /\.ya?ml$/.test(file)) : []
// A comment runs nothing; a line that only prints a text does, so it counts.
const commandLines = text => text.split('\n').filter(line => !/^\s*#/.test(line))

test('no workflow turns the switch on, names the pack or copies its folder', () => {
  assert.ok(workflowFiles.length > 0, 'no workflow files under .github')
  const found = workflowFiles.flatMap(file => commandLines(read(`.github/${file}`))
    .filter(names).map(line => `.github/${file}: ${line.trim()}`))
  assert.deepEqual(found, [])
})

test('the check on the workflows recognises the ways the switch can be turned on', () => {
  for (const line of [
    '        run: npm run build:ai-pack',
    '        run: npm run start:ai-pack',
    '        run: npx ng build --configuration production,ai-pack',
    '        run: npx ng build -c ai-pack --base-href /wingsearch/',
    '        run: npx ng build --browser src/ai-pack/main.ts',
    '        run: cp -r src/assets/cards/birds-diffusion dist/wingsearch/assets/cards/',
    '          E2E_AI_PACK: 1',
    '        run: E2E_AI_PACK=1 npm run test:e2e',
  ])
    assert.ok(names(line), line)
  for (const line of ['        run: npm run build-pages', '        run: npm run test:pages', '          path: dist/wingsearch'])
    assert.ok(!names(line), line)
})

// The steps of a workflow file, in order: each `- ` item that is six spaces in, with its lines.
function stepsOf(text) {
  const steps = []
  for (const line of commandLines(text)) {
    if (/^ {6}- /.test(line)) steps.push([line])
    else if (steps.length && /^ {7,}\S/.test(line)) steps[steps.length - 1].push(line)
    else if (/^ {0,4}\S/.test(line)) steps.push(null)
  }
  // A `null` marks the end of a job, so that steps of two jobs are never read as one list.
  return steps.reduce((jobs, step) => {
    if (step) jobs[jobs.length - 1].push(step.join('\n'))
    else if (jobs[jobs.length - 1].length) jobs.push([])
    return jobs
  }, [[]]).filter(job => job.length)
}

test('what the deploy publishes is the public build, after the check on its content', () => {
  const uploads = []
  for (const file of workflowFiles) {
    for (const steps of stepsOf(read(`.github/${file}`))) {
      const upload = steps.findIndex(step => /uses:\s*actions\/upload-pages-artifact@/.test(step))
      if (upload < 0) continue
      uploads.push(file)
      // GitHub Pages serves the artifact of this step and nothing else of the repository.
      assert.match(steps[upload], /^\s*path:\s*dist\/wingsearch\s*$/m, `${file}: the Pages artifact is not dist/wingsearch`)
      const built = steps.findIndex(step => /run:\s*npm run build-pages\s*$/m.test(step))
      const checked = steps.findIndex(step => /run:\s*npm run test:pages\s*$/m.test(step))
      assert.ok(built >= 0 && built < checked && checked < upload,
        `${file}: the job must run "npm run build-pages", then "npm run test:pages", then upload the artifact`)
    }
  }
  assert.ok(uploads.length > 0, 'no workflow uploads a Pages artifact: if the site is published another way, this check has to follow it')
  // build-pages is the public build: it names no configuration but `production`.
  assert.match(scripts['build-pages'], /^ng build --configuration production --base-href \/wingsearch\/ /)
  // And test:pages runs every test of that folder, the one on the pack's content among them.
  assert.equal(scripts['test:pages'], 'node --test tools/card-pages/*.test.mjs')
  assert.ok(existsSync(join(root, 'tools/card-pages/ai-pack.test.mjs')))
})
