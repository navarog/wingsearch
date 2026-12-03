# Browser tests

Two tools, both against the production build (`npm run build-pages`, served under `/wingsearch/`
exactly as GitHub Pages serves it), never against the dev server.

## Smoke tests

```bash
npm run build-pages
npm run test:e2e                 # Playwright, Chromium, desktop 1280x800 and phone 390x844
```

[smoke.spec.ts](smoke.spec.ts) checks that cards render; that a first visit shows the cookie
banner and sends nothing to an analytics host while it waits; that accepting requests the GA4 tag
exactly once (and once more on the next visit) and declining requests nothing, then or after a
reload; that a search finds Osprey and clearing it
restores the list, the brown-power filter removes it, a click opens the detail dialog, a
`/card/182` deep link opens it too, and switching to German translates the cards. Through
[fixtures.ts](fixtures.ts) every test also fails on an uncaught error, a console error, a failed
or 4xx/5xx request for the site's own files, or a request to an analytics host that got past the
block. The analytics hosts are aborted in every context; the accept test asserts the tag really
tried to load, so the block is what stopped it.

[back-forward.spec.ts](back-forward.spec.ts) opens a card from the grid, follows a link in one
of its rulings to another card and walks the history: bird to bird, bird to bonus card, from a card
opened straight from its address, and after closing the dialog. At every step the one open dialog
must show the card the address names; Back from the first card must close it onto the list with the
search kept, the scroll position kept and the tile that opened it focused.

[species-links.spec.ts](species-links.spec.ts) opens `/card/11` (American Robin) and checks the
links under the card art: eBird, All About Birds and Wikipedia, each with its exact address and
`target="_blank"` with `rel="noopener"`, and no request from the page to any of those three sites.

[fit-text.spec.ts](fit-text.spec.ts) opens five bonus cards (the longest explanation, the
longest with a percentage, the shortest, Anatomist, and Forest Population Monitor with its three
scoring lines) on a first visit, after a reload and from the grid, once their fonts have loaded.
Each fitted text must be the same size all three times, every line of text must lie inside its
box and the card (compared as rectangles, not `scrollHeight`), no text the fit shrank may still
fit two pixels larger, and the explanation and percentage must be at least 10px, except
Forest Population Monitor's percentage on a phone, which has 8px of card left.

[typo-search.spec.ts](typo-search.spec.ts) checks the note above the cards when a misspelt name is
guessed. [sentence-search.spec.ts](sentence-search.spec.ts) types `cheap wetland birds that tuck
cards` and checks the chips under the search box: that each is a button named `Filter understood:
Wetland. Remove.`, at least 44px tall on the phone and in view under the box; that removing one
leaves the other, searches the removed words as plain text and moves the focus; that Delete removes
one from the keyboard; and that a search which already finds cards gets no chips. Two tests are
about where the row stands: on the wide screen the first row of cards is where it was before the
chips appeared, on the phone it is below them; and twelve chips under the open filter panel, which
need 140px where the panel leaves 100px, end above the cards instead of on them. One removes the
last chip with a tap on the phone and with the mouse on the wide screen: the mouse leaves the focus
in the search box, the tap does not, because a phone opens its keyboard for a focused text box.

Set `E2E_PORT` to serve on another port (default 4173) and `E2E_SITE` to test another build.
In CI they run after the build, and the deploy job cannot start when they fail.

[pages-server.mjs](pages-server.mjs) is the server: files under `/wingsearch/` only, `index.html`
for directories, and `404.html` with status 404 for any path without a file, which is how
`/card/<id>` works on Pages. `node e2e/pages-server.mjs dist/wingsearch 4173` serves a build by
hand.

## Visual comparison

```bash
git worktree add ../wingsearch-base master
(cd ../wingsearch-base && npm ci && npm run build-pages)
npm run build-pages
npm run visual:diff -- ../wingsearch-base/dist/wingsearch dist/wingsearch visual-diff
```

[visual-diff.mjs](visual-diff.mjs) shoots the same twelve views in both builds, one after the
other in one browser, and writes `visual-diff/index.html` (base, head and the changed pixels side
by side), `summary.md` and `summary.json`. No baseline images are committed: shots taken on two
machines differ in font rasterization before anything has changed.

Each shot is the first screen of its view only (1280×800 or 390×844), not the whole page: a change
further down, such as in the footer or the cards below the fold, is not seen. "0 of 12 views changed"
means those twelve screens are identical, not that nothing changed.

The views are made repeatable by a fixed viewport, animations and transitions off, the caret
hidden, waiting for the network, fonts and every image, and shooting until two shots in a row
agree. A view that still differs is shot again, up to three times, and the closest pair is kept,
because the fitted text in a card occasionally settles one size smaller. Comparing a build with
itself reports 0 of 12 views changed.

On a pull request CI builds the base commit and the head, runs this, prints the table in the job
summary and uploads the report as the `visual-diff` artifact. It never fails the build.
