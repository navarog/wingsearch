import { AI_PACK } from './ai-pack'
import { LOCAL_PACKS } from '../app/store/local-packs'

// What the local build's pack says about itself. It is read here as data: importing it adds
// nothing to the select, which is what `add.ts` does, and only the local build's entry file
// reads that.
describe('the AI-made picture pack of a local build', () => {
    it('is not added by being read', () => {
        expect(LOCAL_PACKS).not.toContain(AI_PACK)
    })

    it('says in the select that the pictures are AI-made', () => {
        expect(AI_PACK.display).toBe('AI-made (Stable Diffusion)')
    })

    it('says in its dialog that they are AI-made and part of a local build only', () => {
        expect(AI_PACK.note).toContain('These pictures are AI-made')
        expect(AI_PACK.note).toContain('Stable Diffusion')
        expect(AI_PACK.note).toContain('The public site does not show them.')
        expect(AI_PACK.note).toContain('this local build only')
    })

    // The dialog's link to the scripts used to lead to a folder that has moved.
    // test/ai-pack.test.mjs checks that the folder named here is in the repository.
    it('links to the scripts where they are', () => {
        expect(AI_PACK.links.map(link => link.href)).toContain(
            'https://github.com/navarog/wingsearch/tree/master/scripts/images/ai-bird-art')
    })

    it('keeps the cookie value and the folder the pack always had', () => {
        expect(AI_PACK.value).toBe('diffusion')
        expect(Object.keys(AI_PACK.pictures).length).toBeGreaterThan(0)
        expect(Object.values(AI_PACK.pictures).every(listed => listed === true)).toBe(true)
    })
})
