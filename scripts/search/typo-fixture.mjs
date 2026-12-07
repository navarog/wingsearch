#!/usr/bin/env node
// Writes src/app/store/typo-search.fixture.json: misspelled card names, each with the card it was
// meant to find, plus control queries whose results must not change. See scripts/README.md.
//
// Deterministic: the same card data gives the same file, byte for byte, so a diff of the fixture
// after regenerating card data shows only what the data change caused.
//
//   node scripts/search/typo-fixture.mjs           # rewrite the fixture
//   node scripts/search/typo-fixture.mjs --check   # exit 1 if it is out of date

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const data = join(root, 'src', 'assets', 'data')
const out = join(root, 'src', 'app', 'store', 'typo-search.fixture.json')
const readJson = path => JSON.parse(readFileSync(path, 'utf8'))

// mulberry32: a tiny seeded generator, so the sample and the typos are reproducible.
const rng = (seed => () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
})(20261203)
const pick = list => list[Math.floor(rng() * list.length)]
const sample = (list, n) => {
    const copy = [...list]
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy.slice(0, n)
}

const birds = [...readJson(join(data, 'master.json')), ...readJson(join(data, 'hummingbirds.json'))]

// Languages with at least some translated names. Portuguese has none yet, so it would only repeat
// English.
const LANGUAGES = ['de', 'da', 'es', 'fr', 'ja', 'lt', 'nl', 'pl', 'tr', 'uk']
const PER_LANGUAGE = 8
const ENGLISH_RANDOM = 90
const ENGLISH_EXTREMES = 5 // the shortest and the longest names, on top of the random ones

const LATIN = /^[\p{Script=Latin}\s'’.-]+$/u

// QWERTY neighbours. Close enough for QWERTZ and AZERTY too: the letters that move are few, and a
// slip to a key that is a neighbour on one layout and not another is still a realistic slip.
const KEYBOARD = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const neighbours = letter => {
    const row = KEYBOARD.findIndex(r => r.includes(letter))
    if (row < 0) return []
    const col = KEYBOARD[row].indexOf(letter)
    return [
        KEYBOARD[row][col - 1], KEYBOARD[row][col + 1],
        KEYBOARD[row - 1]?.[col], KEYBOARD[row - 1]?.[col + 1],
        KEYBOARD[row + 1]?.[col], KEYBOARD[row + 1]?.[col - 1],
    ].filter(Boolean)
}
const VOWELS = 'aeiou'

// Spelling-by-ear slips. Each is tried left to right; the first that occurs in the name is used.
const PHONETIC = [
    ['ph', 'f'], ['ck', 'k'], ['ee', 'ea'], ['ea', 'ee'], ['oo', 'u'], ['ou', 'ow'], ['ow', 'ou'],
    ['ie', 'ei'], ['ei', 'ie'], ['y', 'i'], ['c', 'k'], ['k', 'c'], ['s', 'z'], ['z', 's'],
    ['w', 'v'], ['v', 'w'], ['qu', 'kw'], ['x', 'ks'], ['th', 't'], ['sh', 'sch'], ['sch', 'sh'],
]

// Indices inside the string where a letter (not a space or punctuation) sits.
const letterPositions = text => [...text].map((ch, i) => /\p{L}/u.test(ch) ? i : -1).filter(i => i >= 0)

const RULES = {
    drop: text => {
        const chars = [...text]
        const i = pick(letterPositions(text))
        return chars.slice(0, i).concat(chars.slice(i + 1)).join('')
    },
    double: text => {
        const chars = [...text]
        const i = pick(letterPositions(text))
        return chars.slice(0, i + 1).concat(chars.slice(i)).join('')
    },
    swap: text => {
        const chars = [...text]
        const pairs = letterPositions(text).filter(i => /\p{L}/u.test(chars[i + 1] || '') && chars[i] !== chars[i + 1])
        if (!pairs.length) return null
        const i = pick(pairs);
        [chars[i], chars[i + 1]] = [chars[i + 1], chars[i]]
        return chars.join('')
    },
    neighbourKey: text => {
        const chars = [...text]
        const options = letterPositions(text).filter(i => neighbours(chars[i]).length)
        if (!options.length) return null
        const i = pick(options)
        chars[i] = pick(neighbours(chars[i]))
        return chars.join('')
    },
    wrongVowel: text => {
        const chars = [...text]
        const options = letterPositions(text).filter(i => VOWELS.includes(chars[i]))
        if (!options.length) return null
        const i = pick(options)
        chars[i] = pick([...VOWELS].filter(v => v !== chars[i]))
        return chars.join('')
    },
    missingSeparator: text => {
        const chars = [...text]
        const options = chars.map((ch, i) => /[\s-]/.test(ch) ? i : -1).filter(i => i > 0)
        if (!options.length) return null
        const i = pick(options)
        return chars.slice(0, i).concat(chars.slice(i + 1)).join('')
    },
    phonetic: text => {
        const slip = PHONETIC.find(([from]) => text.includes(from))
        if (!slip) return null
        // Replace one occurrence, chosen at random, not always the first.
        const at = []
        for (let i = text.indexOf(slip[0]); i >= 0; i = text.indexOf(slip[0], i + 1)) at.push(i)
        const i = pick(at)
        return text.slice(0, i) + slip[1] + text.slice(i + slip[0].length)
    },
}
// Keyboard and vowel slips only make sense for a Latin keyboard; Japanese and Ukrainian names get the
// script-independent rules.
const LATIN_ONLY = new Set(['neighbourKey', 'wrongVowel', 'phonetic'])

const nameIn = (bird, language, translations) => language === 'en'
    ? bird['Common name']
    : String(translations[language].birds[bird.id]?.['Common name'] || '').trim()

const translations = Object.fromEntries(LANGUAGES.map(l => [l, readJson(join(data, 'i18n', `${l}.json`))]))

// The names to misspell: English across every set, then a few from each translated language.
const byLength = [...birds].sort((a, b) => a['Common name'].length - b['Common name'].length || a.id - b.id)
const extremes = [...byLength.slice(0, ENGLISH_EXTREMES), ...byLength.slice(-ENGLISH_EXTREMES)]
const english = [...extremes, ...sample(birds.filter(b => !extremes.includes(b)), ENGLISH_RANDOM)]
    .map(bird => ({ language: 'en', bird, name: bird['Common name'] }))
const translated = LANGUAGES.flatMap(language =>
    sample(birds.filter(b => nameIn(b, language, translations)), PER_LANGUAGE)
        .map(bird => ({ language, bird, name: nameIn(bird, language, translations) })))

const typos = []
for (const { language, bird, name } of [...english, ...translated]) {
    const full = name.toLowerCase()
    const words = full.split(/[\s-]+/).filter(Boolean)
    // A player types the word they remember more often than the whole name, so half of the typos of
    // a multi-word name are made in its longest word alone.
    const longest = [...words].sort((a, b) => [...b].length - [...a].length)[0]
    for (const [rule, apply] of Object.entries(RULES)) {
        if (LATIN_ONLY.has(rule) && !LATIN.test(full)) continue
        const base = rule === 'missingSeparator' || words.length === 1 || rng() < 0.5 ? full : longest
        const query = apply(base)
        if (!query || query === base) continue
        typos.push({ query, language, id: bird.id, name, rule })
    }
}

// Queries that work today and must keep returning exactly what they return today, and queries that
// find nothing today and should not start suggesting a card. Hand-picked, in the languages they are
// written in.
const controls = [
    // Words from English power text and bonus cards.
    ...['tuck', 'predator', 'cache', 'egg', 'eggs', 'wetland', 'forest', 'grassland', 'nectar', 'seed', 'fish',
        'rodent', 'invertebrate', 'fruit', 'draw', 'discard', 'flocking', 'when played', 'round end',
        'game end', 'once between turns', 'each player', 'all players', 'neighbor', 'birdfeeder', 'wingspan',
        'bowl', 'cavity', 'platform', 'ground', 'anatomist', 'photographer', 'cartographer', 'historian',
        'falconer', 'bird counter', 'nest box', 'card', 'cards', 'gain', 'lay', 'repeat', 'brown', 'pink',
        'teal', 'yellow', 'migrate', 'hummingbird', 'owl', 'duck', 'eagle', 'hawk', 'warbler', 'parrot',
        'kakapo', 'chiffchaf', 'osprey', 'pandion', 'corvus'].map(query => ({ query, language: 'en' })),
    // Partial words, as typed one keystroke at a time.
    ...['tu', 'tuc', 'pre', 'preda', 'cac', 'wet', 'gra', 'nec', 'inv', 'disc', 'hum', 'oy', 'osp', 'ospr',
        'kak', 'gre', 'blu', 'whi'].map(query => ({ query, language: 'en' })),
    // Numbers.
    ...['1', '2', '3', '4', '5', '10', '20', '25', '100', '125', '1000', '2024', '9999']
        .map(query => ({ query, language: 'en' })),
    // Nothing on any card says these. None of them should start suggesting a card.
    ...['pizza', 'tractor', 'keyboard', 'xylophone', 'qwerty', 'asdf', 'zzz', 'xyz', 'lorem ipsum', 'blorp',
        'submarine', 'telephone', 'bicycle', 'chocolate', 'umbrella', 'monday', 'quantum', 'spreadsheet',
        'volcano', 'jazz', 'vampire', 'robot', 'dinosaur', 'galaxy', 'pyjamas', 'q', 'zx', 'mmmm',
        'birds that eat fish', '?', '!!', '...'].map(query => ({ query, language: 'en' })),
    // The same idea in two translated languages, against their own index.
    ...['eier', 'nest', 'wald', 'feuchtgebiet', 'fisch', 'specht', 'eule', 'adler', 'ente', 'kuckuck',
        'fahrrad', 'schokolade', 'regenschirm', 'kühlschrank'].map(query => ({ query, language: 'de' })),
    ...['œuf', 'forêt', 'poisson', 'chouette', 'aigle', 'canard', 'pic', 'vélo', 'parapluie', 'fromage']
        .map(query => ({ query, language: 'fr' })),
]

const fixture = JSON.stringify({
    note: 'Generated by scripts/search/typo-fixture.mjs. Do not edit by hand.',
    typos,
    controls,
}, null, 1) + '\n'

if (process.argv.includes('--check')) {
    let current = ''
    try { current = readFileSync(out, 'utf8') } catch { /* missing counts as out of date */ }
    if (current !== fixture) {
        console.error(`${out} is out of date; run node scripts/search/typo-fixture.mjs`)
        process.exit(1)
    }
} else {
    writeFileSync(out, fixture)
}
const langs = new Set(typos.map(t => `${t.language}:${t.id}`))
console.log(`${typos.length} typos of ${langs.size} names, ${controls.length} controls`)
