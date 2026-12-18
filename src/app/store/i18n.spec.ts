import { appReducer, initialState } from './app.reducer'
import * as appActions from './app.actions'
import { AppState, BirdCard, notPrinted, writerOf } from './app.interfaces'
import { hasMachineText } from './machine-texts'
import DeJson from '../../assets/data/i18n/de.json'
import DaJson from '../../assets/data/i18n/da.json'
import EsJson from '../../assets/data/i18n/es.json'
import FrJson from '../../assets/data/i18n/fr.json'
import JaJson from '../../assets/data/i18n/ja.json'
import LtJson from '../../assets/data/i18n/lt.json'
import NlJson from '../../assets/data/i18n/nl.json'
import PlJson from '../../assets/data/i18n/pl.json'
import PtBrJson from '../../assets/data/i18n/pt-BR.json'
import TrJson from '../../assets/data/i18n/tr.json'
import UkJson from '../../assets/data/i18n/uk.json'
import FiJson from '../../assets/data/i18n/fi.json'
import ItJson from '../../assets/data/i18n/it.json'
import SrJson from '../../assets/data/i18n/sr.json'
import SvJson from '../../assets/data/i18n/sv.json'
import EtJson from '../../assets/data/i18n/et.json'
import IdJson from '../../assets/data/i18n/id.json'
import LvJson from '../../assets/data/i18n/lv.json'
import NbJson from '../../assets/data/i18n/nb.json'
import RoJson from '../../assets/data/i18n/ro.json'
import CsJson from '../../assets/data/i18n/cs.json'
import HuJson from '../../assets/data/i18n/hu.json'
import PtPtJson from '../../assets/data/i18n/pt-PT.json'
import BgJson from '../../assets/data/i18n/bg.json'
import ElJson from '../../assets/data/i18n/el.json'
import KoJson from '../../assets/data/i18n/ko.json'
import ZhHansJson from '../../assets/data/i18n/zh-Hans.json'
import ZhHantJson from '../../assets/data/i18n/zh-Hant.json'
import ThJson from '../../assets/data/i18n/th.json'
import HiJson from '../../assets/data/i18n/hi.json'
import Today from '../../../test/languages-today.json'

/**
 * The contract between the builder of the language files (scripts/i18n/build.mjs, which makes them
 * of the translation memory) and `setLanguage`.
 *
 * app.reducer.spec.ts covers the *behaviour* of a language change with a hand-written payload, which
 * is the right way to test the merge rules but says nothing about whether the committed files
 * still have the shape those rules expect. That shape is not obvious: the spreadsheets carry columns
 * the app never reads and the builder drops some of them, blank cells arrive as `null` rather than
 * missing, and the app is expected to keep working for a language that has translated a tenth of the
 * cards. A file regenerated with a column renamed, or a `NaN` written where a `null` was expected,
 * would leave every spec in the suite passing and every card in that language English.
 *
 * German and Dutch, because their workbooks fail differently: the German one has most of the base game
 * and none of the newer expansions, the Dutch one has the Americas rows a contributor added and blanks
 * elsewhere.
 */
describe('the committed i18n files', () => {

    const allExpansions = () => ({
        core: true, european: true, oceania: true, asia: true, americas: true,
    })

    const translate = (payload: any, language: string): AppState =>
        appReducer(initialState, appActions.setLanguage({ payload, language, expansion: allExpansions() } as any))

    const bird = (state: AppState, id: number): BirdCard =>
        state.birdCards.find(card => card.id === id)

    // Both files, but not by iterating the directory: an import is resolved at build time, and a spec
    // that silently covers nothing when a file is renamed is worse than one that fails to compile.
    const files: [string, string, any][] = [['de', 'German', DeJson], ['nl', 'Dutch', NlJson]]

    files.forEach(([lang, name, json]) => describe(`${name} (${lang}.json)`, () => {

        it('has the five sections the reducer reads', () => {
            expect(Object.keys(json).sort()).toEqual(['birds', 'bonuses', 'goals', 'other', 'parameters'])
        })

        it('keys birds and bonuses by card id', () => {
            const state = translate(json, lang)
            const ids = new Set(state.birdCards.map(card => card.id))

            expect(Object.keys(json.birds).every(id => ids.has(Number(id)))).toBe(true)
            expect(Object.keys(json.bonuses).every(id => Number(id) >= 1000 && Number(id) <= 1060)).toBe(true)
        })

        it('translates every bird whose Common name is filled in', () => {
            const state = translate(json, lang)
            const filled = Object.entries<any>(json.birds)
                .filter(([, v]) => v['Common name'] && String(v['Common name']).trim())

            expect(filled.length).toBeGreaterThan(100)
            expect(filled.filter(([id, v]) =>
                bird(state, Number(id))['Common name'] !== String(v['Common name']).trim()))
                .toEqual([])
        })

        // Blank cells arrive as JSON `null` (the builder writes a field without a text so), and the merge skips them
        // key by key -- so a bird with a translated name but no translated power text keeps the
        // English power text rather than losing it.
        it('falls back per field, not per card', () => {
            const state = translate(json, lang)
            const halves = Object.entries<any>(json.birds).filter(([, v]) =>
                v['Common name'] && !v['Power text'])

            expect(halves.length).toBeGreaterThan(0)
            expect(halves.filter(([id]) => {
                const card = bird(state, Number(id))
                return card['Power text'] !== initialState.birdCards.find(c => c.id === Number(id))['Power text']
            })).toEqual([])
        })

        // The four name-matching bonus cards are per-language data, not translations: the reducer
        // copies the flag across even when it is null, because a bird that is an Anatomist in English
        // need not be one here. See issue #38.
        it('carries the bonus-card flags as written, including their absence', () => {
            const state = translate(json, lang)
            const flagged = Object.entries<any>(json.birds).filter(([, v]) => v.Anatomist)

            expect(flagged.every(([id]) => bird(state, Number(id)).Anatomist)).toBe(true)
        })

        it('translates the static UI strings through `other`', () => {
            const state = translate(json, lang)

            expect(Object.keys(state.translatedContent).length).toBeGreaterThan(0)
            expect(Object.values<any>(state.translatedContent).every(v => 'Translated' in v)).toBe(true)
        })

        // Dropped by the notebook because nothing reads them; asserted so that re-adding them is a
        // deliberate change and not an accident of editing a spreadsheet.
        it('does not ship the columns that only identify a row', () => {
            const anyBird = Object.values<any>(json.birds)[0]

            expect('Expansion' in anyBird).toBe(false)
            expect('Scientific name' in anyBird).toBe(false)
            expect('English name' in anyBird).toBe(true)
        })
    }))

    /**
     * The one thing these files can get wrong that nothing else would notice.
     *
     * Card ids are the sorted row position of wingspan-card-list.xlsx, so they move when the sort
     * does, and the translation spreadsheets are maintained by hand and do not follow. Five Oceania
     * birds were off by one in all eleven languages for as long as Oceania has been in the app --
     * `Kākāpō` sorts after `Korimako` in the card data but before it in the sheets -- so a German
     * player looking up Kea read Kākāpō's name, power text and flavour text. Everything about the
     * app was working: the file is keyed by id, and every id in it existed.
     *
     * `English name` is in these files precisely so this is checkable, and it is checked here rather
     * than only in scripts/transform/sync-i18n-sheets.py because that script is maintainer tooling
     * that CI never runs, and it is the generated JSON that reaches a player.
     */
    describe('every language file', () => {

        // A language that joins the site gets its import above and its line here.
        const all: [string, any][] = [
            ['de', DeJson],
            ['da', DaJson],
            ['es', EsJson],
            ['fr', FrJson],
            ['ja', JaJson],
            ['lt', LtJson],
            ['nl', NlJson],
            ['pl', PlJson],
            ['pt-BR', PtBrJson],
            ['tr', TrJson],
            ['uk', UkJson],
            ['fi', FiJson],
            ['it', ItJson],
            ['sr', SrJson],
            ['sv', SvJson],
            ['et', EtJson],
            ['id', IdJson],
            ['lv', LvJson],
            ['nb', NbJson],
            ['ro', RoJson],
            ['cs', CsJson],
            ['hu', HuJson],
            ['pt-PT', PtPtJson],
            ['bg', BgJson],
            ['el', ElJson],
            ['ko', KoJson],
            ['zh-Hans', ZhHansJson],
            ['zh-Hant', ZhHantJson],
            ['th', ThJson],
            ['hi', HiJson],
        ]

        it('are the files of every language the list has but English', () => {
            expect(all.map(([lang]) => lang).sort()).toEqual(Object.keys(Today.languages).sort())
        })

        // A card that a file has no entry for is the English card. Which cards a language covers is
        // up to its translators, and a language that a translation run has gone through covers
        // them all, so this is asked of every file, and that some file leaves a card out at all is
        // asked once: the fall-through has to be exercised.
        all.forEach(([lang, json]) => it(`leaves a bird that ${lang}.json has no entry for in English`, () => {
            const state = translate(json, lang)
            const untouched = state.birdCards.filter(card => !json.birds[String(card.id)])
            const english = new Map(initialState.birdCards.map(card => [card.id, card['Common name']]))

            const changed = untouched.filter(card => !card['Common name'] || card['Common name'] !== english.get(card.id))
            expect(changed.map(card => card.id)).toEqual([])
        }))

        it('have a language that leaves birds out, so that the fall-through to English is exercised', () => {
            const leavesOut = all
                .filter(([, json]) => initialState.birdCards.some(card => !json.birds[String(card.id)]))
                .map(([lang]) => lang)

            expect(leavesOut.length).toBeGreaterThan(0)
        })

        all.forEach(([lang, json]) => it(`keys ${lang}.json by the id each card actually has`, () => {
            const misfiled = Object.entries<any>(json.birds)
                .filter(([, row]) => row['English name'])
                .filter(([id, row]) => {
                    const card = initialState.birdCards.find(c => c.id === Number(id))
                    return !card || card['Common name'] !== row['English name']
                })
                .map(([id, row]) => `${id} is ${row['English name']} here`)

            expect(Object.keys(json.birds).length).toBeGreaterThan(0)
            expect(misfiled).toEqual([])
        }))

        all.forEach(([lang, json]) => it(`keys ${lang}.json's bonus cards the same way`, () => {
            const misfiled = Object.entries<any>(json.bonuses)
                .filter(([, row]) => row['English name'])
                .filter(([id, row]) => {
                    const card = initialState.bonusCards.find(c => c.id === Number(id))
                    return !card || card['Bonus card'] !== row['English name']
                })
                .map(([id, row]) => `${id} is ${row['English name']} here`)

            expect(misfiled).toEqual([])
        }))

        // The note on a card's page and the sentence in the footer are for texts that no printed
        // edition has. A file that holds printed texts and the translators' own labels alone gives
        // no card the mark and no footer the sentence; a file that a machine has translated texts
        // of gives both. Which of the two a language is today is said by name in
        // test/languages-today.json (`machineTexts`), so a file that gains such a text, or loses
        // them all, fails here until that line says so: from then on the language shows both.
        const texts = Today.languages as { [lang: string]: { machineTexts: boolean } }

        all.filter(([lang]) => !texts[lang].machineTexts).forEach(([lang, json]) =>
            it(`has in ${lang}.json no text that is not a printed edition's: no card gets a mark`, () => {
                const state = translate(json, lang)
                const marked = [...state.birdCards, ...state.bonusCards].filter(card => notPrinted(card).length).map(card => card.id)

                expect(marked).toEqual([])
                expect(hasMachineText({ app: state })).toBe(false)
            }))

        all.filter(([lang]) => texts[lang].machineTexts).forEach(([lang, json]) =>
            it(`has in ${lang}.json texts that a machine translated: their cards get the mark, and the footer its sentence`, () => {
                const state = translate(json, lang)
                const cards = [...state.birdCards, ...state.bonusCards]
                const machine = cards.filter(card => notPrinted(card).some(text => writerOf(card, text)?.by === 'machine'))

                expect(machine.length).toBeGreaterThan(0)
                expect(hasMachineText({ app: state })).toBe(true)
                // Every text of a bird that the file says a machine translated is named on the bird.
                const unnamed = Object.entries<any>(json.birds).flatMap(([id, row]) => (row.m ?? [])
                    .filter((text: string) => row[text] && !notPrinted(bird(state, Number(id))).includes(text))
                    .map((text: string) => `${id} ${text}`))
                expect(unnamed).toEqual([])
            }))
    })
})
