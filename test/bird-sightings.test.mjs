// The maps of recorded sightings: the tool that draws them, their way into the repository, and the frame
// a bird's page shows them in.
//
// A bird's map of recorded sightings is drawn from counts that GBIF gives out as a download. The tool
// (scripts/bird-side/sightings/, its README is the guide) makes a record and a piece of a page for each
// bird; sightings_take_in.py is the one way those come into the repository, and sightings_check.py holds
// the repository to what it wrote. This file runs, with no file of counts at hand:
//
//   scripts/bird-side/sightings/test_sightings.py   the tool's own tests, on made-up counts: a file whose keys
//                                                   are codes, every line joined to its card by the bird's
//                                                   name, the table of names, the request the tool writes
//   scripts/bird-side/sightings/test_take_in.py     the way in and the check, on runs it makes itself in
//                                                   folders of temporary files, and on planted faults
//   scripts/bird-side/sightings/sightings_check.py  the repository as it is
//
// and holds what stands beside them in the app: the frame's style sheet to the tool's own rules for its
// piece, the frame's words to the sightings' approved list, the service worker to listing no such file,
// and made-up counts to being nowhere in what the site serves.
//
// The last tests of the file read the maps that were taken in, as plain data, with no Python: the list, the
// records and the served files against each other and the cards; what a record and a served file may say
// (no key of a download, no name of a file, no path); every hexagon inside its frame with a whole count;
// the credit; which cards have no map, by the table of names; the legend's line of a name that is joined
// for a region; every hexagon of such a map in its region, how many such maps the page of credits says there
// are, and the two flamingos each from its own name; and no stroke but the coast's.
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
  // What a record never says of its download, how a line of the file finds its card, and what the tool asks
  // for: each is the name of a test that must go on being tried, whatever else is added.
  const tests = read(`${HERE}/test_sightings.py`)
  for (const name of [
    'test_a_record_names_no_download_by_its_key_and_no_file_by_its_name',
    'test_a_file_whose_keys_are_codes_is_read_and_every_line_is_joined_by_its_name',
    'test_a_line_whose_name_is_no_cards_goes_by_a_number_of_the_table_of_keys',
    'test_it_gives_every_card_its_own_name_and_a_name_to_one_card',
    'test_a_table_that_breaks_its_rules_is_refused_in_one_sentence',
    'test_one_changed_cell_turns_a_name_to_be_confirmed_into_a_joined_one',
    'test_a_cards_own_name_waits_where_the_species_review_says_it_is_another_birds_or_a_part_of_the_bird',
    'test_a_cards_own_name_that_waits_gives_the_card_no_square_until_one_cell_says_yes',
    'test_a_cards_own_name_under_which_the_look_found_another_cards_bird_is_joined_for_a_region_alone',
    'test_a_cards_own_name_that_holds_two_groups_of_the_checklist_is_joined_for_the_lands_of_the_cards_group_alone',
    'test_a_cards_own_name_can_be_joined_for_a_region_alone_and_its_row_says_why',
    'test_a_name_of_an_old_book_names_its_leaf_and_the_words_and_every_step_of_its_tie',
    'test_a_name_with_lines_in_two_files_is_refused_and_named',
    'test_the_named_places_are_in_and_out',
    'test_the_boxes_stand_on_whole_and_half_degrees_and_on_no_border_of_a_state',
    'test_the_boxes_of_the_americas_hold_what_the_map_base_draws_of_them_and_no_other_land',
    'test_the_boxes_of_australia_and_new_zealand_hold_what_the_map_base_draws_of_them_and_no_other_land',
    'test_the_boxes_from_south_east_asia_to_australia_hold_what_the_map_base_draws_of_those_lands',
    'test_a_region_over_the_meridian_of_180_degrees_has_a_box_on_each_side_of_it',
    'test_a_name_joined_for_a_region_gives_the_card_its_squares_inside_and_counts_the_others_apart',
    'test_the_full_request_is_the_first_downloads_with_two_changes',
    'test_a_request_that_follows_it_names_only_the_given_cards_and_no_name_the_full_one_asks',
    'test_it_proposes_names_for_the_cards_without_a_line_and_joins_nothing',
  ])
    assert.match(tests, new RegExp(`^    def ${name}\\(self\\):$`, 'm'), name)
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
    'test_a_record_names_its_download_by_its_doi_and_never_by_its_key_or_a_files_name',
    'test_a_piece_has_to_be_what_its_record_makes_byte_for_byte',
    'test_a_bird_has_to_be_a_card_of_the_site',
    'test_a_bird_has_the_view_from_eight_hexagons_on',
    'test_a_made_up_piece_planted_in_the_data_is_named',
    'test_every_text_of_a_piece_is_a_fixed_word_or_a_named_text_of_its_record',
    'test_a_map_of_sightings_draws_no_line_but_the_coasts',
    'test_all_the_records_are_of_one_download',
    'test_a_run_of_two_files_read_as_one_names_both_downloads',
    'test_a_name_joined_for_a_region_is_said_by_the_record_as_the_table_of_names_says_it',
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
  const speaksOfMadeUp = /made[-_ ]up|not data/i
  for (const file of files(SERVED)) assert.doesNotMatch(read(file), speaksOfMadeUp, file)
  // A record has one field for it, which the way in reads, and a record of a download says `false` there.
  // That field is the one place where a record has the words: the look is at everything else of it.
  const ofRecord = text => (JSON.parse(text).made_up === false ? text.replace('"made_up": false', '') : text)
  for (const file of files(HERE).filter(file => file.startsWith(`${HERE}/record/`)))
    assert.doesNotMatch(ofRecord(read(file)), speaksOfMadeUp, file)
  // The look is alive: a record that says its counts are made up, in the field or in a text, is named, and so
  // is one that says in the field that they are not and in a text that they are.
  for (const [what, record] of [
    ['the field says so', { bird: 'A bird', made_up: true }],
    ['a text says so', { bird: 'A bird', made_up: false, words: { heading: 'Made-up counts, not data' } }],
    ['the field stands twice', { bird: 'A bird', made_up: false, also: [{ made_up: false }] }],
    ['no field', { bird: 'A bird', words: { heading: 'not data' } }],
  ]) assert.match(ofRecord(JSON.stringify(record, null, 1)), speaksOfMadeUp, what)
  assert.doesNotMatch(ofRecord(JSON.stringify({ bird: 'A bird', made_up: false, words: {} }, null, 1)), speaksOfMadeUp)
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
//
// But for one kind of line: the legend's line of a map whose records are filed under a name that is the
// bird's in one region alone ("records filed under T. guttata, Australia only"). It is a bird's name and a
// region's: this test makes the line of every row of the table of names that has a region (the first letter
// of the name, its other words, and the region's short word as sightings_region.py has it) and holds the
// list's lines of that shape to being exactly those, one for each such row. Such a line may be a row of a
// language file (the script that adds the rows makes one of every line of the list); no language has
// translated one, and a map shows it as it is written, in every language. The test says how many of them
// are no row of a language file yet.
const FILED_UNDER = /^records filed under [A-Z]\. [a-z-]+(?: [a-z-]+)*, [A-Za-z][A-Za-z -]* only$/
// The regions of sightings_region.py, read as text: a region's short word, and its boxes (south, north, west,
// east, in degrees), which are the boxes of the groups its line adds up (`_AUSTRALIA + _NEW_ZEALAND`).
let regions
const regionsOfTheTool = () => {
  if (regions) return regions
  const text = read(`${HERE}/sightings_region.py`)
  const groups = new Map([...text.matchAll(/^(_[A-Z_]+) = \(\n([\s\S]*?)^\)$/gm)].map(([, name, body]) =>
    [name, [...body.matchAll(/^ {8}\((-?[\d.]+), (-?[\d.]+), (-?[\d.]+), (-?[\d.]+),$/gm)].map(([, ...edges]) => edges.map(Number))]))
  regions = new Map([...text.matchAll(/^ {4}'([^']+)': \('([^']+)', ([_A-Z+ ]+)\),$/gm)].map(([, region, short, sum]) => {
    const boxes = sum.split(' + ').flatMap(name => groups.get(name) ?? assert.fail(`sightings_region.py: the region "${region}" adds up ${name}, which is no group of boxes`))
    assert.ok(boxes.length >= 1 && boxes.every(([south, north, west, east]) => south < north && west < east), `the boxes of the region "${region}"`)
    return [region, { short, boxes }]
  }))
  assert.ok(regions.size >= 1, 'sightings_region.py has no region this test can read')
  return regions
}
/** The legend's line of a name that the table joins for a region: the name by its first letter and its other words, and the region's short word. */
const lineOfARegion = ({ name, region }) => {
  const of = regionsOfTheTool().get(region)
  assert.ok(of, `sightings_region.py has no short word for the region "${region}"`)
  const [genus, ...others] = name.split(' ')
  return `records filed under ${genus[0]}. ${others.join(' ')}, ${of.short} only`
}
test('the fixed words of the sightings are rows of every language file, and the script that adds them reads their list', t => {
  const lines = read(`${HERE}/labels-approved.txt`).split('\n').filter(line => line)
  const approved = lines.filter(line => !FILED_UNDER.test(line))
  assert.ok(approved.length > 6, `${approved.length} lines`)
  // The lines that are left out here stand last in the list, and each is the line of a name and its region
  // in the table of names: one for each such row, in these words, and no other.
  const filed = lines.filter(line => FILED_UNDER.test(line))
  assert.deepEqual(lines.slice(lines.length - filed.length), filed, 'a line about a name and its region stands among the other words')
  const joinedForARegion = read(`${HERE}/names.tsv`).split('\n').slice(1).map(row => row.split('\t')).filter(row => row[6])
  assert.ok(joinedForARegion.length >= 1, 'no name of the table is joined for a region')
  const lineOf = ([, , name, , , , region]) => lineOfARegion({ name, region })
  assert.deepEqual([...filed].sort(), [...new Set(joinedForARegion.map(lineOf))].sort(), 'the lines about a name and its region are not the lines of the table\'s rows that have a region')
  assert.equal(filed.length, joinedForARegion.length, 'a line for each name that is joined for a region')
  for (const line of ['records filed under T. guttata, Australia only', 'records filed under A. novaeseelandiae major, New Zealand only',
    'records filed under P. ruber, the Americas only', 'records filed under M. javanica, South-East Asia to Australia only'])
    assert.match(line, FILED_UNDER)
  for (const line of ['Counted by half-degree square.', 'records filed under Taeniopygia guttata, Australia only', 'records filed under T. guttata'])
    assert.doesNotMatch(line, FILED_UNDER)
  const languages = files('src/assets/data/i18n').filter(name => name.endsWith('.json'))
  assert.ok(languages.length >= 11, `${languages.length} language files`)
  const noRow = new Set()
  for (const language of languages) {
    const rows = JSON.parse(read(language)).other
    assert.deepEqual(approved.filter(line => !(line in rows)), [], `${language}: run scripts/bird-side/add-labels.py`)
    for (const line of filed) if (!(line in rows)) noRow.add(line)
  }
  t.diagnostic(`${noRow.size} of the ${filed.length} legend's lines of the names that are joined for a region are no row of every language file yet`
    + (noRow.size ? `: ${[...noRow].join('; ')}` : ''))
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

// ---------------------------------------------------------------------------------------------------------
// The maps that were taken in.
//
// The check above holds every file to the hash it was taken in with and every piece to what its record
// makes. What follows reads the records and the served files themselves, as plain data, and holds them to
// what the tool's rules say of them (RULES.md beside the tool). Each look is a function that names what is
// wrong, and each test first tries its look on copies it makes in memory with one fault each: a look that
// does not name a planted fault fails the test, whatever the files hold. With no bird on the list (the way
// in's `--none`) there is nothing to copy, and the tests say so and pass.
const RECORDS = `${HERE}/record`
const json = file => JSON.parse(read(file))
const exists = folder => fs.existsSync(new URL('../' + folder, import.meta.url))
let all
/** Every bird of the list with its record and the file the site serves, read once. */
const takenIn = () => all ??= Object.entries(json(`${SERVED}/index.json`).birds).map(([scientific, slug]) =>
  ({ scientific, slug, record: json(`${RECORDS}/${slug}.json`), served: json(`${SERVED}/${slug}.json`) }))
/** A copy of a bird's files with one fault, which a function plants. */
const faulted = (bird, plant) => {
  const copy = structuredClone(bird)
  plant(copy)
  return copy
}
/** Every planted fault has to be named: `tried` is [what the fault is, what the look says of the copy, the words it has to say]. */
const named = tried => {
  for (const [what, said, words] of tried)
    assert.ok(said.some(sentence => sentence.includes(words)), `a planted fault was not found (${what}); the look said: ${said.join(' | ') || 'nothing'}`)
}
const cardsOfTheSite = () => new Map([...json('src/assets/data/master.json'), ...json('src/assets/data/hummingbirds.json')]
  .map(card => [card['Scientific name'], card['Common name']]))

/** The list, the records and the served files name the same birds, each a card of the site under its own two names. */
function listFaults(index, recordFiles, servedFiles, birds, cards) {
  const bad = []
  const slugs = Object.values(index)
  if (new Set(slugs).size !== slugs.length) bad.push('two birds of the list share a file')
  for (const slug of slugs) {
    if (!recordFiles.includes(`${slug}.json`)) bad.push(`${slug}: on the list and without a record`)
    if (!servedFiles.includes(`${slug}.json`)) bad.push(`${slug}: on the list and without a served file`)
  }
  for (const file of recordFiles) if (!slugs.includes(file.replace(/\.json$/, ''))) bad.push(`${file}: a record of a bird that is not on the list`)
  for (const file of servedFiles) if (file !== 'index.json' && !slugs.includes(file.replace(/\.json$/, ''))) bad.push(`${file}: a served file of a bird that is not on the list`)
  for (const { scientific, slug, record, served } of birds) {
    if (!cards.has(scientific)) bad.push(`${slug}: ${scientific} is no card of the site`)
    else if (record.bird !== cards.get(scientific)) bad.push(`${slug}: the record calls the bird ${record.bird}, and the card is ${cards.get(scientific)}`)
    if (record.scientific !== scientific || record.slug !== slug) bad.push(`${slug}: the record is of ${record.scientific} (${record.slug})`)
    if (served.bird !== scientific || served.slug !== slug) bad.push(`${slug}: the served file is of ${served.bird} (${served.slug})`)
  }
  return bad
}

test('the list, the records and the served files name the same birds, and each is a card of the site', t => {
  const index = json(`${SERVED}/index.json`).birds
  const names = folder => exists(folder) ? files(folder).map(file => file.slice(folder.length + 1)) : []
  const [recordFiles, servedFiles, birds, cards] = [names(RECORDS), names(SERVED), takenIn(), cardsOfTheSite()]
  if (birds.length) {
    const [first] = birds
    const other = { ...index, 'Avis ignota': 'no-such-bird' }
    const less = Object.fromEntries(Object.entries(index).slice(1))
    named([
      ['a bird on the list without its files', listFaults(other, recordFiles, servedFiles, birds, cards), 'no-such-bird: on the list and without a record'],
      ['the same', listFaults(other, recordFiles, servedFiles, birds, cards), 'no-such-bird: on the list and without a served file'],
      ['a record that the list does not name', listFaults(less, recordFiles, servedFiles, birds.slice(1), cards), `${first.slug}.json: a record of a bird that is not on the list`],
      ['a served file that the list does not name', listFaults(less, recordFiles, servedFiles, birds.slice(1), cards), `${first.slug}.json: a served file of a bird that is not on the list`],
      ['a bird that is no card', listFaults(index, recordFiles, servedFiles, birds, new Map([...cards].filter(([name]) => name !== first.scientific))), 'is no card of the site'],
      ['a record under another English name', listFaults(index, recordFiles, servedFiles, [faulted(first, bird => bird.record.bird += ' (another)')], cards), 'the record calls the bird'],
      ['a served file of another bird', listFaults(index, recordFiles, servedFiles, [faulted(first, bird => bird.served.bird = 'Avis ignota')], cards), 'the served file is of Avis ignota'],
    ])
  } else t.diagnostic('no bird has a map of recorded sightings: nothing to plant a fault in')
  assert.deepEqual(listFaults(index, recordFiles, servedFiles, birds, cards), [])
})

// What a record and a served file may say. RULES.md, part 2: of the source, the DOI, the date and the
// licence of each download, the SHA-256 of each file of counts, the keys and the names the bird's lines came
// under and a name's region; of the map, the frame, every drawn hexagon with its count, what was left out
// and what lies beyond the picture, and every sentence under the map. Nothing else: no observer, no day of
// a sighting, no place finer than a hexagon, no dataset, no path, no key of a download and no name of a file.
const RECORD = ['bird', 'box', 'by_step', 'card', 'date', 'doi', 'drawn', 'file_sha256', 'frame', 'hexagon_width', 'hexagons', 'hexagons_beyond',
  'hexagons_left_out', 'keys', 'licence', 'licence_address', 'made_up', 'names', 'records', 'records_beyond', 'records_left_out', 'scientific', 'slug',
  'where', 'words']
const RECORD_MAY = ['also', 'filed_under', 'lines_from']
const FURTHER_FILE = ['date', 'doi', 'file_sha256', 'licence', 'licence_address']
const WHERE = ['countries', 'records', 'sea', 'states', 'states_of']
const WORDS = ['alt', 'credit', 'heading', 'legend', 'legend_title', 'line', 'parts', 'rule', 'stamp', 'where']
const PARTS = ['credit', 'heading', 'line', 'rule']
const SERVED_FILE = ['bird', 'labels', 'piece', 'slug']
// What no text of either file holds, whatever field it stands in.
const NEVER = [
  [/\b\d{7}-\d{15}\b/, 'the key of a download'],
  [/gbif-\d|\.zip\b|\.meta\.json\b|\.tsv\b|\.csv\b/i, 'the name of a file'],
  [/(?:^|[\s"'(=:])(?:\/(?:home|fast|tmp|var|mnt|root|Users)\/|~\/|[A-Za-z]:\\)|\binbox\b/, 'a path of a machine'],
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i, 'the key of a dataset'],
  [/\b(?:19|20)\d\d-[01]\d-[0-3]\d\b/, 'a day as a single record has it'],
]
function fieldFaults({ slug, record, served }) {
  const bad = []
  const only = (what, has, may, also = []) => {
    const more = Object.keys(has).filter(field => !may.includes(field) && !also.includes(field))
    if (more.length) bad.push(`${slug}: ${what} has a field the tool’s rule does not name: ${more.join(', ')}`)
    const fewer = may.filter(field => !(field in has))
    if (fewer.length) bad.push(`${slug}: ${what} lacks ${fewer.join(', ')}`)
  }
  only('the record', record, RECORD, RECORD_MAY)
  for (const further of record.also ?? []) only('a further file of the record (`also`)', further, FURTHER_FILE)
  for (const name of record.filed_under ?? []) only('a name’s region (`filed_under`)', name, ['name', 'region'])
  only('`where`', record.where ?? {}, WHERE)
  only('`words`', record.words ?? {}, WORDS, ['filed_under'])
  only('`words.parts`', record.words?.parts ?? {}, PARTS)
  only('the served file', served, SERVED_FILE)
  // A drawn hexagon is its place in the grid and its count: three whole numbers, and no place finer.
  if (!Array.isArray(record.drawn) || !record.drawn.every(hexagon => Array.isArray(hexagon) && hexagon.length === 3 && hexagon.every(Number.isInteger)))
    bad.push(`${slug}: a drawn hexagon is more than its place in the grid and its count`)
  // Every text of both files, but for the shapes of the picture's paths, which are numbers and no text.
  const texts = []
  const walk = value => {
    if (typeof value === 'string') texts.push(value)
    else if (Array.isArray(value)) value.forEach(walk)
    else if (value && typeof value === 'object') Object.entries(value).forEach(([field, inner]) => { texts.push(field); walk(inner) })
  }
  walk(record)
  walk({ ...served, piece: String(served.piece).replace(/ d="[^"]*"/g, '') })
  for (const [form, what] of NEVER) {
    const held = texts.find(text => form.test(text))
    if (held) bad.push(`${slug}: a text holds ${what}: ${held.length > 80 ? held.slice(0, 77) + '…' : held}`)
  }
  return bad
}

test('a record and a served file say what the tool’s rule names and nothing else: no key of a download, no name of a file, no path', t => {
  const birds = takenIn()
  if (birds.length) {
    const [first] = birds
    const tried = (what, plant, words) => [what, fieldFaults(faulted(first, plant)), words]
    named([
      tried('the key of the download as a field', bird => bird.record.download_key = '0001234-261208123456789', 'the record has a field the tool’s rule does not name: download_key'),
      tried('the key of the download in a text', bird => bird.record.words.rule += ' Download 0001234-261208123456789.', 'a text holds the key of a download'),
      tried('the name of the file of counts', bird => bird.record.file = 'gbif-0001234-261208123456789.zip', 'a text holds the name of a file'),
      tried('a path', bird => bird.served.piece += '<!-- /home/somebody/inbox -->', 'a text holds a path of a machine'),
      tried('who reported', bird => bird.record.observers = ['A. Person'], 'the record has a field the tool’s rule does not name: observers'),
      tried('the day of a sighting', bird => bird.record.words.line += ' Last seen on 2026-11-30.', 'a text holds a day as a single record has it'),
      tried('a dataset', bird => bird.record.words.credit += ' 4fa7b334-ce0d-4e88-aaae-2e0c138d049e', 'a text holds the key of a dataset'),
      tried('a square under a hexagon', bird => bird.record.drawn[0].push([77, -244]), 'a drawn hexagon is more than its place in the grid and its count'),
      tried('a point', bird => bird.record.drawn[0][0] += 0.25, 'a drawn hexagon is more than its place in the grid and its count'),
      tried('a key of the download with a further file', bird => bird.record.also = [{ date: '', doi: '', file_sha256: '', licence: '', licence_address: '', download_key: 'x' }],
        'a further file of the record (`also`) has a field the tool’s rule does not name: download_key'),
      tried('a field more in the served file', bird => bird.served.squares = [], 'the served file has a field the tool’s rule does not name: squares'),
      tried('a record without its DOI', bird => delete bird.record.doi, 'the record lacks doi'),
    ])
  } else t.diagnostic('no bird has a map of recorded sightings: nothing to plant a fault in')
  assert.deepEqual(birds.flatMap(fieldFaults), [])
  // And the list of what was taken in names the downloads by the same five things, and by nothing else.
  const { download } = json(`${HERE}/taken-in.json`)
  if (download) {
    const { also = [], ...first } = download
    for (const one of [first, ...also]) assert.deepEqual(Object.keys(one).sort(), FURTHER_FILE)
    assert.deepEqual(NEVER.filter(([form]) => form.test(JSON.stringify(download))).map(([, what]) => what), [])
  }
})

// The grid, as sightings_grid.py has it: a hexagon (c, r) of a width has its middle at c * width / 2 and
// r * 1.5 * side, where side = width / √3; it is `width` wide and two sides tall. The map goes round after
// 3,600 units. A frame holds the hexagons it shows (the rule lets a frame be 0.6 units short of them), but
// for a hexagon at the edge where the maps of the world end, which is cut there.
const PERIOD = 3600
const SLACK = 0.6
function hexagonFaults({ slug, record, served }, least, world) {
  const bad = []
  const [fx, fy, fw, fh] = record.box
  const width = record.hexagon_width
  const side = width / Math.sqrt(3)
  const [top, bottom] = [world[1], world[1] + world[3]]
  const seen = new Set()
  let records = 0
  for (const [c, r, count] of record.drawn) {
    const [x, y] = [c * width / 2, r * 1.5 * side]
    const across = fw >= PERIOD - 1e-6 || [-1, 0, 1].some(turn => x - width / 2 + turn * PERIOD >= fx - SLACK && x + width / 2 + turn * PERIOD <= fx + fw + SLACK)
    const shown = y + side > fy && y - side < fy + fh
    const down = (y - side >= fy - SLACK || Math.abs(fy - top) < 0.05) && (y + side <= fy + fh + SLACK || Math.abs(fy + fh - bottom) < 0.05)
    if (!across || !shown || !down) bad.push(`${slug}: the hexagon ${c}, ${r} does not lie inside the map’s frame`)
    if (!Number.isInteger(count) || count < 1) bad.push(`${slug}: the hexagon ${c}, ${r} has ${count} records, which is no whole number above 0`)
    if (seen.has(`${c} ${r}`)) bad.push(`${slug}: the hexagon ${c}, ${r} is drawn twice`)
    seen.add(`${c} ${r}`)
    records += count
  }
  if (record.hexagons !== record.drawn.length || record.records !== records)
    bad.push(`${slug}: the record counts ${record.hexagons} hexagons with ${record.records} records, and draws ${record.drawn.length} with ${records}`)
  if (record.drawn.length < least.hexagons) bad.push(`${slug}: ${record.drawn.length} hexagons are drawn, and a map has at least ${least.hexagons}`)
  if (records < least.records) bad.push(`${slug}: the drawn hexagons hold ${records} records, and a map has at least ${least.records}`)
  // The picture: its frame is the record's, and it draws every hexagon of the record, each beginning inside the frame
  // or within a hexagon of it (a hexagon is a path's piece that begins at its top corner).
  const [, box] = served.piece.match(/<svg [^>]*\bviewBox="([^"]*)"/) ?? []
  const view = (box ?? '').split(' ').map(Number)
  if (view.length !== 4 || view.some((edge, i) => Math.abs(edge - record.box[i]) > 0.051)) bad.push(`${slug}: the picture’s frame (${box}) is not the record’s`)
  const [, drawn = ''] = served.piece.match(/<g class="hexagons">([\s\S]*?)<\/g>/) ?? []
  const starts = [...drawn.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)])
  if (starts.length < record.drawn.length) bad.push(`${slug}: the picture draws ${starts.length} hexagons, and the record ${record.drawn.length}`)
  if (starts.some(([x, y]) => x < fx - width || x > fx + fw + width || y < fy - 2 * side || y > fy + fh + 2 * side)) bad.push(`${slug}: the picture draws a hexagon outside its frame`)
  return bad
}

test('every hexagon of a map lies inside the map’s frame and has a whole count above 0, and a map has the least the rule asks for', t => {
  const rule = read(`${HERE}/sightings_rule.py`)
  const least = { hexagons: Number(rule.match(/^MIN_HEXAGONS = (\d+)$/m)?.[1]), records: Number(rule.match(/^MIN_RECORDS = (\d+)$/m)?.[1]) }
  assert.ok(least.hexagons >= 1 && least.records >= 1, 'sightings_rule.py says how many hexagons and records a map has at the least')
  // Where the maps of the world end, north and south: the widest frame of the map base.
  const world = json('scripts/bird-side/map/frames.json').frames['world-antarctica'].box
  const birds = takenIn()
  if (birds.length) {
    const [first] = birds
    const tried = (what, plant, words) => [what, hexagonFaults(faulted(first, plant), least, world), words]
    const far = first.record.box[0] + first.record.box[2] / 2 + PERIOD / 2
    named([
      tried('a hexagon half way round the world from the frame', bird => bird.record.drawn[0][0] = Math.round(far / (bird.record.hexagon_width / 2)), 'does not lie inside the map’s frame'),
      tried('a hexagon far below the frame', bird => bird.record.drawn[0][1] += 4000, 'does not lie inside the map’s frame'),
      tried('a hexagon without a record', bird => bird.record.drawn[0][2] = 0, 'which is no whole number above 0'),
      tried('half a record', bird => bird.record.drawn[0][2] += 0.5, 'which is no whole number above 0'),
      tried('a hexagon twice', bird => bird.record.drawn.push([...bird.record.drawn[0]]), 'is drawn twice'),
      tried('a count that is not the sum', bird => bird.record.records += 1, 'the record counts'),
      tried('seven hexagons', bird => { bird.record.drawn.length = least.hexagons - 1; bird.record.hexagons = least.hexagons - 1 }, `a map has at least ${least.hexagons}`),
      tried('too few records', bird => bird.record.drawn.forEach(hexagon => hexagon[2] = 1), `a map has at least ${least.records}`),
      tried('a picture of another frame', bird => bird.served.piece = bird.served.piece.replace(/viewBox="[^"]*"/, 'viewBox="0 0 10 10"'), 'the picture’s frame'),
      tried('a picture without its hexagons', bird => bird.served.piece = bird.served.piece.replace(/<g class="hexagons">[\s\S]*?<\/g>/, '<g class="hexagons"></g>'), 'the picture draws 0 hexagons'),
    ])
  } else t.diagnostic('no bird has a map of recorded sightings: nothing to plant a fault in')
  assert.deepEqual(birds.flatMap(bird => hexagonFaults(bird, least, world)), [])
})

// The credit under a map, as RULES.md (part 3) has it: the download as GBIF asks for it to be cited, the
// licence as the download states it, by a name the tool knows and that name's own address, once for every
// download the bird's lines came from; then that this site uses the counts for no commercial purpose.
function creditFaults({ slug, record, served }, licences, sentences) {
  const bad = []
  const [, credit] = served.piece.match(/<p class="seen-credit">([\s\S]*?)<\/p>/) ?? []
  if (credit === undefined) return [`${slug}: the piece has no credit`]
  const spans = [...credit.matchAll(/<span (data-seen="credit"|data-label)>([^<]*)<\/span>/g)].map(([, kind, text]) => [kind === 'data-label' ? 'label' : 'credit', text])
  if (credit.replace(/<span (?:data-seen="credit"|data-label)>[^<]*<\/span>/g, '').trim()) bad.push(`${slug}: the credit holds more than its sentences (a link, or a text of no kind)`)
  const downloads = [record, ...record.also ?? []]
  const from = (record.lines_from ?? [0]).map(place => downloads[place])
  const cited = spans.filter(([kind]) => kind === 'credit').map(([, text]) => text)
  if (cited.length !== from.length || !cited.length) bad.push(`${slug}: the credit names ${cited.length} downloads, and the bird’s lines came from ${from.length}`)
  cited.forEach((text, i) => {
    const [, date, doi, licence, address] = text.match(/^Sightings: GBIF\.org \((\d{2} [A-Z][a-z]+ \d{4})\) GBIF Occurrence Download https:\/\/doi\.org\/(10\.\d{4,9}\/[A-Za-z0-9._;()/-]*[A-Za-z0-9])\. Licence: ([^()]+) \((https?:\/\/[^\s()]+)\)\.$/) ?? []
    if (!date) return bad.push(`${slug}: a sentence of the credit does not name its download as GBIF asks: ${text}`)
    const plain = address.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/legalcode$/, '').replace(/\/$/, '')
    if (licences.get(licence) !== plain) bad.push(`${slug}: the credit names the licence ${licence} (${address}), which is no licence the tool has a name for with its own address`)
    const of = from[i] ?? {}
    if (of.doi !== doi || of.date !== date || of.licence !== licence || of.licence_address !== address) bad.push(`${slug}: a sentence of the credit is not of the download its record names: ${text}`)
  })
  const fixed = spans.filter(([kind]) => kind === 'label').map(([, text]) => text)
  if (!fixed.includes(sentences.nonCommercial)) bad.push(`${slug}: the credit does not say that this site uses the counts for no commercial purpose`)
  if (spans.findIndex(([kind]) => kind === 'label') < cited.length) bad.push(`${slug}: the credit does not begin with its downloads`)
  return bad
}

test('the credit under every map names its download as GBIF asks, a licence the tool has a name for, and no commercial purpose', t => {
  const [, table] = read(`${HERE}/sightings_download.py`).match(/^LICENCES = \(\n([\s\S]*?)^\)$/m) ?? []
  const licences = new Map([...(table ?? '').matchAll(/^    \('([^']+)', '([^']+)'\),$/gm)].map(([, name, address]) => [name, address]))
  assert.ok(licences.size >= 3, 'sightings_download.py has the licences a download can state, each with its name and its address')
  const [, nonCommercial] = read(`${HERE}/sightings_words.py`).match(/^NON_COMMERCIAL = '([^']+)'$/m) ?? []
  assert.equal(nonCommercial, 'This site uses the counts for no commercial purpose.')
  const birds = takenIn()
  if (birds.length) {
    const [first] = birds
    const tried = (what, plant, words) => [what, creditFaults(faulted(first, plant), licences, { nonCommercial }), words]
    const piece = how => bird => {
      const changed = how(bird.served.piece)
      assert.notEqual(changed, bird.served.piece, 'the fault was not planted')
      bird.served.piece = changed
    }
    named([
      tried('a credit in other words', piece(text => text.replace('GBIF Occurrence Download', 'a download of GBIF')), 'does not name its download as GBIF asks'),
      tried('a credit without the DOI', piece(text => text.replace(/https:\/\/doi\.org\/[^ <]*\. Licence/, 'Licence')), 'does not name its download as GBIF asks'),
      tried('another download’s DOI', piece(text => text.replace(/(https:\/\/doi\.org\/10\.\d+\/)[^ <]*\. Licence/, '$1dl.other. Licence')), 'is not of the download its record names'),
      tried('a licence the tool does not know', piece(text => text.replace(/Licence: [^()]+ \(/, 'Licence: CC BY-SA 4.0 (')), 'which is no licence the tool has a name for'),
      tried('a licence under another licence’s address', piece(text => text.replace(/(Licence: [^()]+ \()[^)]*\)/, '$1http://creativecommons.org/publicdomain/mark/1.0/)')), 'which is no licence the tool has a name for'),
      tried('no word on commercial use', piece(text => text.replace(`<span data-label>${nonCommercial}</span>`, '')), 'does not say that this site uses the counts for no commercial purpose'),
      tried('a link in the credit', piece(text => text.replace(/(<p class="seen-credit">)/, '$1<a href="https://doi.org/">GBIF</a> ')), 'the credit holds more than its sentences'),
      tried('no credit', piece(text => text.replace(/<p class="seen-credit">[\s\S]*?<\/p>/, '')), 'the piece has no credit'),
      tried('a download less than the record names', bird => { bird.record.also = [{ ...bird.record, doi: '10.15468/dl.other' }]; bird.record.lines_from = [0, 1] }, 'the bird’s lines came from 2'),
    ])
  } else t.diagnostic('no bird has a map of recorded sightings: nothing to plant a fault in')
  assert.deepEqual(birds.flatMap(bird => creditFaults(bird, licences, { nonCommercial })), [])
})

// Which lines may draw a map: the table of names says it, and no list written here. A name that waits for a
// person's yes (the cell says `to be confirmed`) gives its card no square until the cell says `confirmed on` and
// a day, and a name the table does not join gives none at all. So a record, which says under which names its
// bird's lines came, names only names that the table joins for that card. A card whose own name waits can have
// a map all the same, where a person confirmed another name of its bird: the map is then drawn from that name's
// lines alone, and the record does not name the card's own. And a card that is a race of a species has no line
// of its own in a download: the lines of the whole species are never the race's, and it has no map.
const namesOfTheTable = () => {
  const [head, ...rows] = read(`${HERE}/names.tsv`).split('\n').filter(row => row).map(row => row.split('\t'))
  return rows.map(row => Object.fromEntries(head.map((column, i) => [column, row[i] ?? ''])))
}
const JOINED = /^(?:yes|confirmed on \d{4}-\d{2}-\d{2})$/
function nameFaults(birds, rows) {
  const bad = []
  const races = new Set(rows.filter(row => row.kind === 'species-of-race').map(row => row.scientific_name))
  for (const { scientific, slug, record } of birds) {
    if (races.has(scientific)) bad.push(`${slug}: ${scientific} has a map of recorded sightings, and it is a race of a species`)
    if (!Array.isArray(record.names) || !record.names.length) bad.push(`${slug}: the record does not say under which names the bird’s lines came`)
    for (const name of record.names ?? []) {
      const row = rows.find(row => row.name.toLowerCase() === String(name).toLowerCase())
      if (!row) continue                                    // a line whose name is no card's went by its key: the tool's report says how many
      if (row.scientific_name !== scientific) bad.push(`${slug}: the map is drawn from lines under ${name}, which the table of names gives to ${row.scientific_name}`)
      else if (row.joined === 'to be confirmed') bad.push(`${slug}: the map is drawn from lines under ${name}, which waits for a person’s yes`)
      else if (!JOINED.test(row.joined)) bad.push(`${slug}: the map is drawn from lines under ${name}, which the table of names does not join (“${row.joined}”)`)
    }
  }
  return bad
}

test('no map is drawn from the lines of a name that waits for a person’s yes, and no card that is a race of a species has a map', t => {
  const rows = namesOfTheTable()
  assert.deepEqual(Object.keys(rows[0]), ['card_id', 'scientific_name', 'name', 'kind', 'asked', 'joined', 'region', 'source'])
  const row = (name, kind, joined, of = 'Avis ignota') => ({ card_id: '9999', scientific_name: of, name, kind, asked: 'yes', joined, region: '', source: '' })
  const bird = (...names) => [{ scientific: 'Avis ignota', slug: 'a-bird', record: { names } }]
  named([
    ['a map from a card’s own name that waits', nameFaults(bird('Avis ignota'), [row('Avis ignota', 'card', 'to be confirmed')]), 'under Avis ignota, which waits for a person’s yes'],
    ['a map from another name that waits', nameFaults(bird('Avis nova'), [row('Avis ignota', 'card', 'yes'), row('Avis nova', 'ebird', 'to be confirmed')]), 'under Avis nova, which waits for a person’s yes'],
    ['a map from a name that waits beside one that is joined', nameFaults(bird('Avis ignota', 'Avis nova'), [row('Avis ignota', 'card', 'yes'), row('Avis nova', 'gbif-list', 'to be confirmed')]), 'under Avis nova, which waits'],
    ['a map from a name the table does not join', nameFaults(bird('Avis nova'), [row('Avis ignota', 'card', 'yes'), row('Avis nova', 'wikidata-alias', 'no')]), 'which the table of names does not join'],
    ['a map from another card’s name', nameFaults(bird('Avis altera'), [row('Avis ignota', 'card', 'yes'), row('Avis altera', 'card', 'yes', 'Avis altera')]), 'which the table of names gives to Avis altera'],
    ['a map of a race', nameFaults(bird('Avis ignota'), [row('Avis ignota', 'card', 'yes'), row('Avis', 'species-of-race', 'no')]), 'it is a race of a species'],
    ['a record without its names', nameFaults(bird(), [row('Avis ignota', 'card', 'yes')]), 'does not say under which names'],
  ])
  // A card whose own name waits has a map where a person confirmed another name of its bird, and only from that name's lines.
  const confirmed = [row('Avis ignota', 'card', 'to be confirmed'), row('Avis nova', 'ebird', 'confirmed on 2026-12-10')]
  assert.deepEqual(nameFaults(bird('Avis nova'), confirmed), [])
  assert.deepEqual(nameFaults(bird('Avis ignota'), [row('Avis ignota', 'card', 'confirmed on 2026-12-10')]), [], 'a card whose own name a person has confirmed may have a map')
  const birds = takenIn()
  // The look finds each name of the table as it stands that waits, or is not joined, in the record of a bird that is taken in.
  for (const waits of rows.filter(row => !JOINED.test(row.joined))) {
    const of = birds.find(bird => bird.scientific === waits.scientific_name)
    if (of) named([[`${waits.name} among the names of ${of.slug}`, nameFaults([faulted(of, copy => copy.record.names.push(waits.name))], rows), `under ${waits.name}`]])
  }
  const own = new Set(rows.filter(row => row.kind === 'card' && row.joined === 'to be confirmed').map(row => row.scientific_name))
  t.diagnostic(`${birds.filter(bird => own.has(bird.scientific)).length} of ${birds.length} maps are of a card whose own name waits, each drawn from another name of its bird`)
  assert.deepEqual(nameFaults(birds, rows), [])
})

// A name that is a card's in one region alone: the legend of that card's map says under which name its
// records are filed and where, in the one line the table's row makes, and no other map has such a line.
function legendFaults({ scientific, slug, record, served }, rows) {
  const bad = []
  const has = [...served.piece.matchAll(/<p class="seen-key-title" data-label>(records filed under [^<]*)<\/p>/g)].map(([, line]) => line)
  const due = rows.filter(row => row.region && row.scientific_name === scientific && record.names.includes(row.name)).map(lineOfARegion)
  for (const line of due) if (!has.includes(line)) bad.push(`${slug}: the legend lacks the line “${line}”`)
  for (const line of has) if (!due.includes(line)) bad.push(`${slug}: the legend says “${line}”, and the table of names joins no name of the bird’s lines for a region`)
  if ((served.piece.match(/records filed under/g) ?? []).length !== has.length) bad.push(`${slug}: the piece speaks of the name its records are filed under outside the legend`)
  if (has.some(line => !served.labels.includes(line))) bad.push(`${slug}: a line of the legend is not among the fixed words the site is handed`)
  return bad
}

test('the legend says under which name the records are filed on the map of a card whose name is joined for a region, and on no other map', t => {
  const rows = namesOfTheTable()
  const birds = takenIn()
  const withLine = birds.filter(bird => /records filed under/.test(bird.served.piece))
  // The look is tried on birds the table chooses: a card that is due the line and has it, and one that is due none
  // and has none. So a line on another bird's map is named by the look, with the bird, and not by a trial gone wrong.
  const dueALine = bird => rows.some(row => row.region && row.scientific_name === bird.scientific && bird.record.names.includes(row.name))
  const due = withLine.find(dueALine)
  const without = birds.find(bird => !dueALine(bird) && !/records filed under/.test(bird.served.piece))
  const tried = []
  if (due)
    tried.push(['a map of such a card without its line', legendFaults(faulted(due, bird => bird.served.piece = bird.served.piece.replace(/<p class="seen-key-title" data-label>records filed under [^<]*<\/p>/, '')), rows), 'the legend lacks the line'],
      ['another name in the line', legendFaults(faulted(due, bird => bird.served.piece = bird.served.piece.replace(/records filed under [A-Z]\. /, 'records filed under X. ')), rows), 'the legend lacks the line'])
  if (without)
    tried.push(['the line on a map of another card', legendFaults(faulted(without, bird => bird.served.piece = bird.served.piece.replace('<ul class="seen-key"', '<p class="seen-key-title" data-label>records filed under A. ignota, Australia only</p><ul class="seen-key"')), rows), 'joins no name of the bird’s lines for a region'],
      ['the words outside the legend', legendFaults(faulted(without, bird => bird.served.piece = bird.served.piece.replace('<p class="seen-rule">', '<p class="seen-rule">records filed under A. ignota ')), rows), 'outside the legend'])
  named(tried)
  if (!tried.length) t.diagnostic('no bird has a map of recorded sightings: nothing to plant a fault in')
  assert.deepEqual(birds.flatMap(bird => legendFaults(bird, rows)), [])
  // Every card of the table that has such a name and a map is one of those: the line is on its map.
  for (const row of rows.filter(row => row.region))
    for (const bird of birds.filter(bird => bird.scientific === row.scientific_name && bird.record.names.includes(row.name)))
      assert.ok(withLine.includes(bird), bird.slug)
  t.diagnostic(`${withLine.length} of ${birds.length} maps have the line`)
})

// A map of a name that is joined for a region holds that region alone. A record says which hexagons are drawn,
// and no square: so a hexagon is held to the region by the squares it can be made of. A square of the counts
// falls into the hexagon that holds its middle (sightings_grid.py: the map's projection, and a grid that is fixed
// in the map's units), and only squares of the region's boxes are the card's. So every drawn hexagon of such a
// map is the hexagon of at least one square of the region: a hexagon that holds no square's middle of the region
// was drawn from a square outside it. (A hexagon's own middle may lie outside a box, at a region's edge.)
// The record says the name and the region as the table of names says them, of every name it rests on that the
// table joins for a region, and of no other.
const projectionOfTheMap = () => {
  const { central_meridian: central, units_per_degree_of_longitude: units, period } = json('scripts/bird-side/map/areas.json').projection
  assert.equal(period, PERIOD)
  return {
    x: lon => ((((lon - central + 180) % 360) + 360) % 360 - 180) * units,
    y: lat => -(180 * units / Math.PI) * 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * Math.PI / 180)),
  }
}
/** The hexagon (c, r) of a width that a point of the map lies in, as Grid.of_point has it. */
const hexagonOf = (x, y, width) => {
  const [row, across] = [1.5 * width / Math.sqrt(3), Math.round(PERIOD / width)]
  const [rf, qf] = [y / row, x / width - y / row / 2]
  const sf = -qf - rf
  let [q, r] = [Math.round(qf), Math.round(rf)]
  const s = Math.round(sf)
  const [dq, dr, ds] = [Math.abs(q - qf), Math.abs(r - rf), Math.abs(s - sf)]
  if (dq > dr && dq > ds) q = -r - s
  else if (dr > ds) r = -q - s
  const c = 2 * q + r
  return [(((c + across) % (2 * across)) + 2 * across) % (2 * across) - across, r]
}
const hexagonsOfRegions = new Map()
/** Every hexagon of a width that holds the middle of a half-degree square of a region's boxes, as `c r`. */
const hexagonsOf = (region, width) => {
  const key = `${region} ${width}`
  if (!hexagonsOfRegions.has(key)) {
    const { x, y } = projectionOfTheMap()
    const held = new Set()
    for (const [south, north, west, east] of regionsOfTheTool().get(region)?.boxes ?? [])
      for (let lat = south; lat < north; lat += 0.5)
        for (let lon = west; lon < east; lon += 0.5)
          held.add(hexagonOf(x(lon + 0.25), y(lat + 0.25), width).join(' '))
    hexagonsOfRegions.set(key, held)
  }
  return hexagonsOfRegions.get(key)
}
function regionFaults({ scientific, slug, record }, rows) {
  const bad = []
  const filed = record.filed_under ?? []
  const names = record.names ?? []
  for (const { name, region } of filed) {
    const row = rows.find(row => row.name === name && row.scientific_name === scientific)
    if (!names.includes(name)) bad.push(`${slug}: the record names a region for ${name}, which is none of the names its lines came under`)
    if (!regionsOfTheTool().has(region)) bad.push(`${slug}: the record joins ${name} for “${region}”, which is no region of the tool`)
    if ((row?.region ?? '') !== region) bad.push(`${slug}: the record says ${name} is the bird’s in “${region}” alone, and the table of names says “${row?.region ?? ''}”`)
  }
  for (const name of names) {
    const row = rows.find(row => row.name === name && row.scientific_name === scientific)
    if (row?.region && !filed.some(of => of.name === name)) bad.push(`${slug}: the table of names joins ${name} for “${row.region}” alone, and the record says nothing of a region`)
  }
  // Where every name of the record is joined for a region, every hexagon of the map is made of squares of those regions.
  if (filed.length && names.every(name => filed.some(of => of.name === name)) && filed.every(of => regionsOfTheTool().has(of.region))) {
    const held = filed.map(of => hexagonsOf(of.region, record.hexagon_width))
    for (const [c, r] of record.drawn)
      if (!held.some(hexagons => hexagons.has(`${c} ${r}`))) bad.push(`${slug}: the hexagon ${c}, ${r} holds no square of the region its name is joined for`)
  }
  return bad
}

test('a map of a name that is joined for a region holds no hexagon outside the region, and its record says the region as the table of names does', t => {
  const rows = namesOfTheTable()
  const birds = takenIn()
  const { x, y } = projectionOfTheMap()
  // the grid, held to a record: the hexagon of a square that lies well inside a land of the first region is one the tool drew there
  assert.deepEqual(hexagonOf(0, 0, 20), [0, 0])
  assert.deepEqual(hexagonOf(x(11 + 1.9), y(0.2), 20), [2, 0])
  assert.deepEqual(hexagonOf(x(-169), y(0), 10), [-360, 0], 'a point on the far side of the map’s edge is in the first column again')
  const ofARegion = birds.filter(bird => (bird.record.filed_under ?? []).length)
  if (ofARegion.length) {
    for (const bird of ofARegion) {
      // a place far from every region of this bird: half way round the world from its first drawn hexagon, on the equator
      const width = bird.record.hexagon_width
      const [c] = bird.record.drawn[0]
      const far = [((c + PERIOD / width) % (2 * PERIOD / width)), 0]
      const farAway = hexagonOf(far[0] * width / 2, 0, width)
      const { name, region } = bird.record.filed_under[0]
      const emptied = rows.map(row => row.name === name ? { ...row, region: '' } : row)
      const another = rows.map(row => row.name === name ? { ...row, region: [...regionsOfTheTool().keys()].find(other => other !== region) } : row)
      named([
        [`${bird.slug}: a hexagon far outside the region, planted into the record`, regionFaults(faulted(bird, copy => copy.record.drawn.push([...farAway, 5])), rows), 'holds no square of the region its name is joined for'],
        [`${bird.slug}: the row’s region emptied in a copy of the table`, regionFaults(bird, emptied), 'and the table of names says “”'],
        [`${bird.slug}: another region in the row`, regionFaults(bird, another), 'and the table of names says “'],
        [`${bird.slug}: a record that says nothing of the region`, regionFaults(faulted(bird, copy => delete copy.record.filed_under), rows), 'and the record says nothing of a region'],
        [`${bird.slug}: a region that is none of the tool’s`, regionFaults(faulted(bird, copy => copy.record.filed_under[0].region = 'the Moon'), rows), 'which is no region of the tool'],
        [`${bird.slug}: a region for a name the lines did not come under`, regionFaults(faulted(bird, copy => copy.record.filed_under.push({ name: 'Avis ignota', region })), rows), 'which is none of the names its lines came under'],
      ])
    }
  } else t.diagnostic('no map is of a name that is joined for a region: nothing to plant a fault in')
  assert.deepEqual(birds.flatMap(bird => regionFaults(bird, rows)), [])
  // Every name that the table joins for a region and that a map rests on is said so by that map's record.
  const said = new Set(ofARegion.flatMap(bird => bird.record.filed_under.map(of => of.name)))
  for (const row of rows.filter(row => row.region))
    if (birds.some(bird => bird.scientific === row.scientific_name && bird.record.names.includes(row.name))) assert.ok(said.has(row.name), row.name)
  t.diagnostic(`${ofARegion.length} of ${birds.length} maps are of a name that is joined for a region: ${ofARegion.map(bird => `${bird.slug} (${bird.record.filed_under.map(of => of.region).join(', ')})`).join('; ')}`)
})

// The page of credits that the front README links to (docs/credits.md) says how many maps hold the records of
// their name in one region alone. The number is the number of the records that were taken in and say a region,
// said at the start of its line, in a word up to twelve or in digits. The page's two other counts of the maps
// (the cards that have one and the cards that have none) are held to the list by test/readme.test.mjs.
const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve']
const OF_ONE_REGION = /^(\S+) maps? holds? the records of (?:their|its) name in one region alone\b.*$/gm
/** What is wrong with what a page says of the maps of one region, where so many records say a region. */
function pageFaults(page, count) {
  const lines = [...page.matchAll(OF_ONE_REGION)]
  if (!lines.length) return count ? [`docs/credits.md does not say how many maps hold the records of their name in one region alone, in a line that begins with the number: ${count} of the records that were taken in say a region`] : []
  const bad = lines.length > 1 ? ['docs/credits.md says twice how many maps hold the records of their name in one region alone'] : []
  for (const [, said] of lines) {
    const number = COUNT_WORDS.includes(said) ? COUNT_WORDS.indexOf(said) : /^\d+$/.test(said) ? Number(said) : NaN
    if (number !== count) bad.push(`docs/credits.md says “${said}” of the maps that hold the records of their name in one region alone, and ${count} of the records that were taken in say a region`)
  }
  // The line speaks of every such map at once, so it gives no reason that only some of them have. That a name holds
  // another bird outside its region is said by some rows of the table of names and not by every one (the Australasian
  // Pipit's says that its name also holds squares in other lands, and no file says whose those are).
  for (const [line] of lines) if (/\banother bird\b/.test(line)) bad.push('docs/credits.md says of every map of one region that its name holds another bird elsewhere: the table of names says that of some of its rows with a region and not of all, so the line says that the name also holds records elsewhere, and no more')
  return bad
}

test('the page of credits says of as many maps as the records say a region that they hold the records of their name in one region alone', t => {
  const page = read('docs/credits.md')
  const count = takenIn().filter(bird => (bird.record.filed_under ?? []).length).length
  const [line] = page.match(OF_ONE_REGION) ?? []
  // The faults are planted in a copy of the page that says the records' number, so that a page with another
  // number is named for what it says and not for a planted fault that went unseen.
  const first = with_ => line.replace(/^\S+/, with_)
  const right = line && page.replaceAll(line, first(COUNT_WORDS[count] ?? String(count)))
  const planted = with_ => right.replace(first(COUNT_WORDS[count] ?? String(count)), with_)
  if (line) named([
    ['one map more than the records have', pageFaults(planted(first(COUNT_WORDS[count + 1] ?? String(count + 1))), count), 'of the records that were taken in say a region'],
    ['one map fewer, in digits', pageFaults(planted(first(String(count - 1))), count), 'of the records that were taken in say a region'],
    ['a word that is no number', pageFaults(planted(first('Some')), count), 'says “Some” of the maps'],
    ['the sentence taken out', pageFaults(right.replace(first(COUNT_WORDS[count] ?? String(count)) + '\n', ''), count || 1), 'does not say how many maps'],
    ['the sentence twice', pageFaults(planted(first(COUNT_WORDS[count] ?? String(count)) + '\n' + first(COUNT_WORDS[count] ?? String(count))), count), 'says twice'],
    ['a record more that says a region', pageFaults(right, count + 1), 'of the records that were taken in say a region'],
    ['another bird as the reason of every such map', pageFaults(right.replace(/^(\S+ maps? holds? the records of (?:their|its) name in one region alone)\b.*$/m, '$1, because the name holds another bird elsewhere, and the legend of each says so.'), count), 'says of every map of one region that its name holds another bird elsewhere'],
  ])
  else t.diagnostic('docs/credits.md has no such line: the faults are planted in made-up pages alone')
  named([
    ['a page that says nothing of such maps, where one record says a region', pageFaults('A bird’s page can also show a map of recorded sightings.\n', 1), 'does not say how many maps'],
    ['a page that speaks of such maps where no record says a region', pageFaults('Two maps hold the records of their name in one region alone.\n', 0), 'says “Two” of the maps'],
  ])
  assert.deepEqual(pageFaults('A bird’s page can also show a map of recorded sightings.\n', 0), [], 'a page need not speak of such maps where no record says a region')
  assert.deepEqual(pageFaults('One map holds the records of its name in one region alone, and its legend says so.\n', 1), [], 'one map is said as one')
  assert.deepEqual(pageFaults('13 maps hold the records of their name in one region alone.\n', 13), [], 'the number may stand in digits')
  named([['a made-up page that gives another bird as the reason', pageFaults('Two maps hold the records of their name in one region alone, because the name holds another bird elsewhere.\n', 2), 'says of every map of one region that its name holds another bird elsewhere']])
  assert.deepEqual(pageFaults('Two maps hold the records of their name in one region alone, because the name also holds records elsewhere.\n', 2), [], 'that the name also holds records elsewhere is what every row with a region says')
  assert.deepEqual(pageFaults(page, count), [])
  t.diagnostic(`${count} of the records that were taken in say a region; docs/credits.md: ${line ? `“${line}”` : 'no line about such maps'}`)
})

// Two cards, two flamingos, and one name under which GBIF files both: Phoenicopterus ruber. The American
// Flamingo's map is drawn from that name inside the Americas alone, and the Greater Flamingo's from its own name,
// Phoenicopterus roseus, and from no line of the other. A hexagon in the Old World on the first map, or the
// first card's name among the names of the second, would be one card's bird on the other card's map.
test('the American Flamingo’s map holds its own name’s records in the Americas alone, and the Greater Flamingo’s no line of that name', t => {
  const rows = namesOfTheTable()
  const birds = takenIn()
  const [american, greater] = ['Phoenicopterus ruber', 'Phoenicopterus roseus'].map(name => birds.find(bird => bird.scientific === name))
  const row = rows.find(row => row.name === 'Phoenicopterus ruber')
  assert.deepEqual([row.kind, row.scientific_name, row.region], ['card', 'Phoenicopterus ruber', 'the Americas'])
  assert.match(row.joined, JOINED)
  // Each card is held by itself: a take-in after which one of the two has no map leaves the other card's half held.
  if (american) {
    assert.deepEqual(american.record.names, ['Phoenicopterus ruber'])
    assert.deepEqual(american.record.filed_under, [{ name: 'Phoenicopterus ruber', region: 'the Americas' }])
    const { x, y } = projectionOfTheMap()
    const width = american.record.hexagon_width
    // places of the Greater Flamingo's: the south of France, the middle of Kenya, the west of India
    const oldWorld = [[43.5, 4.5], [-0.4, 36.1], [23.5, 70.0]].map(([lat, lon]) => hexagonOf(x(lon), y(lat), width))
    named([
      ...oldWorld.map(hexagon => [`a hexagon of the Old World (${hexagon}) planted into the American Flamingo’s record`,
        regionFaults(faulted(american, copy => copy.record.drawn.push([...hexagon, 9])), rows), 'holds no square of the region its name is joined for']),
      ['the row’s region emptied in a copy of the table', regionFaults(american, rows.map(each => each === row ? { ...each, region: '' } : each)), 'and the table of names says “”'],
      ['the Greater Flamingo’s name among the names of the American Flamingo’s lines', nameFaults([faulted(american, copy => copy.record.names.push('Phoenicopterus roseus'))], rows),
        'under Phoenicopterus roseus, which the table of names gives to Phoenicopterus roseus'],
    ])
    assert.deepEqual(regionFaults(american, rows), [])
    assert.deepEqual(nameFaults([american], rows), [])
    // and no hexagon of the American Flamingo's map is one of those places of the Old World
    const drawn = new Set(american.record.drawn.map(([c, r]) => `${c} ${r}`))
    assert.deepEqual(oldWorld.filter(hexagon => drawn.has(hexagon.join(' '))), [])
  } else t.diagnostic('the American Flamingo has no map: nothing of its own to hold')
  if (greater) {
    assert.deepEqual(greater.record.names, ['Phoenicopterus roseus'])
    assert.equal(greater.record.filed_under, undefined)
    named([
      ['the American Flamingo’s name among the names of the Greater Flamingo’s lines', nameFaults([faulted(greater, copy => copy.record.names.push('Phoenicopterus ruber'))], rows),
        'under Phoenicopterus ruber, which the table of names gives to Phoenicopterus ruber'],
    ])
    assert.deepEqual(nameFaults([greater], rows), [])
  } else t.diagnostic('the Greater Flamingo has no map: nothing of its own to hold')
})

// No map shows a border between two countries: the one line of a map is the coast's, which the lands bring
// with them (the site puts them between the picture's two marks). So no element of a piece has a stroke or
// a style of its own, and the picture's style gives a stroke to the coast's paths and to nothing else.
function strokeFaults({ slug, served }) {
  const bad = []
  const piece = served.piece
  for (const [, tag, attributes] of piece.matchAll(/<([A-Za-z][\w-]*)((?:\s+[\w:-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/g)) {
    const names = [...attributes.matchAll(/([\w:-]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/g)].map(([, name]) => name.toLowerCase())
    const drawn = names.filter(name => name === 'style' || name.startsWith('stroke') || name === 'pathlength' || name === 'vector-effect')
    if (drawn.length) bad.push(`${slug}: <${tag}> has ${drawn.join(', ')} of its own`)
    if (/^(?:line|polyline|polygon|rect|circle|ellipse|image|text|foreignObject|marker|pattern|mask|filter)$/i.test(tag)) bad.push(`${slug}: the piece holds <${tag}>, which no map of sightings is made of`)
  }
  const styles = [...piece.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(([, css]) => css)
  if (styles.length !== 1) bad.push(`${slug}: the piece has ${styles.length} styles, and a map has one`)
  for (const css of styles)
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      if (/(?:^|;)\s*(?:stroke|outline|border)[\w-]*\s*:/.test(body) && selector.trim() !== '.rm-b .coast path')
        bad.push(`${slug}: the picture’s style draws a line for “${selector.trim()}”`)
  if (!styles.some(css => /\.rm-b \.coast path\{[^}]*stroke:/.test(css))) bad.push(`${slug}: the picture’s style does not draw the coast`)
  return bad
}

test('no element of any map has a stroke but the coast’s', t => {
  const birds = takenIn()
  if (birds.length) {
    const [first] = birds
    const piece = how => bird => {
      const changed = how(bird.served.piece)
      assert.notEqual(changed, bird.served.piece, 'the fault was not planted')
      bird.served.piece = changed
    }
    const tried = (what, how, words) => [what, strokeFaults(faulted(first, piece(how))), words]
    named([
      tried('a line round the hexagons of a shade', text => text.replace(/<path class="s(\d)" d=/, '<path class="s$1" stroke="#000" d='), '<path> has stroke of its own'),
      tried('a width of a line', text => text.replace('<g class="hexagons">', '<g class="hexagons" stroke-width="1">'), '<g> has stroke-width of its own'),
      tried('a style of an element’s own', text => text.replace('<g class="hexagons">', '<g class="hexagons" style="stroke:#000">'), '<g> has style of its own'),
      tried('a rule that draws a line round every hexagon', text => text.replace('</style>', '.hexagons path{stroke:#000}</style>'), 'the picture’s style draws a line for “.hexagons path”'),
      tried('a rule that draws a line between the lands', text => text.replace('</style>', '.rm-b .land path{fill:none;stroke:#888}</style>'), 'the picture’s style draws a line for “.rm-b .land path”'),
      tried('a drawn line', text => text.replace('</svg>', '<line x1="0" y1="0" x2="9" y2="9"/></svg>'), 'the piece holds <line>'),
      tried('a second style', text => text.replace('</svg>', '<style>.rm-b path{fill:#fff}</style></svg>'), 'the piece has 2 styles'),
    ])
  } else t.diagnostic('no bird has a map of recorded sightings: nothing to plant a fault in')
  assert.deepEqual(birds.flatMap(strokeFaults), [])
})
