// The front README, and the two pages it sends its readers to: docs/plates.md and docs/credits.md.
//
// GitHub shows these three files to whoever opens the repository, with a renderer of its own that no
// test can ask. scripts/readme/check.mjs holds them to a short list of things that renderer is known
// to show, and to the files of the repository: every picture is a file here and no wider than twice
// the width it is shown at, every relative link leads to a file and to a heading of it, no heading
// stands twice, and the HTML in them is of a short list of tags and attributes.
//
// 1. The three files pass the check as they are.
// 2. The check is tried on the files with one fault each, of every kind it says it finds, and has to
//    name the fault: also a picture inside a link, which is how a badge is written, a picture or a link
//    whose address stands in a list of references or on another line, and a tag that is broken over
//    two lines, none of which it found at first.
// 3. The credits and the account of the plates that the README once held in long paragraphs are one
//    click away: the README links to both pages, and each page leads back. docs/ holds those pages and
//    the README's pictures and nothing else: the build the site was once published from was committed
//    into a folder of that name, and no build is committed again.
// 4. The pictures of the site that the README shows are the files of docs/readme, each written by
//    scripts/readme/pictures.mjs and each under 400,000 bytes.
// 5. The script that makes the logo's files says which part of the README has the sentence about the
//    logo, by the heading's words, and the README has that heading.
//
// 6. A count that the page of the plates gives and that no other test holds is the pack's own: how many
//    plates had their painted scene left out by the cut, and how many of those were edited after it.
//
// 7. So is the count of the maps of recorded sightings that the page of credits gives.
//
// It reads files of the repository and nothing else: no browser is started and no request is made.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmdirSync, statSync, symlinkSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { anchor, check, checkFile, FILES, headingsOf, SHARPEST, TAGS, treeAt } from '../scripts/readme/check.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(root, path), 'utf8')
const FRONT = 'README.md'
const PICTURES = 'docs/readme'
const tree = treeAt(root)

test('the front README and its two pages keep to what GitHub is known to show, and to the files of the repository', t => {
  assert.deepEqual(FILES, [FRONT, 'docs/plates.md', 'docs/credits.md'])
  const { faults, counted } = check(root)
  assert.deepEqual(faults, [])
  // It read something: the README has its headings, its links and its pictures, and each page its links.
  assert.ok(counted[FRONT].headings >= 5 && counted[FRONT].links >= 20 && counted[FRONT].pictures >= 2, JSON.stringify(counted[FRONT]))
  for (const page of FILES.slice(1)) assert.ok(counted[page].headings >= 3 && counted[page].relative >= 3, `${page}: ${JSON.stringify(counted[page])}`)

  // From the command line it says what it counted in each file and that it found no fault.
  const says = new RegExp(`^${FILES.map(file => `${file.replaceAll('.', '\\.')}: \\d+ lines, \\d+ headings, [^\\n]*\\n`).join('')}no fault$`, 'm')
  const run = spawnSync(process.execPath, [join(root, 'scripts/readme/check.mjs')], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, says)
  // Started by a path that has a link in it, it checks as well: a check that did nothing would end without a word and without a fault.
  const linked = mkdtempSync(join(tmpdir(), 'readme-linked-'))
  symlinkSync(root, join(linked, 'tree'), 'dir')
  t.after(() => {
    unlinkSync(join(linked, 'tree'))
    rmdirSync(linked)
  })
  const byLink = spawnSync(process.execPath, [join(linked, 'tree', 'scripts', 'readme', 'check.mjs')], { encoding: 'utf8' })
  assert.equal(byLink.status, 0, byLink.stderr)
  assert.match(byLink.stdout, says, 'started by a path with a link in it, the script says what it counted')
})

test('the check names a fault of each kind it says it finds', () => {
  const front = read(FRONT)
  assert.deepEqual(checkFile(FRONT, front, tree).faults, [])
  /** The faults of the README with one thing changed; the change has to change something. */
  const faultsWith = (change, file = FRONT, text = front) => {
    const changed = change(text)
    assert.notEqual(changed, text, 'the fault was planted')
    return checkFile(file, changed, tree).faults
  }
  const after = (text, more) => `${text}\n${more}\n`
  const named = (faults, pattern, times = 1) => {
    assert.equal(faults.length, times, faults.join('\n'))
    for (const fault of faults) assert.match(fault, pattern)
  }
  /** Several faults, each named in its turn. */
  const each = (faults, patterns) => {
    assert.equal(faults.length, patterns.length, faults.join('\n'))
    patterns.forEach((pattern, index) => assert.match(faults[index], pattern))
  }

  // A tag that is not in the list, each on a line of its own at the file's end.
  for (const tag of ['span', 'center', 'font', 'script', 'style', 'iframe', 'svg', 'table', 'video'])
    named(faultsWith(text => after(text, `<${tag}>words</${tag}>`)), new RegExp(`README\\.md, line \\d+: the tag <${tag}> is not one of the tags`), 2)
  assert.ok(!('span' in TAGS) && !('center' in TAGS) && !('script' in TAGS))
  // An attribute that is not in the list, and a value of `align` other than the one.
  for (const [attribute, written] of [['style', 'style="color: red"'], ['class', 'class="lead"'], ['id', 'id="top"'], ['onclick', 'onclick="x()"']])
    named(faultsWith(text => text.replace('<h1 align="center">', `<h1 align="center" ${written}>`)), new RegExp(`<h1> has the attribute ${attribute}, and may have only align`))
  named(faultsWith(text => text.replace('<h1 align="center">', '<h1 align="right">')), /<h1 align="right">: the one value these files use is "center"/)
  named(faultsWith(text => text.replace(' width="96">', ' width="96" align="right">')), /<img> has the attribute align/)
  named(faultsWith(text => text.replace('<details>', '<details name="one">')), /<details> has the attribute name, and may have only open/)
  named(faultsWith(text => after(text, 'Words. <!-- hidden -->')), /an HTML comment/)

  // A picture: no file of the repository, from another host, without a width, wider than twice its width, without words.
  const shown = /<img src="docs\/readme\/([a-z-]+\.png)" alt="[^"]+" width="(\d+)">/.exec(front)
  assert.ok(shown, 'the README shows a picture of docs/readme with its width')
  const [written, name, width] = shown
  named(faultsWith(text => text.replace(`docs/readme/${name}`, 'docs/readme/no-such-picture.png')), /the picture docs\/readme\/no-such-picture\.png is no file of the repository/)
  named(faultsWith(text => text.replace(`docs/readme/${name}`, 'https://img.example.org/badge.svg')), /is no file of this repository: every picture these files show is one/)
  named(faultsWith(text => after(text, '![a badge](https://img.example.org/badge.svg)')), /is no file of this repository/)
  named(faultsWith(text => after(text, `![the site](docs/readme/${name})`)), /has no width/)
  named(faultsWith(text => text.replace(written, written.replace(` width="${width}"`, ''))), /has no width/)
  const wide = tree.width(`docs/readme/${name}`)
  assert.ok(wide <= SHARPEST * Number(width), `docs/readme/${name} is ${wide} pixels wide and is shown ${width} wide`)
  const narrow = Math.ceil(wide / SHARPEST) - 1
  named(faultsWith(text => text.replace(written, written.replace(`width="${width}"`, `width="${narrow}"`))), new RegExp(`is ${wide} pixels wide and is shown ${narrow} wide`))
  named(faultsWith(text => text.replace(written, written.replace(/alt="[^"]+"/, 'alt=""'))), /has no words for a reader who cannot see it/)
  named(faultsWith(text => after(text, '<img src="package.json" alt="no picture" width="10">')), /is no PNG/)
  // A <picture> with a <source> for a dark page is no fault, on one line and on several: a <source> is a file of the
  // repository as an <img> is, and is shown as wide as the <img> of its picture, which stands after it.
  const SOURCE = `<source media="(prefers-color-scheme: dark)" srcset="docs/readme/${name}">`
  for (const pictured of [`<picture>${SOURCE}${written}</picture>`, `<p align="center"><picture>${SOURCE}${written}</picture></p>`, `<picture>\n${SOURCE}\n${written}\n</picture>`])
    assert.deepEqual(checkFile(FRONT, after(front, pictured), tree).faults, [], pictured)
  named(faultsWith(text => after(text, `<picture>${SOURCE.replace(`docs/readme/${name}`, 'https://img.example.org/dark.png')}${written}</picture>`)), /the picture https:\/\/img\.example\.org\/dark\.png is no file of this repository/)
  named(faultsWith(text => after(text, `<picture>${SOURCE.replace(name, 'no-such-picture.png')}${written}</picture>`)), /the picture docs\/readme\/no-such-picture\.png is no file of the repository/)
  named(faultsWith(text => after(text, `<picture>${SOURCE}</picture>\n\n${written}`)), /a <source> with no <img width="…"> after it in its <picture>/)
  named(faultsWith(text => after(text, `<picture>${SOURCE}${written.replace(`width="${width}"`, `width="${narrow}"`)}</picture>`)), new RegExp(`is ${wide} pixels wide and is shown ${narrow} wide`), 2)

  // A picture the Markdown way is a picture wherever it stands: inside a link, which is how a badge is written, and with its address between < and >.
  const BADGE = 'https://img.example.org/badge/build-passing-green'
  named(faultsWith(text => after(text, `[![build](${BADGE})](https://example.org/)`)), /the picture https:\/\/img\.example\.org\/badge\/build-passing-green is no file of this repository/)
  named(faultsWith(text => after(text, `Words, [![build](${BADGE})](https://example.org/) and [![more](${BADGE})](docs/plates.md).`)), /is no file of this repository/, 2)
  named(faultsWith(text => after(text, `[![the site](docs/readme/${name})](docs/plates.md)`)), /has no width/)
  named(faultsWith(text => after(text, '![a badge](<https://img.example.org/a badge.svg>)')), /the picture https:\/\/img\.example\.org\/a badge\.svg is no file of this repository/)
  // A picture or a link whose address stands in a list of references: the picture is named, and so is every line of the list.
  each(faultsWith(text => after(text, `![build][badge]\n\n[badge]: ${BADGE}`)), [/line \d+: a picture written as !\[…\] whose address this check cannot read where it stands \(!\[build\]\[badge\]\)/, /line \d+: a list of references \(\[badge\]: https:/])
  each(faultsWith(text => after(text, `[![build][badge]][there]\n\n[badge]: ${BADGE}\n[there]: https://example.org/`)), [/a picture written as !\[…\]/, /a list of references \(\[badge\]:/, /a list of references \(\[there\]:/])
  named(faultsWith(text => after(text, '[the plates][]\n\n[the plates]: docs/no-such-page.md')), /a list of references \(\[the plates\]: docs\/no-such-page\.md\)/)
  named(faultsWith(text => after(text, 'Words.[^1]\n\n[^1]: A note.')), /a list of references/)
  // Such a list counts for the whole file from inside a quotation and from an item of a list too.
  for (const written of ['> [the plates]: docs/no-such-page.md', '- [the plates]: docs/no-such-page.md', '   [the plates]: docs/no-such-page.md "The plates"'])
    named(faultsWith(text => after(text, `[the plates][]\n\n${written}`)), /a list of references \((?:[>-] )?\[the plates\]: /)
  // And so does a list whose name runs over two lines, which a line at a time reads as no list.
  named(faultsWith(text => after(text, '[the plates][the\nplates]\n\n[the\nplates]: docs/no-such-page.md')), /line \d+: a list of references whose name begins on another line \(plates\]: docs\/no-such-page\.md\)/)
  // A picture or a link whose words or whose address are on another line.
  each(faultsWith(text => after(text, `![a\nbadge](${BADGE})`)), [/a picture written as !\[…\] whose address this check cannot read where it stands/, /a link or a picture whose words begin on another line/])
  named(faultsWith(text => after(text, `![a badge](\n${BADGE})`)), /a picture written as !\[…\] whose address this check cannot read where it stands/)
  named(faultsWith(text => after(text, '[the plates](\ndocs/no-such-page.md)')), /a link whose address this check cannot read where it stands/)
  // A tag that is broken over two lines, or written in a way the list does not know, is read by a browser and not by a check that reads a line at a time.
  named(faultsWith(text => after(text, `Words <img\nsrc="${BADGE}" alt="a badge" width="90">`)), /line \d+: <img begins a tag that this check cannot read/)
  named(faultsWith(text => after(text, 'Words <a\nhref="docs/plates.md" style="color: red" onclick="x()">here</a>.')), /line \d+: <a begins a tag that this check cannot read/)
  named(faultsWith(text => after(text, `<img/src="${BADGE}" alt="a badge" width="90">`)), /line \d+: <img\/src="https:\/\/img\.example\.org\S* begins a tag that this check cannot read/)
  named(faultsWith(text => after(text, '<someone@example.org>')), /begins a tag that this check cannot read/)

  // A link: to no file, to no heading of its file, to no heading of this file, out of the repository, and to a file of this repository by its address on GitHub.
  named(faultsWith(text => after(text, '[the plates](docs/no-such-page.md)')), /leads to docs\/no-such-page\.md, which is no file of the repository/)
  named(faultsWith(text => after(text, '[the plates](docs/plates.md#no-such-heading)')), /names the heading #no-such-heading, and docs\/plates\.md has no heading with that address/)
  named(faultsWith(text => after(text, '[up](#no-such-heading)')), /names the heading #no-such-heading, and README\.md has no heading with that address/)
  named(faultsWith(text => after(text, '<a href="docs/no-such-page.md">the plates</a>')), /leads to docs\/no-such-page\.md, which is no file of the repository/)
  named(faultsWith(text => after(text, '[out](../somewhere.md)')), /leads out of the repository/)
  named(faultsWith(text => after(text, '[a folder](src#top)')), /names a heading, and src is no Markdown file/)
  for (const address of ['https://github.com/navarog/wingsearch/blob/master/CONTRIBUTING.md', 'https://github.com/navarog/wingsearch/tree/master/i18n',
    'https://raw.githubusercontent.com/navarog/wingsearch/master/docs/readme/card-and-plate.png', 'https://github.com/navarog/wingsearch#license',
    'https://github.com/navarog/wingsearch?tab=readme-ov-file#license', 'https://www.github.com/navarog/wingsearch/blob/master/README.md'])
    for (const written of [`[here](${address})`, `<a href="${address}">here</a>`, `<${address}>`, `It is at ${address}.`, `[the [whole] file](${address})`])
      named(faultsWith(text => after(text, written)), /is a file of this repository: write the link from this file/)
  // A link whose words hold brackets is a link, and its address is read; so is one whose address holds a pair of round brackets.
  named(faultsWith(text => after(text, '[the [old] plates](docs/no-such-page.md)')), /leads to docs\/no-such-page\.md, which is no file of the repository/)
  named(faultsWith(text => after(text, '[the plates](docs/no-such-page_(old).md)')), /leads to docs\/no-such-page_\(old\)\.md, which is no file of the repository/)
  named(faultsWith(text => after(text, '[the plates](docs/100%.md)')), /leads to docs\/100%\.md, which is no file of the repository/)
  // And not a page of the repository on GitHub that is no file of it, nor another site.
  for (const address of ['https://github.com/navarog/wingsearch/issues', 'https://github.com/navarog/wingsearch/issues/new?template=bird-art.yml', 'https://navarog.github.io/wingsearch/'])
    for (const written of [`[there](${address})`, `<${address}>`, `It is at ${address}.`])
      assert.deepEqual(checkFile(FRONT, after(front, written), tree).faults, [], written)
  // Nor is plain text a fault: brackets that are no link, a "<" that begins no tag, a pair of round brackets in an address, a title, a listed tag inside a sentence.
  for (const written of ['A [note] in brackets, [another][] and a count of 3<4, x < y.', '[A tit](https://en.wikipedia.org/wiki/Tit_(bird)) and [the plates](docs/plates.md "the fuller page").',
    'Words <b>bold</b> and <sub>small</sub><br/>more, <a href="docs/plates.md">here</a>.', 'Words.\n\n---\n\nMore words.', '| a | b |\n| --- | --- |\n| 1 | 2 |'])
    assert.deepEqual(checkFile(FRONT, after(front, written), tree).faults, [], written)
  // From a page one folder down, a link is read from that folder.
  const page = read('docs/plates.md')
  named(faultsWith(text => after(text, '[the README](README.md)'), 'docs/plates.md', page), /leads to docs\/README\.md, which is no file of the repository/)
  assert.deepEqual(checkFile('docs/plates.md', after(page, '[the README](../README.md#license) and [from the top](/README.md#license)'), tree).faults, [])

  // A line of Markdown straight after a line of HTML.
  named(faultsWith(text => text.replace('</summary>\n\n', '</summary>\n')), /a line of Markdown straight after a line of HTML \(<summary>\)/)
  named(faultsWith(text => text.replace('\n\n</details>', '\n</details>\nMore words.')), /a line of Markdown straight after a line of HTML \(<details>\)/)

  // A heading that stands twice, as Markdown and as HTML.
  const heading = headingsOf(front).find(each => each.anchor === 'thanks')
  assert.ok(heading, 'the README has the part "Thanks"')
  named(faultsWith(text => after(text, '## Thanks')), /the heading "Thanks" stands a second time in this file/)
  named(faultsWith(text => after(text, '<h1 align="center">Wingsearch</h1>')), /the heading "Wingsearch" stands a second time in this file/)
  // A few spaces in, in a quotation and as an item of a list, where GitHub gives a heading its address all the same.
  for (const written of ['   ## Thanks', '> ## Thanks', '- ## Thanks', '## Thanks ##'])
    named(faultsWith(text => after(text, written)), /the heading "Thanks" stands a second time in this file/)
  // And as a line of words with a line of = or - under it.
  for (const under of ['------', '======', '-'])
    named(faultsWith(text => after(text, `Thanks\n${under}`)), /the heading "Thanks" stands a second time in this file/)
  // What is quoted as code is no markup: a tag, a picture and a list of references in a code span and in a fenced block are left alone.
  assert.deepEqual(checkFile(FRONT, after(front, 'Write `<span class="x">` so, and `![a](b)`, and `[c]: d`.\n\n```html\n<script src="https://example.org/x.js"></script>\n![x](https://example.org/x.png)\n[c]: d\n## Thanks\n```'), tree).faults, [])
  // Code is read in its plainest forms only: one backtick on either side of a span, three at the start of the first and of the last line of a block.
  // Whatever else could be code is a fault, and is read as markup: a check that took for code what GitHub draws would pass a picture written there.
  const REMOTE = `<img src="${BADGE}" alt="a badge" width="90">`
  const seen = /the picture https:\/\/img\.example\.org\/badge\/build-passing-green is no file of this repository/
  each(faultsWith(text => after(text, `Words \`\` a \`\` ${REMOTE} \`\` b \`\`.`)), [/2 backticks in a row/, /2 backticks in a row/, /2 backticks in a row/, /2 backticks in a row/, seen])
  named(faultsWith(text => after(text, `Words \` that begin code\nwhich ends \` here ${REMOTE} \` and more.`)), /a backtick that opens code which does not end on its line/)
  each(faultsWith(text => after(text, `Words \\\` ${REMOTE} \\\` more.`)), [/a backtick after a backslash/, /a backtick after a backslash/, seen])
  named(faultsWith(text => after(text, `Words <b title="\`">bold</b> ${REMOTE} <b title="\`">bold</b>.`)).slice(0, 2), /a backtick inside a tag \(<b title="`">\)/, 2)
  each(faultsWith(text => after(text, `Write to <1\`a@example.org> ${REMOTE} or <2\`b@example.org>.`)), [/a backtick inside a tag \(<1`a@example\.org>\)/, /a backtick inside a tag \(<2`b@example\.org>\)/, seen])
  named(faultsWith(text => after(text, `~~~\n${REMOTE}\n~~~`)), /a block of code that is opened by "~~~"/)
  named(faultsWith(text => after(text, `\`\`\`\`\n\`\`\`\n${REMOTE}\n\`\`\`\``)), /a block of code that is opened by "````"/)
  named(faultsWith(text => after(text, `    \`\`\`\n${REMOTE}\n    \`\`\``)), /a block of code that is opened by "```": write three backticks at the line's start/)
  named(faultsWith(text => after(text, '```\ncode')), /a block of code that does not end/)
  // Nothing stands before the three backticks, no space either: in an item of a list a block that is opened two spaces in ends for GitHub
  // where the item ends, at the first line that begins at the line's start, and a tag on that line is a tag. A tab, or a white
  // character that is no space to Markdown, opens no block of code at all.
  const BLOCK = `<p align="center">${REMOTE}</p>`
  named(faultsWith(text => after(text, `- an item\n\n  \`\`\`\n  code\n${BLOCK}\n  \`\`\``)), /a block of code that is opened by "```": write three backticks at the line's start/)
  named(faultsWith(text => after(text, `1. an item\n\n   \`\`\`\n   code\n${BLOCK}\n   \`\`\``)), /write three backticks at the line's start/)
  for (const before of ['\t', ' \t', '\u00a0', '\f'])
    named(faultsWith(text => after(text, `Words.\n\n${before}\`\`\`\n${BLOCK}\n\`\`\``)), /write three backticks at the line's start/)
  // A blank line is nothing, or spaces and tabs: a line of another white character does not end a block of HTML.
  each(faultsWith(text => after(text, `<p align="center">Words.</p>\n\u00a0\n\`${REMOTE}\``)), [/a line of Markdown straight after a line of HTML \(<p>\)/, seen])
  // A carriage return alone ends a line for GitHub and none for a check that reads up to the line feed.
  named(faultsWith(text => after(text, `Words \`a\r${BLOCK}\` more.`)), /line \d+: a carriage return inside a line/)
  assert.deepEqual(checkFile(FRONT, front.replaceAll('\n', '\r\n'), tree).faults.filter(fault => /carriage return/.test(fault)), [], 'a file whose lines end with a carriage return and a line feed has no carriage return inside a line')
  // In a block of HTML nothing is code to GitHub, so a tag between backticks there is read as a tag; and a block of code straight after a line of HTML is read as that line is.
  named(faultsWith(text => after(text, `<p align="center">\`${REMOTE}\`</p>`)), seen)
  named(faultsWith(text => after(text, `- <p>\`${REMOTE}\`</p>`)), seen)
  each(faultsWith(text => after(text, `<b>Words.</b>\n\`\`\`\ncode\n\n${REMOTE}\n\`\`\``)), [/a block of code straight after a line of HTML/, seen])
  // A value that holds a ">" ends the tag for a check that reads to the first ">", and an attribute that stands twice has two values.
  assert.match(faultsWith(text => after(text, `<img src="docs/readme/${name}" width="${width}" alt="a > b">`))[0], /a tag that this check cannot read to its end/)
  named(faultsWith(text => after(text, `<img src="docs/readme/${name}" src="${BADGE}" alt="the site" width="${width}">`)), /<img> has the attribute src twice/)
  // A value stands between two quotes, one of the list's own too.
  named(faultsWith(text => after(text, '<p align=center>Words.</p>')), /<p> has the value of align without quotes: write every value between two quotes/)
  each(faultsWith(text => after(text, `<img src=${BADGE} alt=badge width=90>`)), [/<img> has the value of src without quotes/, /<img> has the value of alt without quotes/, /<img> has the value of width without quotes/, seen])

  // The address of a heading, as GitHub makes it.
  assert.equal(anchor('What is counted'), 'what-is-counted')
  assert.equal(anchor('Proposing or correcting a bird\'s page'), 'proposing-or-correcting-a-birds-page')
  assert.deepEqual(headingsOf('# One\n\n## Two words\n\n## Two words\n\n```\n## Not one\n```\n').map(each => each.anchor), ['one', 'two-words', 'two-words-1'])
  assert.deepEqual(headingsOf('  # One\n\n> ## Two\n\n1. ### Three\n\n    # Not one: this line is code\n\n#Nor this\n').map(each => each.anchor), ['one', 'two', 'three'])
  assert.deepEqual(headingsOf('## The `assets/` folder\n\n~~~\n## Not one\n```\n## Nor this\n~~~\n\n## The last\n').map(each => each.anchor), ['the-assets-folder', 'the-last'])
  assert.deepEqual(headingsOf('One more\n========\n\nWords.\n\n---\n\n- an item\n---\n\n| a |\n|---|\n\nTwo more\n---\n').map(each => each.anchor), ['one-more', 'two-more'])
})

test('the account of the plates and the credits are one click from the README, and each page leads back', () => {
  const front = read(FRONT)
  for (const page of FILES.slice(1)) {
    assert.ok(front.includes(`](${page})`), `${FRONT} links to ${page}`)
    assert.match(read(page).split('\n').slice(0, 4).join('\n'), /\]\(\.\.\/README\.md(?:#[a-z-]+)?\)/, `${page} begins with what it is and a link back to the README`)
  }
  // The README is the root's alone: a README in docs/ or in .github/ would be one more candidate for the page GitHub shows first.
  for (const other of ['docs/README.md', '.github/README.md']) assert.equal(tree.kind(other), null, `${other} must not be there`)
  // docs/ once held the build the site was published from, and no build is committed again: the folder holds
  // pages, each one a file the check holds, and the README's pictures in docs/readme.
  for (const entry of readdirSync(join(root, 'docs'))) {
    if (entry === 'readme') assert.equal(tree.kind(`docs/${entry}`), 'folder', 'docs/readme is the folder of the README\'s pictures')
    else {
      assert.ok(entry.endsWith('.md') && tree.kind(`docs/${entry}`) === 'file', `docs/${entry}: docs/ holds Markdown pages and the folder readme and nothing else; a build is never committed there again`)
      assert.ok(FILES.includes(`docs/${entry}`), `docs/${entry} is a page that scripts/readme/check.mjs does not hold: add it to FILES there`)
    }
  }
})

test('the pictures of the site that the README shows are the files of docs/readme, each written by the script and each under 400,000 bytes', () => {
  const front = read(FRONT)
  const shown = [...front.matchAll(/<img src="docs\/readme\/([^"]+)"/g)].map(([, name]) => name).sort()
  assert.ok(shown.length > 0, 'the README shows pictures of docs/readme')
  assert.deepEqual(readdirSync(join(root, PICTURES)).sort(), shown, `${PICTURES} holds the pictures the README shows and nothing else`)
  const script = read('scripts/readme/pictures.mjs')
  for (const name of shown) {
    assert.ok(script.includes(`'${name}'`), `scripts/readme/pictures.mjs writes ${name}`)
    const bytes = statSync(join(root, PICTURES, name)).size
    assert.ok(bytes < 400_000, `${PICTURES}/${name} is ${bytes} bytes: make the pictures again at a smaller scale (SCALE in scripts/readme/pictures.mjs)`)
  }
  // The script names its bird, and the README and the page of credits name the same bird under the pictures.
  const bird = /export const BIRD = '([^']+)'/.exec(script)?.[1]
  assert.ok(bird, 'scripts/readme/pictures.mjs names its bird')
  assert.ok(front.includes(`The ${bird}'s page`), `${FRONT} names the ${bird} under its first picture`)
  assert.ok(read('docs/credits.md').includes(`the page of the ${bird}`), `docs/credits.md names the ${bird} where it says what the pictures show`)
})

test('the script that makes the logo\'s files names a part of the README that is there', () => {
  const named = /\(README\.md, "([^"]+)", has the whole sentence\)/.exec(read('scripts/images/pwa-icons.mjs').replace(/\n\/\/ /g, ' '))?.[1]
  assert.ok(named, 'scripts/images/pwa-icons.mjs says which part of README.md has the sentence about the logo')
  const part = headingsOf(read(FRONT)).find(heading => heading.words === named)
  assert.ok(part, `README.md has no part "${named}", which scripts/images/pwa-icons.mjs names`)
  const front = read(FRONT)
  const from = front.indexOf(`\n## ${named}\n`)
  assert.ok(from >= 0 && /\bthe site's logo\b/.test(front.slice(from, front.indexOf('\n## ', from + 1))), `the part "${named}" of README.md speaks of the site's logo`)
})

// The front README once said "10 more plates stood in a painted scene" while the pack had twelve: no test held
// the number. The page of the plates has the sentence now, and its two numbers are counted here from the credits
// the site serves: a credit says `scene` where the cut left a painted scene out, and `edited` where the plate
// was edited after the cut.
test('the page of the plates counts the plates whose painted scene was left out, and those edited after that cut, as the credits do', () => {
  const credits = Object.values(JSON.parse(read('src/assets/data/plates.json')).plates)
  const scene = credits.filter(credit => credit.scene)
  const both = scene.filter(credit => credit.edited)
  assert.ok(scene.length > 0, 'the pack has plates whose painted scene was left out: read this test again if it has none')
  const page = read('docs/plates.md')
  const said = /^(\d+) plates stood in a painted scene of sky, water or land, and the scene around the bird was left out as the plate was cut; [^\n]*$/m.exec(page)
  assert.ok(said, 'docs/plates.md says how many plates stood in a painted scene that the cut left out, in a line that begins with the number')
  assert.equal(Number(said[1]), scene.length, `docs/plates.md: ${scene.length} credits of src/assets/data/plates.json say that a painted scene was removed`)
  const WORDS = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve']
  const after = /\."? (\w+) of the (\d+) (?:was|were) edited after that cut as well, and (?:its credit says|their credits say) both\.$/.exec(said[0])
  if (both.length === 0) return assert.equal(after, null, 'docs/plates.md: no plate whose painted scene was left out was edited after that cut')
  assert.ok(after, `docs/plates.md says, in the same line, how many of the ${scene.length} were edited after that cut as well`)
  assert.equal(Number(after[2]), scene.length, 'docs/plates.md: the second sentence names the same number of plates')
  assert.equal(WORDS.includes(after[1]) ? WORDS.indexOf(after[1]) : Number(after[1]), both.length,
    `docs/plates.md: ${both.length} of the credits that say a painted scene was removed also say what an edit did`)
})

// The page of credits says how many cards have a map of recorded sightings and how many have none. The
// first number is the list the site serves, a bird a line; the cards are the birds and the hummingbirds.
test('the page of credits counts the maps of recorded sightings as the list the site serves does', () => {
  const maps = Object.keys(JSON.parse(read('src/assets/data/bird-sightings/index.json')).birds).length
  const cards = JSON.parse(read('src/assets/data/master.json')).length + JSON.parse(read('src/assets/data/hummingbirds.json')).length
  const page = read('docs/credits.md')
  const said = /^(\d+) of the (\d+) bird and hummingbird cards have such a map\b/m.exec(page)
  assert.ok(said, 'docs/credits.md says how many of the bird and hummingbird cards have a map of recorded sightings, in a line that begins with the number')
  assert.deepEqual(said.slice(1).map(Number), [maps, cards],
    `docs/credits.md: src/assets/data/bird-sightings/index.json names ${maps} birds, and the site has ${cards} bird and hummingbird cards`)
  // Where the page goes on to say how many have none, that is the rest.
  for (const [, others] of page.matchAll(/^The other (\d+) have none\b/gm))
    assert.equal(Number(others), cards - maps, `docs/credits.md: ${cards - maps} cards have no map of recorded sightings`)
})

// The reasons the page of the plates gives for the plates that are held back. A plate's line under `held` in
// scripts/plates/decisions.json begins with its reason; the page has a clause for each reason that holds a plate back
// today, in this order, and none for a reason that holds none. The page lacked the clause of a plate that is held
// back to be looked at again on the day the first such plate came, and no test said so.
// A row is how a line of that reason begins, the page's clause for it, and a line of that reason made up for this test.
const HELD_FOR = [
  [/^The file is not the scan as it was made\./, 'because the file was changed after the scan was made',
    'The file is not the scan as it was made. For this test.'],
  [/^The file's embedded data names .* copyright/, 'because it carries a copyright notice',
    'The file\'s embedded data names a library as the holder of a copyright. For this test.'],
  [/^The page states a licence without saying clearly whom it asks to be named\./, 'because its page states a licence without saying clearly whom to credit',
    'The page states a licence without saying clearly whom it asks to be named. For this test.'],
  [/^The page states a licence that asks for credit, and the record does not hold the credit yet:/, 'because its page states a licence that its record does not credit yet',
    'The page states a licence that asks for credit, and the record does not hold the credit yet: for this test.'],
  [/^The plate shows another bird than the card's\./, 'because its page says that the plate shows another bird',
    'The plate shows another bird than the card\'s. For this test.'],
  [/^The cut loses the bird\./, 'because cutting the plate to the card loses a pale bird with the paper',
    'The cut loses the bird. For this test.'],
  [/^The plate is a painted scene, and its bird cannot be taken out of it whole\./, 'because the bird cannot be taken out of its painted scene whole',
    'The plate is a painted scene, and its bird cannot be taken out of it whole. For this test.'],
  [/^The plate is a painted scene, and the cut that leaves its scene out is not in the pack yet/, 'because the cut that leaves its painted scene out is not in the pack yet',
    'The plate is a painted scene, and the cut that leaves its scene out is not in the pack yet. For this test.'],
  [/^The plate is to be looked at again\./, 'because the plate is to be looked at again',
    'The plate is to be looked at again. For this test.'],
]
/** The clauses the page has to give for these held plates: "because …, because …, or because …". */
const heldFor = held => {
  const clauses = HELD_FOR.filter(([why]) => held.some(entry => why.test(entry.why))).map(([, words]) => words)
  return clauses.length < 2 ? clauses.join('') : `${clauses.slice(0, -1).join(', ')}, or ${clauses.at(-1)}`
}

test('the page of the plates gives a reason for each plate that is held back today, and no reason that holds no plate', () => {
  const held = Object.entries(JSON.parse(read('scripts/plates/decisions.json')).held).filter(([id]) => /^\d+$/.test(id)).map(([id, entry]) => ({ id, ...entry }))
  assert.ok(held.length > 0, 'plates are held back: read this test again on the day none is')
  const without = held.filter(entry => !HELD_FOR.some(([why]) => why.test(entry.why)))
  assert.deepEqual(without.map(entry => `${entry.id} ${entry.bird}: ${entry.why.slice(0, 60)}`), [],
    'a plate is held back for a reason this test has no clause for: give the reason its words in HELD_FOR and on docs/plates.md')
  const said = /A further \d+ plates? (?:has|have) a record and (?:is|are) held back, ([^\n]*)\.$/m.exec(read('docs/plates.md'))
  assert.ok(said, 'docs/plates.md says why plates are held back, in the sentence that counts them, which ends its line')
  assert.equal(said[1], heldFor(held), 'docs/plates.md, why plates are held back: a clause for each reason that holds a plate back today (scripts/plates/decisions.json, "held"), in this order, and for no other')
  // And it can fail, both ways: a reason that lost its last plate keeps no clause, and a plate brings its clause.
  for (const [why, words, line] of HELD_FOR) {
    assert.deepEqual(HELD_FOR.filter(([other]) => other.test(line)).map(([, clause]) => clause), [words], 'a made-up line is of its own reason and of no other')
    const rest = held.filter(entry => !why.test(entry.why))
    assert.ok(!heldFor(rest).includes(words), `without its plates the reason has no clause: ${words}`)
    assert.ok(heldFor([...rest, { why: line }]).includes(words), `one plate brings the clause: ${words}`)
    const other = rest.length < held.length ? rest : [...held, { why: line }]
    assert.notEqual(heldFor(other), said[1], `the page's sentence is not the sentence of a list that is held back for another set of reasons (${words})`)
  }
  assert.equal(heldFor([]), '')
  assert.equal(heldFor([{ why: HELD_FOR[5][2] }]), 'because cutting the plate to the card loses a pale bird with the paper')
  assert.equal(heldFor([{ why: HELD_FOR[8][2] }, { why: HELD_FOR[0][2] }]), 'because the file was changed after the scan was made, or because the plate is to be looked at again')
})
