// The rules question page (/rulings) is behind one flag, `RULES_PAGE` in
// src/app/store/rules-page.ts. The Karma spec src/app/rules-page.spec.ts holds what the app does with
// the flag off and with it on, tools/card-pages/rules-page.test.mjs what the page tool writes, and
// the browser tests what a build shows. This holds what they cannot see, because it is about the
// files:
//
// - The flag is one line, and it is no setting. The file that holds it reads nothing (no address,
//   no cookie, no stored value), and the only thing that can make the app answer differently from
//   the line is `tryRulesPage`, which nothing but a spec calls. So nothing a visitor does can
//   bring the page back, and one line can.
// - The line stands once. The page tool and the browser tests read it from that file, and no other
//   file sets the flag.
// - Every door of the page asks the flag: the link above the list, whose component is also what
//   opens the page, what the app takes for the page's address, the route, and the page tool.
// - What the flag hides is still there for the day it is set: the page's code, the route's name,
//   the link's words as rows of every language file, and the word a view of the page is counted
//   under.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
/** Every file under a folder of the repository, as paths from its root. */
const filesUnder = folder => fs.readdirSync(path.join(root, folder), { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => path.relative(root, path.join(entry.parentPath, entry.name)))
/** TypeScript or JavaScript without its comments. The files read here have no `//` or `/*` inside a string. */
const code = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '')
/** A template without its comments. */
const markup = text => text.replace(/<!--[\s\S]*?-->/g, '')
/**
 * The addresses a manifest names (`start_url`, `scope`, a shortcut's `url`, ...) that are the rules
 * question page's, read from the folder the manifest is served in. A shortcut to another page is none.
 */
const leadsToThePage = manifest => {
  const found = []
  const walk = (value, key) => {
    if (typeof value === 'string') {
      if (!/^(start_url|scope|id|url|action)$/.test(key)) return
      const { pathname } = new URL(value, 'https://navarog.github.io/wingsearch/')
      if (/^\/wingsearch\/rulings(\.html)?\/?$/.test(pathname)) found.push(`${key}: ${value}`)
    } else if (value && typeof value === 'object')
      for (const [name, inner] of Object.entries(value)) walk(inner, Array.isArray(value) ? key : name)
  }
  walk(manifest, '')
  return found
}

const FLAG_FILE = 'src/app/store/rules-page.ts'
const SHELL = 'src/app/app.component.html'
const LINK = 'src/app/ruling-finder/ruling-finder-link.component.html'
const TOOL = 'tools/card-pages/card-pages.mjs'
const flag = code(read(FLAG_FILE))

test('the flag is one line that says true or false', () => {
  const lines = flag.split('\n').filter(line => /\bRULES_PAGE(\s*:\s*\w+)?\s*=[^=>]/.test(line))

  assert.equal(lines.length, 1, `one line sets the flag, found ${lines.length}: ${lines.join(' | ')}`)
  assert.match(lines[0], /^export const RULES_PAGE: boolean = (true|false)$/,
    'the flag is a plain `true` or `false`, so that the page tool, the browser tests and a reader can take it from the line')
})

test('the file that holds the flag reads nothing, so the flag is not a setting', () => {
  assert.doesNotMatch(flag, /\b(import|require)\b/, 'the file imports something: it could read a setting through it')
  for (const word of ['location', 'document', 'window', 'globalThis', 'navigator', 'history', 'cookie', 'localStorage', 'sessionStorage',
    'indexedDB', 'URL', 'URLSearchParams', 'process', 'environment', 'fetch'])
    assert.doesNotMatch(flag, new RegExp(`\\b${word}\\b`), `the file names \`${word}\`: the flag must not depend on anything a visitor can set`)

  // What the app is answered is the flag, until `tryRulesPage` says otherwise, and nothing else writes it.
  assert.match(flag, /^let shown = RULES_PAGE$/m, 'the answer starts as the flag')
  assert.match(flag, /^export const rulesPage = \(\): boolean => shown$/m, 'the app is answered what `shown` holds')
  const written = [...flag.matchAll(/\bshown\s*=[^=>]/g)]
  assert.equal(written.length, 2, `\`shown\` is written where it is made and in \`tryRulesPage\`, found ${written.length} places`)
  assert.match(flag, /export const tryRulesPage = \(on: boolean = RULES_PAGE\): void => \{\s*shown = on\s*\}/,
    '`tryRulesPage` is the one thing that changes the answer, and without an argument it puts the flag back')
})

test('nothing but a spec can try the page the other way', () => {
  const callers = ['src', 'e2e', 'tools', 'scripts'].flatMap(filesUnder)
    .filter(file => /\.(ts|js|mjs|cjs|html)$/.test(file) && file !== FLAG_FILE)
    .filter(file => /\btryRulesPage\b/.test(read(file)))
  const notSpecs = callers.filter(file => !/^src\/.*\.spec\.ts$/.test(file))

  assert.ok(callers.length >= 5, `the specs of the page try it both ways, found only ${callers.join(', ')}`)
  assert.deepEqual(notSpecs, [], 'only Karma specs may call `tryRulesPage`: they are not part of the site a visitor loads')
})

test('the line stands once: the page tool and the browser tests read it, and nothing else sets the flag', () => {
  // A second line that says true or false, in anything that is built, run at build time or run as a
  // browser test. (The tests of the page tool hand its reader lines of their own; they set nothing.)
  const sets = /\bRULES_PAGE\b(\s*:\s*boolean)?\s*=\s*(true|false)\b/
  const others = ['src', 'e2e', 'tools', 'scripts'].flatMap(filesUnder)
    .filter(file => /\.(ts|js|mjs|cjs|json|html)$/.test(file) && file !== FLAG_FILE && !/\.(spec\.ts|test\.mjs)$/.test(file))
    .filter(file => sets.test(read(file)))
  assert.deepEqual(others, [], 'a second file sets the flag: the two could say different things')
  assert.deepEqual(filesUnder('e2e').filter(file => sets.test(read(file))), [], 'a browser test has a line of its own for the flag')

  // The page tool reads the line of the app's file when the site is built, and stops where it cannot.
  const tool = code(read(TOOL))
  assert.match(tool, /export const RULES_PAGE_SOURCE = 'src\/app\/store\/rules-page\.ts'/)
  assert.match(tool, /\/\^export const RULES_PAGE: boolean = \(true\|false\)\$\/m/, 'the tool no longer reads the flag\'s line as it is written')
  assert.match(tool, /export function generate\(outDir, rulesPage = readRulesPage\(\)\)/,
    'the tool no longer asks the flag\'s line when it is told nothing')

  // A browser test takes the constant from the app's file.
  const readers = filesUnder('e2e').filter(file => /\.(ts|js|mjs)$/.test(file) && /\bRULES_PAGE\b/.test(read(file)))
  assert.ok(readers.length >= 1, 'no browser test reads the flag')
  for (const file of readers)
    assert.match(read(file), /import \{[^}]*\bRULES_PAGE\b[^}]*\} from '(\.\.\/)+src\/app\/store\/rules-page'/,
      `${file} names the flag and does not import it from the app's file`)
})

test('every door of the page asks the flag', () => {
  // The shell: the link above the list, whose component is also the one thing that opens the page.
  const shell = code(read('src/app/app.component.ts'))
  assert.match(shell, /import \{ rulesPage \} from '\.\/store\/rules-page'/)
  assert.match(shell, /get hasRulesPage\(\): boolean \{\s*return rulesPage\(\)\s*\}/, 'the shell no longer asks the flag for its link')

  // The address: one function says whether an address is the page's, and it asks the flag first. The
  // dialog, the question kept in the address, the count and the scroll position each go by its answer.
  const router = code(read('src/app/store/router.ts'))
  assert.match(router, /import \{ rulesPage \} from '\.\/rules-page'/)
  assert.match(router, /export const isRulingsUrl = \(url: string\): boolean => rulesPage\(\) && /,
    '`isRulingsUrl` no longer asks the flag before it looks at the address')
  for (const [file, asks] of Object.entries({
    'src/app/ruling-finder/ruling-finder-link.component.ts': /if \(!isRulingsUrl\(url\)\) return this\.show\(null\)/,
    'src/app/view-address.service.ts': /return isRulingsUrl\(this\.routerUrl\)/,
    'src/app/count.service.ts': /isRulingsUrl\(url\) \? 'rulings'/,
  }))
    assert.match(code(read(file)), asks, `${file} no longer goes by \`isRulingsUrl\` where it did`)

  // The route: the page's while the site has the page, and the list's address otherwise.
  const routes = code(read('src/app/app-routing.module.ts'))
  assert.match(routes, /import \{ rulesPage \} from '\.\/store\/rules-page'/)
  assert.match(routes,
    /\{path: RULINGS_PATH, component: AppComponent, canMatch: \[rulesPage\]\},\s*\{path: RULINGS_PATH, pathMatch: 'full', redirectTo: ''\},/,
    'the page\'s route no longer asks the flag, or the route after it no longer turns the address to the list')
  assert.equal(routes.split('RULINGS_PATH').length - 1, 3, 'the routes name the page\'s address in the import and in those two routes')

  // Nothing in the app reads the constant past the answer the specs can change, and nothing names
  // the page's address but the function above, the routes and the link itself.
  const app = filesUnder('src/app').filter(file => file.endsWith('.ts') && !file.endsWith('.spec.ts') && file !== FLAG_FILE)
  assert.deepEqual(app.filter(file => /\bRULES_PAGE\b/.test(code(read(file)))), [],
    'the app asks `rulesPage()`, never the constant: a spec that tries the page the other way would not reach such a place')
  assert.deepEqual(app.filter(file => /\bRULINGS_PATH\b/.test(code(read(file)))).sort(), [
    'src/app/app-routing.module.ts', 'src/app/ruling-finder/ruling-finder-link.component.ts', 'src/app/store/router.ts',
  ], 'a file names the page\'s address that is not one of its doors: it has to ask the flag, and be named here')
  // The page's dialog is opened in one place, the link's component.
  assert.deepEqual(app.filter(file => /\bRulingFinderComponent\b/.test(code(read(file)))).sort(), [
    'src/app/app.module.ts', 'src/app/ruling-finder/ruling-finder-link.component.ts', 'src/app/ruling-finder/ruling-finder.component.ts',
  ], 'a second place names the page\'s component: it could open the page past the flag')
})

test('the link is in the shell\'s template only where the flag says so, and in no other template', () => {
  const template = read(SHELL)
  const start = template.indexOf('@if (hasRulesPage) {')
  assert.ok(start >= 0, 'the shell no longer draws the link under `@if (hasRulesPage)`')
  const end = template.indexOf('}', start)
  const block = template.slice(start, end + 1)
  const rest = markup(template.slice(0, start) + template.slice(end + 1))

  assert.match(block, /^@if \(hasRulesPage\) \{\s*<app-ruling-finder-link><\/app-ruling-finder-link>\s*\}$/,
    'under the flag is the link and nothing else: the puzzle\'s link is drawn either way')
  // Outside the `@if` the shell draws nothing of the page: none of its two components, and no link
  // to its address. (The word "rulings" alone is none of these: the list has rulings of its own.)
  assert.doesNotMatch(rest, /<app-ruling-finder/, 'the link or the page itself is drawn outside the flag\'s `@if`')
  assert.doesNotMatch(rest, /(routerLink|href|applink)\]?="[^"]*\brulings\b/,
    'the shell writes a link to the page\'s address outside the flag\'s `@if`')
  // The band is drawn once, above the list and above the puzzle alike, and is told which of the two the page is.
  assert.match(rest, /<app-site-band \[puzzle\]="onDaily\(\)">\s*<app-daily-link \[current\]="onDaily\(\)"><\/app-daily-link>\s*<\/app-site-band>/,
    'the puzzle\'s link is the one door the shell hands the band without the flag')
  assert.equal(rest.split('<app-site-band').length - 1, 1, 'the shell draws the band once')

  // No other template draws the link or writes a link to the page's address.
  const templates = filesUnder('src/app').filter(file => file.endsWith('.html') && file !== SHELL)
  assert.deepEqual(templates.filter(file => /app-ruling-finder-link/.test(markup(read(file)))), [])
  assert.deepEqual(templates.filter(file => /(routerLink|href|applink)\]?="[^"]*\brulings\b/.test(markup(read(file)))), [],
    'a template writes a link to the page\'s address: it leads there whatever the flag says')
  assert.match(read(LINK), /\[routerLink\]="path"/, 'the link takes its address from its component, which is drawn under the flag')
  // Nor does the page that every page of the site is a copy of name the address (its description
  // has the word "rulings" in a sentence, which is no address), or the installed app's manifest.
  assert.doesNotMatch(markup(read('src/index.html')), /(href|content|src)="[^"\s]*\brulings\b/)
  assert.deepEqual(leadsToThePage(JSON.parse(read('src/manifest.webmanifest'))), [],
    'the installed app\'s manifest names the page\'s address: a shortcut or a start address would open it whatever the flag says')
})

test('what the flag hides is kept for the day it is set', () => {
  // The page's code and the search behind it, and the module that declares both components.
  for (const file of ['ruling-finder/ruling-finder.component.ts', 'ruling-finder/ruling-finder.component.html',
    'ruling-finder/ruling-finder.component.scss', 'ruling-finder/ruling-finder-link.component.ts',
    'ruling-finder/ruling-finder-link.component.html', 'ruling-finder/ruling-finder-link.component.scss',
    'store/ruling-finder.ts', 'store/ruling-finder.fixture.json'])
    assert.ok(fs.existsSync(path.join(root, 'src/app', file)), `src/app/${file} is gone`)
  const module = code(read('src/app/app.module.ts'))
  for (const component of ['RulingFinderComponent', 'RulingFinderLinkComponent'])
    assert.equal(module.split(component).length - 1, 2, `the app's module imports and declares ${component}`)

  // The route's name, which the page's file is named after.
  assert.match(code(read('src/app/store/router.ts')), /^export const RULINGS_PATH = 'rulings'$/m)

  // The link's words and the page's, as rows of every language file. The link's are read from its
  // template, so that a rewording of the link is no change here.
  const link = read(LINK)
  const sentence = (link.match(/appSentence="([^"]*)"/) || [])[1]
  assert.ok(sentence, 'the link\'s template no longer says its words with `appSentence`')
  assert.match(link, /appCount="rules-link"/, 'the link\'s name for the count')
  const languages = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(file => file.endsWith('.json'))
  assert.ok(languages.length > 0, 'no language file was found')
  for (const language of languages) {
    const { other } = JSON.parse(read(`src/assets/data/i18n/${language}`))
    for (const row of [sentence, 'Rules questions', 'The {count} closest rulings, best match first.'])
      assert.ok(row in other, `${language} has lost the row "${row}"`)
  }

  // The word a view of the page is counted under, and the link's icon in the icon font.
  assert.match(code(read('src/app/count.service.ts')), /export type PageKind = [^\n]*'rulings'/, 'the count\'s word for the page')
  assert.ok(read('src/assets/fonts/material-icons.list').split('\n').includes('gavel'), 'the link\'s icon in the icon font\'s list')
})
