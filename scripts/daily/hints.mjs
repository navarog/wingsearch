#!/usr/bin/env node
// Birdle's first hint is a sentence about the day's bird: the flavour text its card prints, with
// the bird's own name taken out. This script makes those sentences from the card data, once, and
// writes them to src/app/daily/daily-hints.json, which the puzzle shows as it is. Nothing takes a
// name out at a visit.
//
//   node scripts/daily/hints.mjs            writes the file
//   node scripts/daily/hints.mjs --check    writes nothing, and fails where the file is not what it makes
//   node scripts/daily/hints.mjs --tables <folder>   also writes every changed line, every card without
//                                           a sentence and the languages' counts there, to be read
//
// THE RULE. A sentence is the printed one, and only the bird's name gives way in it:
//
//   - the whole name, or as much of its end as the text writes ("tree sparrow" for the Eurasian Tree
//     Sparrow, "owls" for the Eastern Screech-Owl), with the article before it, gives way to
//     "this bird"; a plural to "these birds";
//   - after "this" or "these", or after a word that describes it ("this little woodpecker"), the
//     name's place is taken by "bird" or "birds" alone;
//   - before a thing of the bird's ("Loon chicks", `OF_THE_BIRD`) the name gives way to "this bird's";
//   - a possessive stays one ("the barred owl's call": "this bird's call"), and a sentence still
//     begins with a capital.
//
// Nothing else of a sentence is reworded and nothing is added. A sentence that still holds a word
// of the bird's name or of its scientific name after that, that reads badly, or that says something
// else than the printed one, is no hint: its card stands in `NO_SENTENCE` with why, and keeps the
// two hints every bird has (the expansion, the first letter). No sentence is worded by hand.
//
// OTHER LANGUAGES. The rule is English's. A language's own flavour text is the hint only where it
// needs no change: where the English sentence is the printed one, and the language's text holds no
// word of the bird's name in that language, of its English name or of its scientific name
// (`ownOf`, with its bounds written there). Everywhere else the English sentence stands. No
// translated text is reworded.
//
// test/daily-hints.test.mjs holds the file to this script and, with a reading of words of its own,
// every sentence to holding no word of its bird's name.
import { readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
/** The file the puzzle reads, from the repository's top. */
export const FILE = 'src/app/daily/daily-hints.json'

/** A card that can be the day's bird, as daily-schedule.ts has it (`inPool`): a bird of the base game or an expansion. */
export const inPool = card => String(card.CardType) === 'Bird' && !/^promo/.test(String(card.Set))

/**
 * The words of a name that a sentence may hold all the same: they are in every sentence. Every
 * other word of a bird's name, a colour or a size too, is the name's.
 */
export const PLAIN = ['a', 'an', 'and', 'in', 'of', 'the', 'bird', 'birds']

/**
 * The things of a bird that a text names straight after the bird, with no "'s": "Loon chicks",
 * "Cormorant colonies". There the name gives way to "this bird's".
 */
export const OF_THE_BIRD = ['burrow', 'chicks', 'colonies', 'flocks', 'mound', 'nests', 'population', 'populations']

/**
 * Words after which a name stands by itself and is no part of what they say: "follow after great
 * egrets", "flocks of maned ducks". After any other word the name is described by it ("male
 * koels", "this little woodpecker"), and only "bird" or "birds" takes the name's place.
 */
const BEFORE_A_NAME = ['after', 'and', 'around', 'as', 'but', 'by', 'for', 'from', 'like', 'of', 'on', 'or', 'so', 'than', 'that',
  'to', 'use', 'used', 'when', 'where', 'whether', 'while', 'with']

/** Plurals that are no "s": the text's word, and the name's. */
const IRREGULAR = { geese: 'goose', titmice: 'titmouse' }

/**
 * The cards that get no sentence, by the name the card prints, each with why. A card stands here
 * when the rule leaves a word of its name in the sentence, when the sentence the rule makes reads
 * badly, or when it says something else than the printed one. `make()` stops at a card that
 * belongs here and is not listed, and at a listed card that is no card of the pool.
 */
export const NO_SENTENCE = {
  'Acorn Woodpecker': 'holds "acorns" (Acorn)',
  'Amazon Kingfisher': 'holds "fish" (Kingfisher)',
  'American Golden-Plover': 'holds "america" (American)',
  'American Oystercatcher': 'holds "oysters" (Oystercatcher)',
  'American Redstart': 'quotes the word its name comes from ("steart")',
  'Andean Cock-of-the-Rock': 'holds "rock" (Rock)',
  'Asian Emerald Dove': 'holds "indian" (indica, its scientific name)',
  'Asian Koel': 'would say of all male birds what the card says of the males of this kind',
  'Australian Owlet-Nightjar': 'holds "owl", which is in its name (Owlet)',
  'Australian Reed Warbler': 'holds "reeds" (Reed)',
  'Azure Tit': 'names another bird of its kind',
  'Baird\'s Sparrow': 'holds "baird" (Baird)',
  'Barred Antshrike': 'holds "ant", which is in its name (Antshrike)',
  'Bat Falcon': 'holds "bats" (Bat)',
  'Baya Weaver': 'holds "weave" (Weaver)',
  'Bell\'s Vireo': 'holds "bell" (Bell)',
  'Black Noddy': 'would say of birds what the card says of this kind',
  'Black Vulture': 'names another bird of its kind',
  'Black-Bellied Whistling-Duck': 'holds "whistle" (Whistling)',
  'Black-Shouldered Kite': 'would say of a female bird what the card says of a female of this kind',
  'Blue Rock-Thrush': 'reads badly without the name',
  'Blue-Black Grassquit': 'would say of all male birds what the card says of the males of this kind',
  'Blue-Footed Booby': 'holds "blue" (Blue) and "bluer" (Blue)',
  'Bluethroat': 'holds "svecica" (svecica, its scientific name)',
  'Bonelli\'s Eagle': 'reads badly without the name',
  'Brewer\'s Blackbird': 'holds "brewer" (Brewer)',
  'Brown Shrike': 'holds "lanius" (Lanius, its scientific name)',
  'Budgerigar': 'names it by its short name ("budgies")',
  'Burrowing Owl': 'holds "burrows" (Burrowing)',
  'Canada Goose': 'would say of all birds what the card says of this kind',
  'Canvasback': 'would say of all birds what the card says of this kind',
  'Carolina Wren': 'would say of all male birds what the card says of the males of this kind',
  'Cassin\'s Finch': 'holds "cassin" (Cassin)',
  'Cassin\'s Sparrow': 'holds "cassin" (Cassin)',
  'Cedar Waxwing': 'holds "wing" (Waxwing)',
  'Chihuahuan Raven': 'holds "chihuahuan" (Chihuahuan)',
  'Chiloé Wigeon': 'holds "sibilatrix" (sibilatrix, its scientific name)',
  'Chimney Swift': 'holds "chimneys" (Chimney)',
  'Clark\'s Grebe': 'holds "clark" (Clark)',
  'Cocoi Heron': 'would say of all birds what the card says of its kind',
  'Common Buzzard': 'would say of all male birds what the card says of the males of this kind',
  'Common Chaffinch': 'holds "common" (Common)',
  'Common Green Magpie': 'holds "China", which begins as its scientific name does, and says that the name means it',
  'Common Iora': 'would say of all male birds what the card says of the males of this kind',
  'Common Swift': 'holds "apus" (Apus, its scientific name)',
  'Coppersmith Barbet': 'holds "copper" (Coppersmith)',
  'Corsican Nuthatch': 'holds "corsica" (Corsican)',
  'Crested Ibis': 'would say of all wild birds what the card says of this kind',
  'Crested Lark': 'holds "crest" (Crested)',
  'Crested Oropendola': 'would say of all male birds what the card says of the males of this kind',
  'Desert Finch': 'holds "deserts" (Desert)',
  'Eastern Whipbird': 'holds "whipcrack", which begins as its name does',
  'Eleonora\'s Falcon': 'holds "eleonora" (Eleonora)',
  'Eurasian Green Woodpecker': 'would set it against all other birds, where the card says others of its kind',
  'Eurasian Hobby': 'holds "falcon" (Falco, its scientific name)',
  'Eurasian Treecreeper': 'holds "tree" (Treecreeper)',
  'European Bee-Eater': 'holds "honeybees", with a word of its name in it (Bee)',
  'Fish Crow': 'holds "fish" (Fish)',
  'Galah': 'reads badly without the name',
  'Gould\'s Finch': 'holds "gouldian" (Gould)',
  'Grasshopper Sparrow': 'holds "grasshoppers" (Grasshopper)',
  'Grassland Sparrow': 'holds "grass" (Grassland)',
  'Gray Catbird': 'holds "cat", which is in its name (Catbird)',
  'Gray Wagtail': 'holds "tails" (Wagtail)',
  'Great Blue Heron': 'would say "other birds" where the card says others of its kind',
  'Great Crested Grebe': 'reads badly without the name',
  'Great Spotted Woodpecker': 'holds "pecks" (Woodpecker)',
  'Greater Flamingo': 'the card speaks of one bird in a zoo, which "this bird" is not',
  'Greater Rhea': 'holds "america" (americana, its scientific name)',
  'Green Pygmy-Goose': 'holds "pulchellus" (pulchellus, its scientific name)',
  'Grey Shrikethrush': 'holds "shrike" (Shrikethrush) and "thrush" (Shrikethrush)',
  'Horsfield\'s Bushlark': 'holds "larks" (Bushlark)',
  'Ibisbill': 'holds "ibises" (Ibisbill)',
  'Indian Peafowl': 'holds "india" (Indian)',
  'Indian Vulture': 'holds "india" (Indian)',
  'Kelp Gull': 'holds "dominican" (dominicanus, its scientific name)',
  'Laughing Kookaburra': 'quotes the word its name comes from ("guuguubarra")',
  'Lazuli Bunting': 'holds "amoena" (amoena, its scientific name)',
  'Lesser Whitethroat': 'holds "sylvia" (Sylvia, its scientific name)',
  'Lewin\'s Honeyeater': 'holds "lewin" (Lewin)',
  'Lincoln\'s Sparrow': 'holds "lincoln" (Lincoln)',
  'Little Blue Heron': 'holds "egrets" (Egretta, its scientific name)',
  'Little Grebe': 'quotes the words its scientific name comes from ("takhus", "bapto")',
  'Little Owl': 'holds "athena" (Athene, its scientific name)',
  'Little Pied Cormorant': 'holds "little" (Little)',
  'Little Tinamou': 'would say of this bird what the card says of its kind',
  'Long-Wattled Umbrellabird': 'holds "wattle" (Wattled) and "long" (Long)',
  'Magnificent Frigatebird': 'would say of all male birds what the card says of the males of this kind',
  'Mandarin Duck': 'holds "mandarin" (Mandarin) and "ducks" (Duck)',
  'Masked Lapwing': 'holds "wings" (Lapwing)',
  'Mistletoebird': 'holds "mistletoe" (Mistletoebird)',
  'Moltoni\'s Warbler': 'holds "moltoni" (Moltoni)',
  'Musk Duck': 'holds "musky" (Musk)',
  'Northern Cardinal': 'holds "north" (Northern)',
  'Northern Mockingbird': 'would say of all male birds what the card says of the males of this kind',
  'Ocellated Turkey': 'names another bird of its kind',
  'Orange-Breasted Bunting': 'names another bird of its kind',
  'Orinoco Goose': 'holds "goose" (Goose)',
  'Parrot Crossbill': 'holds "crossed" (Crossbill) and "bill" (Crossbill)',
  'Pesquet\'s Parrot': 'holds "parrot" (Parrot)',
  'Philippine Eagle': 'reads badly without the name',
  'Plain Chachalaca': 'holds "chachalaca" (Chachalaca)',
  'Plains-Wanderer': 'holds "pedionomidae" (Pedionomus, its scientific name)',
  'Plumbeous Redstart': 'holds "plumbeous" (Plumbeous)',
  'Princess Stephanie\'s Astrapia': 'holds "princess" (Princess) and "stephanie" (Stephanie)',
  'Prothonotary Warbler': 'holds "prothonotary" (Prothonotary)',
  'Rainbow Lorikeet': 'would say of wild birds what the card says of this kind',
  'Red Avadavat': 'would say of all male birds what the card says of the males of this kind',
  'Red Crossbill': 'holds "bills" (Crossbill)',
  'Red Junglefowl': 'reads badly without the name',
  'Red Kite': 'reads badly without the name',
  'Red-Billed Scythebill': 'holds "bill" (Billed)',
  'Red-Breasted Meadowlark': 'holds "militaris" (militaris, its scientific name)',
  'Red-Capped Robin': 'holds "red" (Red)',
  'Red-Crested Cardinal': 'would call the other birds of its kind "these birds"',
  'Red-Eyed Vireo': 'would say of all birds what the card says of this kind',
  'Red-Headed Woodpecker': 'holds "wood" (Woodpecker)',
  'Regent Bowerbird': 'holds "bowers" (Bowerbird)',
  'Rook': 'holds "rookery" (Rook)',
  'Roseate Spoonbill': 'holds "bill" (Spoonbill)',
  'Ruby-Crowned Kinglet': 'holds "ruby" (Ruby) and "crown" (Crowned)',
  'Ruddy Shelduck': 'holds "ducks" (Shelduck)',
  'Ruff': 'would say of all male birds what the card says of the males of this kind',
  'Sacred Kingfisher': 'holds "fish" (Kingfisher)',
  'Savannah Sparrow': 'holds "savannah" (Savannah) and "sandwich" (sandwichensis, its scientific name)',
  'Savi\'s Warbler': 'holds "savi" (Savi)',
  'Say\'s Phoebe': 'holds "say" (Say)',
  'Scissor-Tailed Flycatcher': 'holds "tails" (Tailed)',
  'Short-Toed Treecreeper': 'holds "tree" (Treecreeper)',
  'Silvereye': 'holds "eye", which is in its name',
  'Snow Bunting': 'would say of all male birds what the card says of the males of this kind',
  'Snowy Owl': 'reads badly without the name',
  'Squacco Heron': 'would say of all male birds what the card says of the males of this kind',
  'Squirrel Cuckoo': 'holds "squirrel" (Squirrel)',
  'Steller\'s Jay': 'holds "steller" (Steller)',
  'Stork-Billed Kingfisher': 'holds "bills" (Billed)',
  'Strange-Tailed Tyrant': 'holds "tail" (Tailed)',
  'Sungrebe': 'would say of all male birds what the card says of the males of this kind',
  'Superb Lyrebird': 'would say of all male birds what the card says of the males of this kind',
  'Tropical Parula': 'holds "pitiayumi" (pitiayumi, its scientific name)',
  'Trumpeter Finch': 'holds "trumpet" (Trumpeter)',
  'Ultramarine Grosbeak': 'holds "cyanoloxia" (Cyanoloxia, its scientific name)',
  'Vaux\'s Swift': 'holds "vaux" (Vaux)',
  'Verditer Flycatcher': 'holds "verditer" (Verditer)',
  'Vermilion Flycatcher': 'names it in another spelling ("vermillion")',
  'Violet-Green Swallow': 'would set it beside all other birds, where the card says others of its kind',
  'White-Crested Laughingthrush': 'holds "laughter", which begins as its name does',
  'White-Faced Ibis': 'the card names another bird ("white-faced herons")',
  'White-Throated Kingfisher': 'holds "fish" (Kingfisher)',
  'Wood Duck': 'holds "wooded" (Wood)',
  'Yellow Warbler': 'would say of all migrating birds what the card says of this kind',
  'Yellow-Bellied Sapsucker': 'holds "sap", which is in its name (Sapsucker)',
  'Yellow-Headed Caracara': 'names another bird of its kind',
}

const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The words of a name or a sentence: lower case, without accents, a possessive's "s" left off. */
export const wordsOf = text => fold(text).replace(/['’]s(?![a-z])/g, '').split(/[^a-z]+/).filter(Boolean)

/** A word and what it is the plural of, if it is one. */
const forms = word => [word, IRREGULAR[word], word.replace(/s$/, ''), word.replace(/es$/, ''), word.replace(/ies$/, 'y')].filter(Boolean)
/** A word less its ending: its last two letters, where four are left. */
const stem = word => word.length >= 6 ? word.slice(0, -2) : null

/**
 * Whether a sentence's word is a name's word: the word itself or its plural; one inside the other,
 * with four letters or more ("crest" in "crested", "wood" in "woodpecker"); or one that begins as
 * the other does less its ending ("America" and "American").
 */
export function sameWord(textWord, nameWord) {
  if (forms(textWord).some(form => forms(nameWord).includes(form))) return true
  const inside = (short, long) => short.length >= 4 && long.includes(short)
  if (forms(textWord).some(form => inside(form, nameWord)) || forms(nameWord).some(form => inside(form, textWord))) return true
  return (stem(nameWord) && textWord.startsWith(stem(nameWord))) || (stem(textWord) && nameWord.startsWith(stem(textWord))) || false
}

/** The words of `text` that are words of one of `names`, but for the plain ones. */
export function namesHeld(text, names, plain = PLAIN) {
  const nameWords = [...new Set(names.flatMap(wordsOf))].filter(word => !plain.includes(word))
  return [...new Set(wordsOf(text).filter(word => !plain.includes(word) && nameWords.some(name => sameWord(word, name))))]
}

/** The plurals a name's last word can have. */
function plurals(word) {
  const irregular = Object.entries(IRREGULAR).filter(([, singular]) => singular === word).map(([plural]) => plural)
  return [...irregular, /[^aeiou]y$/.test(word) ? word.slice(0, -1) + 'ies' : null, word + 'es', word + 's'].filter(Boolean)
}

/**
 * Every place of `text` that names the bird: the whole name, or the longest end of it that stands
 * there, as it is written or in the plural, with its possessive. A name's parts are joined by a
 * space or a hyphen in a text, whichever the name has.
 */
function mentions(text, name) {
  // "Cock-of-the-Rock" and "Bird-of-Paradise" are one word each: "a rock face" names no bird.
  const parts = name.split(/\s+/).flatMap(word => /-of-/i.test(word) ? [word] : word.split('-')).map(part => part.toLowerCase())
  const last = parts.at(-1)
  const ends = []
  for (let from = 0; from < parts.length; from++) {
    const head = parts.slice(from, -1).map(part => escaped(part).replace(/['’]/g, '[\'’]') + '[ -]').join('')
    ends.push(`${head}(?:(?<plural>${plurals(last).map(escaped).join('|')})|${escaped(last)})`)
  }
  const found = []
  const taken = []
  // The longest end first, so that "tree sparrow" is not read as "sparrow" with "tree" before it.
  for (const end of ends) {
    const pattern = new RegExp(`(?<![\\p{L}-])${end}(?<possessive>['’]s|['’](?![\\p{L}]))?(?![\\p{L}])`, 'giu')
    for (const match of text.matchAll(pattern)) {
      const at = match.index
      const to = at + match[0].length
      if (taken.some(([start, stop]) => at < stop && to > start)) continue
      taken.push([at, to])
      // What stands between quotation marks is somebody's words, and stays: “Two mandarin ducks playing in water.”
      if (quoted(text, at)) continue
      found.push({ at, to, plural: !!match.groups.plural, possessive: match.groups.possessive ?? '' })
    }
  }
  return found.sort((a, b) => a.at - b.at)
}

/** Whether a place of the text lies between quotation marks. */
const quoted = (text, at) => {
  const before = text.slice(0, at)
  return (before.match(/[“"]/g) ?? []).length > (before.match(/[”]/g) ?? []).length + Math.floor((before.match(/"/g) ?? []).length / 2) * 2
}

/** The word straight before a place of the text, in the same run of words, and where it begins. */
function wordBefore(text, at) {
  const match = /([\p{L}’'-]+) $/u.exec(text.slice(0, at))
  return match ? { word: match[1].toLowerCase(), at: at - match[0].length } : null
}

/** Whether a place of the text begins a sentence: the text's start, or what follows a full stop, a question or a semicolon. */
const beginsSentence = (text, at) => /(^|[.!?;]\s+)["“]?$/.test(text.slice(0, at))

/**
 * The hint sentence the rule makes of a card's printed text, and which parts of the rule changed
 * it. Where the text does not name the bird, the sentence is the text.
 */
export function ruled(name, printed) {
  const text = printed.trim()
  let out = ''
  let done = 0
  const parts = new Set()
  for (const { at, to, plural, possessive } of mentions(text, name)) {
    const before = wordBefore(text, at)
    const next = /^ ([\p{L}]+)/u.exec(text.slice(to))?.[1]?.toLowerCase()
    let from = at
    let words
    if (before && ['the', 'a', 'an'].includes(before.word)) {
      // "The bullfinch", "a peregrine falcon": the article goes with the name.
      from = before.at
      const thing = !plural && !possessive && OF_THE_BIRD.includes(next)
      words = plural ? 'these birds' : thing ? 'this bird\'s' : 'this bird'
      parts.add(plural ? 'the + names: these birds' : thing ? 'article + name before a thing of the bird: this bird\'s' : 'article + name: this bird')
    } else if (before && !BEFORE_A_NAME.includes(before.word)) {
      // "These owls", "this little woodpecker", "male koels": the word before describes it.
      words = plural ? 'birds' : 'bird'
      parts.add(plural ? 'described names: birds' : 'described name: bird')
    } else if (plural) {
      words = 'these birds'
      parts.add('names: these birds')
    } else if (!possessive && OF_THE_BIRD.includes(next)) {
      words = 'this bird\'s'
      parts.add('name before a thing of the bird: this bird\'s')
    } else {
      words = 'this bird'
      parts.add('name: this bird')
    }
    if (possessive) parts.add('possessive kept')
    if (beginsSentence(text, from)) {
      words = words[0].toUpperCase() + words.slice(1)
      if (!/^[A-Z]/.test(text.slice(from))) parts.add('capital')
    }
    out += text.slice(done, from) + words + possessive
    done = to
  }
  return { hint: out + text.slice(done), parts: [...parts] }
}

/** The cards of the pool, in the order of their scientific names, which the file is keyed by. */
const poolOf = cards => cards.filter(inPool).sort((a, b) => a['Scientific name'] < b['Scientific name'] ? -1 : 1)

/**
 * What becomes of every card of the pool: its sentence, as printed or changed, or none with why.
 * Throws where the typed list and the rule disagree.
 */
export function sentences(cards) {
  const pool = poolOf(cards)
  const names = new Set(pool.map(card => card['Common name']))
  const strangers = Object.keys(NO_SENTENCE).filter(name => !names.has(name))
  if (strangers.length)
    throw new Error(`hints: NO_SENTENCE lists what is no card that can be a day's bird: ${strangers.join(', ')}`)
  return pool.map(card => {
    const name = card['Common name']
    const printed = String(card['Flavor text'] ?? '').trim()
    const { hint, parts } = ruled(name, printed)
    const held = namesHeld(hint, [name, card['Scientific name']])
    const reason = NO_SENTENCE[name]
    if (!reason && (held.length || wordsOf(hint).length < 5))
      throw new Error(`hints: the sentence of ${name} ${held.length ? `still holds a word of its name (${held.join(', ')})` : 'says too little'}: `
        + `"${hint}". Its card belongs in NO_SENTENCE of scripts/daily/hints.mjs, with why.`)
    return { card, name, key: card['Scientific name'], printed, hint, parts, held, reason }
  })
}

// ---------------------------------------------------------------------------------------------
// Other languages.

/** Languages whose writing sets no spaces between words: no word of a name can be told apart there, so the English sentence stands. */
export const NO_SPACES = ['ja', 'zh', 'zh-Hans', 'zh-Hant', 'th', 'lo', 'km', 'my']

/** The words of a text in any script: letters and marks, lower case, without the marks that belong to no one script. */
export const anyWords = text => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^\p{L}\p{M}]+/u).filter(Boolean)

/** Whether two words, as their letters, share a run of `least` letters or more, wherever it stands in either. */
const shareRun = (letters, other, least = 4) => letters.some((_, at) => at + least <= letters.length && other.includes(letters.slice(at, at + least).join('')))

/**
 * A word's letters as a kind's word keeps them when it is bent: a doubled letter once, "z" as "s"
 * and "v" as "f" ("tikka" and "tikat", "gans" and "ganzen", "duif" and "duiven").
 */
const folded = letters => letters.map(letter => letter === 'z' ? 's' : letter === 'v' ? 'f' : letter).filter((letter, at, all) => letter !== all[at - 1])

/** The vowels of the scripts the site's languages are written in, as `anyWords` leaves them: without their marks. */
const VOWELS = new Set('aeiouyøæœıаеиоуыэюяєіъαεηιουω')

/**
 * Whether a translated text's word is a name's word, for a language that bends its words. A name's
 * word of one or two letters is none ("de", "à"). Else: the word itself; two words that begin
 * alike, by four letters, or by three where neither is more than three letters longer ("sowa" and
 * "sowy", "uil" and "uilen"); or one inside the other, whole or less its last one or two letters,
 * with four letters left (a name written as one word: "Eulen" and "Kreischeule").
 *
 * For a word of the name the language itself gives the bird (`own`) the net is wider. Such a name
 * is often one word made of several, and its kind's word comes back in other words made the same
 * way, with an ending of any length. So there a text's word is the name's word as well where the
 * two share a run of four letters or more, wherever it stands in either ("hackspettar" and
 * "Guldspett", "haikaroista" and "Pikkuhaikara", "hornartige" and "Nashornalk"); where the text's
 * word, as it is or less its last one or two letters, ends with the name word's last three letters
 * ("uilen" and "Kerkuil", "gräsänder" and "Stillahavssvartand"); and where it begins with them.
 * A name's word of four letters or more that ends in a vowel can lose that vowel when it is bent,
 * so the three letters before the vowel are asked in the same two places ("purpurhøns" and
 * "Sultanhøne", "duvor" and "Ringduva"). All of this is asked of the two words as they are and
 * once more as `folded` reads them ("tikat" and "Kultatikka"). And there two words that begin
 * with the same three letters are one word
 * whatever their lengths, because a word can lose a vowel inside it or change its ending when it
 * is bent ("datlové" and "Datel", "малките" and "Малък", "mažiausių" and "Mažasis"). Most of
 * what the wider net takes is chance ("pero" and "carpintero"). Such a text shows the English
 * sentence, which is no fault; a kind's word that slips through is one.
 */
export function sameAnyWord(textWord, nameWord, own = false) {
  const text = [...textWord]
  const name = [...nameWord]
  if (name.length < 3) return false
  if (textWord === nameWord) return true
  let alike = 0
  while (alike < text.length && alike < name.length && text[alike] === name[alike]) alike++
  if (alike >= 4 || (alike === 3 && (own || (text.length <= 6 && name.length <= 6)))) return true
  const cut = (letters, least = 4) => [0, 1, 2].map(off => letters.slice(0, letters.length - off)).filter(left => left.length >= least)
    .map(left => left.join(''))
  if (own) {
    const wider = (word, of) => {
      // A name's word that is shorter than three letters once it is folded ("soo") has no last three letters.
      if (of.length < 3) return false
      // The name's word, and that word without its last letter where the letter is a vowel and three letters stand before it.
      const ends = [of, ...(of.length >= 4 && VOWELS.has(of.at(-1)) ? [of.slice(0, -1)] : [])].map(letters => letters.slice(-3).join(''))
      return shareRun(word, of.join('')) || ends.some(end => word.join('').startsWith(end) || cut(word, 3).some(part => part.endsWith(end)))
    }
    return wider(text, name) || wider(folded(text), folded(name))
  }
  return cut(text).some(part => nameWord.includes(part)) || cut(name).some(part => textWord.includes(part))
}

/**
 * The birds whose flavour text in a language is the hint there, as it is. Four bounds, because a
 * name is harder to hold out of a translated sentence than out of an English one, and a name that
 * slips through is worse than an English sentence:
 *   - the language sets spaces between its words (`NO_SPACES`);
 *   - its file has a name of its own for the bird: where the site shows the English name, the
 *     kind's word in the language cannot be told;
 *   - the bird's English sentence is the printed one: where the printed text names the bird, its
 *     translation does too, in a form no rule here can be sure to find;
 *   - the text holds no word of the bird's name in the language, of its English name or of its
 *     scientific name (`sameAnyWord`, with its wider net for the name in the language).
 * `birds` is the `birds` of the language's file.
 */
export function ownOf(code, birds, pool) {
  if (NO_SPACES.includes(code)) return []
  return pool.filter(({ card, reason, hint, printed }) => {
    const entry = birds[card.id]
    const own = String(entry?.['Common name'] ?? '').trim()
    const text = String(entry?.['Flavor text'] ?? '').trim()
    if (reason || hint !== printed || !own || !text) return false
    const ownWords = anyWords(own)
    const others = [card['Common name'], card['Scientific name']].flatMap(anyWords)
    return !anyWords(text).some(word => ownWords.some(name => sameAnyWord(word, name, true)) || others.some(name => sameAnyWord(word, name)))
  }).map(({ key }) => key)
}

/** What the file holds, made of the card data and the language files as they are. */
export function make(root = ROOT) {
  const read = path => JSON.parse(readFileSync(join(root, path), 'utf8'))
  const pool = sentences(read('src/assets/data/master.json'))
  const hints = Object.fromEntries(pool.filter(({ reason }) => !reason).map(({ key, hint }) => [key, hint]))
  const own = {}
  for (const file of readdirSync(join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json')).sort()) {
    const code = file.replace(/\.json$/, '')
    for (const key of ownOf(code, read(`src/assets/data/i18n/${file}`).birds ?? {}, pool))
      own[key] = own[key] ? `${own[key]} ${code}` : code
  }
  return {
    about: 'Birdle\'s hint sentences. `hints`: by a bird\'s scientific name, the flavour text its card prints with the bird\'s own name '
      + 'taken out. `own`: by the same name, the languages whose own flavour text is the hint as it is. A bird that is not in `hints` '
      + 'has no sentence. Made by scripts/daily/hints.mjs from the card data and the language files, and never edited by hand.',
    hints,
    own,
  }
}

/**
 * For whoever reads the sentences, into `folder`: every sentence that is not the printed one
 * (HINTS-CHANGED.tsv), every card without a sentence (HINTS-NONE.tsv), and what each language gets
 * (LANGUAGES.tsv). Read every row of the first two after a change of the card data or of the rule.
 */
export function tables(folder, root = ROOT) {
  const read = path => JSON.parse(readFileSync(join(root, path), 'utf8'))
  const pool = sentences(read('src/assets/data/master.json'))
  const row = cells => cells.join('\t')
  const changed = pool.filter(({ reason, hint, printed }) => !reason && hint !== printed)
  writeFileSync(join(folder, 'HINTS-CHANGED.tsv'), [row(['id', 'name', 'printed text', 'hint text', 'which part of the rule changed it']),
    ...changed.map(({ card, name, printed, hint, parts }) => row([card.id, name, printed, hint, parts.join('; ')]))].join('\n') + '\n')
  const none = pool.filter(({ reason }) => reason)
  writeFileSync(join(folder, 'HINTS-NONE.tsv'), [row(['id', 'name', 'printed text', 'reason']),
    ...none.map(({ card, name, printed, reason }) => row([card.id, name, printed, reason]))].join('\n') + '\n')
  const withSentence = pool.filter(({ reason }) => !reason)
  const lines = [row(['language', 'flavour texts of the pool', 'a machine\'s among them', 'birds with a name of the language\'s own',
    'texts that hold no word of a name, for a bird with a sentence', 'of them, where the English sentence is the printed one: own text is the hint',
    'English sentence', 'no sentence'])]
  for (const file of readdirSync(join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json')).sort()) {
    const code = file.replace(/\.json$/, '')
    const birds = read(`src/assets/data/i18n/${file}`).birds ?? {}
    const texts = pool.filter(({ card }) => String(birds[card.id]?.['Flavor text'] ?? '').trim())
    const machine = texts.filter(({ card }) => (birds[card.id].m ?? []).includes('Flavor text'))
    const named = pool.filter(({ card }) => String(birds[card.id]?.['Common name'] ?? '').trim())
    const own = ownOf(code, birds, pool)
    const anySentence = ownOf(code, birds, pool.map(bird => ({ ...bird, printed: bird.hint })))
    lines.push(row([code, texts.length, machine.length, named.length, anySentence.length, own.length, withSentence.length - own.length, none.length]))
  }
  writeFileSync(join(folder, 'LANGUAGES.tsv'), lines.join('\n') + '\n')
  console.log(`hints: ${pool.length} birds: ${withSentence.length} with a sentence (${withSentence.length - changed.length} as printed, `
    + `${changed.length} changed), ${none.length} without. The tables are in ${folder}.`)
}

/** The file's text for what `make()` gives: a bird a line. */
export const written = made => JSON.stringify(made, null, 1) + '\n'

// Started as a command, by whatever path: a path with a link in it is the same file, and is told so by where both lead.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const made = make()
  const text = written(made)
  const path = join(ROOT, FILE)
  const args = process.argv.slice(2)
  const count = `${Object.keys(made.hints).length} sentences, ${Object.keys(NO_SENTENCE).length} birds without one`
  if (args.includes('--check')) {
    let now = ''
    try { now = readFileSync(path, 'utf8') } catch { /* no file yet */ }
    if (now !== text) {
      console.error(`hints: ${FILE} is not what the card data and the language files make today. Run: node scripts/daily/hints.mjs`)
      process.exit(1)
    }
    console.log(`hints: ${FILE} is what the card data makes (${count}).`)
  } else {
    writeFileSync(path, text)
    console.log(`hints: wrote ${FILE} (${count}).`)
  }
  if (args.includes('--tables')) tables(args[args.indexOf('--tables') + 1])
}
