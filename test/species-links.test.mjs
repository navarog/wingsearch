// Data checks for the species links in the card dialog (scripts/species/species-links.py).
//
//   npm run test:data
//   EBIRD_TAXONOMY=path/to/eBird_taxonomy_v2025-4.csv npm run test:data   # also checks every code against it
//
// The taxonomy CSV is Cornell's download and is not committed, so the checks against it run only when
// it is given; everything else runs anywhere, CI included.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { spawnSync, execFile } from 'node:child_process'
import { createServer } from 'node:net'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (...p) => readFileSync(join(root, ...p), 'utf8')
const json = (...p) => JSON.parse(read(...p))

const cards = [...json('src/assets/data/master.json'), ...json('src/assets/data/hummingbirds.json')]
const record = json('scripts/species/ebird-match.json')
const matched = record.cards
const overrides = Object.fromEntries(Object.entries(json('scripts/species/overrides.json')).filter(([k]) => !k.startsWith('_')))
const languageDir = join(root, 'src/assets/data/species')
const files = Object.fromEntries(readdirSync(languageDir).filter(f => f.endsWith('.json'))
  .map(f => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(join(languageDir, f), 'utf8'))]))
const guidePages = new Set(read('scripts/species/allaboutbirds-guide-pages.txt').split('\n')
  .map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => l.toLowerCase()))

// Two cards that are honestly the same eBird species. Empty today; a new entry needs a reason.
const SHARED_CODES = {}

test('there is one mapping entry per card, keyed by its scientific name', () => {
  const names = cards.map(c => c['Scientific name'].trim())
  assert.equal(new Set(names).size, cards.length, 'two cards share a scientific name, so it cannot be the key')
  // A card renamed or added without re-running the script shows up here, not as a silently missing link.
  assert.deepEqual(Object.keys(matched).sort(), [...names].sort())
  for (const card of cards)
    assert.equal(matched[card['Scientific name'].trim()].card, card['Common name'].trim())
})

test('the app ships a file for every language the site offers, and no other', () => {
  const codes = json('i18n/languages.json').map(language => language.code).sort()
  assert.deepEqual(Object.keys(files).sort(), codes)
})

test('every language file agrees with the review record', () => {
  for (const [language, file] of Object.entries(files)) {
    for (const [sci, entry] of Object.entries(file)) {
      assert.ok(matched[sci], `${language}: ${sci} is not a card`)
      assert.ok(matched[sci].code, `${language}: ${sci} has links but no confident species`)
      assert.equal(entry.e, matched[sci].code, `${language}: ${sci}`)
      assert.ok(!(entry.w && entry.en), `${language}: ${sci} has both a local and an English title`)
      for (const title of [entry.w, entry.en].filter(t => t !== undefined))
        assert.ok(title.trim().length, `${language}: ${sci} has a blank title`)
    }
    for (const [sci, m] of Object.entries(matched))
      if (m.code)
        assert.ok(file[sci], `${language}: ${m.card} has an eBird species but no entry`)
  }
})

test('eBird and All About Birds links are the same in every language', () => {
  const [first, ...rest] = Object.values(files)
  for (const file of rest)
    for (const sci of Object.keys(first))
      assert.deepEqual([file[sci].e, file[sci].a], [first[sci].e, first[sci].a], sci)
})

test('an English-language file never labels its article as a fallback', () => {
  assert.ok(Object.values(files.en).every(entry => entry.en === undefined))
})

test('no two birds share an eBird species unless explained', () => {
  const byCode = {}
  for (const m of Object.values(matched))
    if (m.code)
      (byCode[m.code] ??= []).push(m.card)
  const shared = Object.fromEntries(Object.entries(byCode).filter(([, v]) => v.length > 1))
  assert.deepEqual(Object.keys(shared).sort(), Object.keys(SHARED_CODES).sort(), JSON.stringify(shared))
})

test('All About Birds is linked only to guide pages known to exist', () => {
  for (const entry of Object.values(files.en))
    if (entry.a)
      assert.ok(guidePages.has(entry.a.toLowerCase()), entry.a)
})

test('every hand decision names a card and gives a reason', () => {
  for (const [sci, o] of Object.entries(overrides)) {
    assert.ok(matched[sci], `override for ${sci}, which no card has`)
    assert.equal(matched[sci].method, 'override', sci)
    assert.equal(matched[sci].code, o.code, sci)
    assert.ok(o.reason && o.reason.length > 40, `${sci}: say why`)
  }
})

test('a bird with no confident species gets no links at all', () => {
  const unmapped = Object.entries(matched).filter(([, m]) => !m.code).map(([sci]) => sci)
  // No card is without a species today: the Rufous-Naped Wren was the one, until 17 December 2026 (its statement is
  // below). A card that comes without a code is named here with why, and gets no entry in any file.
  assert.deepEqual(unmapped.sort(), [])
  for (const file of Object.values(files))
    for (const sci of unmapped)
      assert.equal(file[sci], undefined, sci)
})

test('birds on the far side of a split or lump link the half the card means', () => {
  // Each of these went wrong at least once while the mapping was built; see overrides.json.
  const expect = {
    'Tyto alba': { e: 'brnowl', a: 'American_Barn_Owl', w: 'American barn owl' },           // not Western Barn Owl
    'Setophaga petechia': { e: 'yelwar1', a: 'Northern_Yellow_Warbler', w: 'American yellow warbler' },
    'Accipiter gentilis': { e: 'norgos1', w: 'Eurasian goshawk' },                             // not the American guide page
    'Taeniopygia castanotis': { e: 'zebfin2', w: 'Australian zebra finch' },                   // not Sunda zebra finch
  }
  for (const [sci, links] of Object.entries(expect))
    assert.deepEqual(files.en[sci], links, sci)
})

test('a card that names a species as it was before a split links the species that kept its scientific name', () => {
  // The card's English name and its lands cover every species of the split, so neither picks one. The scientific
  // name printed on the card went with one of them, and the links follow it (answered on 13 December 2026; the
  // reasons are in overrides.json). It is one species of the split, not the whole of the card's bird.
  const expect = {
    'Anthus novaeseelandiae': { e: 'auspip3', w: 'New Zealand pipit' }, // Australasian Pipit: New Zealand Pipit, not Australian Pipit (auspip2)
    'Cinnyris jugularis': { e: 'olbsun31', w: 'Garden sunbird' },       // Olive-backed Sunbird: Garden Sunbird, not Ornate (olbsun4) or Sahul Sunbird (olbsun2)
  }
  for (const [sci, links] of Object.entries(expect)) {
    assert.deepEqual(files.en[sci], links, sci)
    // By a hand decision, whose reason the record carries; the species is the one that has the card's scientific name.
    const m = matched[sci]
    assert.deepEqual([m.method, m.code, m.ebirdSci, m.reason], ['override', links.e, sci, overrides[sci]?.reason], sci)
    for (const [language, file] of Object.entries(files))
      assert.ok(file[sci]?.w ?? file[sci]?.en, `${language}: ${sci} has no Wikipedia title`)
  }
})

test('a hand decision may stand for the Wikipedia link alone', () => {
  // Western Rockhopper Penguin: the card, eBird and Wikipedia name one bird, and the card's scientific name finds
  // the eBird code by itself. The Wikidata item that carries that code is the subspecies', which has no English
  // article, so the decision makes the article follow the card's own scientific name, to the species' own item.
  const sci = 'Eudyptes chrysocome'
  assert.deepEqual(files.en[sci], { e: 'rocpen2', w: 'Western rockhopper penguin' })
  const m = matched[sci]
  assert.deepEqual([m.method, m.code, m.ebirdSci, m.reason], ['override', 'rocpen2', sci, overrides[sci]?.reason])
  assert.deepEqual([overrides[sci]?.wikipedia, m.wikipediaFrom, m.wikidataBy], ['card name', 'card name', 'card name'])
  for (const [language, file] of Object.entries(files))
    assert.ok(file[sci]?.w ?? file[sci]?.en, `${language}: ${sci} has no Wikipedia title`)
})

test('the Rufous-Naped Wren links the Rufous-backed Wren, one species of its split and not the one that kept its scientific name', () => {
  // eBird counts the card's bird as three species today, and the scientific name printed on the card went with the
  // Veracruz Wren. The links do not follow that name here, because of the three species' English Wikipedia articles
  // only the Rufous-backed Wren's names lands beyond Mexico (chosen on 17 December 2026; the reason is in
  // overrides.json). It is one species of the three, not the whole of the card's bird.
  const sci = 'Campylorhynchus rufinucha'
  assert.deepEqual(files.en[sci], { e: 'runwre4', w: 'Rufous-backed wren' })
  // By a hand decision, whose reason the record carries; the species is not the one that has the card's scientific name.
  const m = matched[sci]
  assert.deepEqual([m.method, m.code, m.ebirdName, m.ebirdSci, m.reason],
    ['override', 'runwre4', 'Rufous-backed Wren', 'Campylorhynchus capistratus', overrides[sci]?.reason])
  assert.notEqual(m.ebirdSci, sci)
  // The article is the same bird's: the item is the Rufous-backed Wren's own, found by the eBird code, and the
  // decision does not send the article after the card's name.
  assert.deepEqual([overrides[sci]?.wikipedia, m.wikipediaFrom, m.wikidata, m.wikidataBy],
    [undefined, undefined, 'Q12255626', 'eBird code'])
  for (const [language, file] of Object.entries(files))
    assert.ok(file[sci]?.w ?? file[sci]?.en, `${language}: ${sci} has no Wikipedia title`)
})

// A language's file is made by one rule from what is committed beside the script: the matches of
// ebird-match.json, the titles of wikidata.json and the guide's pages. So a language that joins the
// site gets its file without the taxonomy and without a request (`--from-record`), and until
// wikidata.json is refreshed with its Wikipedia it links the English article, labelled as English.
// The rule is written here a second time, so that every file is held to it where there is no Python.
const wikidata = json('scripts/species/wikidata.json').items
const appLanguages = (() => {
  const table = /^APP_LANGUAGES = \{([^}]*)\}/m.exec(read('scripts/species/species-links.py'))
  assert.ok(table, 'APP_LANGUAGES was not found in the script')
  return Object.fromEntries([...table[1].matchAll(/'([^']+)':\s*'([^']+)'/g)].map(([, language, wiki]) => [language, wiki]))
})()
const slug = name => name.replace(/[’'.]/g, '').replaceAll(' ', '_')
const byTheRule = wiki => {
  const file = {}
  for (const sci of Object.keys(matched).sort()) {
    const card = matched[sci]
    const entry = {}
    if (card.code) entry.e = card.code
    if (card.code && guidePages.has(slug(card.ebirdName).toLowerCase())) entry.a = slug(card.ebirdName)
    const titles = card.wikidata ? wikidata[card.wikidata].wiki : {}
    if (wiki in titles) entry.w = titles[wiki]
    else if ('en' in titles) entry.en = titles.en
    if (Object.keys(entry).length) file[sci] = entry
  }
  return `${JSON.stringify(file)}\n`
}

test('the script knows every language of the site, each with its Wikipedia', () => {
  assert.deepEqual(Object.keys(appLanguages).sort(), json('i18n/languages.json').map(language => language.code).sort(),
    'APP_LANGUAGES of scripts/species/species-links.py and i18n/languages.json')
  for (const [language, wiki] of Object.entries(appLanguages))
    assert.match(wiki, /^[a-z]{2,3}$/, `${language}: a Wikipedia is named by its code`)
})

test('every language\'s file is what the committed record gives, byte for byte', () => {
  for (const [language, wiki] of Object.entries(appLanguages))
    assert.equal(read('src/assets/data/species', `${language}.json`), byTheRule(wiki),
      `src/assets/data/species/${language}.json: run scripts/species/species-links.py --from-record ${language}`)
})

test('a language whose Wikipedia the committed titles lack links the English article, and says so', () => {
  const has = wiki => Object.values(wikidata).some(item => wiki in item.wiki)
  for (const [language, wiki] of Object.entries(appLanguages)) {
    const entries = Object.values(files[language])
    if (has(wiki)) assert.ok(entries.some(entry => entry.w), `${language}: no article of its own Wikipedia`)
    else assert.ok(entries.every(entry => entry.w === undefined) && entries.some(entry => entry.en),
      `${language}: wikidata.json has no title of ${wiki}.wikipedia.org, so every article is the English one, under "en"`)
  }
})

test('a hand decision\'s eBird link and its Wikipedia link are of one bird', () => {
  // The article is the one of the item that carries the decision's eBird code, or eBird's scientific name for that
  // code. Where wikidata.json has no such item the script goes on to the item of the card's own scientific name,
  // which for a card that names a species as it was before a split can be another bird's: the code alone gave the
  // Rufous-Naped Wren an eBird link to the Rufous-backed Wren and the article "Veracruz wren". So a decision's code
  // never comes without the item of the same bird. Only a decision that says `"wikipedia": "card name"` takes the
  // item of the card's name, and says so.
  const decided = Object.entries(overrides).filter(([sci, o]) => o.code && matched[sci].wikidata)
  assert.ok(decided.length > 1, 'no hand decision has a code and an item')
  for (const [sci, o] of decided) {
    const m = matched[sci]
    if (o.wikipedia === 'card name') {
      assert.equal(m.wikidataBy, 'card name', sci)
      continue
    }
    assert.ok(['eBird code', 'eBird name'].includes(m.wikidataBy),
      `${m.card}: the article was found by "${m.wikidataBy}", so wikidata.json has no item with an article for ${m.code} ` +
      `(${m.ebirdSci}): the item of that bird comes with the code`)
    const item = wikidata[m.wikidata]
    assert.ok(item.codes.includes(m.code) || item.taxa.includes(m.ebirdSci),
      `${m.card}: ${m.wikidata} carries neither the code ${m.code} nor the name ${m.ebirdSci}`)
  }
})

const taxonomyPath = process.env.EBIRD_TAXONOMY
test('every code is a species in the taxonomy the mapping was built from', { skip: !taxonomyPath && 'EBIRD_TAXONOMY not set' }, () => {
  assert.ok(existsSync(taxonomyPath), taxonomyPath)
  const raw = readFileSync(taxonomyPath)
  assert.equal(createHash('sha256').update(raw).digest('hex'), record._taxonomy.sha256,
    'not the file ebird-match.json was built from')
  const lines = raw.toString('utf8').replace(/^\uFEFF/, '').split(/\r?\n/)
  const header = lines[0].split(',')
  const col = name => header.indexOf(name)
  const species = new Map()
  for (const line of lines.slice(1)) {
    // CATEGORY, SPECIES_CODE and the names come before the first quoted field, so a plain split is enough.
    const f = line.split(',')
    if (f[col('CATEGORY')] === 'species')
      species.set(f[col('SPECIES_CODE')], { name: f[col('PRIMARY_COM_NAME')], sci: f[col('SCI_NAME')] })
  }
  assert.equal(species.size, record._taxonomy.species)
  for (const m of Object.values(matched)) {
    if (!m.code)
      continue
    assert.ok(species.has(m.code), `${m.card}: ${m.code} is not a species`)
    assert.deepEqual([m.ebirdName, m.ebirdSci], [species.get(m.code).name, species.get(m.code).sci], m.card)
  }
})

// The script sends a request only with --fetch-wikidata, and then only in the name of whoever runs it:
// it must carry no User-Agent of its own, and must stop before any request when none is given.
const script = 'scripts/species/species-links.py'
const python = process.env.PYTHON || 'python3'
const hasPython = spawnSync(python, ['--version']).status === 0

test('the script carries no User-Agent of its own', () => {
  const source = read(script)
  assert.doesNotMatch(source, /github\.com\/navarog/)
  assert.doesNotMatch(source, /wingsearch-species-links/)
  assert.doesNotMatch(source, /\bUSER_AGENT\s*=/, 'a fixed User-Agent constant')
  assert.doesNotMatch(source, /['"]User-Agent['"]\s*:\s*['"]/, 'a User-Agent header written as a literal')
  // Anything shaped like a User-Agent (product/version, then a comment) is the help text's placeholder.
  for (const [ua] of source.matchAll(/[\w.-]+\/\d[\w.]* \([^)]*\)/g))
    assert.match(ua, /example\.org/, `a User-Agent-like string: ${ua}`)
})

// Runs the script with every proxy variable pointing at a local listener that answers nothing, so any
// request it makes ends at that listener -- never at Wikidata, here or on a CI runner -- and is counted.
async function runOffline(args) {
  const connections = []
  const server = createServer(socket => { connections.push(socket.remoteAddress); socket.destroy() })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const proxy = `http://127.0.0.1:${server.address().port}`
  const env = { ...process.env }
  for (const k of ['no_proxy', 'NO_PROXY']) delete env[k]
  for (const k of ['http_proxy', 'https_proxy', 'all_proxy']) env[k] = env[k.toUpperCase()] = proxy
  try {
    const result = await new Promise(resolve => execFile(python, [script, ...args], { cwd: root, env, timeout: 60000 },
      (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr })))
    return { ...result, connections }
  } finally {
    server.close()
  }
}

test('--fetch-wikidata without --user-agent stops before any request', { skip: !hasPython && `needs ${python}` }, async () => {
  // Any existing file will do as the taxonomy: the stop comes before the script reads it.
  for (const extra of [[], ['--user-agent', '  ']]) {
    const run = await runOffline(['--taxonomy', 'package.json', '--fetch-wikidata', ...extra])
    assert.notEqual(run.code, 0, run.stdout)
    assert.match(run.stderr, /--fetch-wikidata needs --user-agent/)
    assert.match(run.stderr, /Wikimedia Foundation User-Agent Policy/)
    assert.match(run.stderr, /robots\.txt/)
    assert.deepEqual(run.connections, [], 'the script made a request')
  }
})

test('--user-agent lets the script past that check', { skip: !hasPython && `needs ${python}` }, async () => {
  // It then stops at the taxonomy, which is not one -- still before any request.
  const run = await runOffline(['--taxonomy', 'package.json', '--fetch-wikidata', '--user-agent', 'test/1.0 (contact: me@example.org)'])
  assert.notEqual(run.code, 0)
  assert.match(run.stderr, /not an eBird taxonomy CSV/)
  assert.deepEqual(run.connections, [])
})

test('--from-record makes the files from what is committed: no taxonomy is read, no request is made, nothing is written', { skip: !hasPython && `needs ${python}` }, async () => {
  const before = Object.keys(appLanguages).map(language => read('src/assets/data/species', `${language}.json`))
  const record = read('scripts/species/ebird-match.json')
  const run = await runOffline(['--from-record', '--check'])
  assert.equal(run.code, 0, run.stdout + run.stderr)
  assert.deepEqual(run.connections, [], 'the script made a request')
  for (const language of Object.keys(appLanguages))
    assert.ok(run.stdout.includes(`species/${language}.json: as the record gives it`), `${language}: ${run.stdout}`)
  assert.deepEqual(Object.keys(appLanguages).map(language => read('src/assets/data/species', `${language}.json`)), before)
  assert.equal(read('scripts/species/ebird-match.json'), record, 'the record was written')
})

test('--from-record goes with no taxonomy and no fetch, and names a language the script does not know', { skip: !hasPython && `needs ${python}` }, async () => {
  for (const extra of [['--taxonomy', 'package.json'], ['--fetch-wikidata', '--user-agent', 'test/1.0 (contact: me@example.org)']]) {
    const run = await runOffline(['--from-record', ...extra])
    assert.notEqual(run.code, 0, run.stdout)
    assert.match(run.stderr, /--from-record reads no taxonomy and makes no request/)
    assert.deepEqual(run.connections, [])
  }
  const unknown = await runOffline(['--from-record', 'xx', '--check'])
  assert.equal(unknown.code, 2, unknown.stdout + unknown.stderr)
  assert.match(unknown.stderr, /not in APP_LANGUAGES: xx/)
  // Without either way of making the files the script says what it needs.
  const neither = await runOffline([])
  assert.notEqual(neither.code, 0)
  assert.match(neither.stderr, /--taxonomy <eBird taxonomy CSV> is needed, or --from-record/)
})
