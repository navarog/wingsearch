import { LocalPack } from '../app/store/local-packs'
import Pictures from './pictures.json'

/**
 * The pictures Bastian made with Stable Diffusion, an AI model: `src/assets/cards/birds-diffusion/`.
 *
 * The public site does not have them. Stonemaier Games' page of fan projects, which lists this
 * site, allows no AI-generated content, so nothing in this folder is part of the public build:
 * nothing outside the folder reads it, and only a build with the `ai-pack` configuration starts
 * at `main.ts` beside this file and copies the pictures (`npm run start:ai-pack`,
 * `npm run build:ai-pack`).
 * The name in the select says what the pictures are.
 */
export const AI_PACK: LocalPack = {
    value: 'diffusion',
    display: 'AI-made (Stable Diffusion)',
    pictures: Pictures.diffusion,
    note: 'These pictures are AI-made: Bastian created them with the Stable Diffusion model 🤖 '
        + 'The public site does not show them. They are part of this local build only.',
    links: [
        {
            text: 'See this post for more info how to do that.',
            href: 'https://www.linkedin.com/posts/bastiandegroot_wingspan-stablediffusion-mixtral-activity-7162862736735993856-KPRq',
        },
        {
            text: 'The scripts to do this are in the repository on GitHub.',
            href: 'https://github.com/navarog/wingsearch/tree/master/scripts/images/ai-bird-art',
        },
    ],
}
