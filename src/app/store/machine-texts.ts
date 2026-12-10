import { createSelector } from '@ngrx/store'
import { AppState } from './app.interfaces'

/**
 * Whether the language in use has a text that a machine translated: on a card, or among the site's
 * own words. The language's file says so of each such text (`m`), and the reducer carries that onto
 * the cards. The footer has a sentence about those texts, and shows it only then.
 */
export const hasMachineText = createSelector(
    ({ app }: { app: AppState }) => app.birdCards,
    ({ app }: { app: AppState }) => app.bonusCards,
    ({ app }: { app: AppState }) => app.translatedContent,
    (birds, bonuses, words) => birds.some(card => card.m?.length > 0)
        || bonuses.some(card => card.m?.length > 0)
        || Object.values(words ?? {}).some(row => row?.m === true)
)
