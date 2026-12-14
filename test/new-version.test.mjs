// How a new version of the site reaches a visitor, as far as files show it (src/app/new-version):
// the page asks the service worker for a new version and takes it by one load of its own, and the
// page's foot says which version the page is.
//
//   - the stamp: the build's commands hand every production build its stamp, which
//     tools/site-stamp.mjs makes, the development server gets none, the source holds none, and
//     nothing under .github/ makes one;
//   - the tool: the stamp's form, and that it is made when the tool is started by a path that has
//     a link in it, where it once printed nothing;
//   - the one text of the foot's line: a row of every workbook and a key of every language file,
//     as scripts/new-version/strings.json lists it;
//   - no sign: the page shows nothing and asks nothing when a new version is ready, so no file of
//     the app, of the tests or of the translators has the sign's words or its button's name for the
//     count;
//   - what the part keeps: one key of the tab's own storage, which the list of what the site keeps
//     on a device names, and nothing in a cookie or in the browser's storage for the site; the one
//     place of the app that loads the page anew; and that the worker's update is never taken
//     without a load.
//
// What the page does is held by src/app/new-version/new-version.service.spec.ts and, with two
// versions of the built site in a browser, by e2e/new-version.spec.ts. The stamp of a build is
// read from the build by tools/card-pages/site-stamp.test.mjs.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readWorkbook, table } from '../scripts/i18n/workbook.mjs'
import { STAMP, short, stamp } from '../tools/site-stamp.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const LIST = 'scripts/new-version/strings.json'
const SCRIPT = 'scripts/new-version/add-strings.py'
const TOOL = 'tools/site-stamp.mjs'
const SERVICE = 'src/app/new-version/new-version.service.ts'
const ME = 'test/new-version.test.mjs'

/** A stamp and nothing else. */
const WHOLE = new RegExp(`^${STAMP.source}$`)

/** A key as the lookup reads it: any kind of space is a space. */
const folded = text => String(text).replace(/[\u00A0\u1680\u180e\u2000-\u200a\u200b\u202f\u205f\u3000]/g, ' ').replace(/\s+/g, ' ').trim()

/** Every file under `dir`, as paths from the repository's root. */
function filesUnder(dir, found = []) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const file = path.posix.join(dir, entry.name)
    if (entry.isDirectory()) filesUnder(file, found)
    else found.push(file)
  }
  return found
}

/** The text files of the app, of its tests and of its tools: what a visitor's page, a test or a translator is made of. */
const TEXTS = /\.(?:ts|html|scss|mjs|js|json|jsonl|py|md|yml|sh|txt|tsv)$/
const SOURCE = [
  ...['src/app', 'e2e', 'test', 'tools', 'scripts/new-version', 'scripts/count', '.github', 'i18n/tm'].flatMap(dir => filesUnder(dir)),
  ...filesUnder('src/assets/data/i18n'),
  'src/index.html', 'src/styles.scss', 'i18n/README.md', 'README.md', 'CLAUDE.md', 'e2e/README.md', 'package.json', 'ngsw-config.json',
].filter(file => TEXTS.test(file) && file !== ME)

test('every production build is handed its stamp by the command that makes it, and the development server none', () => {
  const { scripts } = JSON.parse(read('package.json'))
  const builds = Object.entries(scripts).filter(([, command]) => /\bng build\b/.test(command))
  assert.deepEqual(builds.map(([name]) => name).sort(), ['build', 'build-local', 'build-pages', 'build-preview', 'build:ai-pack'],
    'the commands of package.json that build the site')
  for (const [name, command] of builds) {
    const handed = command.match(/--define "SITE_STAMP='\$\(node tools\/site-stamp\.mjs\)'"/g) || []
    assert.equal(handed.length, 1, `\`npm run ${name}\` hands its build the stamp once, as --define "SITE_STAMP='$(node ${TOOL})'"`)
    assert.equal((command.match(/\bng build\b/g) || []).length, 1, `\`npm run ${name}\` builds once`)
  }
  for (const [name, command] of Object.entries(scripts)) {
    if (/\bng (?:serve|test)\b/.test(command))
      assert.doesNotMatch(command, /SITE_STAMP/, `\`npm run ${name}\` is no build of the site: it says that it is a development build`)
  }
})

test('the source holds no stamp: the page says the one its build was handed, and says so where it was handed none', () => {
  const source = read('src/app/site-stamp.ts')
  assert.match(source, /declare const SITE_STAMP: string \| undefined/, 'the stamp is a name that the build fills in')
  assert.match(source, /export const NO_STAMP = 'dev'/, 'what a build without a stamp says of itself')
  assert.match(source, /export const SITE_BUILD: string = typeof SITE_STAMP === 'string' && SITE_STAMP \? SITE_STAMP : NO_STAMP/)
  // A stamp written into a file would be the same for every build. A comment may show what one looks like.
  const code = file => read(file).split('\n').filter(line => !/^\s*(?:\/\/|\/\*|\*|<!--)/.test(line)).join('\n')
  const written = filesUnder('src/app').filter(file => /\.(?:ts|html)$/.test(file) && !file.endsWith('.spec.ts') && STAMP.test(code(file)))
  assert.deepEqual(written, [], 'files of the app that hold a stamp as text')
  const named = filesUnder('src').filter(file => TEXTS.test(file) && /\bSITE_STAMP\b/.test(read(file)))
  assert.deepEqual(named, ['src/app/site-stamp.ts'], 'the one file of the app that reads the name the build fills in')
  const shell = read('src/app/app.component.html')
  assert.equal((shell.match(/appSentence="Version \{stamp\}" \[fill\]="\{ stamp: stamp \}"/g) || []).length, 1, 'the foot says the stamp in one line, through the lookup')
  assert.match(read('src/app/app.component.ts'), /readonly stamp = SITE_BUILD\b/)
})

test('nothing under .github/ makes a stamp or names the part: the workflow builds with the package\'s own command', () => {
  const named = filesUnder('.github').filter(file => /SITE_STAMP|site-stamp|new-version/.test(read(file)))
  assert.deepEqual(named, [])
  assert.match(read('.github/workflows/ci.yml'), /npm run build-pages/)
})

test('the stamp is the build\'s day and minute in UTC and, where the tool knows it, the commit', () => {
  assert.equal(stamp(new Date('2026-12-13T17:24:59Z'), 'be40cd5'), '2026-12-13 17:24 UTC, be40cd5')
  assert.equal(stamp(new Date('2026-12-13T17:24:00Z'), ''), '2026-12-13 17:24 UTC')
  assert.match(stamp(new Date('2027-01-02T03:04:05+01:00'), 'abcdef0'), WHOLE)
  assert.equal(stamp(new Date('2027-01-02T00:30:00+01:00'), 'abcdef0'), '2027-01-01 23:30 UTC, abcdef0')
  for (const none of ['', 'dev', '2026-12-13 17:24', '2026-12-13 17:24 UTC, ', '2026-12-13 17:24 UTC, BE40CD5', '13.12.2026 17:24 UTC'])
    assert.doesNotMatch(none, WHOLE, `no stamp: "${none}"`)
  // Made now, in this checkout: the minute it is made in, give or take the turn of a minute, and this commit where git knows one.
  const made = stamp()
  assert.match(made, WHOLE)
  const at = Date.parse(made.slice(0, 16).replace(' ', 'T') + ':00Z')
  assert.ok(Math.abs(Date.now() - at) < 2 * 60_000, `the stamp says now: ${made}`)
})

test('the stamp\'s commit is the first seven characters of the commit\'s whole id, and never git\'s own short id', () => {
  // Git makes its short id longer where seven characters name two things of a repository. Asked for
  // that id and held to seven characters, the tool once gave such a build a stamp without a commit.
  assert.equal(short('be40cd59d0123456789abcdef0123456789abcde'), 'be40cd5')
  assert.equal(short('0'.repeat(64)), '0000000', 'an id of the longer kind')
  for (const none of ['', 'be40cd5', 'be40cd59d', 'HEAD', 'BE40CD59D0123456789ABCDEF0123456789ABCDE', 'fatal: not a git repository', 'g'.repeat(40)])
    assert.equal(short(none), '', `no whole id of a commit: "${none}"`)
  assert.match(stamp(new Date('2026-12-13T17:24:00Z'), short('be40cd59d0123456789abcdef0123456789abcde')), WHOLE)
  const tool = read(TOOL)
  assert.match(tool, /execFileSync\('git', \['rev-parse', 'HEAD'\]/, 'the tool asks git for the whole id')
  assert.doesNotMatch(tool, /--short/, 'the tool does not ask git for a short id')
  // In this checkout: the stamp ends with the first seven characters of the commit that is checked out, where git knows one.
  let whole = ''
  try {
    whole = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    // A checkout without git: the stamp is the time alone, which the test of the stamp's form holds.
  }
  if (whole)
    assert.equal(stamp().slice(-7), whole.slice(0, 7))
})

test('the tool prints the stamp when it is started as a command, by a path that has a link in it too', () => {
  const direct = execFileSync(process.execPath, [path.join(root, TOOL)], { encoding: 'utf8' })
  assert.match(direct.replace(/\n$/, ''), WHOLE, 'one line, the stamp')
  // Started by a path that has a link in it, the tool once compared its two paths as they are written, and printed nothing.
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wingsearch-stamp-'))
  try {
    fs.symlinkSync(path.join(root, 'tools'), path.join(folder, 'linked'))
    const linked = execFileSync(process.execPath, [path.join(folder, 'linked', 'site-stamp.mjs')], { encoding: 'utf8' })
    assert.match(linked.replace(/\n$/, ''), WHOLE, 'the stamp, by a path with a link in it')
    assert.equal(linked.slice(17), direct.slice(17), 'the same commit, whichever way the tool was started')
  } finally {
    fs.unlinkSync(path.join(folder, 'linked'))
    fs.rmdirSync(folder)
  }
  // Read as a module it prints nothing: a test that takes its functions gets no line.
  const quiet = execFileSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(path.join(root, TOOL))})`], { encoding: 'utf8' })
  assert.equal(quiet, '')
})

test('the one text of the foot\'s line is listed with a note, and is a row of every workbook and a key of every language file', () => {
  const { about, strings } = JSON.parse(read(LIST))
  assert.ok(about.includes(SCRIPT) && about.includes(ME), `${LIST} names the script that adds its rows and this test`)
  assert.deepEqual(Object.keys(strings), ['Version {stamp}'], 'the strings of the list')
  assert.ok(strings['Version {stamp}'].includes('`{stamp}`') && strings['Version {stamp}'].length > 60, 'the note says what {stamp} is')
  assert.ok(fs.existsSync(path.join(root, SCRIPT)))
  const workbooks = fs.readdirSync(path.join(root, 'i18n')).filter(name => name.endsWith('.xlsx')).sort()
  const languages = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json')).sort()
  assert.ok(workbooks.includes('template.xlsx') && workbooks.length === languages.length + 1, `${workbooks.length} workbooks for ${languages.length} language files`)
  for (const name of workbooks) {
    const rows = table(readWorkbook(fs.readFileSync(path.join(root, 'i18n', name))), 'Other').rows.map(row => folded(row['English name']))
    assert.equal(rows.filter(row => row === 'Version {stamp}').length, 1, `i18n/${name} has the row once; run ${SCRIPT}`)
  }
  for (const language of languages) {
    const { other } = JSON.parse(read(`src/assets/data/i18n/${language}`))
    assert.ok('Version {stamp}' in other, `src/assets/data/i18n/${language} has the key; run ${SCRIPT}`)
    // A translation keeps the place, or the page would say a version without its stamp.
    const translated = other['Version {stamp}']?.Translated
    assert.ok(!translated || translated.includes('{stamp}'), `${language}: a translation of the line keeps {stamp}`)
  }
  assert.match(read('i18n/README.md'), /^\| Version \{stamp\}\| .*`\{stamp\}`/m, 'i18n/README.md tells translators of the row')
})

test('the page shows no sign and has no button for a new version: the words and the names of one are in no file', () => {
  // Written in pieces, so that this file can be searched like the others.
  const GONE = [
    ['new-version', '-sign'].join(''),
    ['new-version', '-refresh'].join(''),
    ['NewVersion', 'SignComponent'].join(''),
    ['A new version', ' is ready'].join(''),
    ['A new version of the site', ' is ready'].join(''),
  ]
  const found = []
  for (const file of SOURCE) {
    const text = read(file)
    for (const word of GONE) {
      if (text.includes(word)) found.push(`${file}: ${word}`)
    }
  }
  assert.deepEqual(found, [], 'files that still have something of the sign')
  assert.deepEqual(fs.readdirSync(path.join(root, 'src/app/new-version')).sort(), ['new-version.service.spec.ts', 'new-version.service.ts'],
    'the part is its service and the service\'s spec')
  for (const name of fs.readdirSync(path.join(root, 'i18n')).filter(name => name.endsWith('.xlsx'))) {
    const rows = table(readWorkbook(fs.readFileSync(path.join(root, 'i18n', name))), 'Other').rows.map(row => folded(row['English name']))
    assert.deepEqual(rows.filter(row => /new version/i.test(row) || row === 'Refresh'), [], `rows of i18n/${name} that were the sign's`)
  }
})

test('the part keeps one key, in the tab\'s own storage, and the list of what the site keeps on a device names it', () => {
  const service = read(SERVICE)
  const key = /export const KEPT_KEY = '([^']+)'/.exec(service)?.[1]
  assert.equal(key, 'wingsearch.new-version')
  assert.equal((service.match(/sessionStorage/g) || []).length, 2, 'the tab\'s storage is read in one place and written in one')
  assert.doesNotMatch(service, /localStorage|document\.cookie|CookiesService|indexedDB/, 'nothing of the part is kept beyond the tab')
  const { kept } = JSON.parse(read('e2e/kept-on-device.json'))
  const mine = kept.filter(entry => entry.kind === 'sessionStorage')
  assert.equal(mine.length, 1, 'e2e/kept-on-device.json has one entry of the tab\'s storage')
  assert.ok(new RegExp(mine[0].fits).test(key) && !new RegExp(mine[0].fits).test(key + '.more'), 'which fits the part\'s key and no other')
  assert.ok(mine[0].readme.includes('`' + key + '`') && read('README.md').includes(mine[0].readme), 'and the README says it in the list\'s words')
  // No other file of the app keeps anything in the tab's storage.
  const others = filesUnder('src/app').filter(file => /\.ts$/.test(file) && !file.endsWith('.spec.ts') && file !== SERVICE && /sessionStorage/.test(read(file)))
  assert.deepEqual(others, [], 'other files of the app that use the tab\'s storage')
})

test('one place of the app loads the page anew, and the worker\'s update is never taken without a load', () => {
  const code = filesUnder('src/app').filter(file => /\.ts$/.test(file) && !file.endsWith('.spec.ts'))
  const reloads = code.filter(file => /location\.reload\(/.test(read(file)))
  assert.deepEqual(reloads, [SERVICE], 'files of the app that load the page anew')
  assert.equal((read(SERVICE).match(/location\.reload\(/g) || []).length, 1, 'in one line, which a spec stands in for')
  // A page whose scripts are of one version and whose worker answers with another asks for files that are gone.
  assert.deepEqual(code.filter(file => /activateUpdate/.test(read(file))), [], 'files of the app that take an update without a load')
  const updates = code.filter(file => /\bSwUpdate\b/.test(read(file)))
  assert.deepEqual(updates, [SERVICE], 'the one file of the app that hears the worker of a new version')
  assert.match(read('src/app/app.component.ts'), /inject\(NewVersion\)\.follow\(\)/, 'the shell starts the part')
})

test('this guide has a part on how a new version reaches a visitor, with the key, the tool and the tests', () => {
  const guide = read('CLAUDE.md')
  assert.match(guide, /^### How a new version reaches a visitor$/m)
  const part = guide.slice(guide.indexOf('### How a new version reaches a visitor'))
  const end = part.indexOf('\n### ', 5)
  const text = end > 0 ? part.slice(0, end) : part
  for (const named of ['`wingsearch.new-version`', TOOL, SERVICE.replace('/new-version.service.ts', ''), 'e2e/new-version.spec.ts', 'e2e/two-versions.ts', SCRIPT])
    assert.ok(text.includes(named), `the part names ${named}`)
  assert.match(read('e2e/README.md'), /new-version\.spec\.ts/, 'e2e/README.md tells of the stories')
})
