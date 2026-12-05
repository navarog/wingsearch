// CLAUDE.md and e2e/README.md are written one sentence a line, and a long sentence one part a
// line, so that two pull requests that add to the same paragraph change different lines and git
// can merge them one after the other. scripts/docs/sentence-lines.mjs puts them into that form
// (`npm run docs:lines`), and this holds them to it: it fails when the script would change
// either file, and says which line and the command.
//
// The rest holds the script to what makes it safe to run on text nobody reads again: it changes
// no word, it gives the same lines on its own output, and it breaks a line only where a
// sentence ends or, in a long sentence, a part of it does. The examples are sentences of the
// two files, as they stood when this was written; where the files had no case of something,
// the example says so. Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { COMMAND, FILES, LONG, complaint, firstChange, inParts, proseLines, refusal, sentenceLines, unreadComplaint, unreadFrom } from '../scripts/docs/sentence-lines.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SCRIPT = join(root, 'scripts', 'docs', 'sentence-lines.mjs')
const read = file => readFileSync(join(root, file), 'utf8')
// What stands between spaces and line breaks, which are all the script may take out or put in:
// a tab or a no-break space is part of a word here, so that losing one shows.
const words = text => text.split(/[ \n]+/).filter(Boolean)

// ---- The two files ----

for (const file of FILES) {
  test(`${file} is written one sentence a line`, () => {
    const text = read(file)
    // Windows line ends, or the conflict markers of a merge: the script would call such a file in order.
    assert.equal(refusal(file, text), null, refusal(file, text) ?? '')
    const change = firstChange(text)
    assert.equal(change, null, change && complaint(file, change))
    // Nor may the script have given up on a part of the file, which it then leaves as it is.
    const unread = unreadFrom(text)
    assert.equal(unread, null, unread && unreadComplaint(file, unread))
  })

  test(`${file}: the script changes no word and nothing the second time`, () => {
    // Laid out again from one long line a paragraph, the file must come back as it is.
    const text = read(file)
    const once = sentenceLines(text)
    assert.deepEqual(words(once), words(text))
    assert.equal(sentenceLines(once), once)
  })
}

test('the command in the message is a script of package.json that runs the script', () => {
  const scripts = JSON.parse(read('package.json')).scripts
  const name = /^npm run (\S+)$/.exec(COMMAND)?.[1]
  assert.ok(name, `"${COMMAND}" is not an npm script`)
  assert.equal(scripts[name], 'node scripts/docs/sentence-lines.mjs')
})

// ---- The check can fail ----

test('a sentence joined to the next, and a long line put in, are named with their line', () => {
  // The file as the script writes it, so that a file that is out of form fails one test, the first.
  const text = sentenceLines(read('CLAUDE.md'))
  const lines = text.split('\n')
  // Two lines of one paragraph, each a whole sentence: joined, they are no longer a sentence a line.
  const at = lines.findIndex((line, i) => i > 0 && /^[A-Z`].*\.$/.test(line) && /^[A-Z`].*\.$/.test(lines[i + 1] ?? ''))
  assert.ok(at > 0, 'CLAUDE.md has no two sentences on two lines of one paragraph')
  const joined = [...lines.slice(0, at), `${lines[at]} ${lines[at + 1]}`, ...lines.slice(at + 2)].join('\n')
  const change = firstChange(joined)
  assert.equal(change?.line, at + 1)
  assert.equal(change.then, lines[at])
  assert.match(complaint('CLAUDE.md', change), new RegExp(`CLAUDE\\.md .* line ${at + 1}\\b[^]*${COMMAND}`))

  // A new paragraph written as one long line, as the files used to be.
  const long = 'The first thing a new test checks, with its reason, goes here, and the second thing, '.repeat(4).trim()
    + ' and so on. A second sentence follows it on the same line.'
  const added = `${text}\n${long}\n`
  assert.equal(firstChange(added)?.line, text.split('\n').length + 1)
  assert.deepEqual(words(sentenceLines(added)), words(added))
})

test('the script rewrites a file, and with --check only says what it would do', () => {
  const dir = mkdtempSync(join(tmpdir(), 'docs-lines-'))
  try {
    const file = join(dir, 'guide.md')
    const before = '# A guide\n\nOne sentence. Another one.\n'
    writeFileSync(file, before)
    const check = spawnSync(process.execPath, [SCRIPT, '--check', file], { encoding: 'utf8' })
    assert.equal(check.status, 1)
    assert.match(check.stderr, /line 3[^]*One sentence\. Another one\.[^]*npm run docs:lines/)
    assert.equal(readFileSync(file, 'utf8'), before, '--check wrote to the file')
    execFileSync(process.execPath, [SCRIPT, file])
    assert.equal(readFileSync(file, 'utf8'), '# A guide\n\nOne sentence.\nAnother one.\n')
    assert.equal(spawnSync(process.execPath, [SCRIPT, '--check', file]).status, 0)
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('a file with the conflict markers of a merge in it is refused, not called in order (made up)', () => {
  // Written with repeat() so that this file has no line that begins like a marker itself.
  const [ours, middle, theirs] = [`${'<'.repeat(7)} HEAD`, '='.repeat(7), `${'>'.repeat(7)} master`]
  const text = `# A guide\n\nOne sentence.\n${ours}\nA second, as one side has it.\n${middle}\nA second, as the other has it.\n${theirs}\nA third.\n`
  assert.match(refusal('a.md', text), /^a\.md line 4 is a conflict marker of a merge\.[^]*npm run docs:lines/)
  assert.match(refusal('a.md', `One.\n\n${theirs}\n`), /^a\.md line 3 /)
  assert.match(refusal('a.md', `One.\n${'<'.repeat(7)}\n`), /^a\.md line 2 /)
  // A heading underlined with seven signs, and the signs in the middle of a line, are text.
  assert.equal(refusal('a.md', `A heading\n${middle}\n\nSeven ${'<'.repeat(7)} in a line, and ${'>'.repeat(7)} too.\n`), null)

  const dir = mkdtempSync(join(tmpdir(), 'docs-lines-'))
  try {
    const file = join(dir, 'guide.md')
    writeFileSync(file, text)
    for (const args of [['--check', file], [file]]) {
      const run = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
      assert.equal(run.status, 1, args.join(' '))
      assert.match(run.stderr, /guide\.md line 4 is a conflict marker/)
      assert.doesNotMatch(run.stdout, /one sentence a line already|rewritten/)
      assert.equal(readFileSync(file, 'utf8'), text, 'the file was written to')
    }
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('a file with Windows line ends is refused with that reason, and nothing else is said about it', () => {
  assert.match(refusal('a.md', 'One. Two.\r\n'), /^a\.md has carriage returns/)
  const dir = mkdtempSync(join(tmpdir(), 'docs-lines-'))
  try {
    const file = join(dir, 'guide.md')
    writeFileSync(file, '# A guide\r\n\r\nOne sentence. Another one.\r\n')
    for (const args of [['--check', file], [file]]) {
      const run = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
      assert.equal(run.status, 1, args.join(' '))
      assert.match(run.stderr, /guide\.md has carriage returns/)
      assert.doesNotMatch(run.stderr, /cannot tell what this line begins/)
      assert.equal(run.stdout, '')
      assert.equal(readFileSync(file, 'utf8'), '# A guide\r\n\r\nOne sentence. Another one.\r\n')
    }
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('the command runs when its path leads to the script through a symbolic link', t => {
  const dir = mkdtempSync(join(tmpdir(), 'docs-lines-'))
  try {
    try {
      symlinkSync(join(root, 'scripts', 'docs'), join(dir, 'link'), 'dir')
    } catch {
      return t.skip('this machine does not let the test make a symbolic link')
    }
    const file = join(dir, 'guide.md')
    writeFileSync(file, 'One sentence. Another one.\n')
    const run = spawnSync(process.execPath, [join(dir, 'link', 'sentence-lines.mjs'), '--check', file], { encoding: 'utf8' })
    assert.equal(run.status, 1, 'run through a link, the script did nothing')
    assert.match(run.stderr, /line 1[^]*npm run docs:lines/)
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('git checks the two files out with plain line ends on every machine', () => {
  const attributes = read('.gitattributes').split('\n')
  for (const file of FILES) {
    assert.ok(attributes.includes(`${file} text eol=lf`), `.gitattributes has no line "${file} text eol=lf", so a checkout on Windows may give the file line ends the script refuses`)
  }
})

// ---- Where a sentence ends ----

// Each: a paragraph as one line, and the lines it is written in. Unless it says otherwise the
// text is from CLAUDE.md or e2e/README.md.
const SENTENCES = {
  'a full stop inside a code span (a file name)': [
    '`.github/workflows/ci.yml` owns the build. Every PR and every push to master installs from the lockfile.',
    ['`.github/workflows/ci.yml` owns the build.', 'Every PR and every push to master installs from the lockfile.'],
  ],
  'a full stop inside a link and its address': [
    'The browser smoke tests in [e2e/](e2e/README.md) close that gap. To run it locally, build the base in a second worktree — the commands are in [e2e/README.md](e2e/README.md).',
    ['The browser smoke tests in [e2e/](e2e/README.md) close that gap.', 'To run it locally, build the base in a second worktree — the commands are in [e2e/README.md](e2e/README.md).'],
  ],
  'a link that begins a sentence': [
    '`HOME_TITLE` must equal `src/index.html`\'s `<title>`; `test:pages` checks it. [tools/card-pages/build-output.test.mjs](tools/card-pages/build-output.test.mjs) checks the build.',
    ['`HOME_TITLE` must equal `src/index.html`\'s `<title>`; `test:pages` checks it.', '[tools/card-pages/build-output.test.mjs](tools/card-pages/build-output.test.mjs) checks the build.'],
  ],
  'e.g. before a code span': [
    'It\'s both declared as a pipe and provided as a service, and components inject it directly (e.g. `bird-card.component.ts` for power titles). A missing or blank key falls back to the English string.',
    ['It\'s both declared as a pipe and provided as a service, and components inject it directly (e.g. `bird-card.component.ts` for power titles).', 'A missing or blank key falls back to the English string.'],
  ],
  'i.e. before a small letter': [
    '**The data comes from the build\'s own `assets/data`**, i.e. what the build ships. Card ids are positional.',
    ['**The data comes from the build\'s own `assets/data`**, i.e. what the build ships.', 'Card ids are positional.'],
  ],
  'i.e. and e.g. before a capital letter (made up: the files have none)': [
    'The set is a cookie, i.e. Core is on unless it says off, e.g. Asia. That is all.',
    ['The set is a cookie, i.e. Core is on unless it says off, e.g. Asia.', 'That is all.'],
  ],
  'a file name outside a code span, and a small letter after a full stop': [
    '**gtag commands must be pushed as an `arguments` object.** gtag.js runs a `dataLayer` entry as a command only if it is one; a plain array is dropped silently. Read master.json through `card-data.ts`, never directly.',
    ['**gtag commands must be pushed as an `arguments` object.** gtag.js runs a `dataLayer` entry as a command only if it is one; a plain array is dropped silently.', 'Read master.json through `card-data.ts`, never directly.'],
  ],
  'versions and numbers': [
    'Angular 9 → 22, NgRx 10 → 22, TypeScript 3.8 → 6.0, Node 14 → 22. A ruling is close at 0.7 of the first or 0.45 of the second. Jost 3.710 covers Russian. It is pinned at exactly 0.6.32 because 0.8 changes what the search returns.',
    ['Angular 9 → 22, NgRx 10 → 22, TypeScript 3.8 → 6.0, Node 14 → 22.', 'A ruling is close at 0.7 of the first or 0.45 of the second.', 'Jost 3.710 covers Russian.', 'It is pinned at exactly 0.6.32 because 0.8 changes what the search returns.'],
  ],
  'a sentence that begins with a number': [
    'Lint is blocking as of 2026-08-30, when the 172-violation backlog was cleared. 159 of those were `ng lint --fix`.',
    ['Lint is blocking as of 2026-08-30, when the 172-violation backlog was cleared.', '159 of those were `ng lint --fix`.'],
  ],
  'an ellipsis, as a character and (made up) as three full stops': [
    'The page shows it after the results, under "Your question names … Its page has … rulings:", or says the page has none. It opens `/card/182?…`, and so on... Then the next thing.',
    ['The page shows it after the results, under "Your question names … Its page has … rulings:", or says the page has none.', 'It opens `/card/182?…`, and so on... Then the next thing.'],
  ],
  'a unit of one letter ends a sentence, a variable of one letter too': [
    'The build job took at most 3 min 30 s. The `deploy` job deploys. Tried: other values of k1 and b. Adding the cards\' power text made the fixture worse.',
    ['The build job took at most 3 min 30 s.', 'The `deploy` job deploys.', 'Tried: other values of k1 and b.', 'Adding the cards\' power text made the fixture worse.'],
  ],
  'abbreviations before a number or a capital (made up: the files have none)': [
    'Puzzle No. 1 is on p. 4 of the plan by J. G. Keulemans et al. Then it is drawn approx. 5 times, cf. Jost vs. Open Sans. The end.',
    ['Puzzle No. 1 is on p. 4 of the plan by J. G. Keulemans et al. Then it is drawn approx. 5 times, cf. Jost vs. Open Sans.', 'The end.'],
  ],
  'a title before a name (made up: the files have none)': [
    'Dr. Who met Mr. Smith, Mrs. Jones, Ms. Lee and Prof. Kay in St. Louis. Then they left. A title can be a name too: St. Elsewhere.',
    ['Dr. Who met Mr. Smith, Mrs. Jones, Ms. Lee and Prof. Kay in St. Louis.', 'Then they left.', 'A title can be a name too: St. Elsewhere.'],
  ],
  'an HTML tag with attributes, a closing tag and a comment (made up: the files have none in a sentence)': [
    'See <a href="x.html" title="First. Second, third > fourth">the page</a>. It has <img src=a.b.webp alt=\'One. Two\' /> in it. <!-- A note. Not a sentence, nor this. --> Then it ends. Here a < b. And c > d.',
    // The comment stays on the line before it: a line that begins with < could begin a block of HTML.
    ['See <a href="x.html" title="First. Second, third > fourth">the page</a>.', 'It has <img src=a.b.webp alt=\'One. Two\' /> in it. <!-- A note. Not a sentence, nor this. --> Then it ends.', 'Here a < b.', 'And c > d.'],
  ],
  'a full stop inside bold type, brackets and quotation marks': [
    '**Visual comparison.** On a pull request CI also builds the base commit. (That is deliberate.) "0 of 12 views changed" means those twelve screens are identical. It says "Showing the closest names instead." note.',
    ['**Visual comparison.**', 'On a pull request CI also builds the base commit.', '(That is deliberate.)', '"0 of 12 views changed" means those twelve screens are identical.', 'It says "Showing the closest names instead." note.'],
  ],
  'a question and an exclamation (made up: the files have none)': [
    'Which side is wrong? Work that out first! `npm run lint` is clean. Is "which?" a question here?',
    ['Which side is wrong?', 'Work that out first!', '`npm run lint` is clean.', 'Is "which?" a question here?'],
  ],
  'an address without angle brackets, and one with (the second made up)': [
    'It is published as a PWA at https://navarog.github.io/wingsearch/. There is no backend. See <https://example.org/a.b. c>. Next.',
    ['It is published as a PWA at https://navarog.github.io/wingsearch/.', 'There is no backend.', 'See <https://example.org/a.b. c>.', 'Next.'],
  ],
  'a backtick that opens nothing, and two backticks around one (made up)': [
    'A lone ` is a backtick. It closes nothing. Write `` a`b. C `` so. Done.',
    // To Markdown the lone backtick opens a code span that the next single one closes.
    ['A lone ` is a backtick. It closes nothing. Write `` a`b.', 'C `` so.', 'Done.'],
  ],
  'a backtick that nothing closes, and a code span of two backticks (made up)': [
    'A lone ` is a backtick. It closes nothing. Write ``a. B`` so. Done.',
    ['A lone ` is a backtick.', 'It closes nothing.', 'Write ``a. B`` so.', 'Done.'],
  ],
}

for (const [name, [text, lines]] of Object.entries(SENTENCES)) {
  test(`sentences: ${name}`, () => {
    assert.deepEqual(inParts(text), lines)
    assert.deepEqual(inParts(lines.join(' ')), lines)
  })
}

// ---- A long sentence ----

test(`a sentence of ${LONG} characters or fewer stays on its line, whatever is in it`, () => {
  const text = 'Until `consent=granted` it requests nothing from Google and pushes nothing to `dataLayer`, and on accept it loads the GA4 id `G-G2MRDF5R18` with the standard gtag snippet.'
  assert.ok(text.length <= LONG)
  assert.deepEqual(inParts(text), [text])
  const exactly = `${'a, '.repeat((LONG - 2) / 3)}b.`
  assert.equal(exactly.length, LONG)
  assert.deepEqual(inParts(exactly), [exactly])
  assert.equal(inParts(`${exactly.slice(0, -1)}c.`).length, (LONG - 2) / 3 + 1)
})

test('a long sentence: a line for each part, and for the parts of a long part inside its brackets', () => {
  const text = 'Playwright loads the `build-pages` output and checks cards render, '
    + 'the cookie banner (nothing reaches an analytics host before an answer; Accept requests the GA4 tag once, Decline requests nothing), '
    + 'search, a filter, the card dialog, a `/card/<id>` deep link, '
    + 'the rules question page (a question shows its ruling with the card link and the source link, a shared link, the two ways of saying nothing fits, '
    + 'the page of a card the question names, the line above the results waiting for the typing to rest, the keyboard, and the card search before, during and after), '
    + 'and the view in the address (a reload, a copied address in a second browser).'
  assert.deepEqual(inParts(text), [
    'Playwright loads the `build-pages` output and checks cards render,',
    'the cookie banner (nothing reaches an analytics host before an answer; Accept requests the GA4 tag once, Decline requests nothing),',
    'search,',
    'a filter,',
    'the card dialog,',
    'a `/card/<id>` deep link,',
    'the rules question page (a question shows its ruling with the card link and the source link,',
    'a shared link,',
    'the two ways of saying nothing fits,',
    'the page of a card the question names,',
    'the line above the results waiting for the typing to rest,',
    'the keyboard,',
    'and the card search before,',
    'during and after),',
    'and the view in the address (a reload, a copied address in a second browser).',
  ])
})

test('a long sentence is broken at colons and semicolons too, behind bold type as well, and never in a code span, a link or a number', () => {
  const text = '**The header is a button**: it opens or closes the panel on a click and on **every Enter and Space keydown that reaches it**, '
    + 'its own or one from anything inside it; `mat-panel-title` stops the keys (`onKeyDown(a, b)`), [the template](src/app/search/search.component.html, "a, b") stops the clicks, '
    + 'and 1,000 of them at 12:30 change nothing.'
  assert.deepEqual(inParts(text), [
    '**The header is a button**:',
    'it opens or closes the panel on a click and on **every Enter and Space keydown that reaches it**,',
    'its own or one from anything inside it;',
    '`mat-panel-title` stops the keys (`onKeyDown(a, b)`),',
    '[the template](src/app/search/search.component.html, "a, b") stops the clicks,',
    'and 1,000 of them at 12:30 change nothing.',
  ])
})

test('quotation marks hold their commas like brackets', () => {
  const text = 'The headings the dialog always had in English ("Appendix entry", "Official rulings", "Compatible bonus cards") are still English, '
    + 'and the line reads "Scan: Biodiversity Heritage Library, via Wikimedia Commons" where the page of a scan names the library, museum or other holder the scan comes from.'
  assert.deepEqual(inParts(text), [
    'The headings the dialog always had in English ("Appendix entry", "Official rulings", "Compatible bonus cards") are still English,',
    'and the line reads "Scan: Biodiversity Heritage Library, via Wikimedia Commons" where the page of a scan names the library,',
    'museum or other holder the scan comes from.',
  ])
})

test('a sentence that is long only by a doubled space is not broken, so that a second run has nothing to join again', () => {
  // The spaces at a break become one line break, and are read back as one space.
  const exactly = `${'a, '.repeat((LONG - 2) / 3)}b.`
  for (let comma = 0; comma < (LONG - 2) / 3; comma += 7) {
    const parts = exactly.split(', ')
    const doubled = `${parts.slice(0, comma + 1).join(', ')},  ${parts.slice(comma + 1).join(', ')}`
    assert.equal(doubled.length, LONG + 1)
    assert.deepEqual(inParts(doubled), [doubled], `a doubled space after comma ${comma + 1}`)
    // One character more, and it is long however its spaces are counted: the same lines both times.
    const longer = doubled.replace(/b\.$/, 'bc.')
    const lines = inParts(longer)
    assert.equal(lines.length, (LONG - 2) / 3 + 1)
    assert.deepEqual(inParts(lines.join(' ')), lines)
  }
  // Whole pages, with a space doubled after every comma, colon, semicolon and full stop in turn.
  const page = '- It opens or closes the panel on a click and on every Enter and Space keydown that reaches it, its own or one from anything inside it; '
    + 'it cancels the key as it does (so the control the key was meant for never acts on it: the field, the clear button, the chips), and that is all. '
    + 'A second sentence follows. And a third, which is short.\n'
  for (let at = page.indexOf(' ', 2); at > 0; at = page.indexOf(' ', at + 2)) {
    if (!',;:.'.includes(page[at - 1])) continue
    const doubled = `${page.slice(0, at)} ${page.slice(at)}`
    const once = sentenceLines(doubled)
    assert.equal(sentenceLines(once), once, `a doubled space at ${at}: the second run changed the lines`)
    assert.deepEqual(words(once), words(doubled))
  }
})

test('only spaces and line breaks are taken out or put in: a no-break space and a byte-order mark stay where they are (made up)', () => {
  const nbsp = '\u00A0', mark = '\uFEFF'
  // After a sentence's end, before a line's end, and at the start of a line.
  assert.deepEqual(inParts(`It ends. ${nbsp}Next one. And${nbsp}on.`), ['It ends.', `${nbsp}Next one.`, `And${nbsp}on.`])
  const page = `A line that ends in a no-break space${nbsp}\nand goes on. Then a second sentence.\n\n${nbsp}A line that begins with one. And more.\n`
  assert.equal(sentenceLines(page), `A line that ends in a no-break space${nbsp} and goes on.\nThen a second sentence.\n\n${nbsp}A line that begins with one.\nAnd more.\n`)
  assert.deepEqual(words(sentenceLines(page)), words(page))
  // The mark at the start of a file is kept once, and is no part of the first line's indentation.
  assert.equal(sentenceLines(`${mark}One. Two.\n\n- Three. Four.\n`), `${mark}One.\nTwo.\n\n- Three.\n  Four.\n`)
  assert.equal(sentenceLines(`${mark}# A heading. As it is.\n\nOne. Two.\n`), `${mark}# A heading. As it is.\n\nOne.\nTwo.\n`)
  // A line of nothing but tabs and spaces is a blank line, as it is to Markdown.
  assert.equal(sentenceLines('One. Two.\n \t \nThree. Four.\n'), 'One.\nTwo.\n \t \nThree.\nFour.\n')
})

// ---- Lines that would be something else ----

test('no line is begun with what Markdown reads as a list item, a heading, a quote, a table or a rule (made up)', () => {
  const filler = 'and this part is only here to make the sentence long enough to be broken into its parts, which it is at every comma'
  const cases = {
    'It ends. - not an item. + nor this. * nor this. 1. nor this. 2) nor this.': ['It ends. - not an item. + nor this. * nor this. 1. nor this. 2) nor this.'],
    'It ends. # Not a heading. > Not a quote. | not | a table. <b>Not</b> HTML. ``` not a fence.': ['It ends. # Not a heading. > Not a quote. | not | a table. <b>Not</b> HTML. ``` not a fence.'],
    'It ends. --- Next. === Next. --- === Next.': ['It ends.', '--- Next.', '=== Next.', '--- === Next.'],
    'A rule: ---': ['A rule: ---'],
    'It ends. -': ['It ends. -'],
    [`The first part, ${filler}, - a dash, ${filler}, 1. a number, ---`]: [
      'The first part,', 'and this part is only here to make the sentence long enough to be broken into its parts,',
      'which it is at every comma, - a dash,', 'and this part is only here to make the sentence long enough to be broken into its parts,',
      'which it is at every comma, 1. a number, ---',
    ],
    'It ends. #hashtag is a word. 2026 is a number. -1 too. *Stars* open italics. **Bold.**': [
      'It ends.', '#hashtag is a word.', '2026 is a number.', '-1 too.', '*Stars* open italics.', '**Bold.**',
    ],
  }
  for (const [text, lines] of Object.entries(cases)) {
    assert.deepEqual(inParts(text), lines)
    assert.equal(sentenceLines(lines.join('\n')), lines.join('\n'), 'the lines are not read back as one paragraph')
  }
})

// ---- Whole pages ----

test('lines that were wrapped at a width are joined into their sentences, list items keep their lines inside them', () => {
  // From e2e/README.md as it was wrapped, and a list of CLAUDE.md.
  const before = `# Browser tests

[smoke.spec.ts](smoke.spec.ts) checks that cards render; that a first visit shows the cookie
banner and sends nothing to an analytics host while it waits. Through
[fixtures.ts](fixtures.ts) every test also fails on an uncaught error.

- It uses the page address and the referrer the site gives it, and reads them itself otherwise.
- As the tag does for a property with "Site search" on, it looks in the address bar itself for
  \`q\`, \`s\`, \`search\`, \`query\` and \`keyword\` and reports what it finds as a search term, and there
  must be none; that is why the search text is \`find\` in the address.

1. \`fetch_stonemaier.py\` — new comments from the FAQ pages into \`stonemaier-comments.json\`.
2. \`propose.py\` — judge unseen threads into \`proposals.json\`.
- **Every card page has its own link-preview picture.** After \`card-pages.mjs\`, the build runs a second script. Things to know before touching it:
  - **It reads the app's DOM**: \`.card-detail-panel\`. Renaming those fails the build.
Lazily continued. And once more.

  A second paragraph of the item. It has two sentences.
`
  const after = `# Browser tests

[smoke.spec.ts](smoke.spec.ts) checks that cards render; that a first visit shows the cookie banner and sends nothing to an analytics host while it waits.
Through [fixtures.ts](fixtures.ts) every test also fails on an uncaught error.

- It uses the page address and the referrer the site gives it, and reads them itself otherwise.
- As the tag does for a property with "Site search" on,
  it looks in the address bar itself for \`q\`,
  \`s\`,
  \`search\`,
  \`query\` and \`keyword\` and reports what it finds as a search term,
  and there must be none;
  that is why the search text is \`find\` in the address.

1. \`fetch_stonemaier.py\` — new comments from the FAQ pages into \`stonemaier-comments.json\`.
2. \`propose.py\` — judge unseen threads into \`proposals.json\`.
- **Every card page has its own link-preview picture.**
  After \`card-pages.mjs\`, the build runs a second script.
  Things to know before touching it:
  - **It reads the app's DOM**: \`.card-detail-panel\`.
    Renaming those fails the build.
    Lazily continued.
    And once more.

  A second paragraph of the item.
  It has two sentences.
`
  assert.equal(sentenceLines(before), after)
  assert.equal(sentenceLines(after), after)
})

test('headings, fenced blocks, tables, quotes, HTML, indented code and hard line breaks are left as they are (made up: the two files have only the first two)', () => {
  const page = `# A heading. With two sentences. And a third.

Setext heading. With two sentences.
===================================

\`\`\`bash
npm run preview   # then http://localhost:8080/wingsearch/. Not a sentence. Nor this.

still code. Still code.
\`\`\`

~~~
a fence of tildes. \`\`\` inside it. Still code.
~~~

| a table. With sentences. | second |
|---|---|
| One. Two. | Three. Four. |

A table without bars at its sides. Still | a table
--- | ---
One. Two. | Three. Four.

> A quote. With two sentences.
continued lazily. And on.

<details>
<summary>HTML. Two sentences.</summary>
Inside. Still inside.
</details>

<!-- a comment. Over

two paragraphs. Still the comment. -->

    indented code. Not a sentence. Nor this.

- an item

      code in an item. Not a sentence.

- - an item in an item. As it is.

-     code at once. As it is.

- > a quote in an item. As it is.

- \`\`\`
  a fence in an item. As it is.

  Still code. As it is.
  \`\`\`

A line that ends in two spaces.${'  '}
Is a break the page shows. So it stays.

A line that ends in a backslash.\\
Too. So it stays.

[a definition]: https://example.org/a.b "A title. Two sentences."

A paragraph with\ta tab. Left alone.
`
  assert.equal(sentenceLines(page), page)
  // The same page with a paragraph in it that is laid out: only that paragraph changes.
  const more = page.replace('> A quote.', 'One. Two.\n\n> A quote.')
  assert.equal(sentenceLines(more), page.replace('> A quote.', 'One.\nTwo.\n\n> A quote.'))
})

test('a paragraph ends where Markdown ends it, and at any line that could begin something else', () => {
  const page = `Text. More text.
# A heading ends the paragraph. As it is.
Text again. More.
- an item ends it. Too.
2. a numbered item is kept apart from the paragraph. As well.
Text. More.
\`\`\`
code. Code.
\`\`\`
Text after the fence. More.
`
  assert.equal(sentenceLines(page), `Text.
More text.
# A heading ends the paragraph. As it is.
Text again.
More.
- an item ends it.
  Too.
2. a numbered item is kept apart from the paragraph.
   As well.
   Text.
   More.
\`\`\`
code. Code.
\`\`\`
Text after the fence.
More.
`)
})

// The text with its paragraphs wrapped at a width, as e2e/README.md used to be: a line is broken
// at a single space, and the rest goes on indented as far as the text of its list item. Only
// the lines of paragraphs the script lays out are wrapped (it says which they are): a table, a
// quote, HTML, a link definition, a paragraph with a hard break and code are never joined
// again, so wrapping one would change the page.
function wrapped(text, width) {
  const rests = proseLines(text)
  return text.split('\n').flatMap((line, n) => {
    if (rests[n] === null) return [line]
    const indent = ' '.repeat(rests[n])
    const lines = []
    let rest = line
    while (rest.length > width) {
      let at = -1
      for (let i = indent.length + 1; i < width; i++) {
        // Not before a word that would begin a list item, a heading or the like on its new line,
        // and not behind a backslash, which would make the break one the page shows.
        if (rest[i] === ' ' && rest[i - 1] !== ' ' && rest[i - 1] !== '\\' && rest[i + 1] !== ' '
          && !/^([-+*>#|<=[`~]|\d+[.)])/.test(rest.slice(i + 1))) at = i
      }
      if (at < 0) break
      lines.push(rest.slice(0, at))
      rest = indent + rest.slice(at + 1)
    }
    return [...lines, rest]
  }).join('\n')
}

// Fails with the first line that did not come back, and both versions of it.
function assertComesBack(name, text, width) {
  const narrow = wrapped(text, width)
  assert.ok(narrow.split('\n').length > text.split('\n').length, `wrapping ${name} at ${width} changed nothing`)
  const lines = text.split('\n')
  const back = sentenceLines(narrow).split('\n')
  const at = lines.findIndex((line, i) => line !== back[i])
  assert.ok(at < 0 && back.length === lines.length, `${name} line ${at + 1}: with its paragraphs wrapped at ${width} characters and laid out again, the line reads\n`
    + `    ${back[at]}\nand not, as it is written,\n    ${lines[at]}\n`
    + 'The file may well be in form: this is about the script, which must give the same lines for the same text however it was wrapped.')
  return narrow
}

for (const file of FILES) {
  test(`${file}: wrapped at a width, the text comes back to the same lines`, t => {
    // A file the script refuses fails the first test, which says why, and that test only.
    if (refusal(file, read(file))) return t.skip('the script refuses the file: see the test that holds it to its form')
    const text = sentenceLines(read(file))
    for (const width of [100, 72, 40]) assertComesBack(file, text, width)
  })
}

test('a page with everything the script leaves alone comes back too, and none of that is wrapped (made up: the two files have no such thing)', () => {
  const long = 'which is here only so that the line is longer than the narrowest width the page is wrapped at'
  const kept = [
    `# A heading, ${long}. As it is.`,
    `| a table | with a row, ${long} |`,
    '|---|---|',
    `| One. Two. | Three, ${long}. |`,
    `> A quote of one line, ${long}. And a second sentence.`,
    '<details>',
    `<summary>HTML with a summary, ${long}. Two sentences.</summary>`,
    '</details>',
    `<img src="assets/a.b.webp" alt="A picture, ${long}. Two sentences.">`,
    `[a definition]: https://example.org/a.b "A title, ${long}. Two sentences."`,
    `A line that ends in two spaces, ${long}.  `,
    'Is a break the page shows. So it stays.',
    `    indented code, ${long}. Not a sentence.`,
    `<!-- a comment, ${long}. Over`,
    `two paragraphs, ${long}. Still the comment. -->`,
    `- 2026. An item that begins like a numbered item, ${long}. As it is.`,
    `code in a fenced block, ${long}. Code.`,
  ]
  const [heading, row, rule, cells, quote, details, summary, end, picture, definition, broken, shown, code, comment, over, item, fenced] = kept
  const page = sentenceLines([
    heading, '', `A paragraph, ${long}. And a second sentence, ${long}, with a comma.`, '',
    row, rule, cells, '', quote, '', details, summary, end, '', picture, '', definition, '',
    broken, shown, '', code, '', comment, '', over, '', item, '',
    `- An item, ${long}. And its second sentence.`, `  - An item inside it, ${long}, with a comma. And more.`, '',
    '```', fenced, '```', '', `The last paragraph, ${long}. The end.`, '',
  ].join('\n'))
  assert.equal(unreadFrom(page), null)
  for (const line of kept) assert.ok(page.split('\n').includes(line), `the script changed a line it leaves alone: ${line}`)
  assert.ok(page.includes('.\nAnd a second sentence, ') && page.includes('\n    And more.\n'), 'the paragraphs and the items were not laid out')
  for (const width of [100, 72, 40]) {
    const narrow = assertComesBack('the page', page, width).split('\n')
    for (const line of kept) assert.ok(narrow.includes(line), `wrapped at ${width}, a line the script leaves alone was wrapped: ${line}`)
  }
})

// ---- Where the script will not guess ----

// A fenced block's last line taken for the first line of the next would have the code between
// two blocks laid out as sentences. So where the script cannot be sure what a line of backticks
// is, it stops, and the rest of the page is left as it is.
test('a fenced block or a comment that the script is not sure of stops it, and the rest stays as it is (made up)', () => {
  const rest = '\nOne. Two.\n\n```\ncode. Code.\n\nmore. More.\n```\n\nThree. Four.\n'
  const cases = {
    'a fence behind two list markers': '- - ```\n    code. Code.\n    ```\n',
    'a fence in an item of a quote': '> - quoted. Twice.\n\n      ```\n      code. Code.\n      ```\n',
    'a fence under an item that may be none, where it would be code if there is none': 'Text.\n2. two. Three.\n\n     ```\n     code. Code.\n     ```\n',
    'a fence behind a numbered marker that may be none': 'Text.\n2. ```\n   code. Code.\n   ```\n',
    'a fence inside HTML': '<div>\n```\ncode. Code.\n```\n</div>\n',
    'a fence on a line with a tab': '-\t```\n\tcode. Code.\n\t```\n',
    'a fence behind a tab, closed by a line without one': '\t```\ncode. Code.\n```\n',
    'a line with a tab inside a fenced block of a list item': '- item\n\n  ```\n\tcode. Code.\n\n  more. More.\n  ```\n',
    'a line with a tab inside a comment of a list item': '- item\n\n  <!-- one. Two.\n\tthree. Four.\n\n  five. Six. -->\n',
    'a comment behind a list marker': '- <!-- one. Two.\n\n  three. Four. -->\n',
    'a comment in an item of a quote': '> - quoted. Twice.\n\n      <!-- one. Two.\n\n      three. Four. -->\n',
  }
  for (const [name, page] of Object.entries(cases)) {
    const at = unreadFrom(page + rest)
    assert.ok(at > 0 && at <= page.split('\n').length, `${name}: stopped at line ${at}`)
    const tail = (page + rest).split('\n').slice(at - 1)
    assert.deepEqual(sentenceLines(page + rest).split('\n').slice(-tail.length), tail, `${name}: the rest was changed`)
    assert.deepEqual(words(sentenceLines(page + rest)), words(page + rest), name)
    assert.equal(sentenceLines(sentenceLines(page + rest)), sentenceLines(page + rest), name)
    assert.match(unreadComplaint('a.md', at), new RegExp(`a\\.md line ${at}:`))
  }
  assert.equal(unreadFrom('a\r\nb\r\n'), 1, 'a file with carriage returns is not read')
  assert.equal(sentenceLines('One. Two.\r\n'), 'One. Two.\r\n')
})

test('fenced blocks and comments that it is sure of are read, in a list item too, and the prose after them is laid out (made up)', () => {
  const pages = {
    // a fence in an item, with a blank line and a line of backticks that is too short to close it
    '- item. More.\n\n  ```js\n  code. Code.\n\n  ``\n  more. More.\n  ```\n\n  Back in the item. Twice.\n':
      '- item.\n  More.\n\n  ```js\n  code. Code.\n\n  ``\n  more. More.\n  ```\n\n  Back in the item.\n  Twice.\n',
    // a fence on the line of the marker
    '1. ```\n   code. Code.\n   ```\n2. two. Three.\n':
      '1. ```\n   code. Code.\n   ```\n2. two.\n   Three.\n',
    // a fence that its list item ends: the line at the margin is prose again, and the next fence opens
    '- item\n\n  ```\n  code. Code.\nBack at the margin. Twice.\n\n```\ncode. Code.\n```\n':
      '- item\n\n  ```\n  code. Code.\nBack at the margin.\nTwice.\n\n```\ncode. Code.\n```\n',
    // four spaces in after a blank line: code, whatever it looks like
    'Text.\n\n    ```\n    - not an item. Nor this.\n    # not a heading. Nor this.\n\nAfter. Twice.\n':
      'Text.\n\n    ```\n    - not an item. Nor this.\n    # not a heading. Nor this.\n\nAfter.\nTwice.\n',
    // backticks that open a code span, not a block
    '```a. B``` is a code span. Twice.\n\nAfter. Twice.\n':
      '```a. B``` is a code span. Twice.\n\nAfter.\nTwice.\n',
    // a quote, then a fence at the margin
    '> quote. Twice.\n```\ncode. Code.\n```\nAfter. Twice.\n':
      '> quote. Twice.\n```\ncode. Code.\n```\nAfter.\nTwice.\n',
    // a comment over a blank line, HTML that a blank line ends, and a block of HTML with prose in it
    '<!-- one. Two.\n\nthree. Four. -->\n\n<details>\n<summary>One. Two.</summary>\n\nProse inside. Twice.\n\n</details>\n\n<pre>\none. Two.\n\nthree. Four.\n</PRE>\n\nAfter. Twice.\n':
      '<!-- one. Two.\n\nthree. Four. -->\n\n<details>\n<summary>One. Two.</summary>\n\nProse inside.\nTwice.\n\n</details>\n\n<pre>\none. Two.\n\nthree. Four.\n</PRE>\n\nAfter.\nTwice.\n',
  }
  for (const [page, lines] of Object.entries(pages)) {
    assert.equal(unreadFrom(page), null, page)
    assert.equal(sentenceLines(page), lines)
    assert.equal(sentenceLines(lines), lines)
  }
})
