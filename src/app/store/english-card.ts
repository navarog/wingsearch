import { BirdCard, BonusCard, notPrinted } from './app.interfaces'
import { birdCards } from './card-data'
import BonusCards from '../../assets/data/bonus.json'
import HummingbirdCards from '../../assets/data/hummingbirds.json'

// What a card says in English, whatever language the page is in: for the note on a card's texts
// that are not a printed edition's, which can show those texts in English and names the card by
// its English name on the form for a better translation.

let cards: Map<number, object> | null = null

/** The English text of one of a card's fields, by the card's id; nothing for a card or a field there is none of. */
export function englishText(id: number, text: string): string {
    // Made when it is first asked for: every visit loads this file, and few open such a note.
    cards ??= new Map<number, object>([...birdCards, ...HummingbirdCards, ...BonusCards].map(card => [card.id, card]))
    return String(cards.get(id)?.[text] ?? '')
}

/**
 * The card with every text that is not a printed edition's in English, in place. Those texts are
 * no longer among the card's translated ones, so whatever draws the card says of each that it is
 * English, as it does of a text the language never had. The printed texts stay as they are.
 */
export function withEnglish<Card extends BirdCard | BonusCard>(card: Card): Card {
    const named = notPrinted(card)
    if (!named.length)
        return card
    return {
        ...card,
        ...Object.fromEntries(named.map(text => [text, englishText(card.id, text)])),
        translated: card.translated.filter(text => !named.includes(text)),
    }
}
