# The other plate of a card that has two

Where a better picture took the place of the plate a card had, the card has two plates.
One is in the pack.
The other is kept whole: its record under `replaced` in `../records.json`, and its files here.
`scripts/plates/swap-plate.py <card id>` exchanges the two, and run again it puts them back as they were.

- `<id>.webp`, `large/<id>.webp` and `masks/<id>.<name>.png` are the kept plate's picture, its larger picture and its masks, each the file that the kept record pins by its size and its SHA-256.
- `<id>.follows.tsv` lists the typed places of the tests and the counted sentences of the guides that go with one of the card's two plates, a row a place, with tabs between its five cells: `file`, `kind`, `what`, `better` and `had`.
  `what` says in words what the place counts.
  In a row of the kind `words`, `better` is how the place reads while the better picture is in the pack and `had` how it reads while the plate the card had is back; the script exchanges the one for the other where it stands in the file once.
  In a row of the kind `number`, `better` is a pattern with one group round a number of the file, and `had` is what is added to that number when the plate the card had comes back, and taken off again when the better picture does.
  `what`, `better` and `had` are each written as a JSON string.
  The script follows every row it can follow for certain and lists the others, with the file, the line and the words to put there.

No file of this folder is a file of the site: no build copies anything under `scripts/`, and `test/plates.test.mjs` and `tools/card-pages/replaced-plates.test.mjs` hold the pack's index, its credits and a build to that.
Nothing here is written by hand.
`../README.md` has the whole of it, under "A better picture in a plate's place, and the way back".
