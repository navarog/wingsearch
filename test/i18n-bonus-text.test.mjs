// Whitespace and consistency checks on the bonus card text of every committed language file.
// The files are generated from the i18n/*.xlsx workbooks by `npm run i18n` (scripts/i18n: the
// workbooks are read into the translation memory, and the files are built from it), so a failure
// here is fixed in the workbook and regenerated, never by editing the JSON.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const dir = new URL('../src/assets/data/i18n/', import.meta.url)
const languages = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => f.slice(0, -'.json'.length))
const load = lang => JSON.parse(readFileSync(new URL(`${lang}.json`, dir), 'utf8'))

test('there are language files to check', () => {
  assert.ok(languages.length >= 11, `found only ${languages.join(', ')}`)
})

for (const lang of languages) {
  const bonuses = load(lang).bonuses ?? {}

  test(`${lang}: no bonus card text starts or ends with whitespace`, () => {
    const bad = []
    for (const [id, card] of Object.entries(bonuses)) {
      for (const [field, value] of Object.entries(card)) {
        if (typeof value === 'string' && value !== value.trim()) {
          bad.push(`${id} ${field}: ${JSON.stringify(value)}`)
        }
      }
    }
    assert.deepEqual(bad, [])
  })

  // Each habitat has one card of these sets, and the three differ only in habitat,
  // which their Condition names. Their scoring lines are therefore the same text.
  const siblings = {
    'Population Monitor': ['1041', '1043', '1047'],
    'Ranger': ['1042', '1044', '1048'],
  }
  for (const [set, ids] of Object.entries(siblings)) {
    test(`${lang}: the three ${set} cards score with the same VP text`, () => {
      const vps = ids.map(id => bonuses[id]?.VP).filter(vp => vp != null)
      assert.ok(new Set(vps).size <= 1, `${ids.join('/')}: ${JSON.stringify(vps)}`)
    })
  }
}
