## Contributing

[fork]: /fork
[pr]: /compare
[style]: https://standardjs.com/

Hi there! I am thrilled that you'd like to contribute to this project. Your help is essential for keeping it great.

## Setting up the environment

1. [Fork][fork] and clone the repository.
1. Configure and install the dependencies: `npm install` (you need to have node.js installed, I use v14.17.4).
1. Run the project with `npm run start`

The project is built using Angular 9 and NgRx 10. Check the official guides if you need help.

To edit the data ([i18n](./i18n) or the [Wingspan card list](./scripts/transform/wingspan-card-list.xlsx)), python is required to transform it to the json files. Install the dependencies with `python3 -m pip install -r scripts/requirements.txt`, then run the notebook for the data you changed:

```bash
scripts/transform/run.py json-transformer   # card list
scripts/transform/run.py language-to-json   # i18n
```

They write straight into [src/assets/data](./src/assets/data/) — commit that JSON alongside the spreadsheet change. Open the notebooks in Jupyter instead if you would rather step through them. See [scripts/README.md](./scripts/README.md) for what else lives there.

## Bird pictures

The public site shows the birds as silhouettes ([src/assets/cards/birds](./src/assets/cards/birds)), as Robbie's hand-drawn pictures ([src/assets/cards/birds-robbie](./src/assets/cards/birds-robbie)) or as plates from old bird books that are in the public domain ([src/assets/cards/birds-plates](./src/assets/cards/birds-plates), see [scripts/plates](./scripts/plates/README.md)). The choice is the "Bird display" select, which the filter panel shows while the search text is `images`.

The repository also holds a pack of AI-made pictures ([src/assets/cards/birds-diffusion](./src/assets/cards/birds-diffusion), made with Stable Diffusion by the scripts in [scripts/images/ai-bird-art](./scripts/images/ai-bird-art)). It is for local builds only. Stonemaier Games' [page of fan projects](https://stonemaiergames.com/games/wingspan/wingspan-fan-creations/), which lists this site, says: "No AI-generated content of any kind is allowed." So the build that is published leaves the pack out: none of its pictures, and no entry in the select. To see it on your own machine:

```bash
npm run start:ai-pack   # the dev server, with the pack as one more choice: "AI-made (Stable Diffusion)"
npm run build:ai-pack   # a production build with the pack, in dist/wingsearch-ai-pack
```

Do not run either of them in a workflow: `npm run test:data` fails on that. And do not copy a picture of that pack into another folder: `npm run test:data` fails on a copy anywhere under `src`, and `npm run test:pages` on one that reached the build.

## Submit a pull request
1. Make your change, add tests, and make sure the tests still pass.
1. Make sure to test the app locally.
1. Create a new branch: `git checkout -b my-branch-name`.
1. Push to your fork and [submit a pull request][pr].
1. Pat your self on the back and wait for your pull request to be reviewed and merged.
