// The maps of recorded sightings: the tool that draws them, their way into the repository, and the frame
// a bird's page shows them in.
//
// A bird's map of recorded sightings is drawn from counts that GBIF gives out as a download. The tool
// (scripts/bird-side/sightings/, its README is the guide) makes a record and a piece of a page for each
// bird; sightings_take_in.py is the one way those come into the repository, and sightings_check.py holds
// the repository to what it wrote. This file runs, with no file of counts at hand:
//
//   scripts/bird-side/sightings/test_sightings.py   the tool's own tests, on made-up counts
//   scripts/bird-side/sightings/test_take_in.py     the way in and the check, on runs it makes itself in
//                                                   folders of temporary files, and on planted faults
//   scripts/bird-side/sightings/sightings_check.py  the repository as it is
//
// and holds what stands beside them in the app: the frame's style sheet to the tool's own rules for its
// piece, the frame's words to the sightings' approved list, the service worker to listing no such file,
// and made-up counts to being nowhere in what the site serves.
//
// The scripts are plain Python, with no package to install, and make no request.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const root = new URL('..', import.meta.url).pathname
const HERE = 'scripts/bird-side/sightings'
const SERVED = 'src/assets/data/bird-sightings'
const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const python = process.env.PYTHON || 'python3'
const hasPython = spawnSync(python, ['--version']).status === 0
// On a machine without Python the tests are skipped and say so; in the workflow they never are.
const needsPython = { skip: !hasPython && !process.env.CI && `needs ${python}` }
const run = (script, args = []) => spawnSync(python, ['-I', '-B', `${HERE}/${script}`, ...args], {
  cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
})
const files = folder => fs.readdirSync(new URL('../' + folder, import.meta.url), { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile()).map(entry => `${entry.parentPath ?? entry.path}/${entry.name}`.slice(root.length))
const ran = done => {
  const [, count] = done.stderr.match(/^Ran (\d+) tests? in /m) ?? []
  return { count: Number(count ?? 0), ok: done.status === 0 && /^OK\b/m.test(done.stderr) }
}

test('the tool that draws the maps passes its own tests', needsPython, () => {
  const done = run('test_sightings.py')
  const { count, ok } = ran(done)
  assert.ok(ok, done.stdout + done.stderr)
  assert.ok(count >= 60, `${count} tests ran`)
  assert.doesNotMatch(done.stderr, /skipped/, 'a test of the tool skipped itself')
})

test('the way in takes a run of a download, refuses what must not come in, and the check names every planted fault', needsPython, () => {
  const done = run('test_take_in.py')
  const { count, ok } = ran(done)
  assert.ok(ok, done.stdout + done.stderr)
  assert.ok(count >= 20, `${count} tests ran`)
  assert.doesNotMatch(done.stderr, /skipped/, 'a test of the way in skipped itself')
  // What the tests must go on trying, whatever else is added: each is the name of a test.
  const tests = read(`${HERE}/test_take_in.py`)
  for (const name of [
    'test_made_up_counts_never_come_in',
    'test_a_record_has_to_name_what_its_map_rests_on',
    'test_a_piece_has_to_be_what_its_record_makes_byte_for_byte',
    'test_a_bird_has_to_be_a_card_of_the_site',
    'test_a_bird_has_the_view_from_eight_hexagons_on',
    'test_a_made_up_piece_planted_in_the_data_is_named',
    'test_every_text_of_a_piece_is_a_fixed_word_or_a_named_text_of_its_record',
    'test_a_map_of_sightings_draws_no_line_but_the_coasts',
    'test_all_the_records_are_of_one_download',
  ])
    assert.match(tests, new RegExp(`^    def ${name}\\(self\\):$`, 'm'), name)
})

test('the repository’s maps of sightings are the files that were taken in, each piece what its record makes', needsPython, () => {
  const done = run('sightings_check.py')
  assert.equal(done.status, 0, done.stdout + done.stderr)
  assert.match(done.stdout, /^sightings_check: \d+ birds have a map of recorded sightings; every file is the file that was taken in/m)
  // The list the site asks for names the birds the way in wrote, and no other file lies in the folder.
  const manifest = JSON.parse(read(`${HERE}/taken-in.json`))
  const index = JSON.parse(read(`${SERVED}/index.json`))
  assert.equal(Object.keys(index.birds).length, manifest.birds)
  assert.deepEqual(files(SERVED).sort(), ['index.json', ...Object.values(index.birds).map(slug => `${slug}.json`)].map(name => `${SERVED}/${name}`).sort())
  // Every bird of it is a card of the site.
  const cards = new Set([...JSON.parse(read('src/assets/data/master.json')), ...JSON.parse(read('src/assets/data/hummingbirds.json'))]
    .map(card => card['Scientific name']))
  assert.deepEqual(Object.keys(index.birds).filter(bird => !cards.has(bird)), [])
})

// Made-up counts are for the tool's tests, the browser tests and pictures. The way in refuses them and the
// check names a made-up piece (the tests above); this is the plain look at what the site would serve.
test('nothing the site serves of the sightings says that it is made up, and the maker of made-up files writes outside the repository', needsPython, () => {
  for (const file of [...files(SERVED), ...files(HERE).filter(file => file.startsWith(`${HERE}/record/`))])
    assert.doesNotMatch(read(file), /made[-_ ]up|not data/i, file)
  // made_up_site.py refuses a folder of the repository, of a build, and one that lies in either.
  for (const folder of ['.', 'src/assets/data/bird-sightings', 'scripts/bird-side/sightings/record', 'dist/wingsearch', 'dist/made-up']) {
    const done = run('made_up_site.py', [folder])
    assert.equal(done.status, 2, `${folder}: ${done.stdout}${done.stderr}`)
    assert.match(done.stderr, /^made_up_site: nothing was written\. .* lies in a repository or a built site/, folder)
  }
  assert.ok(!fs.existsSync(path.join(root, 'dist/made-up')))
  assert.deepEqual(files(SERVED).filter(file => !/\/[a-z0-9-]+\.json$/.test(file)), [])
})

// The counts are a download that the site's owner makes. No program of the repository asks GBIF, the DOI's
// host or any other host for anything: not the tool, not the way in, not the check, not a test of theirs.
const ASKS_A_HOST = /^\s*(?:import|from)\s+(?:urllib|http|socket|ssl|ftplib|smtplib|telnetlib|xmlrpc|asyncio|requests|httpx|aiohttp)\b|\burlopen\b|\burlretrieve\b|\bcurl\b|\bwget\b/m
test('no program of the sightings asks a host for anything', () => {
  const programs = files(HERE).filter(file => /\.(?:py|cjs|mjs|js|sh)$/.test(file))
  assert.ok(programs.length >= 15, `${programs.length} programs`)
  for (const file of programs) assert.doesNotMatch(read(file), ASKS_A_HOST, file)
  // The look is alive: it finds each way a Python program asks.
  for (const asks of ['import urllib.request', '    from http.client import HTTPSConnection', 'import socket', 'urllib.request.urlopen(address)', 'subprocess.run(["curl", address])'])
    assert.match(asks, ASKS_A_HOST)
  // And the app asks for the sightings at the site's own two addresses (a test below), never at GBIF's.
  for (const file of ['src/app/bird-sightings/map-frame.ts', 'src/app/bird-sightings/bird-sightings.service.ts'])
    assert.doesNotMatch(read(file), /gbif\.org|doi\.org|https?:\/\//, file)
})

// The sightings' files are their own way in's, in folders that the way in of the bird pages does not own:
// that one takes out of its folders whatever a hand-over does not give.
test('the sightings lie in folders that the way in of the bird pages does not own', needsPython, () => {
  const asked = spawnSync(python, ['-I', '-B', '-c',
    'import sys, json; sys.path.insert(0, "scripts/bird-side"); import pieces; print(json.dumps([pieces.OWNED, pieces.OWNED_FILES]))',
  ], { cwd: root, encoding: 'utf8' })
  assert.equal(asked.status, 0, asked.stderr)
  const [folders, single] = JSON.parse(asked.stdout)
  assert.ok(folders.length >= 5, folders.join(' '))
  for (const ours of [HERE, SERVED]) {
    assert.deepEqual(folders.filter(folder => ours === folder || ours.startsWith(folder + '/') || folder.startsWith(ours + '/')), [], ours)
    assert.deepEqual(single.filter(file => file.startsWith(ours + '/')), [], ours)
  }
  // And its list of hashes names no file of the sightings.
  const takenIn = JSON.parse(read('scripts/bird-side/taken-in.json'))
  assert.doesNotMatch(JSON.stringify(takenIn), /sightings/)
})

// The piece of a bird is set by the part's own style sheet and by a few rules of the tool's own, which a
// piece that stands alone on a page carries with it (BLOCK_STYLE in sightings_draw.py). The site has those
// rules in the frame's style sheet, each as the tool has it, but for the tool's colours for a dark page:
// the site has one theme, a light one.
test('the frame’s style sheet has the tool’s own rules for its piece, each as the tool has it, and none for a dark page', needsPython, () => {
  const asked = spawnSync(python, ['-I', '-B', '-c',
    `import sys, json; sys.path.insert(0, ${JSON.stringify(HERE)}); import sightings_draw; print(json.dumps(sightings_draw.BLOCK_STYLE))`,
  ], { cwd: root, encoding: 'utf8' })
  assert.equal(asked.status, 0, asked.stderr)
  const tools = JSON.parse(asked.stdout)
  const squeezed = css => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{}:;,])\s*/g, '$1').replace(/;}/g, '}').trim()
  const rules = css => [...squeezed(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => `${selector}{${body}}`)
  // The tool's rules, without the one block for a dark page.
  const dark = tools.indexOf('@media')
  assert.ok(dark > 0 && /prefers-color-scheme:\s*dark/.test(tools.slice(dark)), 'the tool has its colours for a dark page last')
  const light = rules(tools.slice(0, dark))
  assert.ok(light.length >= 10, `${light.length} rules`)
  const sheet = read('src/app/bird-sightings/map-frame.scss').replace(/^\s*\/\/.*$/gm, '')
  const ours = new Set(rules(sheet))
  assert.deepEqual(light.filter(rule => !ours.has(rule)), [], 'rules of the tool that the frame’s sheet does not have as they are')
  assert.doesNotMatch(sheet, /prefers-color-scheme/)
})

// The page holds back what its sheet holds until it is whole, by `visibility`; a rule for it in a part's
// sheet would draw a piece of the part through that.
test('the frame’s style sheet sets no visibility, and the frame is made of elements and no markup', () => {
  assert.doesNotMatch(read('src/app/bird-sightings/map-frame.scss').replace(/\/\/.*$/gm, ''), /visibility\s*:/)
  for (const file of ['src/app/bird-sightings/map-frame.ts', 'src/app/bird-sightings/bird-sightings.service.ts', 'src/app/bird-side/bird-side.component.ts']) {
    const code = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|bypassSecurityTrust|DOMParser/, file)
  }
})

// The frame's own words are the first lines of the sightings' approved list, which is what the translators'
// sheets are given; the tool's words follow them.
test('the frame’s words are the first lines of the sightings’ approved list, and the app asks for the sightings by two addresses', () => {
  const approved = read(`${HERE}/labels-approved.txt`).split('\n').filter(line => line)
  const [, table] = read('src/app/bird-sightings/map-frame.ts').match(/export const FRAME_WORDS = \{([\s\S]*?)\} satisfies Phrases/) ?? []
  assert.ok(table, 'map-frame.ts has the frame’s words in one table')
  const words = [...table.replace(/\/\*\*[\s\S]*?\*\//g, '').matchAll(/^\s*\w+: '([^']+)',$/gm)].map(([, word]) => word)
  assert.equal(words.length, 6)
  assert.deepEqual(approved.slice(0, words.length), words)
  assert.equal(new Set(approved).size, approved.length, 'a line stands twice in the list')
  // Nothing else in the frame's code is a word a visitor reads.
  const service = read('src/app/bird-sightings/bird-sightings.service.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const addresses = [...service.matchAll(/[`']((?:assets|media)\/[^`']+)[`']/g)].map(([, address]) => address).sort()
  assert.deepEqual(addresses, ['assets/data/bird-sightings/${name}.json', 'assets/data/bird-sightings/index.json'])
})

// Every line of the sightings' approved list is a row of every language file, so that a translator has it
// (scripts/bird-side/add-labels.py reads this list after the pages' own); until one has written it, a word
// is shown in English.
test('the fixed words of the sightings are rows of every language file, and the script that adds them reads their list', () => {
  const approved = read(`${HERE}/labels-approved.txt`).split('\n').filter(line => line)
  assert.ok(approved.length > 6, `${approved.length} lines`)
  const languages = files('src/assets/data/i18n').filter(name => name.endsWith('.json'))
  assert.ok(languages.length >= 11, `${languages.length} language files`)
  for (const language of languages) {
    const rows = JSON.parse(read(language)).other
    assert.deepEqual(approved.filter(line => !(line in rows)), [], `${language}: run scripts/bird-side/add-labels.py`)
  }
  assert.match(read('scripts/bird-side/add-labels.py'), /os\.path\.join\(HERE, 'sightings', 'labels-approved\.txt'\)/)
})

// A file for each bird, at 747 birds. Listed among the files the service worker keeps by their hash, each
// would be a line of ngsw.json, which every visitor's worker downloads. So they are a data group of their
// own, kept as they are seen, with room for every bird and the list, and no group fetches one ahead of time.
test('the service worker lists no file of the sightings and fetches none ahead of time', () => {
  const { assetGroups, dataGroups } = JSON.parse(read('ngsw-config.json'))
  const ours = '/assets/data/bird-sightings/**'
  for (const group of assetGroups) {
    const named = group.resources.files.filter(pattern => /sightings/.test(pattern))
    assert.deepEqual(named, group.resources.files.includes('/assets/**') ? ['!' + ours] : [], group.name)
  }
  const group = dataGroups.filter(data => data.urls.some(url => /sightings/.test(url)))
  assert.equal(group.length, 1)
  assert.deepEqual(group[0].urls, [ours])
  assert.equal(group[0].cacheConfig.strategy, 'freshness')
  const cards = JSON.parse(read('src/assets/data/master.json')).length + JSON.parse(read('src/assets/data/hummingbirds.json')).length
  assert.ok(group[0].cacheConfig.maxSize > cards, `room for ${cards} birds’ files and the list`)
  assert.doesNotMatch(read('src/index.html'), /sightings/)
})
