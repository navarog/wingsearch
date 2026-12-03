// scripts/rulings/apply_decisions.py: applying a reviewer's decisions file to proposals.json.
//
// The script is Python and needs scripts/requirements.txt (pandas, boto3 -- the same as
// propose.py). Set PYTHON to an interpreter that has them; without them these tests skip
// and say why. Every test works on a temporary copy of proposals.json, never the real one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const script = join(root, 'scripts/rulings/apply_decisions.py')
const realProposals = join(root, 'scripts/rulings/proposals.json')
const python = process.env.PYTHON || 'python3'

const probe = spawnSync(python, ['-c', 'import pandas, boto3'], { encoding: 'utf8' })
const skip = probe.status === 0 ? false
  : `needs ${python} with scripts/requirements.txt installed (set PYTHON)`

const TRUSTED = new Set(['Jamey Stegmaier', 'jameystegmaier', 'Joe Aubrey', 'Elizabeth Hargrave'])
const comments = skip ? {} : JSON.parse(readFileSync(join(root, 'scripts/rulings/stonemaier-comments.json'), 'utf8')).comments

// A queue with known states, built from real entries so card names and threads are real:
// `withText` is pending with a proposed ruling, `dismissed` is pending with none (what the
// model writes for a thread it judged not to be a ruling), `decided` is already accepted.
function fixture () {
  const dir = mkdtempSync(join(tmpdir(), 'apply-decisions-'))
  const store = JSON.parse(readFileSync(realProposals, 'utf8'))
  const ids = Object.keys(store.proposals).filter(k => {
    const p = store.proposals[k]
    return p.text && p.cards.length && TRUSTED.has(p.answered_by)
  })
  const [withText, decided] = ids
  // A thread the model judged not to be a ruling, with an official comment nothing cites
  // yet -- otherwise emit_tsv would rightly treat an accept of it as already published.
  const dismissed = Object.keys(store.proposals).find(k => !store.proposals[k].is_ruling && officialIn(k))
  assert.ok(dismissed, 'proposals.json has a dismissed thread with an uncited official answer')
  Object.assign(store.proposals[withText], { review: 'pending' })
  // A date and author no official comment has, so the test can see source_comment replace them.
  Object.assign(store.proposals[dismissed], {
    review: 'pending', is_ruling: false, text: '', scope: 'none', reject_reason: 'Not a rules question.',
    ruling_id: '19990101', answered_on: '1999-01-01', answered_by: 'A Player'
  })
  Object.assign(store.proposals[decided], { review: 'accept' })
  const proposals = join(dir, 'proposals.json')
  writeFileSync(proposals, JSON.stringify(store, null, 2) + '\n')
  // Normalise through the script's own writer, so byte comparisons below test the script.
  run(dir, proposals, [])
  return { dir, proposals, withText, dismissed, decided, read: () => JSON.parse(readFileSync(proposals, 'utf8')).proposals }
}

function run (dir, proposals, decisions, ...flags) {
  const file = join(dir, `decisions-${Math.random().toString(36).slice(2)}.json`)
  writeFileSync(file, JSON.stringify({ format: 'wingsearch-proposal-decisions', version: 1, decisions }))
  return spawnSync(python, [script, file, '--proposals', proposals, ...flags], { encoding: 'utf8' })
}

// What propose.applied_comment_ids() counts as settled: cited in the TSV, merged away by
// curation, folded into another row, or rejected.
function appliedIds () {
  const read = f => readFileSync(join(root, 'scripts/rulings', f), 'utf8')
  const ids = new Set([...read('rulings.tsv').matchAll(/#comment-(\d+)/g)].map(m => m[1]))
  for (const plan of Object.values(JSON.parse(read('curation.json')).plans)) {
    for (const gone of plan.superseded || []) {
      const m = /#comment-(\d+)/.exec(gone.source || '')
      if (m) ids.add(m[1])
    }
  }
  for (const e of Object.values(JSON.parse(read('extra-citations.json')).citations)) {
    for (const c of e.comments) ids.add(String(c))
  }
  for (const r of JSON.parse(read('rejections.json')).rejections) if (r.comment) ids.add(String(r.comment))
  return ids
}
const applied = skip ? new Set() : appliedIds()

function officialIn (thread) {
  const inThread = Object.values(comments).filter(c => rootOf(c) === String(thread))
  if (inThread.some(c => applied.has(String(c.id)))) return undefined
  return inThread.find(c => TRUSTED.has(c.author))
}
function strangerIn (thread) {
  return Object.values(comments).find(c => rootOf(c) === String(thread) && !TRUSTED.has(c.author))
}
function rootOf (c) {
  let id = String(c.id)
  const seen = new Set()
  while (comments[id] && comments[id].parent && !seen.has(id)) {
    seen.add(id)
    id = String(comments[id].parent)
  }
  return id
}

test('the real proposals.json round-trips byte for byte through an empty decisions file', { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'apply-decisions-'))
  try {
    const copy = join(dir, 'proposals.json')
    const original = readFileSync(realProposals)
    writeFileSync(copy, original)
    const r = run(dir, copy, [{ thread: Object.keys(JSON.parse(original).proposals)[0], review: 'pending' }])
    assert.equal(r.status, 0, r.stderr)
    assert.ok(readFileSync(copy).equals(original), 'file changed')
  } finally { rmSync(dir, { recursive: true }) }
})

test('a reject sets review and reject_reason on that entry and nothing else', { skip }, () => {
  const f = fixture()
  try {
    const before = f.read()
    const r = run(f.dir, f.proposals, [{ thread: Number(f.withText), review: 'reject', reject_reason: '  Already on the card.  ' }])
    assert.equal(r.status, 0, r.stderr)
    const after = f.read()
    assert.deepEqual(after[f.withText], { ...before[f.withText], review: 'reject', reject_reason: 'Already on the card.' })
    for (const k of Object.keys(before)) if (k !== f.withText) assert.deepEqual(after[k], before[k], k)
  } finally { rmSync(f.dir, { recursive: true }) }
})

test('a plain accept keeps the proposed text, cards and source', { skip }, () => {
  const f = fixture()
  try {
    const before = f.read()[f.withText]
    const r = run(f.dir, f.proposals, [{ thread: f.withText, review: 'accept' }])
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(f.read()[f.withText], { ...before, review: 'accept', is_ruling: true, reject_reason: '' })
    assert.match(r.stdout, /next refresh\.sh would append/)
  } finally { rmSync(f.dir, { recursive: true }) }
})

test('accepting a dismissed thread without text is refused, and nothing is written', { skip }, () => {
  const f = fixture()
  try {
    const before = readFileSync(f.proposals)
    const r = run(f.dir, f.proposals, [
      { thread: f.withText, review: 'reject', reject_reason: 'fine on its own' },
      { thread: f.dismissed, review: 'accept' }
    ])
    assert.equal(r.status, 1)
    assert.match(r.stderr, /no ruling text/)
    assert.ok(readFileSync(f.proposals).equals(before), 'one bad decision must write nothing')
  } finally { rmSync(f.dir, { recursive: true }) }
})

test('accepting a dismissed thread with text, cards and a source makes it a ruling', { skip }, () => {
  const f = fixture()
  try {
    const official = officialIn(f.dismissed)
    assert.ok(official, 'fixture thread has an official comment')
    const card = f.read()[f.withText].cards[0]
    const r = run(f.dir, f.proposals, [{
      thread: f.dismissed,
      review: 'accept',
      text: `\\textbf{${card}}   may do the thing.`,
      cards: [card],
      source_comment: official.id
    }])
    assert.equal(r.status, 0, r.stderr)
    const p = f.read()[f.dismissed]
    assert.equal(p.review, 'accept')
    assert.equal(p.is_ruling, true)
    assert.equal(p.scope, 'card')
    assert.equal(p.reject_reason, '')
    assert.equal(p.text, `\\textbf{${card}} may do the thing.`)
    assert.deepEqual(p.cards, [card])
    assert.equal(p.answered_by, official.author)
    assert.ok(p.source.endsWith(`#comment-${official.id}`), p.source)
    assert.equal(p.ruling_id, official.date.slice(0, 10).replaceAll('-', ''))
    assert.equal(p.answered_on, official.date.slice(0, 10))
    assert.equal(p.source_resolved, true)
    // emit_tsv prints one row per card: id, blank general, card, text, source.
    assert.ok(r.stdout.includes(`\t\t${card}\t${p.text}\t${p.source}`), r.stdout)
  } finally { rmSync(f.dir, { recursive: true }) }
})

test('markup the site cannot render, unknown cards and unofficial sources are refused', { skip }, () => {
  const f = fixture()
  try {
    const stranger = strangerIn(f.dismissed)
    assert.ok(stranger, 'fixture thread has a non-official comment')
    const r = run(f.dir, f.proposals, [
      { thread: f.withText, review: 'accept', text: 'Gain 1 [food] with \\emph{this}.' },
      { thread: f.dismissed, review: 'accept', text: 'Fine.', cards: ['Not A Bird'] },
      { thread: f.decided, review: 'reject', reject_reason: 'changed my mind' }
    ])
    assert.equal(r.status, 1)
    assert.match(r.stderr, /unknown icon marker \[food\]/)
    assert.match(r.stderr, /unsupported TeX command \\emph/)
    assert.match(r.stderr, /not card names: Not A Bird/)
    assert.match(r.stderr, /already "accept"; pass --force/)
    const r2 = run(f.dir, f.proposals, [
      { thread: f.dismissed, review: 'accept', text: 'Fine.', source_comment: stranger.id }
    ])
    assert.equal(r2.status, 1)
    assert.match(r2.stderr, /not an official voice/)
    const r3 = run(f.dir, f.proposals, [{ thread: f.withText, review: 'reject' }, { thread: 1, review: 'accept' }])
    assert.equal(r3.status, 1)
    assert.match(r3.stderr, /needs a reject_reason/)
    assert.match(r3.stderr, /thread 1: not in proposals\.json/)
  } finally { rmSync(f.dir, { recursive: true }) }
})

test('--force changes a decided entry, and --dry-run writes nothing', { skip }, () => {
  const f = fixture()
  try {
    const before = readFileSync(f.proposals)
    const d = [{ thread: f.decided, review: 'reject', reject_reason: 'superseded' }]
    const dry = run(f.dir, f.proposals, d, '--force', '--dry-run')
    assert.equal(dry.status, 0, dry.stderr)
    assert.match(dry.stdout, /would set 0 accept, 1 reject/)
    assert.ok(readFileSync(f.proposals).equals(before))
    const r = run(f.dir, f.proposals, d, '--force')
    assert.equal(r.status, 0, r.stderr)
    assert.equal(f.read()[f.decided].review, 'reject')
  } finally { rmSync(f.dir, { recursive: true }) }
})

test('an accept whose cited comment is not official needs a source_comment', { skip }, () => {
  const f = fixture()
  try {
    const before = readFileSync(f.proposals)
    const r = run(f.dir, f.proposals, [{ thread: f.dismissed, review: 'accept', text: 'Fine.' }])
    assert.equal(r.status, 1)
    assert.match(r.stderr, /cited comment is by A Player; give a source_comment/)
    assert.ok(readFileSync(f.proposals).equals(before))
  } finally { rmSync(f.dir, { recursive: true }) }
})

test('editing an already published entry with --force warns that nothing will be re-published', { skip }, () => {
  const f = fixture()
  try {
    const plain = run(f.dir, f.proposals, [{ thread: f.decided, review: 'accept' }], '--force')
    assert.equal(plain.status, 0, plain.stderr)
    assert.doesNotMatch(plain.stderr, /already published/)
    const r = run(f.dir, f.proposals, [{ thread: f.decided, review: 'accept', text: 'Reworded.' }], '--force')
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stderr, /already published, so the next refresh will not re-emit this entry/)
    assert.equal(f.read()[f.decided].text, 'Reworded.')
  } finally { rmSync(f.dir, { recursive: true }) }
})
