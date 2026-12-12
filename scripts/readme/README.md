# scripts/readme

The front [README](../../README.md) shows two pictures of the site, files of [docs/readme](../../docs/readme):
the top of a bird's page (its head, its card, painted with the bird's plate, and what the card says) and, further down the same page, the map of recorded sightings.
[pictures.mjs](pictures.mjs) makes both from a build of the site.

```bash
npm run build-pages
node scripts/readme/pictures.mjs          # writes docs/readme/card-and-plate.png and docs/readme/sightings-map.png
```

Run it by hand when the site's look has changed, look at the two pictures, and commit them. No build and no test runs it.

- **It draws nothing.**
  It opens the bird's page in the browser the tests use (`npx playwright install chromium`, once), as a visitor who has chosen nothing and has declined the cookie question, and saves two parts of the page as the browser paints them.
- **It asks no other host for anything.**
  The build is served by the tests' own server, `e2e/pages-server.mjs`; every request to another host is refused, and the script fails if the page tried one.
- **The bird is the American Crow** (`BIRD` in the script, by its English name).
  Its plate is in the public domain on a ground of its own and its scan is under no licence; it has the part "The bird" and a map of recorded sightings.
  [docs/credits.md](../../docs/credits.md#the-pictures-on-the-front-page) and the README's captions name the bird, the plate's artist and the map's own credit:
  another bird is a change of those lines too, and its plate has to be one whose credit names no licence.
- **A picture is 1,344 pixels wide**, and the README shows it 672 wide, so that it is sharp on a screen with two device pixels to a CSS pixel.
  Each is kept under 400,000 bytes.

[check.mjs](check.mjs) is of another kind: `npm run test:data` runs it (`test/readme.test.mjs`).
It holds the README and the two pages beside the pictures, `docs/plates.md` and `docs/credits.md`, to what GitHub is known to show:
every picture is a file of the repository and no wider than twice the width it is shown at, every relative link leads to a file and to a heading of it,
no heading stands twice, and the HTML in them is of a short list of tags and attributes.

It reads a line at a time, and what it cannot read that way is a fault, so that nothing is passed because it was not seen:

- **A picture is an `<img>` with its `src`, `alt` and `width`, whole on one line.**
  Every `![` is a fault, also inside a link, which is how a badge is written, and with its address in a list of references.
- **A link's address stands where the link stands.**
  A list of references (`[name]: address`) is a fault, and so is a link whose words or whose address are on another line.
- **A tag is whole on one line**, with every value between quotes and no `<` or `>` in a value.
  A `<source>` of a `<picture>` is held as an `<img>` is, to the width of the `<img>` that follows it.
- **Code is written in its plainest forms**: a span as one backtick, words, one backtick, and a block as a line of three backticks, its lines and a line of three backticks, with nothing before the backticks, no space either.
  What is quoted as code is not read as markup, and the check is written to take nothing for code that GitHub might draw: two backticks in a row, a backtick after a backslash, a block opened by tildes or some spaces in, and a block straight after a line of HTML are faults.
  In a block of HTML (a line that begins with a tag, and the lines after it up to a blank one) nothing is code to GitHub, and a tag between backticks there is read as a tag.

It is no reader of Markdown as GitHub's is: it takes more for markup than GitHub does, which is a fault too many.
It was tried on the forms its test plants and against no reader of GitHub's own, so a form that nobody thought of can still pass.

```bash
node scripts/readme/check.mjs             # says what it counted; ends with an error on a fault, and names it
```
