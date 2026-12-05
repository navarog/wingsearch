// The bird side of a card's page: every text on it has its record.
//
// What a page says about a bird comes from old books, and each statement is tied to the passage it
// rests on. scripts/bird-side/check.mjs holds the pages to that record (its head says what it checks);
// this file runs it on the repository, and then on a list of faults it plants itself, one for each
// thing the record is there to catch. A planted fault that the check does not find fails here: so the
// check cannot quietly stop looking.
//
// The faults are planted in memory, laid over the repository's files; nothing is written.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { MARKS, PICTURES, STYLES, TEMPLATE, problems, tree } from '../scripts/bird-side/check.mjs'
import { APP, RECORD, inputs, make, widthOf } from '../scripts/bird-side/make.mjs'

const HERE = 'scripts/bird-side'
const WRYBILL = 'anarhynchus-frontalis'
const PEREGRINE = 'falco-peregrinus'
const ACORN = 'melanerpes-formicivorus'
const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const bytes = file => fs.readFileSync(new URL('../' + file, import.meta.url))

// A file with something in it changed, and nothing made again: what an edit by hand leaves.
const edited = (file, change) => {
  const o = JSON.parse(read(file))
  change(o)
  return { [file]: JSON.stringify(o) + '\n' }
}
const page = (bird, change) => edited(`${APP}/${bird}.json`, change)
// A spec, a data file or a list changed, and the pages and the record made again from it: what a
// person leaves who rewords a sentence and runs the generator.
const remade = (file, change) => {
  const changed = edited(file, change)
  const t = tree(changed)
  return { ...changed, ...make(inputs(t.read, t.list)) }
}
const lines = (file, change) => ({ [file]: change(read(file).split('\n').filter(Boolean)).join('\n') + '\n' })
// The first text of a page under a mark.
const under = (o, mark) => {
  if (Array.isArray(o)) { for (const x of o) { const hit = under(x, mark); if (hit) return hit } return null }
  if (!o || typeof o !== 'object') return null
  if (o.mark === mark && typeof o.text === 'string') return o
  for (const x of Object.values(o)) { const hit = under(x, mark); if (hit) return hit }
  return null
}

test('the bird side holds to its record', () => {
  assert.deepEqual(problems(), [])
})

test('the generator writes what is in the repository', () => {
  const t = tree()
  for (const [file, text] of Object.entries(make(inputs(t.read, t.list)))) assert.equal(read(file), text, file)
})

// [what is planted, the files as they then are, what the check has to say]
const PLANTED = [
  ['a statement without a line',
    lines(`${RECORD}/FACTS.tsv`, all => all.filter(line => !line.startsWith('Anarhynchus frontalis\t') || line.split('\t')[3] !== 'ff1')),
    /Anarhynchus frontalis: the statement “Its bill curves to the right\.” \(ff1\) has no line in FACTS\.tsv/],
  ['a line without a statement',
    lines(`${RECORD}/FACTS.tsv`, all => [...all, all[1].split('\t').map((cell, k) => k === 3 ? 'zz9' : cell).join('\t')]),
    /FACTS\.tsv has a line for zz9, which is no statement of the page/],
  ['a word changed on the page',
    page(WRYBILL, p => { p.fun.facts[0].head.text = 'Its bill curls to the right.' }),
    /ff1 is shown as “Its bill curls to the right\.” and recorded as “Its bill curves to the right\.”: a changed word/],
  ['a plain sentence reworded, and everything made again',
    remade(`${HERE}/specs/${WRYBILL}.json`, s => { s.funfacts[0].head.say = 'Its bill always curves to the right.' }),
    /the plain sentence “Its bill always curves to the right\.” \(ff1\) was not read against its passages as it stands/],
  ['a plain sentence set on another passage, and everything made again',
    remade(`${HERE}/specs/${WRYBILL}.json`, s => { s.funfacts[0].head.on = s.funfacts[0].head.on.slice(0, 1) }),
    /the plain sentence “Its bill curves to the right\.” \(ff1\) was not read against its passages as it stands/],
  ['a plain sentence a reader doubted',
    edited(`${HERE}/readings/plain-sentences.json`, r => { r.readings.find(x => x.fact === 'ff1' && x.bird === 'Anarhynchus frontalis').verdict = 'doubt' }),
    /\(ff1\) was read against its passages and not found to say nothing more: doubt/],
  ['words given as the book’s that the book does not have', (() => {
    const was = JSON.parse(read(`${APP}/${WRYBILL}.json`)).fun.facts[1].more.text
    const now = was.replace('black', 'red')
    assert.notEqual(was, now)
    return {
      ...page(WRYBILL, p => { p.fun.facts[1].more.text = now }),
      ...lines(`${RECORD}/FACTS.tsv`, all => all.map(line => line.split('\t').map((cell, k) => k === 5 && cell === was ? now : cell).join('\t'))),
    }
  })(), /is given as the book’s words and does not stand in its passage letter for letter/],
  ['a passage changed in the data, and everything made again',
    remade(`${HERE}/data/${WRYBILL}.json`, d => { const part = d.items[0].parts[0]; part.text = part.text.replace('remarkable', 'common') }),
    /data\/anarhynchus-frontalis\.json is not the file that was proved against the scans/],
  ['a figure that is not the book’s figure times its factor',
    remade(`${HERE}/data/${WRYBILL}.json`, d => { d.items.find(i => i.id === 'len').conversion.value = '23.0' }),
    /len: 8 inches times 2\.54 is not 23\.0 cm/],
  ['a text outside every mark',
    page(WRYBILL, p => { p.fun.aside = 'It is the only bird of its kind.' }),
    /a text outside every mark: “It is the only bird of its kind\.” \(page\.fun\.aside\)/],
  ['words beside a statement, outside its mark',
    page(WRYBILL, p => { p.fun.facts[0].head.close = ' (as every bird of the family)' }),
    /stands outside its statement’s mark and is more than a quotation mark/],
  ...MARKS.map(mark => {
    const bird = [WRYBILL, PEREGRINE, ACORN].find(b => mark === 'alt' || under(JSON.parse(read(`${APP}/${b}.json`)), mark))
    return [`a text changed under the mark ${mark}`,
      page(bird, p => {
        if (mark === 'alt') p.fun.picture.alt += ' It is asleep.'
        else under(p, mark).text += mark === 'axis' ? '0' : ' And more.'
      }),
      new RegExp(`the ${mark} text “.*” \\(.*\\) has no line in PAGE-TEXTS\\.tsv`)]
  }),
  ['a line of the record that the page does not show',
    lines(`${RECORD}/PAGE-TEXTS.tsv`, all => [...all, 'Falco peregrinus\tcredit\tcoues-fig460\tDrawn from life.\tnothing']),
    /PAGE-TEXTS\.tsv has the credit line “Drawn from life\.” \(coues-fig460\), which the page does not show/],
  ['a description of a picture reworded, and everything made again',
    remade(`${HERE}/specs/${WRYBILL}.json`, s => { s.hero.alt = 'A Wrybill feeding its young.' }),
    /the description “A Wrybill feeding its young\.” of the picture buller1888-plate-wrybill was not held against the picture as it stands/],
  ['a line under a picture reworded, and everything made again',
    remade(`${HERE}/specs/${PEREGRINE}.json`, s => { s.hero.credit = 'Drawn by Coues himself.' }),
    /the line “Drawn by Coues himself\.” under the picture coues-fig460 was not held against the picture as it stands/],
  ['a bar wider than its number',
    page(WRYBILL, p => { p.built.ruler.rows[0].bar.width = '60' }),
    /the bar of len is 60% of its ruler; its number, 20\.3 of 50, is 40\.60%/],
  ['a bar beside another entry’s number',
    page(WRYBILL, p => { p.built.ruler.rows[1].bar = { ...p.built.ruler.rows[0].bar } }),
    /a bar is drawn from len and stands beside the number of another entry/],
  ['a ruler longer than its bars need',
    page(WRYBILL, p => { for (const row of p.built.ruler.rows) { row.bar.width = widthOf(Number(row.bar.width) * row.bar.end / 100, 100); row.bar.end = 100 } }),
    /the ruler of “How it’s built” does not end at the first of its fixed ends that holds every bar/],
  ['a note of what was read for, changed to say what is not so, and everything made again',
    remade(`${HERE}/specs/${WRYBILL}.json`, s => { s.built.weight.looked = s.built.weight.looked.replace('Buller, 1873', 'Buller, 1873, and Gould, 1865') }),
    /the note behind “No book we have read gives its weight\.” \(weight\) was not read against the pages it names as it stands, or was not found true/],
  ['a note of what was read for that a reader found false',
    edited(`${HERE}/readings/not-found.json`, r => { r.readings.find(x => x.fact === 'weight' && x.bird === 'Anarhynchus frontalis').verdict = 'false' }),
    /the note behind “No book we have read gives its weight\.” \(weight\) was not read against the pages it names as it stands, or was not found true/],
  ['a sentence shown as a label, and everything made again',
    remade(`${HERE}/specs/${PEREGRINE}.json`, s => { s.eats.tiles_note = 'It also eats fish.' }),
    /Falco peregrinus: “It also eats fish\.” is shown as a label and is not in labels\.txt/],
  ['a label without a row in a language file',
    edited('src/assets/data/i18n/de.json', d => { delete d.other['Fun facts'] }),
    /i18n\/de\.json has no row for 1 label\(s\), the first “Fun facts”/],
  ['a picture that is not the recorded file',
    { [`${PICTURES}/coues-fig409.webp`]: Buffer.concat([bytes(`${PICTURES}/coues-fig409.webp`), Buffer.from([0])]) },
    /coues-fig409\.webp is not the picture pictures\.json records/],
  ['a picture without a record',
    { [`${PICTURES}/a-bird.webp`]: bytes(`${PICTURES}/coues-fig409.webp`) },
    /a-bird\.webp is a picture without a line in pictures\.json: no source, no licence, no fetching on record/],
  ['an icon that is not the fetched one, and everything made again',
    remade(`${HERE}/icons.json`, i => { i.icons['lorc/acorn'].glyph = 'M0 0h512v512H0z' }),
    /icons\.json: the glyph of lorc\/acorn is not the path of icons\/lorc-acorn\.svg, unchanged/],
  ['an outside file without the time of its fetching',
    edited(`${HERE}/sources.json`, s => { delete Object.values(s.files)[0].fetched }),
    /sources\.json: .* has no full line of its fetching \(address, SHA-256, size, time\): a file without one does not go in/],
  ['a link to another site',
    page(WRYBILL, p => { p.sources.books[0].scan = 'https://example.org/a-book' }),
    /the link https:\/\/example\.org\/a-book \(page\.sources\.books\[0\]\.scan\) leads where no link of the bird side may/],
  ['two “i” with one name',
    page(WRYBILL, p => { p.fun.facts[1].head.info.of = p.fun.facts[0].head.info.of }),
    /two “i” carry the same name/],
  ['a bird that no card has',
    edited(`${APP}/index.json`, i => { i.birds['Avis nulla'] = 'avis-nulla' }),
    /Avis nulla: no card has this scientific name/],
  ['a spec changed, and nothing made again',
    edited(`${HERE}/specs/${ACORN}.json`, s => { s.funfacts[0].head.say += ' Really.' }),
    /melanerpes-formicivorus\.json is not what scripts\/bird-side\/make\.mjs writes from the specs and the data/],
  ['words written in the template',
    { [TEMPLATE]: read(TEMPLATE).replace('<ol class="facts">', '<p>Did you know?</p><ol class="facts">') },
    /words are written in the template: “Did you know\?”/],
  ['a text drawn by the template outside every mark',
    { [TEMPLATE]: read(TEMPLATE).replace('<ol class="facts">', '<p>{{s.bird}}</p><ol class="facts">') },
    /the template draws \{\{s\.bird\}\} outside every mark/],
  ['a picture described by the template itself',
    { [TEMPLATE]: read(TEMPLATE).replace('[alt]="f.alt"', 'alt="A bird"') },
    /the template gives <img> the alt “A bird”/],
  ['a label drawn through the pipe',
    { [TEMPLATE]: read(TEMPLATE).replace('{{words(s.fun.title.label)}}', '{{s.fun.title.label | translate}}') },
    /the template uses `\| translate`/],
  ['a text set by a binding of the template',
    { [TEMPLATE]: read(TEMPLATE).replace('<ol class="facts">', '<p [textContent]="s.bird"></p><ol class="facts">') },
    /the template sets the text of <p> with \[textContent\]/],
  ['a word written by a stylesheet',
    { [`${STYLES}/bird-side.parts.scss`]: read(`${STYLES}/bird-side.parts.scss`).replace('content: counter(fact);', "content: 'Fact ' counter(fact);") },
    /bird-side\.parts\.scss writes “'Fact ' counter\(fact\)” on the page/],
]

for (const [what, changed, says] of PLANTED) {
  test(`a planted fault is found: ${what}`, t => {
    const found = problems(tree(changed))
    const hit = found.find(line => says.test(line))
    assert.ok(hit, `the check did not say ${says} of ${what}; it said:\n${found.join('\n') || '(nothing)'}`)
    t.diagnostic(hit)
  })
}

test('every kind of mark has a planted fault', () => {
  for (const mark of MARKS) assert.ok(PLANTED.some(([what]) => what === `a text changed under the mark ${mark}`), mark)
})

// scripts/bird-side/add-labels.py puts the labels into the translation workbooks. It cannot run here
// (it needs the spreadsheet packages), so this holds it to the two scripts it builds on and to reading
// the labels as the check does: a script that was moved, or a function it calls that was renamed,
// fails here and not on the day a label is added.
test('the script that adds the labels to the workbooks finds what it builds on', () => {
  const script = read(`${HERE}/add-labels.py`)
  const loaded = [...script.matchAll(/load\(os\.path\.join\((TRANSFORM|SCRIPTS), ((?:'[^']+'(?:, )?)+)\)/g)]
    .map(([, from, parts]) => ['scripts', ...(from === 'TRANSFORM' ? ['transform'] : []), ...parts.split(', ').map(p => p.slice(1, -1))].join('/'))
  assert.deepEqual(loaded, ['scripts/transform/sync-i18n-sheets.py', 'scripts/plates/add-strings.py'])
  assert.match(read('scripts/plates/add-strings.py'), /^def add_to_template\(sync, strings, check\):$/m)
  for (const name of ['TEMPLATE', 'resolve_formulas', 'header_row', 'as_key', 'last_row', 'restore_parts'])
    assert.match(read('scripts/transform/sync-i18n-sheets.py'), new RegExp(`^(def ${name}\\(|${name} = )`, 'm'), name)
  assert.ok(fs.existsSync(new URL('../scripts/transform/run.py', import.meta.url)))
  // Every line of labels.txt that is not empty and not a comment is a label, there as here.
  assert.match(script, /\[line\.strip\(\) for line in f if line\.strip\(\) and not line\.startswith\('#'\)\]/)
})

// A bird's page that has the bird side goes on under its plate below 1200px, so the page holds the
// room of the plate's credit there as it does where the plate has a column of its own: the room of
// the narrowest column (from 1200 to 1423px). The number is written twice in the page's stylesheet,
// once for that column and once for the pages that go on. A plate import that raises the column's
// number and not the other leaves the bird side to move again by the difference, for the longest
// credits only, which no page of today may show: so the two are held together here.
// It is one rule, with a bird's room. No hummingbird has the bird side; one that had would get the
// same rule, so the room has to be enough for a hummingbird's credit too, which is the shorter one.
// e2e/bird-side.spec.ts measures the page itself.
test('under a plate the bird side has the room of the plate’s narrowest column held, to the pixel', () => {
  const sheet = read('src/app/bird-card/bird-card-detail/bird-card-detail.component.scss').replace(/^\s*\/\/.*$/gm, '')
  const rooms = media => {
    const block = sheet.split(/^@media /m).map(part => part.trim()).find(part => part.startsWith(media))
    assert.ok(block, `the page's stylesheet has no rules for ${media}`)
    return [...block.matchAll(/^\s*([^{}@]+?)\s*\{\s*--caption-room:\s*([\d.]+)px;\s*\}/gm)].map(([, selector, room]) => [selector, Number(room)])
  }
  const column = Object.fromEntries(rooms('(min-width: 1200px) and (max-width: 1423px)'))
  const under = Object.fromEntries(rooms('(max-width: 1199px)'))
  assert.deepEqual(under, {
    '.with-plate .sheet:has(> .bird-side) > .hero': column['.with-plate .sheet > .hero'],
  }, 'below 1200px a page that goes on with the bird side holds the room the plate’s column has from 1200 to 1423px')
  assert.ok(under['.with-plate .sheet:has(> .bird-side) > .hero'] > 100)
  assert.ok(column['.with-plate .sheet > .hero'] >= column['.with-plate .sheet.hummingbird > .hero'],
    'the room of a bird’s credit is enough for a hummingbird’s, so one rule holds it for either page')
})

// The part is set in the page's own inks and faces, which the page's stylesheet names and the part's
// writes a second time (a component's stylesheet cannot read another's). When the page's soft brown
// was made a shade darker, to be read on every ground of the page, the part kept the brown it had:
// two browns on one page, a step apart. So each ink the two stylesheets both name is held to the
// page's value here.
test('the inks and the heading face of the bird side are the page’s own', () => {
  const named = file => Object.fromEntries([...read(file).matchAll(/^\$([a-z-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value.trim()]))
  const page = named('src/app/bird-card/bird-card-detail/bird-card-detail.component.scss')
  const part = named('src/app/bird-side/_ink.scss')
  const shared = Object.keys(part).filter(name => name in page)
  assert.deepEqual(shared, ['paper', 'ink', 'dark', 'soft', 'line', 'link', 'head'], 'what the part’s stylesheet names as the page does')
  assert.deepEqual(Object.fromEntries(shared.map(name => [name, part[name]])), Object.fromEntries(shared.map(name => [name, page[name]])))
})
