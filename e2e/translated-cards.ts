import type { FileChange } from './made-up-languages'
import { languageFile, manyLanguages } from './made-up-languages'

// A German that says of some of its texts who wrote them, which no language of the build does: the
// build's German file with made-up texts laid over a few cards, each marked as a machine's (`m`) or
// as people's (`c`), and with German words for the note on such texts. One card of each kind:
//
//   machine    Blue-and-Yellow Macaw, which the build's German has no text of: its name is
//              Wikidata's, its power and its flavor text a machine's;
//   mixed      Common Cuckoo: name, power and flavor text printed, the appendix entry a machine's;
//   players    Baya Weaver: its flavor text translated by players, who are named;
//   listed     Vampire Ground-Finch, which the build's German has no text of: its name is a published
//              list's, credited to the list's publisher, and its other texts are English;
//   longest    Eurasian Eagle-Owl: all four texts not printed, which is the longest box a card has;
//   printed    Osprey, as the build has it: no mark;
//   bonus      Behaviorist: its condition and its explanatory text a machine's, name and points printed;
//   hummingbird  the first one, with a name from Wikidata.
//
// The texts are the tests' own. Nothing of this is a file of the site.

export const MACAW = 614
export const CUCKOO = 81
export const WEAVER = 361
export const OWL = 382
export const FINCH = 698
export const OSPREY = 182
export const BEHAVIORIST = 1002
export const HUMMINGBIRD = 2000

/**
 * The publisher of a published list of bird names, as a language file credits a name from the list:
 * the one such publisher the note knows (NAME_LISTS in translation-note.component.ts).
 */
export const PUBLISHER = 'Dansk Ornitologisk Forening, Navnegruppen'

export const TEXTS = {
  macaw: {
    name: 'Gelbbrustara',
    power: 'Schiebe 1 [card] aus deiner Hand unter diese Karte, um 1 Kolibri anzulocken.',
    flavor: 'Das schwarze Federmuster im Gesicht eines Gelbbrustaras ist einzigartig wie ein Fingerabdruck.',
  },
  cuckoo: { note: '[star]-Nester zählen für diesen Vogel als [bowl] und [ground].' },
  weaver: { flavor: 'Dieser gesellige Vogel webt bis zu 60 Nester in einen einzigen Baum.' },
  // Made up for the tests and no bird's name: no name of a list stands in a test.
  finch: { name: 'Listenfink' },
  // The owl's name, power and flavor text are the build's German ones, said here to be not printed.
  owl: {
    note: 'Dies ist eine Fähigkeit, bei der du dein Glück herausforderst: Nach jeder gezogenen [card] prüfst du, ob die Gesamtspannweite '
      + 'noch unter 110 cm liegt. Du darfst jederzeit aufhören, um das Gewonnene nicht zu verlieren.',
  },
  behaviorist: {
    condition: 'Für jede Spalte, in der Vögel mit 3 verschiedenen Fähigkeitsfarben liegen:',
    explanation: 'Vögel ohne Fähigkeit gelten als weiß.',
  },
  hummingbird: { name: 'Kolibri aus Wikidata' },
}

/** The German words of the note, of its button and of the footer's sentence: the tests' own. */
export const WORDS = {
  'About this translation': 'Über diese Übersetzung',
  // The page's own heading over an appendix entry, which is the note's label for that text.
  'Appendix entry': 'Anhang-Eintrag',
  Name: 'Name',
  'Power text': 'Fähigkeitstext',
  'Flavor text': 'Flavourtext',
  Condition: 'Bedingung',
  'Explanatory text': 'Erklärung',
  'machine translation': 'maschinelle Übersetzung',
  'the bird\'s usual name in this language, from Wikidata': 'der übliche Name des Vogels in dieser Sprache, von Wikidata',
  'the bird\'s name in this language, from {name}': 'der Name des Vogels in dieser Sprache, von {name}',
  'translated by players ({name})': 'von Spielern übersetzt ({name})',
  'A machine translated the texts named here, not the publisher. They may be wrong. When in doubt, the English text counts.':
    'Eine Maschine hat die hier genannten Texte übersetzt, nicht der Verlag. Sie können Fehler enthalten. Im Zweifel gilt der englische Text.',
  'The texts named here are not the publisher\'s. They may be wrong. When in doubt, the English text counts.':
    'Die hier genannten Texte stammen nicht vom Verlag. Sie können Fehler enthalten. Im Zweifel gilt der englische Text.',
  'The other texts on this card are from the printed edition.': 'Die anderen Texte dieser Karte stammen aus der gedruckten Ausgabe.',
  'Show the English text': 'Englischen Text zeigen',
  'Hide the English text': 'Englischen Text ausblenden',
  'Suggest a better translation': 'Bessere Übersetzung vorschlagen',
  'English original': 'Englisches Original',
  'Translated from the English ruling. The English text is the official one.':
    'Übersetzt aus der englischen Regelauslegung. Der englische Text ist der offizielle.',
  'It is shown here in a machine translation, which may be wrong.':
    'Sie wird hier in einer maschinellen Übersetzung gezeigt, die Fehler enthalten kann.',
  // eslint-disable-next-line max-len
  'Card names and texts come from the printed edition where one exists. Everything else is machine translation. Open a card: its {mark} says which texts.':
    'Kartennamen und Texte stammen aus der gedruckten Ausgabe, wo es eine gibt. Alles andere ist maschinell übersetzt. Öffne eine Karte: ihr {mark} sagt, welche Texte.',
}

/** What is laid over the build's German file. `words: false` leaves the note's words English. */
export const change = (words = true): FileChange => ({
  birds: {
    [MACAW]: {
      'English name': 'Blue-and-Yellow Macaw',
      'Common name': TEXTS.macaw.name,
      'Power text': TEXTS.macaw.power,
      'Flavor text': TEXTS.macaw.flavor,
      m: ['Power text', 'Flavor text'],
      c: { 'Common name': 'Wikidata' },
    },
    [CUCKOO]: { Note: TEXTS.cuckoo.note, m: ['Note'] },
    [WEAVER]: { 'Flavor text': TEXTS.weaver.flavor, c: { 'Flavor text': 'Vogelfreunde Köln' } },
    [FINCH]: { 'English name': 'Vampire Ground-Finch', 'Common name': TEXTS.finch.name, c: { 'Common name': PUBLISHER } },
    [OWL]: {
      Note: TEXTS.owl.note,
      m: ['Power text', 'Note'],
      c: { 'Common name': 'Wikidata', 'Flavor text': 'Vogelfreunde Köln' },
    },
    [HUMMINGBIRD]: { 'Common name': TEXTS.hummingbird.name, c: { 'Common name': 'Wikidata' } },
  },
  bonuses: {
    [BEHAVIORIST]: {
      Condition: TEXTS.behaviorist.condition,
      'Explanatory text': TEXTS.behaviorist.explanation,
      m: ['Condition', 'Explanatory text'],
    },
  },
  other: words ? WORDS : {},
})

/** The list of languages these tests show the build with: German shipped, as a wave would leave it. */
export const LIST = manyLanguages({ de: { state: 'shipped' } })

/** The German file the tests answer the site with. */
export const german = (words = true): { [code: string]: string } => ({ de: languageFile('de', change(words)) })
