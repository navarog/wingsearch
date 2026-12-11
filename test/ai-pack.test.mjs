// The AI-made picture pack is for a local build only.
//
// Stonemaier Games' page of fan projects, which lists this site, allows no AI-generated content,
// so the public site has none: the pack's pictures stay in the repository, and only a build with
// the `ai-pack` configuration of angular.json copies them and starts at the entry file that adds
// the pack to the "Bird display" select (src/ai-pack/main.ts). `npm run build`, the pull-request
// check and the deploy use no such configuration.
// One picture of the public site was made by an AI model, and it is the only one: the site's
// logo, which is no picture of this pack. test/pwa-icons.test.mjs holds it (see "The site's logo"
// in CLAUDE.md).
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
  const reads = /(?:from|import|require\s*\(|url\s*\()\s*\(?\s*['"`][^'"`\n]*ai-pack/
  const found = publicSources.flatMap(file => read(file).split('\n')
    .map((line, i) => reads.test(line) ? `${file}:${i + 1}: ${line.trim()}` : null).filter(Boolean))
  assert.deepEqual(found, [])
  for (const line of ['import \'./ai-pack/add\'', 'import { AI_PACK } from "../ai-pack/ai-pack"', 'const p = require(\'./ai-pack/pictures.json\')',
    'await import(\'../ai-pack/main\')', 'import(`./ai-pack/add`)', 'const p = require(`../ai-pack/pictures.json`)'])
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

// ---- What a workflow publishes ----

const indentOf = line => line.match(/^ */)[0].length

/**
 * The lists of steps in a workflow file: for every `steps:` key, its items in order, each as the
 * text of its lines. Read by indentation alone, in both ways a list is written under its key:
 * the dashes further in than `steps:`, or at its own indent. Anything else in the file (a
 * matrix, the inputs of a trigger, another list) is passed over.
 */
function stepLists(text) {
  const lines = commandLines(text).filter(line => line.trim())
  const lists = []
  for (let i = 0; i < lines.length; i++) {
    if (!/^ *steps:\s*$/.test(lines[i])) continue
    const key = indentOf(lines[i])
    const steps = []
    let dash = null
    for (i++; i < lines.length; i++) {
      const indent = indentOf(lines[i])
      const item = /^ *-(?: |$)/.test(lines[i])
      // The first line after the key says where the dashes are; no item there, no list.
      if (dash === null && (!item || indent < key)) break
      if (dash === null) dash = indent
      if (indent < dash || (indent === dash && !item)) break
      if (indent === dash) steps.push([lines[i]])
      else steps[steps.length - 1].push(lines[i])
    }
    // The line that ended the list is read again: it can be the key of the next job.
    i--
    lists.push(steps.map(step => step.join('\n')))
  }
  return lists
}

const UPLOADS_PAGES = /actions\/upload-pages-artifact@/
// GitHub's own three actions for Pages. Any other action with Pages in its name, and anything
// that names the `gh-pages` branch, is another way to publish a folder as the site.
const OTHER_PUBLISHER = /uses:\s*['"]?(?!actions\/(?:upload-pages-artifact|deploy-pages|configure-pages)@)[^\s'"#]*pages|gh-pages/i
const runs = (step, script) => new RegExp(`run:\\s*npm run ${script}\\s*$`, 'm').test(step)

/** What is wrong with a workflow file as far as publishing goes, and how many Pages artifacts it uploads. */
function publishing(file, text) {
  const problems = []
  let uploads = 0
  for (const steps of stepLists(text)) {
    steps.forEach((step, upload) => {
      if (!/uses:\s*['"]?actions\/upload-pages-artifact@/.test(step)) return
      uploads++
      // GitHub Pages serves the artifact of this step and nothing else of the repository.
      if (!/^\s*path:\s*dist\/wingsearch\s*$/m.test(step)) problems.push(`${file}: the Pages artifact is not dist/wingsearch`)
      // The last build before the upload, and the last check: a build after the check is not checked.
      const built = steps.slice(0, upload).findLastIndex(other => runs(other, 'build-pages'))
      const checked = steps.slice(0, upload).findLastIndex(other => runs(other, 'test:pages'))
      if (!(built >= 0 && built < checked)) {
        problems.push(`${file}: the job must run "npm run build-pages", then "npm run test:pages", then upload the artifact`)
        return
      }
      // After the check on the build's content, no command may name the folder that is uploaded:
      // what it puts there is published unread. (A command that reaches the folder without
      // naming it is not seen.)
      for (const between of steps.slice(checked + 1, upload)) {
        if (/^\s*(?:- )?run:/m.test(between) && /dist\/wingsearch/.test(between)) {
          problems.push(`${file}: a command names dist/wingsearch after "npm run test:pages" and before the upload of the Pages artifact ` +
            `(${between.trim().split('\n')[0]}). Put the step before the check, so that the check reads what the step leaves in the build`)
        }
      }
    })
  }
  // A layout stepLists() cannot read must not pass for a file that uploads nothing.
  const named = commandLines(text).filter(line => UPLOADS_PAGES.test(line)).length
  if (named !== uploads) {
    problems.push(`${file}: this check cannot read the layout of the file: upload-pages-artifact is named on ${named} line(s), ` +
      `and ${uploads} of them are steps it found. Write the steps as a plain list under \`steps:\``)
  }
  for (const line of commandLines(text).filter(line => OTHER_PUBLISHER.test(line)))
    problems.push(`${file}: "${line.trim()}" is another way to publish the site: see what it publishes, then let this check know it`)
  return { problems, uploads }
}

test('what the deploy publishes is the public build, after the check on its content', () => {
  const found = workflowFiles.map(file => publishing(`.github/${file}`, read(`.github/${file}`)))
  assert.deepEqual(found.flatMap(({ problems }) => problems), [])
  assert.ok(found.some(({ uploads }) => uploads > 0),
    'no workflow uploads a Pages artifact: if the site is published another way, this check has to follow it')
  // build-pages is the public build: it names no configuration but `production`.
  // It begins with the builder of a language's texts of the part about the bird, which is plain Node and builds nothing of the app.
  assert.match(scripts['build-pages'], /^npm run i18n:pages && ng build --configuration production --base-href \/wingsearch\/ /)
  assert.equal(scripts['i18n:pages'], 'node scripts/i18n/pages.mjs')
  // And test:pages runs every test of that folder, the one on the pack's content among them.
  assert.equal(scripts['test:pages'], 'node --test tools/card-pages/*.test.mjs')
  assert.ok(existsSync(join(root, 'tools/card-pages/ai-pack.test.mjs')))
})

// A workflow as this repository writes one: the dashes two spaces further in than `steps:`.
const workflow = ({ before = '', job = '', between = '', path = 'dist/wingsearch', check = '      - run: npm run test:pages\n' } = {}) => `name: CI
on:
  push:
    branches: [master]
${before}jobs:
  build:
    runs-on: ubuntu-latest
${job}    steps:
      - uses: actions/checkout@v4
      - name: Set up Node
        uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
      - name: Build
        run: npm run build-pages
${check}      - name: Browser smoke tests
        run: npm run test:e2e
${between}      - name: Upload Pages artifact
        if: github.ref == 'refs/heads/master'
        uses: actions/upload-pages-artifact@v3
        with:
          path: ${path}
  deploy:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - name: Deploy
        uses: actions/deploy-pages@v4
`
// The other usual way to write the same lists: the dashes at the indent of `steps:`.
const flush = ({ last = '    - run: npm run lint\n' } = {}) => `name: Lint
on: pull_request
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v4
    - uses: actions/setup-node@v4
      with:
        node-version-file: .nvmrc
${last}`

test('the check on what is published reads the ways a workflow file is laid out', () => {
  const problems = text => publishing('a.yml', text).problems
  const none = text => assert.deepEqual(problems(text), [])
  const one = (text, pattern) => {
    assert.equal(problems(text).length, 1, problems(text).join('\n'))
    assert.match(problems(text)[0], pattern)
  }

  // Laid out as today, and with the things a workflow has besides steps.
  none(workflow())
  assert.deepEqual(stepLists(workflow()).map(steps => steps.length), [6, 1])
  none(workflow({ job: '    strategy:\n      matrix:\n        node: [22, 24]\n' }))
  none(workflow({ job: '    strategy:\n      matrix:\n        include:\n          - node: 22\n          - node: 24\n' }))
  none(workflow({ before: '  workflow_dispatch:\n    inputs:\n      reason:\n        description: Why this run\n        required: false\n' }))
  none(workflow({ between: '      - name: Upload smoke test report\n        if: failure()\n        uses: actions/upload-artifact@v4\n' }))
  none(flush())
  assert.deepEqual(stepLists(flush()).map(steps => steps.length), [3])
  assert.equal(publishing('a.yml', workflow()).uploads, 1)
  assert.equal(publishing('a.yml', flush()).uploads, 0)

  // What it has to find, in either layout.
  one(workflow({ path: 'src' }), /the Pages artifact is not dist\/wingsearch/)
  one(workflow({ path: '.' }), /the Pages artifact is not dist\/wingsearch/)
  // A second workflow that uploads an artifact of its own: wrong folder, and no build or check before it.
  for (const last of ['    - uses: actions/upload-pages-artifact@v3\n      with:\n        path: src\n', '    - uses: actions/upload-pages-artifact@v3\n']) {
    assert.deepEqual(problems(flush({ last })).map(problem => problem.replace(/^a\.yml: /, '').slice(0, 44)),
      ['the Pages artifact is not dist/wingsearch', 'the job must run "npm run build-pages", then'])
  }
  one(workflow({ check: '' }), /then "npm run test:pages", then upload/)
  one(workflow({ check: '', between: '      - run: npm run test:pages\n      - run: npm run build-pages\n' }), /then "npm run test:pages", then upload/)
  one(workflow({ between: '      - name: More pictures\n        run: cp -r src/assets/cards dist/wingsearch/assets/\n' }),
    /a command names dist\/wingsearch after "npm run test:pages" and before the upload/)
  one(workflow({ between: '      - run: |\n          npm run test:e2e\n          cp -r src/assets/cards dist/wingsearch/assets/\n' }),
    /a command names dist\/wingsearch after "npm run test:pages" and before the upload/)
  // The same command before the check is the check's to read, and a step that only uploads the folder is no command.
  none(workflow({ check: '      - run: cp -r src/assets/icons dist/wingsearch/assets/\n      - run: npm run test:pages\n' }))
  none(workflow({ between: '      - uses: actions/upload-artifact@v4\n        with:\n          name: site\n          path: dist/wingsearch\n' }))
  // Steps that set the tests up may stand between the check and the upload.
  none(workflow({ between: '      - name: Install the browser\n        run: npx playwright install --only-shell chromium\n' }))

  // A list it cannot read is said to be one, not passed for a file that uploads nothing.
  one('jobs:\n  build:\n    steps: [{ uses: actions/upload-pages-artifact@v3, with: { path: src } }]\n', /cannot read the layout of the file/)

  // Publishing by another road.
  one(workflow({ between: '      - uses: peaceiris/actions-gh-pages@v4\n        with:\n          publish_dir: ./src\n' }), /another way to publish/)
  one(flush({ last: '    - uses: JamesIves/github-pages-deploy-action@v4\n      with:\n        folder: src\n' }), /another way to publish/)
  one(flush({ last: '    - run: npx gh-pages -d src\n' }), /another way to publish/)
})
