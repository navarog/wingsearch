# The plates' picture style: the rules, measured

A plate's picture is a 446 by 684 WebP with transparency. Its content lies in the picture box (378 by 362,
from 62,90 to 440,452). "Card px" are pixels of that picture; "scan px" are pixels of the scan.
The numbers are the tool's (`plate_style.py`).

## The rules

1. **Whole bird.** No part of a bird is cut by the scan's edge, by the cut or by an edit. Measured: no
   pixel of the bird's mask in the outer 2 px of the cut's window; an edit takes at most 0.5% of the
   bird's opacity; the picture shows at least 80% of the bird as its mask outlines it (pale parts
   that the cut takes for paper are what is missing); nothing of the picture shows outside the
   picture box; the bird's mask is not cut straight at the box it was made in (a toe, a bill's
   tip: the mask step says where the model's mask went on past the box).
2. **No frame, border, caption or plate number.** A *frame or border* is a ruled line round the
   picture: a thin straight line (9 card px or thinner) at least 40% as long as the content's side. A
   *caption* is lettering under or over the picture: three or more small detached things in one row. A
   *plate number* is a small detached thing in an outer corner of the content (outer 15% by 10%). An
   artist's initials inside the picture count as lettering. The program finds the three kinds above;
   lettering that touches the picture is left to the eye.
3. **Background: none, what the bird stands on, or a scene inside an oval.** A *scene* is paint that
   fills a block behind the bird: sky, water, land, foliage that the bird does not touch. It goes
   where it comes away and leaves every bird whole, and it never stays as a block: no picture keeps
   a hard square of scenery (answered on 12 December 2026). What may stay:
   - a *perch*: the one branch, trunk, stump or rock the bird touches, with the leaves that grow from it;
   - a *ground patch*: an ellipse under the feet, no wider than the birds together, no taller than a
     quarter of the birds' height, solid only in its middle and faded to nothing at its rim. It
     shows only what the cut shows there, never the scan's paper.
   - an *oval*: a scene that must stay (it does not come away from the bird, or the bird swims in
     it: rule 7) stays inside one ellipse, solid in its middle and clear at its rim, the bottom
     too. It is a ground that says `"kind": "oval"`: the same ellipse as a patch, drawn the same
     way, and held in another way. It is the record's one ground. Its box lies inside the cut's
     window, so that no side of the scan cuts it. On its rim, and just outside it, the picture is
     clear, but where a bird that its own mask keeps crosses the rim (a perch ends inside the oval
     or fades with it). Where a straight side of what the cut shows crosses it, the oval shows next
     to nothing there, a twentieth of its strength at the most. Where it shows more, the picture
     goes from showing to clear under it along no straight run that is longer than a hard run may
     be in one row or column, which is how a level or an upright side lies, and along no straight
     line that is tilted by up to 15 degrees from level or from upright for more than 80 card px,
     which is how a side lies on a page that lay askew. The second length is the longer one,
     because a scene draws straight stretches of its own against bare paper: the outline of a
     mound, a branch, a twig, the edge of a leaf. Those are no side of the scene, an oval is for
     the plates that have them, and the check leans to letting such an oval pass. Where it is
     red all the same for a line that the scene draws, the oval is made smaller, until the line
     lies where the oval shows next to nothing, or the plate is a `hold` and its reason names
     the line. And it lowers no pixel of a bird: a bird lies in the oval's solid middle or
     is kept by its own mask beside it. A plant or grass behind the bird goes where the mask parts
     it cleanly from the bird.
   A ground that names no kind is a patch and is held to a patch's two limits, whatever it holds.
   A ground's box has a width and a height: one that is written backwards, which would read as
   under every limit, is refused.
   What shows beside the bird is at most 7 times the bird's own area.
4. **Edges.** Where a perch, a ground or a terrain was cut straight (by the plate's own vignette, the
   frame or the scan), it fades: opacity rises from nothing at the cut to full over 28 card px, as a
   smooth ramp. Measured: the 10%-to-90% distance is at least 8 card px (28 gives 17); and nowhere
   outside the bird does the picture go from opaque (alpha 200 or more) to clear (40 or less) within
   2 px along a straight run longer than 34 card px in one row or column. **A fade ends in
   transparency**, never in a painted paper tone: the site draws a plate on two papers (the card's
   #f5f6f1 and the page frame's #ffffff) and the picture must sit on both. The bird itself is never faded.
5. **Consistent.** *Paper:* none of its own; the scan's paper is cut away, so every plate shows the
   site's paper. *Margin:* the content (bird and what it stands on) is fitted to 94% of the picture
   box on its longer side and centred there (the cutter's rule, unchanged): 11 card px to the box on
   that side. *Bird's size:* the bird's longer side is between 0.33 and 0.94 of the box's side it lies along.
6. **Never alter the bird, and paint nothing.** Every pixel shown is a scan pixel, scaled; an
   operation changes opacity only. Measured on the bird's opaque core (its colours are the scan
   file's own) and on every pixel that shows at all, half-clear ones too (its opacity is the one
   the record's operations give, and its colour times its opacity is the scan file's under that
   opacity). The check reads the scan's pixels from the file and takes no colour from what the
   operations hand on, so an operation that changes a colour turns it red, within the limits in
   the table. Which pixels show is not held here: that is rules 1 to 4. The one exception is `levels`: every channel of every
   pixel times one number (the mean of the target paper 246,246,242 over the mean of the scan's
   paper), held within 0.90 to 1.10, at most once per picture, off unless the record asks for it.
   **The pack takes no plate with `levels`**: the import refuses it, because the site says of its
   plates that nothing was recoloured.
   No generative model draws or fills anything. A mask from a segmentation model says where the
   bird is; it multiplies opacity and never fills.
7. **A swimming bird stays in its water, and the water stays inside an oval.** A bird that is drawn
   swimming has no underside: its body ends at the waterline. Taken out of its water it ends there
   in a flat line that no bird has, and a strip of water kept under it is a piece of the scene with
   a cut edge all round. The site's owner on such cuts: "fully remove sky somehow or avoid". Nothing
   in this tool can do the first without drawing, so until 12 December 2026 it was the second: the
   outcome was `hold`, with that reason, whatever the checks said. Answered on 12 December 2026: a
   scene that a plate keeps ends in an ellipse, the bottom edge too. So the bird keeps the water it
   sits on inside an oval (rule 3) and not as a strip: the water is solid under the bird and
   fades to nothing at the oval's rim, all round. Where the water ends behind the bird in a level
   line against bare paper, that line counts under the oval as a straight side does. A swimming bird is no longer held for that alone; its outcome is
   `remove-background`, with the oval, and every check holds it as it holds any other plate. A bird
   that stands in shallow water with its legs showing is not a swimming bird.

## The five outcomes

| outcome | when | operations |
|---|---|---|
| `no-change` | every check is green on the pack's picture, and the eye finds no frame, lettering or scene | none; the file stays byte for byte |
| `fade` | a perch or terrain ends in a straight cut (a hard run over 34 card px, under half of that side), or a frame is drawn round an otherwise good picture | `fade` per cut side; `remove-frame` (a box just inside the frame) first where there is one |
| `remove-background` | a scene: paint behind the bird, or hard runs along half a side or more; or a bird that is drawn swimming (rule 7); or a pale bird of which the cut loses more than 20% with the paper (whole-bird check red); or a part inside a bird that the cut took for paper, so that the ground shows through it (the least edit, below) | `remove-background` keeping the bird's mask, and a perch's mask, a ground patch, or an oval where a scene or a swimming bird's water stays (`"take": "mask"` for the pale bird and the pale part); then `fade` where the kept perch ends in a cut |
| `recut` | the cut lost a part of the bird that the scan has, or the box is wrong | `recut` (box, the cutter's numbers, or the whole scan as the page), then the above as needed |
| `hold` | the scan itself cuts the bird, or no mask separates it cleanly, or a check stays red after one more try | none; the reason in one sentence |

**The least edit.** Take the first outcome in the table that makes every check green; add nothing a
check or a rule does not ask for. Until 12 December 2026 white parts that the cut took for paper
were left while the whole-bird check was green: on the site's light papers they read as white, and
the dark ground of the examiner's view is not a place the site draws a plate. The exception was
drawing that went with the white: where the cut took a pale part whose drawing the scan has (the
lines of pale wing feathers, a ruff that then reads as a hole in the bird), the bird's own mask
might stand (`remove-background` with `"take": "mask"`). The part comes back in the scan's own
cream, and the record's `why` says what the cut lost. The Andean Condor is that plate: on a plain
fade its checks were green, with 12.5% of the bird not shown, and the site's owner, shown both
pictures, took the one with the mask: "Its wing drawing back is clearly better." Where white alone
was gone, and no drawing with it, the part was left. **Answered on 12 December 2026: no part
inside a bird is see-through.** On every plate that enters the pack from that day on, a part
inside a bird through which the ground shows (a throat, a neck, a breast that the cut took for
paper, with its drawing or without) is made solid by the bird's own mask, `remove-background` with
`"take": "mask"`: the scan's own pixels under the mask's opacity, nothing drawn. No check counts
such a part while the whole-bird check is green, so it is for the examiner and the verifier to
find; a plate that was in the pack before that day is as it was. Scan paper that the cutter kept in small
enclosed gaps (between leaves, inside a loop) is taken out when a plate gets a `remove-background`
anyway; it does not by itself call for an edit, nor is it added to a plain fade.

**Who looks.** An edited picture comes into the pack only after someone who did not make its masks
has looked at it and passed it: the scan, the picture before and after as the site draws them, and
the closer look of `plate_view.py verify`. A picture that is sent back is mended once; sent back a
second time, the plate is a `hold`. A plate that is held back for a painted scene or a pale bird
may come in this way, and so may a swimming bird, in its oval (rule 7).

An edited plate's credit adds "Edited for Wingsearch: " and what was done, in this order: "recut",
"frame removed", "background removed", "edges softened" (a fade, or the soft rim of a ground patch
or of an oval), "levels matched". The tool writes these words from the operations, and `check` compares them.

## The checks (all in `plate_style.py measure`; a plate passes when all are green)

| check | measure | limit |
|---|---|---|
| whole bird | mask pixels in the outer 2 px of the cut's window; share of the bird's core whose opacity the edit lowered; share of the bird the picture does not show; pixels that show outside the picture box; the longest run along which the bird's mask was cut at its prompt box | 0; 0.5%; 20%; 0; 4 card px |
| bird's colours | inside the bird: picture against the scan file's own pixels (times the `levels` factor the record states, if any), scaled the picture's own way under the record's opacity, compared with an encoding of that | mean signed difference 0.5 per channel; extra loss 0.75; worst 8 by 8 block 12 |
| nothing painted | every pixel that shows: its opacity against the one the record's operations give; its colour times its opacity against the scan file's own pixels under that opacity, scaled and encoded apart from the tool's own scaling | opacity apart by more than 3 levels on at most 0.2% of the pixels; over the half-clear pixels mean signed difference 0.5 per channel and mean difference 1.0; worst 8 by 8 block 6 |
| halo | along removed paint, the share of the kept rim whose colour is nearer the removed paint than the picture behind it; the bird's rim also by itself | 0.30 |
| edges | longest hard straight run per side; a fade's 10-90% width | 34 card px; at least 8 |
| frame, lettering | longest thin line as a share of the side; small detached things in a row or a corner | under 0.40; 0 |
| size | bird's longer side over the box's side; area beside the bird over the bird's area | 0.33 to 0.94; 7 |
| ground | a ground patch's box against the birds' box: width, height. For an oval, in their place: the grounds the record keeps; its box against the cut's window; the highest opacity on its rim and just outside it, away from the bird's mask; under it, per side, the longest straight run along which the picture goes from showing to clear, where the oval's own opacity is above a twentieth, in one row or column, and along one straight line that is tilted by up to 15 degrees; the pixels of the bird's core that the edit made clearer by more than 3 levels | 1.0; 0.25. For an oval: 1; inside; 3 levels of 255; 34 card px in one row or column, 80 along a line; 0 |

Left to the eye: fine wisps a mask clips; a part of the bird its mask leaves out (a foot's web);
a part of the bird that an edit took, away from the scan's edge, when it is under 20% of the bird
(a head or a leg that the mask left out: the mask says what the bird is); a see-through crack where
two kept masks meet (`seam` closes it); lettering that touches the picture; a rim where the removed
paint has the bird's own colour (the halo check says so); whether a kept perch is the one the bird
touches; whether a ground patch lies under the feet; a straight cut of 34 card px or less; whether
a bird is drawn swimming (rule 7); whether a scene that an oval keeps could have come away, and
whether a plant behind the bird parts cleanly from it (rule 3); under an oval, a straight end
that the oval shows at a twentieth of its strength or less, the faint straight step where the
picture's own box ends the oval's fall (the box is what shows at a fiftieth or more; a patch ends
so too), a straight end that reads no more than 34 card px in one row or column and no more
than 80 along a line (a tilted side that the oval shows for a short stretch, a level one with
holes in it: the numbers are below), a side that is tilted by more than 15 degrees, a mask kept
with straight sides
inside the oval (at full strength in a scene at part strength it reads as no cut), and lettering
or the page's paper beyond the scene, where the cut keeps it and the oval reaches it; a part inside a bird through which
the ground shows while the whole-bird check is green (the least edit). The closer look of `plate_view.py verify` is made for the first
four of these: it shows, enlarged, the outermost points of what is kept, every stretch where a
mask's outline runs along a prompt box, and the seams between two masks. It does not go to a part
that a mask leaves out in the middle of the shape (a claw that points inward, a toe in the middle
of a foot, paper inside a neck's loop): the whole scan with the masks' outlines says where those
are, and `plate_view.py pair` draws each foot and each such loop enlarged. Under a kept patch of
ground a part outside the mask shows only in the panel with the outlines.

**The larger picture of an edited plate** (`plate_style.py large`, for a card's page on a screen with
more device pixels) is the same edit at more pixels, so the plate has passed the checks above and
they are not run on it a second time. Three things are measured on the larger picture itself, at
its own size: that its size is the pack's rule's for the part of the plate its card shows; *bird's
colours*; and *nothing painted*, both against the scan scaled to that size, with the limits above.
What the larger size can show of a mask's edge is left to the eye, and the look is asked for by
name: is the bird whole, is there a rim of the scene that was taken away, a stair or a straight
line along the mask, a see-through crack, paper of the scan left in a gap, or anything the card's
picture does not show. `plate_view.py large` draws what is looked at. A plate whose larger picture
shows such a thing has none; no mask and no operation is changed for it.

## Where the numbers come from

The numbers were set on nine plates that the site's owner had judged one by one (three as they
were, six with what was to be changed) and on plates that were held back, in December 2026, when
the pack had 435 pictures.

- **Picture box, 94%, centring:** `cut-plate.py` (`ART_BOX`, pad 3%). Measured on all 435 pictures: content never wider than 355 or taller than 340.
- **Bird's size 0.33 to 0.94:** the three plates the owner wanted left as they were measure 0.35 (American Crow), 0.60 (Alpine Swift) and 0.61 (American Robin); the edited six 0.61 to 0.93. The silhouettes (747 measured, by code) have a median box of 305 by 314 card px, the 11 hand-drawn birds 256 by 327: larger than a plate's bird on a perch. 0.94 is a bird alone in the box.
- **Beside the bird, 7 times:** American Robin 1.0, Alpine Swift 2.8, American Crow 6.5, Acorn Woodpecker 2.7. A plate that is good as it is can have 6.5 times the bird beside it; the limit only stops a scene.
- **Missing 20%:** of the bird as the model's mask outlines it, the pack's cut took for paper 8.5% (Alpine Swift), 6% (Acorn Woodpecker) and 12.5% (Andean Condor): white parts. On the site's light papers it does not show. The limit sits above them and stops only a bird that is mostly gone. The Condor's parts were brought back all the same, for the drawing that went with them (the least edit, above).
- **Hard run 34:** the three unchanged plates measure at most 20, the edited six after editing at most 26 (the Anhinga's own trunk outline), the six before editing at least 49; 34 lies midway between 20 and 49. It was 40 until a real cut was found that measured 39 (a branch's end on a held plate, the Swainson's Hawk). The pack's pictures on both sides of 34 were then looked at, on two sheets with the run marked: of the 22 that measure 35 to 40, about 14 show a straight cut of a perch, a ground or a scene at that place and about 8 the bird's own outline (which a mask exempts); of the 30 that measure 30 to 34, about 20 are the bird's own outline or a stem. Of the 435 pictures 101 exceed 34 (79 exceed 40).
- **Nothing painted:** the tool's own pictures and the pack's own measure exactly 0 on every number (20 records). The same picture encoded a second time measures 0.12, 0.94 and 4.1 (in the test's plate); every pixel made 4 levels lighter 1.8, 1.8 and 8.4; the site's paper tone mixed into the half-clear pixels, the fault this check is for, 20, 19 and 43. The limits (0.5, 1.0, 6) sit between the second encoding and the 4 levels. The same tone mixed in by the fade itself, a fault planted inside the operation on three plates (the Acorn Woodpecker, the Andean Condor, the Asian Koel): 3.3 to 5.6, 4.6 to 4.7 and 41 to 54.
- **Ground patch, a quarter and the birds' width:** the two patches of the pack measure 0.15 and 0.21 of the birds' height and 0.74 and 0.98 of their width; three patches on held plates that were taller (0.27, 0.31, 0.35) were made smaller and look no worse.
- **Oval (answered on 12 December 2026):** an oval is the ellipse a patch is, so nothing new is drawn; what is new is how it is held. It was tried on three plates: a plate the tests draw (a bird before a painted block of sky and water) and two plates of the pack whose scan shows a painted scene, the American White Pelican's (card 12) and the Common Snipe's (card 504), each with an oval round its scene in a scratch copy. Neither was kept: the pack's pictures of both are the edits they were. By a patch's limits the three ovals measure 2.3 by 2.27, 1.07 by 1.02 and 1.21 by 1.05 of their birds, and `ground` was the one red check on each. As ovals all three are green: the rim measures 0 levels on each, no pixel of a bird is lowered, and the straight run under the oval measures 0, 1 and 12 card px in one row or column and 0, 1 and 36 along a line (on the Snipe, whose own vignette ends raggedly, 7 at the lower side and 12 at the upper in one row, 36 and 23 along a line). The faults, planted on the tests' plate: a scene left standing across the rim reads 255 levels there, a sliver of 40 levels along the rim 45, one of 8 levels 9, one of 2 levels 2; the scene's straight lower side crossing the oval reads a run of 88 card px and its right side 122, where `edges` reads 0 on both, because the oval shows the scene at part strength there; an oval under which the bird's mask is not kept lowers 177 pixels of the bird's core, where the whole-bird check reads 0.0. *Rim, 3 levels:* the step by which `nothing painted` tells two opacities apart; an honest rim reads 0. *Straight run in one row or column, 34 card px:* the hard run's own limit, measured on the picture's opacity over the oval's own, so that a straight end counts at any strength the oval shows it. *Above a twentieth:* under 13 levels of 255 an oval shows next to nothing, and the picture's opacity over the oval's own is too coarse to read. So a straight end that the oval shows more faintly is not counted: on the tests' plate an oval that reaches 25 scan px below the scene's lower side is green and ends there in a straight line, along 112 card px at up to 13 levels of 255, and one that reaches 30 px below it is red. *Along a line that is tilted by up to 15 degrees:* a page does not have to lie square on the scanner, and a run in one row or column loses a side that is tilted. With the lower side of the tests' scene turned by 1, 2, 3, 5 and 10 degrees such a run reads 45, 35, 24, 14 and 7 card px where the level side reads 88: from 3 degrees on every check was green, and the picture ended in a plain slanted line. So the edge is also followed along one straight line, and three things make a slanted side read whole there. The edge counts where the picture falls from opaque to nothing within three pixels, not two, because a slanted edge is a pixel softer than a level one: on the tests' second plate, whose picture is larger, a side tilted by 10 degrees reads 66 card px with two pixels and 186 with three. It keeps to a line while it lies within 1.5 px of it. And a hole of up to 2 px in it is bridged: without that the first plate's side reads 47 at 3 degrees and 60 at 5. The lines tried lie a pixel of rise in 140 and a quarter of a pixel apart, so that a straight side is followed whole for 140 px and more. Read so, the first plate's lower side measures 85 to 97 card px at each of eighteen tilts from half a degree to 15 degrees, four of them the other way, where it measures 88 level, and the second plate's 150 to 190 at 3 to 15 degrees, either way. Past 15 degrees the measure falls off (77 at 16 degrees, 53 at 17, 22 at 20), and a side that is tilted further is left to the eye. The bound is a choice: a scanned page is askew by a few degrees. *Along a line, 80 card px:* a run along a line cannot have the limit of a run in one row, because a scene draws straight stretches of its own against bare paper. The length was set on real plates and on the tilted sides of the two made-up plates. Of the pack's edited plates, 143 removed a background and kept a bird's mask. Every third of them, 48 plates, was given an oval that lies 8% of the cut's window inside that window, in a scratch copy, with its bird's masks kept. By a run in one row or column alone the check `ground` is green on 39 of the 48. With a run along a line held to the same 34 card px, as it first was, it is green on 26: of the thirteen it adds, the twelve that are green again now read 38 to 72 card px along a line, and the ones of 62 and more are the outline of a mound, the edges of leaves, an edge of a stump and the foot of a scene. The thirteenth is the foot of the Zebra Dove's scene (card 447), a straight end with holes in it, which reads 17 in one row and 98 along a line. The tilted sides of the made-up plates read 85 at the least. The limit lies between: 80. With it 38 of the 48 are green, and the ten red ones are the Zebra Dove's and the nine that a run in one row or column refuses: eight straight sides or feet of a scene or of a plate's ruled frame, and one level horizon of 37 card px, which also reads 88 along a line. The number was then tried on 48 other plates, the same list from its second plate on, on which it was not set. There the check is green on 43 by a run in one row or column alone, on 32 with a run along a line held to 34, and on 41 with the limit of 80. Of the two plates that the run along a line adds, one is the level lower side of the Ruddy Turnstone's painted scene (card 562: 28 in one row, 305 along a line), a true end. The other is the upper edge of the branch under the Baya Weaver (card 361: 81 along a line), a drawn thing: the one oval of the 96 that the length alone refuses for something the scene draws (the level horizon of the first sample is past both lengths). The nearest green one reads 79, the edge of a branch again. The other five red plates of that sample are red by a run in one row or column: a plate's ruled frame, a scene's lower side, and three drawn things of 36 to 38 card px (the upright edge of a frond, and twice the level upper end of the ground under a bird). So the limit of a run in one row or column refuses drawn things too, where they are level or upright: four ovals of the 96. These samples put an oval on every plate, also where an edit keeps the perch by its own mask and needs no oval, so they say how the check reads what a scene draws, not how often it refuses an oval that a plate needs. *What the length leaves to the eye:* a straight end that reads 80 card px or less along a line and no more than 34 in one row. On the tests' first plate with its lower side tilted by 5 degrees, an oval that reaches 35 scan px below the side's middle is green and ends there in a slanted line of 74 card px, at up to 31 levels of 255; one that reaches 40 px below it is red. Level, the same side is red from 30 px below (56 card px at up to 18 levels). On the two samples the lower end of four scenes reads 60 to 67 card px along a line and is green (cards 2032, 438, 432 and 706): whether such an end shows is for the one who looks. Within the bound a straight line that the scene draws against bare paper for longer than the two lengths (a waterline, a ruled horizon, a long branch) counts as a side does. On the tests' plate without its sky, an oval whose middle lies on the level waterline reads 95 there and is red, and one that begins at the waterline reads 0. *Lowered by more than 3 levels:* the same step; kept by its mask a bird's core reads 0 on all three plates. `size` has no limit of its own for an oval: beside the bird the three plates show 1.54, 0.28 and 0.99 times its area, against 7.
- **Mask cut at its box, 4 card px:** the mask step keeps nothing of an entry outside its prompt box, so a part that reaches past the box is cut off straight. Verifiers who had not made the masks found that on two held plates (the American Coot's toes, the Spangled Drongo's forehead), and the step now says where the model's mask went on past the box. Where a bird only grazes its box the run measures at most 3.1 card px (2.3 on the American Robin's tail tip, one pixel deep). Where a part was cut it measures 5.5 (an earlier mask of the American Bittern: a leg whose foot the mask did not have), 22.6 (an earlier mask of the Andean Condor: its bill and comb), 40 (the Snowy Albatross's feet) and 99 (the Great Egret's back); 6.3 was a sliver of pale down beside the Anhinga's foot. 4 lies between. All six were made again with wider boxes.
- **Fade 28 card px:** chosen by eye on the Acorn Woodpecker's trunk and the Andean Condor's rock at card and page size; 8 is half of what 28 measures.
- **Colours:** the tool's own pictures and the pack's own measure exactly 0 on the bias and the block, and the encoder's own loss; the same picture encoded a second time measures 0.20, 0.09 and 4.0 (in the test's plate), every pixel made 4 levels lighter 4.2, 1.8 and 6.3. The limits were first set against another reference, the scan scaled at full opacity with its paper beside the bird: over the whole content of the 435 pictures that read at most 0.36, 0.28 and 9.4. A clean plate of three small birds (Rufous-Crested Coquette, 1,497 core pixels) then read -0.77 in the red channel that way, on the pack's own untouched file: an encoder mixes colour across a rim, and a small bird is nearly all rim. The scan is now scaled the picture's own way; the limits are unchanged and the block's limit of 12 is wider than it needs to be. With the bird made a tenth darker inside an operation (planted in `remove-background` on the American White Pelican and the Anhinga, in the fade on the Andean Condor and the Acorn Woodpecker) the bias reads -2.4 to -17.3 a channel.
- **Halo 0.30:** the three plates with removed paint measure 0.08, 0.14 and 0.25 on the bird's rim, and the Andean Condor, where what was removed beside the bird is scan paper, 0.12; in the test a true mask measures 0.00 and a mask grown by 7 px measures 0.94 on the bird's rim. Other masks of the Anhinga measured 0.24 to 0.33 where no verifier saw a rim, so on a dark bird before a dark scene the number runs high. Not settled.
- **The least edit:** without that paragraph, examiners who were given only the rules edited the Alpine Swift and the American Crow, which are good as they are, and took the Andean Condor's bird from its mask when only its rock's edge had been asked for; with it, three others gave no-change, no-change and fade. The exception for drawing came after that, when the owner had the Condor's two pictures side by side.
- **Frame 0.40, 9 px:** the Asian Koel's frame measures 0.94 and 0.92. Three more pack pictures measure 0.68 to 0.93 (cards 34, 64, 373: not looked at); every other is at most 0.38. Of the 435 pictures: 4 with a thin line, 22 with lettering in a row, 15 in a corner (none of those looked at).
