// The site does not use Google Analytics, and asks no question about cookies (asked on 12 Dec
// 2026). Until then it loaded Google's tag for a visitor who had said yes to a cookie question.
//
// This reads what the site is built from, the repository's tools, its tests and its documents,
// for the day a line brings the tag back that no browser test's walk reaches: no host of Google,
// no tag, no data layer and no id of a property, and no part of the app that served them (the
// service, the loader, the directive that told an event, the question, the wait for an answer).
// A build is read for the same by tools/card-pages/no-analytics.test.mjs, and what a page asks
// for in a browser is held by the guard of e2e/fixtures.ts, which fails a test on a request to a
// host of Google Analytics.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GOOGLE_HOST, NO_TEXT, TAG, TAG_ID, found } from './no-analytics.words.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')

/** Every text file under a folder of the repository. */
function filesUnder(folder) {
  const files = []
  const walk = dir => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = `${dir}/${entry.name}`
      if (entry.isDirectory()) walk(file)
      else if (!NO_TEXT.test(entry.name)) files.push(file)
    }
  }
  walk(folder)
  return files.sort()
}

/** What the repository holds beside its lock file, its build and what it installs: the folders, and the files at its top. */
const FOLDERS = ['src', 'tools', 'scripts', 'e2e', 'test', 'i18n', '.github']
const AT_THE_TOP = fs.readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isFile() && !NO_TEXT.test(entry.name) && entry.name !== 'package-lock.json')
  .map(entry => entry.name).sort()
const FILES = [...FOLDERS.flatMap(filesUnder), ...AT_THE_TOP]

// The files that name one of them on purpose, each with what it names and why.
// (test/fonts.test.mjs, which holds the stylesheets to loading nothing from Google's two font hosts, writes those hosts as a
// pattern with a choice in it, which this reading does not take for a host.)
const NAMES_IT = {
  'test/no-analytics.test.mjs': ['a host of Google', 'the tag', 'this test: the examples its reading is held to (an id is put together there, never written)'],
  'e2e/fixtures.ts': ['a host of Google', 'the guard of the browser tests, which fails a test on a request to a host of Google Analytics'],
  'e2e/asks-nothing.spec.ts': ['the tag', 'the browser test that no page has the tag\'s two names on its window'],
  'test/fan-art-section.test.mjs': ['the tag', 'a pattern of what the "Fan art" part must not hold'],
  'test/bird-page-forms.test.mjs': ['the tag', 'a pattern of what the two places of a bird\'s page must not hold'],
}

test('the reading finds a host of Google, the tag and an id as each is written, and takes no other name for one', () => {
  const id = ['G', 'AB12CD34EF'].join('-')
  const says = text => found(text).map(line => line.split(': ')[0])
  for (const host of ['https://www.googletagmanager.com/gtag/js?id=x', 'www.google-analytics.com', 'region1.analytics.google.com',
    'stats.g.doubleclick.net', 'https://fonts.googleapis.com/css2', 'fonts.gstatic.com', 'google-analytics\\.com|googletagmanager\\.com'])
    assert.ok(says(host).includes('a host of Google'), host)
  for (const none of ['https://github.com/googlefonts/opensans', 'https://github.com/google/fonts/tree/main/apache/yellowtail',
    'Copyright Google LLC', 'handleDoubleclick', 'These four used to be loaded from Google Fonts.'])
    assert.deepEqual(found(none), [], none)
  assert.deepEqual(says('window.dataLayer = window.dataLayer || []; function gtag() { dataLayer.push(arguments) }'), ['the tag', 'the tag'])
  for (const none of ['a tagged template', 'the data layer', 'gtags']) assert.deepEqual(found(none), [], none)
  assert.deepEqual(says(`gtag('config', '${id}')`), ['the tag', 'an id'])
  assert.deepEqual(says(['UA', '12345678', '1'].join('-')), ['an id'])
  for (const none of ['G-1', 'UTF-8', 'CC-BY-SA-4.0', 'ISO-8859-1']) assert.deepEqual(found(none), [], none)
  // The patterns are used again and again: each finds the same in the same text.
  for (const pattern of [GOOGLE_HOST, TAG, TAG_ID]) assert.ok(pattern.global, 'a pattern that finds every place')
})

test('nothing the site is built from, and no tool, test or document of the repository, names a host of Google, the tag, its data layer or an id of a property', () => {
  assert.ok(FILES.length > 3000 && FILES.includes('src/index.html') && FILES.includes('CLAUDE.md') && FILES.includes('angular.json'),
    `${FILES.length} files were read`)
  const named = {}
  for (const file of FILES) {
    const kinds = [...new Set(found(read(file)).map(line => line.split(': ')[0]))]
    if (kinds.length) named[file] = kinds
  }
  const allowed = Object.fromEntries(Object.entries(NAMES_IT).map(([file, names]) => [file, names.slice(0, -1)]))
  for (const [file, kinds] of Object.entries(named))
    assert.deepEqual(kinds.filter(kind => !(allowed[file] ?? []).includes(kind)), [],
      `${file} names ${kinds.join(' and ')}: the site does not use Google Analytics. Found: ${found(read(file)).slice(0, 4).join('; ')}`)
  // And the list above is what is so: a file that no longer names what it is allowed to is taken out of it.
  for (const [file, kinds] of Object.entries(allowed))
    assert.deepEqual(kinds.filter(kind => !(named[file] ?? []).includes(kind)), [], `${file} is listed as naming what it does not name`)
  // Under e2e/ and test/ a host of Google is named by the guard and by the tests that hold files to naming none.
  assert.deepEqual(Object.keys(named).filter(file => /^(e2e|test)\//.test(file) && named[file].includes('a host of Google')).sort(),
    ['e2e/fixtures.ts', 'test/no-analytics.test.mjs'])
})

// What served the tag in the app: the service and its loader, the directive a template told an
// event with and its three companions, the question, and the wait of a preference for an answer.
test('the app has no part that served Google Analytics or the cookie question: no service, no loader, no directive of events, no question and no wait for an answer', () => {
  const app = filesUnder('src').filter(file => /\.(ts|html|scss|json)$/.test(file) && !file.startsWith('src/assets/'))
  assert.ok(app.length > 300, `${app.length} files of the app were read`)
  // A spec may name what must not be there, where it holds the page to having none: `querySelector('app-consent')`, `'hasConsent' in cookies`.
  const SPEC_HOLDS = /expect\([^\n]*\)[^\n]*\.(toBeNull|toBe\(false\)|toEqual\(\[\]\)|toHaveSize\(0\))|\.not\./
  const parts = /\bappAnalyticsEvent\b|\beventCategory\b|\beventLabel\b|\beventValue\b|\bAnalyticsService\b|\bAnalyticsEventDirective\b|\bGTAG_LOADER\b|\bsendEvent\b|\bga-disable\b|\bpage_location\b|\bpage_referrer\b|\bhasConsent\b|\bignoreConsent\b|\bConsentComponent\b|\bapp-consent\b|\bdisplayConsent\b|\bwith-question\b/
  for (const sample of ['<a appAnalyticsEvent="Ruling source">', 'private analytics = inject(AnalyticsService)', 'if (!this.hasConsent()) return',
    '<app-consent></app-consent>', 'class="with-question"'])
    assert.match(sample, parts)
  const has = []
  for (const file of app)
    read(file).split('\n').forEach((line, at) => {
      if (parts.test(line) && !(file.endsWith('.spec.ts') && SPEC_HOLDS.test(line))) has.push(`${file}:${at + 1}  ${line.trim().slice(0, 120)}`)
    })
  assert.deepEqual(has, [], 'lines of the app that name a part of Google Analytics or of the cookie question')
  for (const gone of ['src/app/analytics.service.ts', 'src/app/analytics-event.directive.ts', 'src/app/consent', 'e2e/analytics-stand-in.ts',
    'e2e/analytics-controls.spec.ts', 'e2e/consent-one-line.spec.ts', 'e2e/question-leaves.spec.ts'])
    assert.ok(!fs.existsSync(path.join(root, gone)), `${gone} is back`)
  // The page the app is loaded with names no script, stylesheet or picture of another host, and has no inline script.
  const page = read('src/index.html').replace(/<!--[\s\S]*?-->/g, '')
  assert.deepEqual(page.match(/<script\b[^>]*>/g) ?? [], [], 'src/index.html has a script of its own')
  assert.deepEqual([...page.matchAll(/<(?:link|img|iframe)\b[^>]*\b(?:href|src)="(https?:)?\/\/[^"]*"[^>]*>/g)]
    .map(([tag]) => tag).filter(tag => !/rel="canonical"/.test(tag)), [], 'src/index.html asks another host for a file')
})

// A preference is kept from the moment it is set: nothing in the service that writes a cookie
// looks for an answer first, and nothing but the cleanup at the app's start names the old answer.
test('a preference waits for nothing: the cookie service looks for no answer, and only what removes the old answer names its cookie', () => {
  const service = read('src/app/cookies.service.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  assert.doesNotMatch(service, /consent|granted|denied|answered/i, 'the cookie service knows of an answer')
  const names = filesUnder('src/app').filter(file => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .filter(file => /['"`]consent['"`]/.test(read(file)))
  assert.deepEqual(names, ['src/app/left-behind.ts'], 'files of the app that name the cookie of the old answer')
  // The cleanup stores nothing: every cookie it writes has run out, and it touches no storage.
  const cleanup = read('src/app/left-behind.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const writes = [...cleanup.matchAll(/\.setCookie\(([^)]*)\)/g)].map(([, handed]) => handed)
  assert.ok(writes.length >= 2, 'the cleanup removes the answer and Google\'s cookies')
  for (const handed of writes) assert.match(handed, /^[A-Za-z]+, '', -1, /, `the cleanup writes a cookie that has not run out: setCookie(${handed})`)
  assert.doesNotMatch(cleanup, /localStorage|sessionStorage|indexedDB|caches\b/, 'the cleanup touches a store')
})

// The browser tests' runner loads every spec file before it starts one test, so one file that
// imports a file the repository does not have keeps every browser test from running. A spec that
// came from another branch did: it imported the tag's stand-in, which is gone with the tag.
// tsc is not run over e2e by the workflow, so this is where such an import is named first.
test('every file a browser test imports is a file of the repository, the tag\'s stand-in among none of them', () => {
  /**
   * The files `file` imports by a path of its own (`./x`, `../x`) that are not there, as written.
   * An import of the file itself begins a line; one that is indented is text of a script a test writes, and is not read.
   */
  const IMPORTS = /^(?:import\s+(?:[\w\s{},*$]+?\s+from\s+)?|export\s+(?:\*(?:\s+as\s+\w+)?|\{[\w\s,$]*\})\s*from\s+)['"](\.{1,2}\/[^'"]+)['"]/gm
  const missing = (file, text) => [...text.matchAll(IMPORTS)]
    .map(([, named]) => named)
    .filter(named => {
      const at = path.join(root, path.dirname(file), named)
      return !['', '.ts', '.mjs', '.js', '.json', '/index.ts'].some(end => fs.existsSync(at + end) && fs.statSync(at + end).isFile())
    })
  // The reading, on the line that did it and on lines that name files that are there.
  assert.deepEqual(missing('e2e/a.spec.ts', 'import { events, leave as leaveAnalytics, visitor } from \'./analytics-stand-in\''), ['./analytics-stand-in'])
  assert.deepEqual(missing('e2e/a.spec.ts', 'import {\n  one,\n  two,\n} from \'../src/app/no-such-file\'\nimport \'./no-such-file.mjs\''), ['../src/app/no-such-file', './no-such-file.mjs'])
  assert.deepEqual(missing('e2e/a.spec.ts', 'export { one } from \'./no-such-file\'\nexport * from \'./no-other-file\''), ['./no-such-file', './no-other-file'])
  assert.deepEqual(missing('e2e/a.spec.ts', 'const script = `\n  import { run } from \'./scripts/no-such-tool.mjs\'\n`'), [])
  assert.deepEqual(missing('e2e/a.spec.ts', 'export async function walk(page) {\n  await page.goto(\'./?find=cowbird\')\n}'), [])
  assert.deepEqual(missing('e2e/a.spec.ts', 'import { test } from \'./fixtures\'\nimport { RULES_PAGE } from \'../src/app/store/rules-page\'\nimport { expect } from \'@playwright/test\''), [])
  const files = filesUnder('e2e').filter(file => /\.(ts|mjs)$/.test(file))
  assert.ok(files.length > 100, `${files.length} files of the browser tests were read`)
  const gone = files.flatMap(file => missing(file, read(file)).map(named => `${file} imports ${named}`))
  assert.deepEqual(gone, [], 'imports of the browser tests that name no file of the repository')
})
