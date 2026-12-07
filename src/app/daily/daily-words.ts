import type { Phrases } from '../phrase'

/**
 * Every sentence the puzzle page shows, in English. Each goes through the site's translation
 * (`TranslatePipe`) and is a row of the `Other` sheet of the translation workbooks, so a
 * translator sees it; where a language has no translation yet the English stands, and the element
 * that shows it says that it is English (`w.english()` of daily-translate.ts).
 * `test/daily-words.test.mjs` fails when one of these has no row.
 *
 * `{n}` and the like are filled in after the translation, so a translator keeps them as they are.
 * This file imports nothing but a type, which is gone before the file runs, so that test can read
 * it as it is. `satisfies Phrases` is what tells test/interface-words.test.mjs that the table's
 * strings are texts handed to the lookup.
 */
export const WORDS = {
  // The line under the puzzle's name, which says what the puzzle is. The name itself is not here:
  // it is `DAILY_NAME` of daily-route.ts, the same in every language.
  heading: 'Guess today\'s bird',
  number: 'No. {n}',
  allCards: 'All cards',
  howToPlay: 'How to play',
  howToPlayName: 'How to play {name}',
  results: 'Your results',
  resultsShort: 'Results',
  close: 'Close',

  guessLabel: 'Name a bird',
  guessPlaceholder: 'Type a bird\'s name',
  guessButton: 'Guess',
  noSuchBird: 'No bird by that name',
  pickFromList: 'Pick a bird from the list.',
  guessOf: 'Guess {n} of {limit}',
  start: 'Type any Wingspan bird to start. Seven tiles show how close it is to today\'s bird.',
  yourGuesses: 'Your guesses',
  newDay: 'A new day, a new bird.',

  clue: {
    habitat: 'Habitat', food: 'Food', nest: 'Nest', wingspan: 'Wingspan', points: 'Points', eggs: 'Eggs', power: 'Power',
  },
  habitat: { forest: 'forest', grassland: 'grassland', wetland: 'wetland' },
  food: {
    invertebrate: 'invertebrate', seed: 'seed', fish: 'fish', fruit: 'fruit', rodent: 'rodent', nectar: 'nectar',
    wild: 'any food', none: 'no food',
  },
  nest: { bowl: 'bowl', cavity: 'cavity', ground: 'ground', platform: 'platform', wild: 'star', none: 'no nest' },
  power: { brown: 'brown', white: 'white', pink: 'pink', teal: 'teal', yellow: 'yellow', none: 'no power' },
  cm: '{n} cm',
  flightless: 'flightless',
  verdict: {
    hit: 'A match.',
    part: 'Partly: some in common.',
    miss: 'No match.',
    closeLarger: 'Close. The answer\'s is larger.',
    closeSmaller: 'Close. The answer\'s is smaller.',
    larger: 'The answer\'s is larger.',
    smaller: 'The answer\'s is smaller.',
    closeMore: 'Close. The answer has more.',
    closeFewer: 'Close. The answer has fewer.',
    more: 'The answer has more.',
    fewer: 'The answer has fewer.',
  },
  guessNumber: 'Guess {n}',
  guessesLeft: '{n} guesses left.',
  oneGuessLeft: 'One guess left.',
  twin: 'Same clues, another bird',
  todaysBird: 'Today\'s bird',
  // What the button of a guess's row is called, which holds the bird's picture, and the day's bird's
  // card in the reveal: either opens the bird's card.
  openCard: 'Open the card of {bird}',
  // The way back in the bar of a card that was opened from a row. {name} is the puzzle's name.
  backTo: 'Back to {name}',

  legend: 'What the tiles say',
  legendHit: 'the same as today\'s bird',
  legendPart: 'some habitats or foods in common',
  legendClose: 'close: the answer\'s number is a little larger or smaller',
  legendFar: 'the answer\'s number is larger or smaller',
  legendMiss: 'no match',

  hints: 'Hints',
  hintLater: 'You can ask for a hint after {n} guesses.',
  hintShow: 'Show a hint',
  hintSet: 'Today\'s bird is from: {set}',
  hintLetter: 'Its name begins with “{letter}”.',
  set: {
    core: 'Base game', european: 'European expansion', oceania: 'Oceania expansion', asia: 'Asia', americas: 'Americas expansion',
  },
  giveUp: 'Give up',
  giveUpSure: 'Give up and see the bird?',
  giveUpYes: 'Yes, show it',
  giveUpNo: 'Keep guessing',

  solvedIn: 'Solved in {n}!',
  outOfGuesses: 'Out of guesses',
  gaveUp: 'Not this time',
  share: 'Share',
  shareSays: 'What is shared: the squares, the number of the puzzle and the link. No names and no clues.',
  sharedDone: 'Shared.',
  copied: 'Copied. Paste it wherever you like.',
  shareFailed: 'Could not copy. Select the text below and copy it.',
  shareText: 'The text to share',
  // The one line of words in the text that is shared (daily-share.ts), after its lamp.
  shareHint: '1 hint',
  shareHints: '{n} hints',
  nextBird: 'Next bird in {h} h {m} min',

  played: 'Played',
  won: 'Won',
  streak: 'Streak',
  bestStreak: 'Best streak',
  guessesPerWin: 'Guesses per win',
  keptHere: 'Your results and streak are kept in this browser, whatever you answered about cookies.',
  // What Analytics is told, for a visitor who accepted: the six events of daily-page.component.ts.
  // An event or a parameter more makes this sentence untrue; change the two together.
  counted: 'If you accepted cookies, Google Analytics counts that you opened the day\'s puzzle, the number of each guess, '
    + 'and whether you solved it, gave up or shared it. It is never sent a bird\'s name or anything you typed.',
  // What the count without cookies is told of a game, for every visitor: the two requests of
  // CountService.birdle. Shown only while the site has a views address (see count.service.ts).
  // Two lines of the how-to-play sheet on a phone 390px wide, which then still shows all it says
  // on a screen 844px tall: a longer sentence is a third line, and the sheet's last line is cut.
  countedAll: 'Every game is counted without cookies at its start and its end, with the puzzle\'s number alone.',
  notKept: 'This browser does not let the page keep anything, so your results and streak last only until the page is closed.',
  clear: 'Clear my results',
  clearSure: 'Clear every result and the streak?',
  clearYes: 'Yes, clear',
  clearNo: 'Keep them',
  cleared: 'Cleared.',

  helpGoal: 'Guess the bird of the day in {limit} guesses. Type a name and pick the bird from the list.',
  helpTiles: 'Each guess gets seven tiles that compare it with today\'s bird: '
    + 'habitat, food, nest, wingspan, points, eggs and power colour.',
  helpClose: 'Close is within 10 cm, 1 point or 1 egg. You can ask for a hint after {a} guesses and for another after {b}.',
  helpDay: 'Everyone gets the same bird, and a new one arrives at your midnight. It is from the base game or an expansion: '
    + 'promo-pack birds can be guessed but are never the answer.',
  helpTwins: 'Two birds share every clue. A guess that matches on everything and is not today\'s bird says so.',
  helpStart: 'Start guessing',
} satisfies Phrases

/** The sentence that says how a game ended: `won`, `lost` or `gave` (up). */
export const endWords = (result: string): string =>
  result === 'won' ? WORDS.solvedIn : result === 'lost' ? WORDS.outOfGuesses : WORDS.gaveUp

/** Fills `{name}` places of a sentence. */
export const fill = (text: string, values: Record<string, string | number> = {}): string =>
  text.replace(/\{(\w+)\}/g, (place, name) => name in values ? String(values[name]) : place)
