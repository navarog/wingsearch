# The plates' picture style

Some plates of the historical plates pack are edited after the cutter has cut them: a frame is
taken away, a painted background is taken away, a straight cut edge fades to nothing. This folder
is the tool that does it, the record of what it did, and the rules it works by.
The rules are in [RULES.md](RULES.md); the pack itself is described one folder up, in
[../README.md](../README.md).

**Nothing is drawn.** Every pixel of an edited picture is a pixel of the scan whose opacity was
changed, scaled to the card. No operation writes a colour the scan does not have at that place,
and nothing is filled, repainted, recoloured or mirrored.
Where a background is taken away, a segmentation model marks the bird's outline once, and the
outline is saved here as a mask; plain code then lowers the opacity of what lies outside it.
**A picture is made again from its scan, its record and its saved masks with no model running**,
and `npm run test:data` holds the pack to that where the scans are at hand (`PLATES_FETCHED`).

| file | what it is |
|---|---|
| `plate_style.py` | the tool: `new`, `apply`, `measure`, `pin`, `large`, `check`. Plain code, no model. Same scan, record and masks, same bytes. |
| `plate_view.py` | the pictures a person or an agent looks at: the scan with a grid, the plate as the site draws it, before and after, the closer look, the larger picture as a phone draws it. Changes nothing. |
| `make_masks.py` | the one step that runs a model: boxes and points in, 1-bit masks out, saved with their SHA-256. Run by hand, on a machine that has the weights; nothing else needs it. |
| `masks/` | the masks of the pack's edited plates, `<card id>.<name>.png`: 1-bit PNGs the size of the scan after its quarter turn. The pack's record pins each by SHA-256. |
| `test_plate_style.py` | tests on plates the test draws itself; each check has a planted fault that must turn it red. The five ways an oval is held are tried in `test/plate-style.test.mjs`, at the repository's root, on two plates that test draws itself, through this tool's own commands. |
| `requirements-mask.txt` | what `make_masks.py` needs on top of `../requirements.txt`. |
| `RULES.md` | the rules, the outcomes, the checks with their limits, and where each number comes from. |

## How it is joined to the cutter

The pack's cutter is `../cut-plate.py`, and there is one copy of it.
`plate_style.py` loads that file as a module and calls its functions for the base cut and for the
WebP encoding; it holds no cutter of its own, and what the cutter does was not changed for it
(its docstring gained one sentence, which names this tool).

In the pack's record (`../records.json`) a plate's `picture` is, as before, what the cutter makes
from the scan with the record's `cut` settings, and `../cut-plate.py --check` goes on cutting
every plate, edited or not, and comparing the bytes with `picture`.
An edited plate has an `edit` beside it:

```json
"edit": {
  "outcome": "remove-background",                      fade | remove-background | recut
  "why": "one sentence",
  "ops": [ {"op": "remove-background", "keep": ["bird"]}, {"op": "fade", "edge": "bottom", "width": 28} ],
  "masks": {"bird": {"file": "9001.bird.png", "sha256": "...", "cut_at_box": {...}}},
  "maskModel": {"name": "HQ-SAM ViT-B", "weights": "<SHA-256 of the weights>"},
  "prompts": {"bird": [{"box": [x0, y0, x1, y1], "points": [[x, y, 1], [x, y, 0]]}]},
  "credit": "Edited for Wingsearch: background removed, edges softened",
  "picture": {"bytes": 0, "sha256": "..."}             the edited picture, which is the pack's file
}
```

The file in `src/assets/cards/birds-plates` is then `edit.picture`, and the import
(`../import-plates.py`) and the tests compare the pack's file with that where a plate has an
`edit`, and with `picture` where it has none.
The import reads the record and no mask or scan: it holds the form of an `edit`, refuses a
`levels` operation, and writes the credit's added words into `plates.json` (`edited`) from the
operations.
`plate_style.py check` is what makes the pictures again.

A plate whose edit begins with a `recut` or a `remove-frame` is cut again by the same cutter with
the operation's settings; its `picture` is still the cut of the record's own `cut`.

## The steps

`<scan>` is the file the pack's record names for the plate (`fetched.rendition`), `<pack>` is
`src/assets/cards/birds-plates`, `<id>` is the card's number, and `<work>` is a folder outside the
repository in which the plate is worked on.
Run from the repository's root, with numpy, pillow and scipy in the versions of
`../requirements.txt`.

```sh
S=scripts/plates/style
export PYTHONDONTWRITEBYTECODE=1   # Python then leaves no __pycache__ beside the tool, on which test/plate-style.test.mjs fails

# 0. begin the record: the pack's pins and cut settings, nothing decided
python $S/plate_style.py new --id <id> --scan <scan> --out <work>

# 1. examine: look, then write the record (prompts, then outcome, why, ops)
python $S/plate_view.py examine --record <work>/<id>.json --scan <scan> --picture <pack>/<id>.webp --out <work>/views
python $S/make_masks.py --weights sam_hq_vit_b.pth --scan <scan> --record <work>/<id>.json      # the model
python $S/plate_view.py prompts --record <work>/<id>.json --scan <scan> --out <work>/views      # look at the masks
python $S/plate_style.py measure --record <work>/<id>.json --scan <scan> --picture <pack>/<id>.webp   # the pack's picture as it is

# 2. apply: the deterministic tool
python $S/plate_style.py apply --record <work>/<id>.json --scan <scan> --out <work>/made --write --base <pack>/<id>.webp
python $S/plate_style.py measure --record <work>/<id>.json --scan <scan> [--picture <work>/made/<id>.webp]

# 3. verify: before and after as the site draws them, the closer look, and the numbers.
#    Whoever looks has not made the masks.
python $S/plate_view.py verify --record <work>/<id>.json --scan <scan> --before <pack>/<id>.webp --after <work>/made/<id>.webp --out <work>/views
python $S/plate_view.py pair --record <work>/<id>.json --scan <scan> --after <work>/made/<id>.webp --box x0,y0,x1,y1 --out <work>/views   # any other part, enlarged the same way

# 4. pin: the edit into the pack's record, the masks into masks/, the picture into the pack
python $S/plate_style.py pin --record <work>/<id>.json --scan <scan> --picture <work>/made/<id>.webp
python scripts/plates/import-plates.py
node scripts/plates/plate-boxes.mjs

# 5. the larger picture for a card's page ("The larger picture", below): make it and look at it, then pin it
python $S/plate_style.py large --id <id> --scan <scan> --out <work>/large
python $S/plate_view.py large --id <id> --scan <scan> --larger <work>/large/<id>.webp --out <work>/views
python $S/plate_style.py large --id <id> --scan <scan> --pin
python scripts/plates/import-plates.py

# every edited plate of the pack again, and every larger picture of one, byte for byte; --green also measures each again
python $S/plate_style.py check --scans <folder with the fetched files> [--green]
python $S/plate_view.py verify --id <id> --scan <scan> --before <the cutter's picture> --out <views>   # a pinned plate, looked at again
cd $S && python -m unittest test_plate_style        # about five minutes
```

`new` refuses a scan or a pack picture that is not the one the pack's record pins, a plate that
already has an `edit`, and does not write over a record.
`measure` and `apply` read a record in which nothing is decided yet (the outcome is empty): they
measure the pack's picture as it is.

`--base` names the pack's own picture.
A record without operations (`no-change`, `hold`) makes nothing: with `--base` its checks are
measured on the pack's file itself, whose hash the record pins.
An unchanged plate is never written again, and gets no `edit`.

`apply --write` puts the picture's size and SHA-256, the checks' numbers and the credit's words
into the work record.
The credit is not free text: its words follow from the operations (`credit_words`), in the rules'
order.

`pin` makes the picture again and measures it before it writes anything.
It refuses a picture that is not what the record makes, a red check, a record that is held or
that decides `no-change` or `hold`, a `levels` operation, a credit that is not the operations'
words, a bird's mask from a model without its box-cut number, and a scan, a cut or a base
picture that is not the pack's own.
It writes one line of `records.json`, the plate's, and leaves every other byte of the file alone.

`check` makes every edited picture of the pack again and compares it with what its record pins
and with the pack's file; the credit must be the words the operations make; every mask must be
the file its record pins, and `masks/` must hold no file that no record names.
It makes every larger picture of an edited plate again in the same way ("The larger picture",
below).
With `--green` it measures every plate again, and its larger picture at that picture's own size,
and a red check fails.
`check --records <work>` does the same for the records of a work folder; there a record may be
kept to show a fault, so stored red checks are named and passed unless `--green` is given, and a
record that is held (`"held": {"by": "verifier", "why": "..."}`) or whose bird's mask was made by
hand is named.

## The larger picture

A card's page draws a plate larger than the card does, and a screen with more device pixels than
CSS pixels is given a second file where the plate has one,
`src/assets/cards/birds-plates/large/<id>.webp` ("The larger picture on a card's page" in
[../README.md](../README.md)).
For a plate that was not edited that file is the cutter's cut-out.
The cut-out alone of an edited plate is the plate before its edit, so the larger picture of an
edited plate is made here.

**It is the same edit.**
The edit is made once, at the scan's size, from the same scan, the same operations and the same
pinned masks (`edit()`); the two pictures differ in the last step alone.
`to_card()` scales the edit into the card's picture; `to_page()` scales it to the size the pack's
rule gives, with the same scaling (colours weighted by opacity, nothing sharpened).
Where the rule's size is the scan's own, nothing is scaled at all: every pixel is the scan's, with
the edit's opacity.
A fade is laid at the scan's size, before either scaling, so it covers the same part of the plate
in both files.
No mask is made again and no model runs.

**It holds the part of the plate that the card's picture shows.**
A card's page lays a larger picture into the box round the drawn pixels of the card's picture
(`src/assets/data/plate-boxes.json`).
An edit clears pixels at the edges of the box the cut was fitted by (a background that was taken
away at an edge, a fade that ends in nothing), so that box can be smaller than the fitted one.
`shown_box()` reads it from the card's picture as it is written and takes the same part of the
edit, to whole pixels of the scan; a larger picture of the whole fitted box would lie beside the
bird of the card's picture when the page lays it.
The tests draw a plate whose fade ends inside the fitted box and hold the larger picture, made
small again and laid into that box, to the card's picture.

**The rule is the pack's**, read from the cutter: the part is fitted into `PAGE_BOX` and is never
made larger than the scan has it (`page_size`), a plate has a larger picture only where it is at
least `WORTH` times as wide as that part is on the card, and the WebP quality is the cutter's for
its kind (`quality()`).
A plate whose scan has too few pixels gets none, and no upscaler has a part in an edited plate's
picture.

`large --out <folder>` makes the picture, measures it and prints the entry of the record;
`large --pin` writes the file into the pack and `"large"` into the plate's line of
`../records.json`, in the cutter's words and beside `edit`, not in it:

```json
"large": {"size": [562, 903], "bytes": 0, "sha256": "...", "scan": [562, 903]}
```

`size` is the picture's width and height, `scan` the width and height of that part in the scan.
`large --take-out` takes both away again.
`pin` of an edit takes a larger picture that the plate had away as well: it was of the plate
before that edit.

**What is measured before it is written.**
Its size is the rule's for the part its card shows.
`colours` and `paint` (RULES.md) are measured at the larger picture's own size, against the scan
scaled the same way: where the picture is opaque its colours are the scan's, its opacity is the
edit's, and where it is see-through no paper tone is mixed in.
`large` refuses to write a picture with a red check.

**What holds it afterwards.**
`check` makes each pinned larger picture again and fails on one that differs, on a pinned one the
rule does not give, on a size that is not the rule's, on an upscaler's name, on a file in
`large/` that no record pins, and on a pack file that is not the pinned one.
`../cut-plate.py --check` does not make it; it refuses the cutter's own cut-out pinned under an
edited plate's name.
The import (`../import-plates.py`) reads no scan and no mask: it holds the pinned bytes and the
size the rule gives for the pinned pixels of the scan, and cannot see whose picture the bytes are.

**The look.**
A larger picture comes into the pack only after someone who did not make it has looked at it:
`plate_view.py large` draws it as a phone 390 CSS px wide with three device pixels to a CSS pixel
draws it, on the frame's white and on a dark ground, beside the card's picture drawn the same way
and the scan, and the closer look's places at the larger picture's size (`--box` adds any other
part, a foot for one).
At more pixels a mask's edge can show what the card's picture is too small to show: a rim of the
scene that was taken away, a stair along the mask, a crack between two masks, paper left in a gap.
A plate whose larger picture shows such a thing gets none, and its page draws the card's picture.
No mask, operation or prompt is changed for a larger picture.

## The work record

```json
{ "id": 9001, "bird": "Example Bird",            a made-up plate
  "scan": {"sha256": "...", "bytes": 0},          the scan the pack's record names
  "base": {"sha256": "...", "bytes": 0},          the pack's picture, which is the cutter's
  "outcome": "fade",                              no-change | fade | remove-background | recut | hold; empty until decided
  "why": "one sentence",
  "cut": {},                                      the pack's own cut settings, if it has any
  "ops": [ {"op": "fade", "edge": "top", "width": 28} ],
  "credit": "Edited for Wingsearch: edges softened",       written by apply --write
  "picture": {"sha256": "...", "bytes": 0},       the result
  "prompts": {"bird": [{"box": [x0, y0, x1, y1], "points": [[x, y, 1], [x, y, 0]]}], "perch": [...]},
  "masks": {"bird": {"file": "9001.bird.png", "sha256": "..."}, "perch": {...}},
  "checks": {} }
```

The operations and their numbers are listed at the top of `plate_style.py`: `recut`, `remove-frame`,
`remove-background` (`keep`, `region`, `choke`, `feather`, `seam`, `reach`, `soft`, `ground`, `take`), `fade` (`edge`,
`width`, `span`), `levels` (`white`).
A `ground` is an ellipse inside its `box`, solid in its middle and faded to nothing at its rim.
Without a kind it is a patch of ground under the feet.
With `"kind": "oval"` it is the same ellipse, drawn the same way, for a painted scene that has to
stay behind the bird or for the water a swimming bird sits on (answered on 12 December 2026;
rules 3 and 7 of [RULES.md](RULES.md)):

```json
{"op": "remove-background", "keep": ["bird"], "ground": {"box": [x0, y0, x1, y1], "kind": "oval"}}
```

Keep the oval's box inside the scene and inside the cutter's window (`measure` prints the window
beside the box), and keep the bird's mask in the operation's `keep`: a bird may reach out of the
oval, kept by its mask.
A perch does not cross the oval's rim: it ends inside the oval, or it is left out of `keep` and
fades with the scene.
Under the oval a straight step from showing to clear counts as a side of the scene does, whatever
draws it, once it is long enough: longer than 34 card px in one row or column (`cut_by_a_side`), or
longer than 80 along one line that is tilted by up to 15 degrees (`cut_along_a_line`).
Where the water ends behind a swimming bird in a level line against bare paper, begin the
oval at that line, or keep it so narrow that the line under it is no longer than 34 card px.
Where `ground` is red for a line that the scene itself draws against bare paper (a long straight
leaf, a ruled horizon), make the oval smaller until that line lies where the oval shows next to
nothing, or hold the plate and name the line in its `why`.
A ground's box is written `[x0, y0, x1, y1]` with `x0 < x1` and `y0 < y1`: one written backwards is refused.
No operation paints: each changes opacity, or is the one `levels` factor (one number for all
pixels and all three channels), which the pack does not take.
An unknown operation is refused.

## The checks

`measure` prints them; [RULES.md](RULES.md) has the limits and where each comes from.

| check | what it holds |
|---|---|
| `whole_bird` | no mask pixel at the scan's edge; the edit took nothing of the bird; the picture shows the bird its mask outlines; nothing shows outside the card's picture box; the bird's mask was not cut at its prompt box |
| `size` | the bird's longer side in its range; not too much beside the bird |
| `ground` | a ground patch no wider than the birds together and no taller than a quarter of their height (only when the record has one). An oval (`"kind": "oval"`) is held in another way, in their place: it is the record's one ground; its box lies inside the cutter's window; the picture is clear on its rim and just outside it, away from the bird's mask; no straight side of what the cut shows crosses it where it shows at more than a twentieth of its strength (for more than 34 card px in one row or column, or for more than 80 along one line that is tilted by up to 15 degrees); it lowers no pixel of the bird. A ground of any other kind is refused, and so is a ground whose box is written backwards. |
| `colours` | inside the bird's opaque core: the picture's colours are the scan file's own pixels (times the `levels` factor the record states, if any), scaled the picture's own way under the record's opacity |
| `paint` | every pixel that shows at all, half-clear ones too: its opacity is the one the record's operations give, and its colour times its opacity is the scan file's own under that opacity. A paper tone mixed into a fade turns it red, whether the fault sits in the scaling or inside the operation (a test plants each). |
| `halo` | no rim of removed paint |
| `edges` | no hard straight cut; a fade wide enough to see |
| `frame` | no thin ruled line, no caption, no plate number |

`colours` and `paint` read the scan's pixels from the scan file (the turned scan, cut to the
cutter's window) and work out what the picture should be apart from the tool's own scaling.
They take the opacity and the box from the operations and no colour, so a fault in an operation
that changes a colour cannot hide in what the picture is held to.
They hold colour, not which pixels show: an operation that takes opacity it should not is for
`whole_bird`, `edges` and the eye.
How small a change they see, measured on three real plates with the fault planted inside the
operations: the bird made 1% darker, or everything but the bird 2% darker, turned one of the two
red on each plate.
Smaller changes were not tried.

An edited picture is scaled by the tool (colours weighted by opacity, in floating point).
A picture that was not edited is the cutter's own, scaled by Pillow in 8 bits.
The two ways give the same picture but for where a hard edge rings (measured on one plate at a
scale of 0.16: opacity apart by up to 13 levels on 1.5% of the pixels that show).
So `colours` and `paint` hold each kind of picture to its own way, and for a record without
operations the tool's stand-in is the cutter's own picture, byte for byte the pack's file.

## The closer look

A picture is judged at the site's size, and the faults of a mask are smaller than that: they lie
where a mask ends.
`plate_view.py verify` therefore also writes `<id>-closer-<n>.png`: each place enlarged, with the
scan, the scan with the masks' outlines and the prompt boxes, and the result on the card's paper
and on a dark ground, side by side over the same piece of the plate; and `<id>-closer-map.png`,
the scan with the places numbered.
The places are

- the outermost points of what is kept, and of each mask, in eight directions: where a bill's or a
  crest's tip, a tail's end, a wing's tip or an outer claw is, if the mask has it;
- every stretch where a mask's outline runs along a prompt box: the mask step keeps nothing
  outside a box, so a part that reaches past it ends there in a straight line;
- the seams between two masks: where a foot meets a branch, a see-through crack can open.

What it does not go to is a part that a mask leaves out in the middle of the shape: a claw that
points inward between two legs, a toe in the middle of a foot, ground kept between two legs, scan
paper inside a neck's loop.
Such a part is on a page only by chance, at its edge.
The whole scan with the masks' outlines (`<id>-verify-scan.png`) says where those parts are and is
too small to judge a claw by.
So every foot, and every loop that the bird closes, is drawn with `plate_view.py pair --box`,
which enlarges any part of the scan in the same four panels (the box in scan pixels; the smaller
the box, the larger the part).

Two more limits are in the pages themselves.
Where a soft patch of ground is kept, a part that the bird's mask left out still shows through
the patch in the result: only the second panel, the scan with the outlines, shows that the
outline stops short of it.
And a place's window is a fixed share of what is kept (14% of its longer side), so on a large
scan it is some hundred scan pixels wide, the scan is drawn at about its own size and a claw's tip
is a pixel or two of the result: there too a `pair` with a small box is the closer look.

## Making masks

Prompts are in scan pixels, read off the grid of `plate_view.py examine`.
One entry per bird: a box round it, and points where the model needs help (third number 1: part
of it; 0: not).
A perch is its own name.
Give every claw, every toe in shadow and every tail tip that the first mask leaves out an entry
of its own.
Look at the result with `plate_view.py prompts`, move points, run again: two or three rounds is
usual where a bird stands against a painted scene.
Nothing of an entry is kept outside its box.
Where the model's mask goes on past the box it is cut there in a straight line (a toe, a bill's
tip, a forehead): the step says so and writes the longest such run for each side into the record
(`cut_at_box`, scan pixels).
For the bird, `whole_bird` is red when that is more than 4 card px: widen the box and run again,
or say with a 0 point that what lies beyond is not the bird.
A perch may end at its box; the `edges` check then says whether it wants a fade.
The masks are tidied by plain code (specks dropped, small holes closed) and saved as 1-bit PNGs;
the record pins each by SHA-256, and `plate_style.py` refuses a mask that differs.

A model's arithmetic can differ from one machine to the next, so this is the one step that is not
held to "same input, same bytes".
What it made is therefore kept: the masks in `masks/` are the ones the pictures were made with,
and no picture of the pack depends on running the model again.

**Model and weights.**
HQ-SAM, ViT-B (Ke et al., "Segment Anything in High Quality", 2023).
The project's home, as the `segment-anything-hq` package's own metadata names it, is
`https://github.com/SysCV/sam-hq`.
The weights are the file `sam_hq_vit_b.pth` of the Hugging Face repository `lkeab/hq-sam`,
`https://huggingface.co/lkeab/hq-sam/resolve/main/sam_hq_vit_b.pth`: 379,335,069 bytes, SHA-256
`14a9d662cd6f5a9c2dba6d40ab0058d88d287e4a18fd6fdc6ad5fb1a3fdeaa57`, fetched on 5 December 2026.
That address answers with a redirect to the same company's file store, `us.aws.cdn.hf.co`, which
sends the file: two hosts for one download.
The repository's model card states `license: apache-2.0`.
`make_masks.py` refuses any other file, reads the weights as numbers only (`weights_only=True`),
and needs no network: run it with `HF_HUB_OFFLINE=1`.
**The weights are not in this repository, and neither is any code of the model**: the step imports
the `segment-anything-hq` package where it is installed.
Nothing in the repository's tests, builds or other scripts installs or runs it.

## Packages, with versions and licences (as each package's own metadata states)

| package | version | licence | used by |
|---|---|---|---|
| numpy | 2.5.5 | BSD-3-Clause (and 0BSD, MIT, Zlib, CC0-1.0 for parts) | both |
| pillow | 13.0.0 | MIT-CMU | both |
| scipy | 1.18.1 | BSD | both |
| torch | 2.15.0 | Apache-2.0 and BSD-3-Clause among others (its licence expression lists eight) | masks |
| torchvision | 0.29.2 | BSD | masks |
| segment-anything-hq | 0.3 | metadata says MIT; the LICENSE file it ships is Apache License 2.0 | masks |
| timm | 1.0.31 | Apache-2.0 | masks |

torch brings its own dependencies (among them CUDA libraries that are not used here: the step runs on the CPU).

## What the tool does not do

- By default a mask only lowers the cutter's opacity. For a pale bird that the cutter loses with the
  paper, `remove-background` with `"take": "mask"` lets the mask's own outline stand; the outline is
  then the model's, and wants a close look.
- It does not judge which perch is "the one the bird touches": the examiner names it with a mask.
- Where two kept masks meet (a foot on a trunk) the drawn line between them is in neither, and a
  see-through crack opens. `"seam": 3` on the `remove-background` closes it. No check finds such a
  crack: the closer look shows every seam, and the eye judges it.
- A mask applied to the whole picture clips fine plumes that the pack's own cut kept. Give the
  `remove-background` a `region` that covers the scene only, and take enclosed paper (inside a neck's
  loop) with a small region of its own.
- The lettering check finds detached letters only.
- The whole-bird check does not find a part of the bird that an edit took away from the picture's
  edge when it is under 20% of the bird (a head, a leg, when the mask left it out): the mask says
  what the bird is. That is for the verifier's eye.
- The ground check measures the patch's box against the birds' box. Whether the patch lies under
  the feet is for the eye.
- The ground check holds an oval's rim, its box and what shows under it. Whether the scene that an
  oval keeps could have come away, and whether the bird sits well in the oval's middle, is for the
  eye; so is a straight line that the scene itself draws inside the oval (a horizon, a frame line
  of the print), which is colour and not a cut. Under an oval these are for the eye as well: a
  straight end that the oval shows at a twentieth of its strength or less; the faint straight
  step where the picture's own box ends the oval's fall; a straight end that reads no more than
  34 card px in one row or column and no more than 80 along a line (a tilted side that the oval
  shows for a short stretch, a level one with holes in it); a side that is tilted by more than
  15 degrees; a mask kept with straight sides inside the oval; and lettering or the page's paper
  beyond the scene, where the cut keeps it and the oval reaches it.
- It does not take a swimming bird out of its water: the bird keeps the water it sits on, inside
  an oval (rule 7 of the rules). Until 12 December 2026 such a plate was held.
