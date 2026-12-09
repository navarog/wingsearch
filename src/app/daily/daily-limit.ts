/**
 * How many guesses a game of Birdle has: the one number of the game that the list's first load
 * holds. The count without cookies (count.service.ts) names a guess by its number and takes none
 * past this one, and that service is part of the first load. Everything else of the game hangs
 * off the puzzle's own page, which is loaded when it is opened (daily-clues.ts says where the
 * number comes from).
 */
export const GUESS_LIMIT = 8
