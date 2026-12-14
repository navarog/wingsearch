import { readFileSync } from 'node:fs'
import { COUNTS, LINES } from './count-lines'
import { LIVE_ORIGIN } from './count-stand-in'
import { ELSEWHERE, Look, WALKS, walked } from './device-walks'
import { NO_GOOGLE, expect, test } from './fixtures'

// What a visit leaves on a visitor's device, and which hosts it asks: each walk of
// device-walks.ts, made on the build in a browser that holds nothing, is held to the list in
// kept-on-device.json. The list is everything the site keeps: three kinds of cookie, each
// written when the visitor picks something, Birdle's one entry of the browser's storage, the
// site's service worker with its caches, and one entry of the tab's own storage, the note of a
// page that loaded itself anew, for a new version of the site or because its worker could not
// recover (src/app/new-version), which no walk meets and e2e/new-version.spec.ts reads. A change that stores something else, keeps it elsewhere
// or for another time, or asks another host, is red here until the list says so. The README's part
// "Kept on your device" is held to the same list (test/count.test.mjs).
//
// The site asks a visitor nothing and uses no analytics tag, so nothing it keeps waits for an
// answer: a pick is kept from the pick on, and a first visit without a pick leaves no cookie.
//
// Each walk is shown the build under the site's published name, where alone visits are counted,
// with the counter answered by the tests' stand-in (count-stand-in.ts). Nothing leaves the machine.

interface Kept { kind: 'cookie' | 'localStorage' | 'sessionStorage' | 'service worker' | 'cache', fits: string, readme: string | null }
type Listed = Partial<Omit<Look, 'at' | 'hosts'>> & { at: string, hosts: string[] }
const LIST: { kept: Kept[], walks: Record<string, Listed[]> } = JSON.parse(readFileSync('e2e/kept-on-device.json', 'utf8'))

const SITE = 'the site'
const VISITS = 'the counter of visits'
const VIEWS = 'the counter of page views'
const OTHER = 'another site, which the walk goes to itself'

/** A host a walk asked, as the list writes it: by what it is. A host the list has no word for stays as it is, and fails. */
function called(host: string): string {
  if (host === new URL(LIVE_ORIGIN).host) return SITE
  if (COUNTS.visits && host === new URL(LINES.visits).host) return VISITS
  if (COUNTS.views && host === new URL(LINES.views).host) return VIEWS
  if (host === new URL(ELSEWHERE).host) return OTHER
  return host
}

/** The caches of the site's service worker are one line of the list, by the beginning of their names. */
const WORKERS_OWN = 'ngsw:/wingsearch/'
const caches = (names: string[]) => [...new Set(names.map(name => name.startsWith(WORKERS_OWN) ? `${WORKERS_OWN}…` : name))].sort()

/** A look as the walk took it, in the list's words. */
const taken = (look: Look) => ({
  at: look.at, cookies: look.cookies, localStorage: look.localStorage, sessionStorage: look.sessionStorage, indexedDB: look.indexedDB,
  caches: caches(look.caches), workers: look.workers, hosts: look.hosts.map(called).sort(),
})

/** A look as the list has it: what it does not name is empty, and a counter this build has no address for is asked nothing. */
const listed = (look: Listed) => ({
  at: look.at, cookies: look.cookies ?? [], localStorage: look.localStorage ?? [], sessionStorage: look.sessionStorage ?? [],
  indexedDB: look.indexedDB ?? [], caches: look.caches ?? [], workers: look.workers ?? [],
  hosts: look.hosts.filter(host => (host !== VISITS || COUNTS.visits) && (host !== VIEWS || COUNTS.views)).sort(),
})

/** Of what a look found, what is none of the things the list says the site keeps. */
function unknown(look: Look): string[] {
  const fits = (kind: Kept['kind'], name: string) => LIST.kept.some(kept => kept.kind === kind && new RegExp(kept.fits).test(name))
  return [
    ...look.cookies.filter(cookie => !fits('cookie', cookie.split('=')[0])).map(cookie => `the cookie ${cookie}`),
    ...look.localStorage.filter(key => !fits('localStorage', key)).map(key => `the stored key ${key}`),
    ...look.sessionStorage.filter(key => !fits('sessionStorage', key)).map(key => `the key ${key} of the tab's own storage`),
    ...look.indexedDB.map(name => `the database ${name}`),
    ...look.caches.filter(name => !fits('cache', name)).map(name => `the cache ${name}`),
    ...look.workers.filter(scope => !fits('service worker', scope)).map(scope => `a service worker for ${scope}`),
  ]
}

test('the list has every walk, and says of a first visit without a press that it leaves nothing but the requests of the visit', () => {
  expect(Object.keys(LIST.walks).sort()).toEqual(WALKS.map(walk => walk.name).sort())
  const [first] = LIST.walks['a first visit without a press'].map(listed)
  expect({ ...first, hosts: [] }).toEqual({
    at: 'the list, loaded', cookies: [], localStorage: [], sessionStorage: [], indexedDB: [], caches: [], workers: [], hosts: [],
  })
  // No look of any walk names a host that is none of the four the list has words for.
  for (const looks of Object.values(LIST.walks))
    for (const look of looks) expect(look.hosts.filter(host => ![SITE, VISITS, VIEWS, OTHER].includes(host)), look.at).toEqual([])
})

for (const walk of WALKS) {
  test(`${walk.name}: what the browser holds, and which hosts were asked, is what the list says`, async ({ browser, baseURL }) => {
    test.setTimeout(walk.worker ? 180_000 : 60_000)
    const { looks, told } = await walked(browser, baseURL, walk)
    expect(told.errors, 'uncaught errors in the page').toEqual([])
    expect(told.google, NO_GOOGLE).toEqual([])
    expect(told.others, 'requests to a host that is neither the site, the counter nor the other site of the last walk').toEqual([])
    expect(looks.flatMap(unknown), 'kept in the browser, and none of the things the list says the site keeps').toEqual([])
    expect(looks.map(taken)).toEqual(LIST.walks[walk.name].map(listed))
  })
}
