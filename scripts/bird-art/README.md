# Bird art sent by players

`bird-art.mjs` is the maintainer's tool for a picture of a bird that a player sent through the
"Bird art" issue form (`.github/ISSUE_TEMPLATE/bird-art.yml`, see "The form" below). It makes the
part of the review that can be measured, and it is the only way a picture gets into the
community pack:

- `src/assets/cards/birds-community/<card id>.webp`, the picture as the site serves it;
- `src/assets/data/community-art.json`, its credit record, by card id.

The credit file is the record and the index at once: a card has a community picture exactly when
its id is a key of `pictures`. The site's other pack, the hand-drawn one, is listed in
`extra-assets.json`, which is part of the app's bundle; this pack is not listed there, because
whatever shows one of its pictures has to show the credit too and so has this file in hand, and a
second list could only disagree with it.

Nothing here runs in a build or on the site. It needs Node 22, `npm ci`, and the browser the
smoke tests use (`npx playwright install chromium`): the repository has no library that reads a
JPEG or writes a WebP, and it has that browser, so the browser decodes and encodes. `preview`
also needs a build of the site (`npm run build-pages`).

**Every command works on local files and asks no server for anything.** The browser is started so
that no host name resolves, every request a page attempts is refused, and a command fails if one
was attempted.

**The browser runs in Chromium's sandbox where that starts.** A picture from a stranger is
decoded by the browser, and the sandbox is what would confine a fault in a decoder: without it,
such a fault runs as the person at the keyboard. Where the sandbox does not start (as root, in
most containers, on a system that does not let a program make namespaces of its own) the browser
is started without it, and `check`, `import` and `preview` say so in their first line, before
the browser is handed the file. So the line is there whatever becomes of the file: for a picture
that is reviewed, and for a file the browser cannot decode, which the command then refuses.
Read a stranger's file on a machine where that line does not appear.

## One submission

Get the issue's text and the upload yourself; the script never fetches. The address of the upload
is in the issue's text, under "Your picture", and is a stranger's data: it should begin with
`https://github.com/user-attachments/assets/`. Row 10 of `check` prints the address it found
there, or says that the box holds no upload or more than one.

```bash
gh issue view 123 --json body --jq .body > /tmp/issue-123.md
# save the upload with the tool you fetch files with, under the kind of file it is, for example
curl -fL -o /tmp/issue-123.png 'https://github.com/user-attachments/assets/...'

node scripts/bird-art/bird-art.mjs check /tmp/issue-123.png --issue-body /tmp/issue-123.md
node scripts/bird-art/bird-art.mjs preview /tmp/issue-123.png --card 182 --out /tmp/preview-182.png
node scripts/bird-art/bird-art.mjs import /tmp/issue-123.png --issue 123 --issue-body /tmp/issue-123.md --date 2026-12-01
```

Then `npm run test:data`, look at the diff (one `.webp`, one record), and open the pull request.

## The commands

| Command | What it does |
|---|---|
| `check <picture> --issue-body <file>` | Reads the form's answers from the issue's text, finds the card, and prints rows 1, 2, 3, 4, 5 and 10 of the review. Writes nothing. |
| `import <picture> --issue <n> --issue-body <file>` | Runs the check; if no row fails, takes a plain background out, fits the picture to the pack's size, and writes the WebP and its record in one step. |
| `preview <picture> --card <id>` | One PNG of the picture on that card as a panel of the built site draws it (`--build`, default `dist/wingsearch`; `--out`, else a new folder of the system's temporary one, which the command names: never the checkout). |
| `remove <id>` | A take-down: the picture and its record go in one step. |
| `rename <id> --name <text>` | Changes the name on the record; `--link <address>` or `--no-link` changes the link. The picture is not touched. |

Options of `check` and `import`: `--card <id>` says which card when the form's name is misspelt
or two cards share it (it never overrules a name the site knows); `--title <text>` is the
issue's title, read only for a `card <id>` or a `.../card/<id>` in it. The form's own "Number
of the bird's page on Wingsearch" is read the same way and comes after `--card` and before the
title: it picks between two cards of one name, and a number that names another bird than
"Which bird?" is refused. Of `import` alone:
`--date YYYY-MM-DD`, the day the form was sent (today if left out, and the script says so);
`--swap`, see below; `--accept 2,4,5`, see the rows. `--checkout <dir>` makes any command read
and write another checkout than the one the script is in, which is how the tests keep out of
the repository.

It ends with **0** when it did what was asked, **1** when a row of the review failed (nothing is
written), **2** when it refuses, with a sentence that says why, and 3 for a fault of its own.

**It never overwrites.** A bird that has a picture keeps it: a second one is refused, and the
first stays unless the owner decides a swap. `import --swap` then takes the old picture and its
record out and puts the new ones in, in the same step.

## The rows

A submission is reviewed in ten rows. The script makes six of them and keeps their numbers. The
other four are for a person, or rest on the artist's statements, and the script says nothing
about them: the right species (6), not a copy or tracing of the card's art (7), not copied from
another artist or from someone else's photograph (8), own work and no AI tool (9). For rows 7
to 9 the form asks the artist for the three ticked statements and for nothing else; judging them
is the maintainer's.

| Row | The script measures | pass / FAIL / for the eye |
|---|---|---|
| 1 The file | PNG or JPEG by its content, upright (a camera's note to turn the picture is followed), 2 wide by 3 tall within 3%, at least 900 x 1350 | FAIL when not |
| 2 Clear of the card's print | Where the drawing lies, and how much of it is under the boxes that card kind prints over a picture (name, habitat or group box, power) or cut off by the card's edge | FAIL above 3% of the drawing; any less, or anything under the wingspan or the two symbols, is for the eye |
| 3 Background | The four corners: transparent, one plain colour (within 6 levels of 255), or neither | transparent passes; a plain colour is taken out and is for the eye; neither FAILs |
| 4 Not sent before | The picture against every bird picture in the checkout (the cards' own, every pack under `src/assets/cards`, this pack), also flipped | FAIL under 4.5 apart, for the eye under 6.5 |
| 5 Marks in the file | What the file carries beside the picture: text, Exif, XMP, content credentials, bytes after the picture's end | FAIL when it names an AI tool or a generator's settings; for the eye when part of the file's text was left packed and so was not read; an editor's name is only printed |
| 10 Licence and statements | The licence is one of the two, all three boxes are ticked, the name and the link can be taken; it prints the licence and the address of the file under "Your picture" | refused (exit 2) when not, with a sentence that can be quoted in the issue; "for the eye" when the name or the link holds something a reader could be misled by, when the picture's box does not hold exactly one upload, or when the form's card number is not a number or is another card than `--card` |

The measure of row 2 is per card kind, from the built site: the name row of a bird card ends at
15.7% of the height of a 2:3 picture and its power begins at 74.1%; the name box of a hummingbird
card reaches 19.8%, so "keep the top fifth clear" holds on both. The numbers are in
`card-window.mjs`, and `e2e/bird-art.spec.ts` measures them again on every build.

A pass in row 2 says that nothing of the drawing is under what the card prints. It does not say
that the top fifth, which the form asks an artist to keep clear, was kept clear. On a bird card the name box ends a tenth of the
way down the picture; only the habitat box, over the left quarter, reaches 15.7%. So a drawing
that begins a tenth of the way down, to the right of the habitat box, passes. That is what the
card shows, and it is less than the form asks of an artist.

`import --accept 2,4,5` lets a look by the maintainer overrule those three rows and no other:
row 2 after looking at the preview, row 4 when a close picture is not the same one, row 5
after looking at what the file names. The size, the shape and the background are not a matter
of the eye.

## A stranger's data

Everything the form carries is kept as data and nothing of it becomes part of a file name or of
a command. The file is named after the card's id, which comes from the site's own data.

- **The name** is stored exactly as typed. It is refused when it is empty, longer than **80
  characters**, or holds a line break or a control character. Characters that change the
  direction of text, that are not seen, or that look like markup (`<`, `>`, `](`) are reported
  for the eye and kept. It is printed in quotes with every such character written out
  (`\u{202e}`), and it is text: whatever shows it must not read it as Markdown or HTML.
- **The link** is optional: one `https` address of at most **200 characters**, with a host
  name, without a user name or password, without spaces, quotes, `<`, `>` or backslashes. It is
  stored as a browser reads it, and the 200 are counted on that form: a browser writes a letter
  outside the plain Latin ones as six or nine characters, so an address in other letters is
  longer once stored than as typed, and the script says both numbers when it refuses one.
- **The answers** are read from the form's own headings, each exactly once and in the form's
  order, so a heading typed into a free-text answer is refused and cannot pass for another field.
  The three boxes must be the form's, word for word, and ticked, and the licence one of the
  form's two options, word for word. The answer to "Which bird?" is at most 200 characters, and
  an issue's text at most 100,000 bytes.
- **The card's number** is a number of up to six digits (`2`, `#2`) or an address that ends in
  `/card/<number>`. Anything else in that field is not used and is named in row 10; it is not a
  reason to refuse, because the bird's name is what the form requires.
- **The picture's box** is free text. The script takes nothing from it but the
  addresses that begin with `https://github.com/user-attachments/` and are made of the plain
  characters such an address has; it prints them and never fetches them. An address with a `..`
  in its path, also written `%2e%2e`, is not taken: a browser reads it as another part of
  github.com. Nor is one that ends in a slash, which is also what is left of an address that
  ends in dots: it names a folder and no file.
- **A heading the form no longer has.** While the form was being written it had one more text
  box. An issue that still carries that heading (`NOT_ASKED_ANY_MORE` in `form.mjs`) is read
  like any other, and nothing that stands under the heading is read, a file's address included.
- **The apostrophe** in a heading or in a box may be the straight one of the form's file or the
  typographic one (U+2019); the two are read as the same, and no other character is.
- **The picture** is PNG or JPEG by its first bytes, and its name must say the same. It is at
  most **10 MB** (the form's limit) and is refused from its header, before anything decodes it,
  when it would unpack to more than **40 million pixels** or 12,000 on a side. Animated PNGs are
  refused; SVG, GIF, WebP and anything else are named and refused. The file is handed to the
  browser's decoder as bytes of a stated type; nothing of it is run or passed to a shell.
- **The header is read the way a decoder reads it**, so that the size the script judges is the
  size the decoder will find. A JPEG with a marker that carries no length before its picture's
  data, with bytes between its parts, or with its size said twice is refused: a decoder steps
  over such things, and a file could be made to show the script one size and the decoder
  another. The size is compared again once the picture is decoded.
- **What is read and said of a file is bounded.** Packed text inside a PNG is unpacked up to
  256 kB a text and 1 MB a file; what is left packed is counted, and row 5 is then for the eye.
  A packed text that does not unpack (its stream is broken, or it holds more than its limit)
  counts for all the room it was given, so after four of them at most no further text is tried.
  A file has room for hundreds of thousands of broken ones, and each one that is tried holds
  about 9 kB of memory until the file has been read.
  Of the kinds of part a file carries, twelve are named and the others counted.
- **The decoder is confined where the system allows it**: see the sandbox, above. The script
  itself narrows what reaches the decoder (PNG or JPEG by its first bytes, a header it could
  follow, a size under the limits) and what the decoder can reach (no server).
- **The stored picture carries nothing of the sent file** but its pixels: it is encoded anew from
  them, and the colour profile the encoder adds is taken out, so the file holds the picture and
  its transparency and nothing else. `test/bird-art.test.mjs` holds every picture of the pack to
  that.

## What is done to the picture

1. A transparent ground is kept. A ground of one plain colour is taken out from the edges inwards,
   up to the first pixel that differs from the corner colour by more than 10 levels of 255.
2. The picture is scaled down to fit 680 x 1020 (2:3; the largest pictures of the other packs are
   683 wide) without stretching or cutting; a picture that is not quite 2:3 gets clear margins.
3. It is written as a lossy WebP with transparency (quality 0.85) and its record: `bird`,
   `scientific`, `name`, `link` (if any), `licence` (`CC-BY-4.0` or `Wingsearch-only`, see "The
   two licences"), `date`, `issue`, `changes` (what steps 1 to 3 did) and the `sha256` of the
   stored file.

## The form

`.github/ISSUE_TEMPLATE/bird-art.yml` is what a player fills in, and `form.mjs` reads the text of
the issue it makes. The two are one contract, written down once on each side: the ids of the
fields, their labels (which become the `###` headings of the issue), their order, their kinds
and which must be filled in are `FIELDS` in `form.mjs`; the two licences are `LICENCES` and the
three boxes `STATEMENTS`. `test/bird-art-form.test.mjs` fails when one side is changed without
the other, in a sentence that names the field. The descriptions, the placeholders and the text
at the top of the form are not part of the contract, apart from the numbers in the picture's
description, which the test holds to the script's limits.

| Field (id) | Kind | Must be filled in | What the script does with it |
|---|---|---|---|
| Which bird? (`bird`) | one line | yes | the card is found by this name |
| Number of the bird's page on Wingsearch (`card`) | one line | no | picks between two cards of one name; never stands against the name |
| Your picture (`picture`) | text box | yes | the upload's address is printed in row 10 |
| Name to show with the picture (`name`) | one line | yes | the record's `name`, exactly as typed |
| Link for your name (`link`) | one line | no | the record's `link` |
| Licence (`licence`) | a choice of two | yes | the record's `licence` |
| Your statements (`statements`) | three boxes | each | refused unless all three are ticked |

**A link can fill `bird` and `card`**: GitHub's documentation says that a field's id is its name
in the address of a new issue
(`.../issues/new?template=bird-art.yml&bird=Acorn+Woodpecker&card=2`). That is why those two are
one-line fields with exactly those ids, and why no field has the id of a parameter GitHub reads
for itself (`title`, `labels`, `template` and the others).

**No label reads as a request for a secret or for payment data.** GitHub refuses a form in
which the label of a one-line field or of a text box holds a "forbidden word"; its documentation
names one, "password", and gives no list. So the labels of those fields keep clear of the
words such a request is made of (`card`, `credit`, `key` and the like; the list is in the test
and is this repository's caution, not GitHub's). That is why the field with the id `card` is
called "Number of the bird's page on Wingsearch" and not "Card number". If GitHub refuses the
form with that error all the same, those labels are the first place to look.

**The picture goes into a text box.** GitHub's documentation of form fields (read on 4 December
2026) also lists a field of the kind `upload`; the form does not use it, because nothing here
could try it on GitHub, and what GitHub does with a form that has a kind of field it does not
take was not read anywhere: at worst the form is not offered at all.
The same documentation says that a text box of a form takes files, and that an uploaded file is
kept under `https://github.com/user-attachments/`; an address that begins so is what `uploads()`
in `form.mjs` finds in the answer. Changing the field to `upload` is a change on both sides: the
kind in `FIELDS`, and what `uploads()` looks for, once a real issue shows what GitHub writes for
such a field.

`issue-form.mjs` is the test's reader of the form. The repository has no YAML library, so the
form is written in a small part of YAML (text in double quotes, one item of a list a line, `|`
for text of several lines) and the reader refuses everything else, with the line: a word such
as `yes` or `on` without quotes, which YAML reads as a truth value, is refused and not guessed
at. It also holds what GitHub documents of issue forms (the keys of a form, the kinds of field
and what each may have, ids and labels that must be unique), and it makes the text of an issue
as the form makes one, for the tests.

The folder has no `config.yml`. One that is added is read by the same small reader
(`configProblems()`): the test fails when the file switches off issues without a form, and also
when the reader cannot read it. GitHub's own example of such a file has `url: https://...`
without quotes, which is ordinary YAML and is refused here; the test's sentence then says that
the reader is this repository's and not GitHub's. Write the file's texts in double quotes.

**Not checked, because it needs the form on GitHub:** whether GitHub takes the form and how it
draws it, whether a link's `bird` and `card` arrive in their fields, and the text GitHub writes
into the issue for a file dragged into a text box.

## The two licences

The form offers two, and the record's `licence` says which was chosen. Under both the picture
stays the artist's, and neither puts it under the repository's own licence.

- **`CC-BY-4.0`**: Creative Commons Attribution 4.0 International
  (https://creativecommons.org/licenses/by/4.0/). Anyone may copy, change and share the picture
  for any purpose, with credit to the artist. The site may show it anywhere, changed or not, as
  long as the credit, the licence's name and its link are shown with it and a change is said
  (`changes` in the record is that sentence). It cannot be taken back; a take-down still takes
  the picture off the site.
- **`Wingsearch-only`**: not a licence that has a text. It is the artist's permission, given by
  choosing "Wingsearch only" in a public issue (the record's `issue`), for exactly this: Wingsearch
  may fit the picture to the card (what `import` does, and nothing more), show it on the site
  with the credit, and keep the file in this repository. The site may not use it for anything
  else: not in a link-preview picture that goes to other sites, not in another project, not
  changed beyond the fitting. The artist gave nobody else a permission. Two things follow from
  where the file is kept, and they are GitHub's rules and not the artist's word. GitHub's Terms
  of Service (section D.5, in a copy of 4 December 2026) give its users, for every public
  repository, the right to view it and to fork it on GitHub, and they make whoever puts another
  person's work into such a repository answerable for its being allowed there. And section D.4
  of the same copy holds for everything put on GitHub, the picture an artist uploads into the
  issue as much as the file in the repository: "You grant GitHub and our Affiliates the right to
  store, host, archive, parse, display, and make copies of Your Content as necessary to provide,
  develop, and improve the Service, including by training AI Features, and for the purpose of
  training, developing, and improving artificial intelligence and machine learning models and
  technologies of our Affiliates." The form's sentence about this choice says that the file is
  kept in the site's public repository; whether that is said plainly enough is for the site's
  owner to rule. The picture is taken off the site when the artist asks (`remove`).
  Whatever shows such a picture shows the credit and says that the picture is the artist's and
  is used with permission: it must not print the name of a licence, because there is none.

The record has the same fields for both, so nothing that reads the file has to change; what
shows a picture reads `licence` to know which words go with the credit. A take-down removes the
picture and its record from the repository's files. The repository's history keeps the copy it
has, and so does every clone made before.

## What it does not see

- **A redrawn copy.** Row 4 finds a file sent again, not a redrawn copy: the same picture
  resized, saved again or flipped is found; a tracing, a repaint or a cropped part is not. It
  compares small grey versions of the pictures (24 x 36), so it cannot tell two near-identical
  silhouettes apart from one, and says "for the eye" when it is close.
- **Whether an AI tool made the picture.** Row 5 reads what the file says about itself, and a file
  says nothing once it has been saved again. A mark is for the maintainer's look; no mark
  settles nothing.
  Whether GitHub hands an upload back with its metadata: not checked.
- **What a plain ground leaves behind.** Tried on the site's 11 hand-drawn pictures, laid on
  white: nothing of the ground stayed on the edge of any; in one, white parts of the bird that
  touch the ground went with it (782 pixels, 1.2% of the drawing); ground that the drawing
  encloses stays (2 to 7,300 pixels a picture); and most of the soft rim between drawing and
  ground stays as a pale line (83% to 93% of its pixels), which shows on a dark card. Not tried
  on a scan of paper. Look at the preview, and ask for a transparent file when it shows.
- **Text, a frame or a watermark** in the picture, and whether the bird is the right species:
  the preview is for that.
- **The exact text GitHub writes for a form: not checked** against a real issue. The script reads
  `### <label>` headings, `_No response_` for an empty answer and `- [X]` for a ticked box, and
  refuses with the missing heading's name when the text is not like that. The same holds for a
  file dragged into the picture's box: the script looks for an address under
  `https://github.com/user-attachments/`, which is where GitHub's documentation says uploads are
  kept, and says "no file uploaded" when it finds none. Nor was it checked which apostrophe
  GitHub writes in a heading or a box: the straight and the typographic one are read as the
  same, and a heading written in any other way (as `&#39;`, say) is refused by its name.

## Tests

`test/bird-art.test.mjs` (`npm run test:data`) holds picture, record and the site's card data to
each other, and tests everything that needs no browser: the answers, the name, the link, the
card, the file's header. `test/bird-art-form.test.mjs` (the same command) holds the form: to
what GitHub documents of issue forms, to what was asked of it, and to `form.mjs`; it also runs
`check` on three made-up issues, a complete one, one with a box left open and one changed by
hand. `e2e/bird-art.spec.ts` (`npm run test:e2e`, after a build) runs the commands on plain
shapes it draws when it runs, in a temporary folder. No picture file is committed for any of
them.
