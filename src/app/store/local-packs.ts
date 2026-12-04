import ExtraAssets from '../../assets/data/extra-assets.json'

/**
 * Picture packs that only a local build has.
 *
 * The public site has none. Its build starts at `src/main.ts`, which adds nothing here, so no
 * such pack is in its select, its bundle or its files. A local build that starts at another
 * entry file (`src/ai-pack/main.ts`) adds its pack before the app starts, and from then on the
 * pack is a choice of the "Bird display" select like the others.
 */
export interface LocalPack {
    /** What the `assetPack` cookie stores, and the folder's name: `assets/cards/birds-<value>/`. */
    value: string
    /** The pack's name in the select. */
    display: string
    /** The ids of the cards the pack has a picture for, as `extra-assets.json` lists them. */
    pictures: { [id: string]: boolean }
    /** What the dialog says when the pack is chosen, and the links under that. */
    note: string
    links: { text: string, href: string }[]
}

export const LOCAL_PACKS: LocalPack[] = []

/**
 * Adds a pack. To be called before the app starts: the select takes its list when it is built.
 * Returns a function that takes the pack out again, which is what a spec needs.
 */
export function addLocalPack(pack: LocalPack): () => void {
    const index: { [pack: string]: { [id: string]: boolean } } = ExtraAssets
    LOCAL_PACKS.push(pack)
    // The cards look up a pack's pictures in this index and nowhere else.
    index[pack.value] = pack.pictures
    return () => {
        LOCAL_PACKS.splice(LOCAL_PACKS.indexOf(pack), 1)
        delete index[pack.value]
    }
}
