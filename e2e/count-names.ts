import { readFileSync } from 'node:fs'

// The names of the controls whose use the count without cookies is told of, as the source has
// them: the one list of src/app/count.service.ts (`CONTROL_NAMES`). The browser tests read it as
// text, as test/count.test.mjs does: the service itself is a part of the app and is not loaded by a
// test's own code. A name added to the list is known here without a line of a test changing.

const service = readFileSync('src/app/count.service.ts', 'utf8')
const list = /export const CONTROL_NAMES = \[([\s\S]*?)\n\] as const/.exec(service)
if (!list) throw new Error('src/app/count.service.ts has no list CONTROL_NAMES: the tests of the count cannot tell a control\'s name from any other')

/** Every name of a control, in the list's order. */
export const CONTROL_NAMES: string[] = [...list[1].matchAll(/^\s*'([^']*)',$/gm)].map(([, name]) => name)

/** Whether a name a request carries (its field `p`) is a control's. */
export const isControl = (name: string) => CONTROL_NAMES.includes(name)
