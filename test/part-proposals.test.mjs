// A part of a bird's page that is not written yet, and the way to propose it, as far as files show it.
//
// Where nothing was found for a part, a page shows the part's heading and one fixed line in the
// part's place. The page's file holds no address: the part's section says which part it is
// (`data-unwritten`) and names the file of an issue form (`data-propose`). The site's frame of the
// part (src/app/bird-side/bird-side.component.ts) puts a link after the line, to the form this site
// has for correcting or adding to a bird's page, and only where the section names that form.
//
// So a page that named another file would show its line without the link, and nothing else would
// say so. This test reads every page the site serves and holds:
// - every section marked `data-unwritten` to naming this site's form in `data-propose`, and to
//   holding the line the frame puts its link after;
// - `data-propose` to standing nowhere else in a page;
// - the form to being a file of the repository;
// - the frame to asking the section for that form, to making the address the way the line after the
//   part makes it, and to telling the count of a press on the link what the line after the part tells
//   of a press on its own link, the forms' name and the correcting form, and never a source;
// - the frame's stylesheet to the link's class;
// - the script that adds the part's fixed words to the translators' workbooks to reading the link's words.
// It tries its reading on a made-up page with one fault each, and on a real page that shows the
// line where the site has one, and fails on a fault that is not found.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CORRECT_TEMPLATE } from '../src/app/bird-page-forms/bird-page-forms.ts'
import { PART_WORDS, PROPOSE_FORM, PROPOSE_LINK } from '../src/app/bird-side/part-words.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(root, path), 'utf8')
const PAGES = join('src', 'assets', 'data', 'bird-side')
const pages = readdirSync(join(root, PAGES)).filter(name => name.endsWith('.json') && name !== 'index.json').sort()
  .map(name => {
    const page = JSON.parse(read(join(PAGES, name)))
    return { slug: page.slug, markup: page.part + page.boxes }
  })

const attribute = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null
/** The sections of a page that are marked as not written: the opening tag and what the section holds. */
const notWritten = markup => Array.from(markup.matchAll(/<section\b[^>]*\sdata-unwritten="[^"]*"[^>]*>/g), found => {
  const from = found.index + found[0].length
  const to = markup.indexOf('</section>', from)
  return { tag: found[0], part: attribute(found[0], 'data-unwritten'), holds: to < 0 ? markup.slice(from) : markup.slice(from, to) }
})

/** What is wrong with a page's marks for a part that is not written, each in a sentence. */
function faults(slug, markup) {
  const found = []
  const sections = notWritten(markup)
  for (const { tag, part, holds } of sections) {
    const form = attribute(tag, 'data-propose')
    if (form === null)
      found.push(`${slug}: the part “${part}” is marked as not written and names no form (data-propose)`)
    else if (form !== CORRECT_TEMPLATE)
      found.push(`${slug}: the part “${part}” names the form “${form}”, and the site’s form is “${CORRECT_TEMPLATE}”`)
    if ((holds.match(/<p class="sx-unwritten-line">/g) ?? []).length !== 1)
      found.push(`${slug}: the part “${part}” is marked as not written and does not hold the one line the link stands after`)
  }
  const marked = (markup.match(/\sdata-propose=/g) ?? []).length
  const onSections = sections.filter(({ tag }) => attribute(tag, 'data-propose') !== null).length
  if (marked !== onSections)
    found.push(`${slug}: data-propose stands ${marked - onSections} time(s) where no part is marked as not written`)
  return found
}

test('every part that a page marks as not written names the form this site has', t => {
  assert.ok(pages.length > 0, 'no page was read')
  const found = pages.flatMap(({ slug, markup }) => faults(slug, markup))
  assert.deepEqual(found, [])
  const showing = pages.filter(({ markup }) => notWritten(markup).length)
  const places = showing.reduce((sum, { markup }) => sum + notWritten(markup).length, 0)
  t.diagnostic(`${pages.length} pages read; ${showing.length} of them mark ${places} part(s) as not written, each naming ${CORRECT_TEMPLATE}`)
})

test('the form is a file of the repository', () => {
  assert.match(CORRECT_TEMPLATE, /^[a-z-]+\.yml$/)
  assert.ok(existsSync(join(root, '.github', 'ISSUE_TEMPLATE', CORRECT_TEMPLATE)), `${CORRECT_TEMPLATE} is no issue form of the repository`)
})

// ---- the reading, tried ----

const LINE = '<p class="sx-unwritten-line"><span data-label>Not written yet: no free source was found for this part.</span></p>'
const section = (key, marks, holds = `<h2 data-label>Habitat</h2>${LINE}`) =>
  `<section class="part sx-part sx-${key} sx-unwritten" id="${key}"${marks}>${holds}</section>`
const page = (...sections) => `<main class="bird sx" id="the-bird"><section class="part sx-part sx-lead" id="lead" data-top="lead">`
  + `<p class="sx-line">It is made up.</p></section>${sections.join('')}</main>`
const AS_IT_SHOULD_BE = page(section('habitat', ` data-unwritten="habitat" data-propose="${CORRECT_TEMPLATE}"`))
const PLANTED = [
  ['another form’s file', page(section('habitat', ' data-unwritten="habitat" data-propose="bird-page.yml"')), /names the form “bird-page.yml”/],
  ['a file that is no form', page(section('habitat', ' data-unwritten="habitat" data-propose=""')), /names the form “”/],
  ['no form named', page(section('habitat', ' data-unwritten="habitat"')), /names no form/],
  ['the line gone', page(section('habitat', ` data-unwritten="habitat" data-propose="${CORRECT_TEMPLATE}"`, '<h2 data-label>Habitat</h2>')),
    /does not hold the one line/],
  ['the line twice', page(section('habitat', ` data-unwritten="habitat" data-propose="${CORRECT_TEMPLATE}"`, `<h2 data-label>Habitat</h2>${LINE}${LINE}`)),
    /does not hold the one line/],
  ['a form named on a part that stands', page(`<section class="part sx-part sx-food" id="food" data-top="food" data-propose="${CORRECT_TEMPLATE}">`
    + '<p class="sx-line">It eats.</p></section>'), /stands 1 time\(s\) where no part is marked/],
  ['the second of two parts naming another form', page(section('habitat', ` data-unwritten="habitat" data-propose="${CORRECT_TEMPLATE}"`),
    section('nesting', ' data-unwritten="nesting" data-propose="bird-art.yml"')), /the part “nesting” names the form “bird-art.yml”/],
]

test('the reading passes a page as the build makes it and names each planted fault', () => {
  assert.deepEqual(faults('made-up', AS_IT_SHOULD_BE), [])
  assert.deepEqual(faults('made-up', page()), [], 'a page whose parts all stand has nothing to name')
  for (const [what, markup, says] of PLANTED) {
    const found = faults('made-up', markup)
    assert.equal(found.length, 1, `${what}: ${found.length} findings (${found.join('; ')})`)
    assert.match(found[0], says, what)
  }
})

test('the reading names another form on a page the site serves, where a page shows the line', t => {
  const real = pages.find(({ markup }) => notWritten(markup).length)
  if (!real) {
    t.diagnostic('no page the site serves marks a part as not written: tried on the made-up page alone')
    return
  }
  assert.deepEqual(faults(real.slug, real.markup), [])
  const changed = real.markup.replace(` data-propose="${CORRECT_TEMPLATE}"`, ' data-propose="bird-page.yml"')
  assert.notEqual(changed, real.markup)
  const found = faults(real.slug, changed)
  assert.equal(found.length, 1, found.join('; '))
  assert.match(found[0], new RegExp(`^${real.slug}: the part “[a-z]+” names the form “bird-page.yml”`))
  t.diagnostic(`tried on ${real.slug}`)
})

// ---- the frame ----

const frame = read('src/app/bird-side/bird-side.component.ts')
const sheet = read('src/app/bird-side/bird-side.component.scss')

test('the frame puts its link only into a section that names this site’s form, and makes the address as the line after the part does', () => {
  const method = /private proposals\(nodes: ParentNode\) \{[\s\S]*?\n {2}\}\n/.exec(frame)?.[0]
  assert.ok(method, 'the frame has no method `proposals`')
  assert.match(method, /querySelectorAll<HTMLElement>\('section\[data-unwritten\]'\)/)
  assert.match(method, /section\.dataset\.propose !== CORRECT_TEMPLATE\)\s*\n\s*continue/)
  assert.match(method, /setAttribute\('href', correctPageUrl\(name, this\.card\)\)/)
  assert.match(method, /setAttribute\('target', '_blank'\)/)
  assert.match(method, /setAttribute\('rel', 'noopener noreferrer'\)/)
  assert.match(method, /link\.className = PROPOSE_LINK/)
  assert.match(method, /link\.textContent = PART_WORDS\.propose/)
  // Nothing of a page is written into the address or into the page as markup.
  assert.doesNotMatch(method, /innerHTML|insertAdjacentHTML|dataset\.propose\}|github\.com/)
  assert.match(frame, /import \{ CORRECT_TEMPLATE, correctPageUrl \} from '\.\.\/bird-page-forms\/bird-page-forms'/)
  assert.equal((frame.match(/this\.proposals\(nodes\)/g) ?? []).length, 1, 'the frame draws the links once, where it draws the part')
})

// The page's two other ways to a form are counted by one name, `bird-page-form`, and each says which of the two
// forms it leads to. This link leads to the form that corrects a page, as the line after the part does, so a
// press on it says what a press on that line's link says. It has no template to say it in: the frame does.
test('a press on the link is told to the count as a press on a way to the correcting form, and never as a source of the part', () => {
  const pressed = /private pressed\(on: Element\) \{[\s\S]*?\n {2}\}\n/.exec(frame)?.[0]
  assert.ok(pressed, 'the frame has no `pressed`')
  // The one place where the frame looks for a link under a press leaves this link out, by its class: it is no source.
  const links = pressed.split('\n').filter(line => line.includes('a[href]')).map(line => line.trim())
  assert.deepEqual(links, ['const link = on.closest?.(`a[href]:not(.${PROPOSE_LINK})`)'])
  // The link is told once, by its class, with the forms' name and the word of the form it leads to.
  const told = pressed.split('\n').filter(line => line.includes('PROPOSE_')).map(line => line.trim())
  assert.deepEqual(told, [
    'const link = on.closest?.(`a[href]:not(.${PROPOSE_LINK})`)',
    'else if (on.closest?.(`a.${PROPOSE_LINK}`))',
    "this.count.used('bird-page-form', PROPOSE_FORM)",
  ])
  // The word is a member of the count's family of the forms, and the one the line after the part says of its own
  // link, which opens the same form by the same function.
  const forms = /export const PAGE_FORMS = \[([^\]]*)\] as const/.exec(read('src/app/count-families.ts'))?.[1].split(', ')
  assert.ok(forms, 'the count’s list of the forms was not read')
  assert.ok(forms.includes(`'${PROPOSE_FORM}'`), `“${PROPOSE_FORM}” is no member of the count’s family of the forms`)
  assert.match(read('src/app/bird-page-forms/correct-page.component.html'), new RegExp(`appCount="bird-page-form" countOf="${PROPOSE_FORM}"`))
  assert.match(read('src/app/bird-page-forms/correct-page.component.ts'), /correctPageUrl\(/)
  assert.match(/private proposals\(nodes: ParentNode\) \{[\s\S]*?\n {2}\}\n/.exec(frame)[0], /correctPageUrl\(name, this\.card\)/)
  // The guide's table of the names says that the frame hands this one over too.
  const row = read('CLAUDE.md').split('\n').find(line => line.startsWith('| `bird-page-form` |'))
  assert.ok(row?.includes('`src/app/bird-side/bird-side.component.ts`'), 'the guide’s row of bird-page-form does not name the frame')
  // The method that draws the link tells the count nothing, and the link carries no analytics event.
  assert.doesNotMatch(/private proposals\(nodes: ParentNode\) \{[\s\S]*?\n {2}\}\n/.exec(frame)[0], /count|used\(|analytics/i)
})

test('the link’s class and words are the ones the frame’s stylesheet and the translation go by', () => {
  assert.equal(PROPOSE_LINK, 'part-proposal-link')
  assert.ok(sheet.includes(`.${PROPOSE_LINK} {`), `the frame’s stylesheet has no rule for .${PROPOSE_LINK}`)
  assert.match(sheet, /\.part-proposal \{/)
  // On paper there is no link to press.
  const paper = sheet.slice(sheet.indexOf('@media print'))
  assert.match(paper, /\.part-proposal\b[^{]*\{\s*display: none !important/)
  assert.deepEqual(Object.keys(PART_WORDS), ['propose', 'opens'])
  for (const words of Object.values(PART_WORDS))
    assert.match(words, /^[A-Za-z ]+$/, `“${words}” is one string of plain words, for the translators’ sheet`)
})

// The link's words are the frame's own, so no list of the build has them. The script that makes the part's fixed
// words rows of the translators' workbooks (scripts/bird-side/add-labels.py) reads them from the app's table, in
// the one way this test reads the table too: a name and a plain string in single quotes a line.
test('the script that adds the part’s fixed words to the workbooks reads the link’s words from the app’s own table', () => {
  const script = read('scripts/bird-side/add-labels.py')
  assert.match(script, /^FRAME_WORDS = os\.path\.join\(os\.path\.dirname\(SCRIPTS\), 'src', 'app', 'bird-side', 'part-words\.ts'\)$/m)
  assert.match(script, /^    return lines \+ \[words for words in frame_words\(frame\) if words not in lines\]$/m)
  const table = read('src/app/bird-side/part-words.ts').match(/export const PART_WORDS = \{\n([\s\S]*?)\n\} satisfies Phrases/)
  assert.ok(table, 'the table of the link’s words is not written as the script reads it')
  const entries = table[1].split('\n').filter(line => /^ {2}[A-Za-z]+:/.test(line))
  for (const line of entries)
    assert.match(line, /^ {2}[A-Za-z]+: '[^'\\]+',$/, `the script does not read this line of the table: ${line.trim()}`)
  assert.deepEqual(entries.map(line => line.match(/'([^']+)'/)[1]), Object.values(PART_WORDS))
})
