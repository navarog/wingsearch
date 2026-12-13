# The map: one base, named areas, a fixed list of frames, one rule

4 December 2026; rebuilt from `borders.json` on 5 December 2026 (see “Borders”), and once more that day
with no line between two areas (see “The base”). Every figure below was counted by the build or measured on
the files beside this note.

## What there is

| File | What it is |
|---|---|
| `base.svg` | The land of the world, once: one colour, and the coast as its only line. No colour of a bird, no text. |
| `areas.json` | 759 named areas. Each resolves to the paths of the base that it fills, and has an extent. |
| `frames.json` | 1,142 frames. A frame is a box on the base. A map shows exactly one frame. |
| `build-numbers.json` | The counts and sizes of the last build. |
| `TEST-RED.txt` | The test run on two changed copies of the rule (red) and on the rule (green). |
| `COUNTS.json` | What the rule gives for every area filled alone and for every pair of countries. |
| `TEST-BORDERS-RED.txt` | Each border test on a base built the other way (red), and all on the base as it is (green). |
| `TEST-SEAMS-RED.txt` | The seam tests on the two bases as they were and on five changed copies of the tools (red), and on the tools as they are (green). |
| `SEAMS.txt`, `SEAMS.json` | What the seam measure found on every picture of the green run. |

`borders.json` (kept beside the tools, or named by `BIRD_MAP_BORDERS`) says which way the base goes at every
place where a state disputes how Natural Earth shares out the land. The base is built from it.

Tools: `map_build.py` writes the files, `map_borders.py` changes Natural Earth's tables as `borders.json`
says before anything is made from them, `map_rule.py` picks the frame and writes a bird's map, `test_map.py`
tests both, `test_borders.py` tests each entry of `borders.json`, `map_fit.py` finds the coast and cuts
the states out of their country, `map_seams.py` measures pictures of maps for lines and seams,
`test_seams.py` holds that there is none, `map_red_run.py`, `borders_red_run.py` and `seams_red_run.py` show
the tests red, `map_count.py` counts. Standard library only; the picture tests of `test_seams.py` also need
Node and a headless Chromium (`shoot_maps.mjs`, every host blocked). The build makes no request and gives
the same bytes every time (built twice, compared).

A bird adds a short list: which areas are filled, and as what (lives, breeds, winters, all year). Nothing
else. It never names a frame.

## The projection

Miller cylindrical, with 11° east in the middle. The map is cut at 169° west, in the Bering Strait, where
the cut meets the least land. One unit is a tenth of a degree of longitude. The whole world is 3,600 units
wide.

Why this one:

- **North is up everywhere, and a box stays a box.** Any frame is a plain rectangle of the same base. A zoom
  to New Zealand stands upright. With Equal Earth, centred the same way, the meridian through New Zealand
  leans 38° from the vertical at 41° south (36° at 38° south, 42° at 45° south; worked out from its
  formula, not drawn). The islands would lie on their side.
- **The base repeats.** Shift it by 3,600 units and it joins itself. So a frame may run across the cut, and
  one base still serves every bird.
- **It stretches less than Mercator and squashes less than a plain grid.**

| At latitude | Projection | East–west | North–south | Shape (N–S ÷ E–W) | Area |
|---|---|---|---|---|---|
| 41° (New Zealand) | Miller | × 1.325 | × 1.190 | 0.90 | × 1.58 |
| | Mercator | × 1.325 | × 1.325 | 1.00 | × 1.76 |
| | Plain grid | × 1.325 | × 1.000 | 0.75 | × 1.33 |
| 60° | Miller | × 2.000 | × 1.494 | 0.75 | × 2.99 |
| | Mercator | × 2.000 | × 2.000 | 1.00 | × 4.00 |
| | Plain grid | × 2.000 | × 1.000 | 0.50 | × 2.00 |

What it costs: areas are not true. Greenland and Siberia look too large. New Zealand is drawn 11% too wide
for its height. A reader must not compare sizes across latitudes on this map.

The formula: x = (longitude − 11°, brought into −180° to 180°) × 10. y = −(1800 ÷ π) × 1.25 × ln tan(45° +
0.4 × latitude).

## The cut and the stitching

Natural Earth cuts its shapes at the 180th meridian. This base is cut 11° further east, so those shapes had
to be joined again:

- Russia: two rings joined (Chukotka, and Wrangel Island). The same for the Asian part of Russia and for the
  province of Chukotka. A test checks that no edge is left on the old seam.
- Fiji: one ring joined. Four small rings touch the seam (two halves of Taveuni among them); in the
  area's path they are left as they are, and in the coast the halves are joined, so no line runs through
  the island.
- Antarctica: the ring that runs along the lower edge was cut again at 169° west. Its two edges on the old
  seam are taken out of the coast in the same way.

Shapes that cross the new cut are not split. They stick out over the edge by a little, and the world frame
clips them. A frame that crosses the cut shows the base a second time, shifted by 3,600 units.

## The base

**The base draws no line between two areas.** Not between two countries, not between two states or
provinces. The land has one colour. The coast is the only line. A filled range lies on the land, and two
neighbours filled as the same kind show no seam.

Three groups.

- **Coast** (118 paths): what is always drawn, in the land's colour with the coast line round it. The first
  path, `a-coast`, is the outline of all the land whose areas touch one another (168 areas; 850 rings and
  one hole, the Caspian Sea; 118,361 bytes): an edge that two areas share is in neither's outline, so it is
  not in the path. The other 117 are the areas that touch no other (islands and island countries): each is
  its own coast, under its own id. Two of them (`a-su-ATB`, `a-FJI`) had two halves on Natural Earth's cut
  at the 180th meridian; the halves are joined.
- **Land** (168 paths): one path per country, or per part of a country whose parts lie apart, that touches
  another. It has no paint of its own: it lies unseen until a bird fills it, and then it has the fill's
  colour and no stroke.
- **Over** (367 paths): the states of eleven countries (346) and the parts of ten countries that share
  borders (21: the United Kingdom, Belgium, Bosnia, Serbia, Australia, India, South Africa, Cyprus, Somalia,
  Ukraine). The same: unseen until filled, and no stroke.

A path's id is `a-` and the area's id: `a-NZL`, `a-su-PAZ`, `a-NZ-CAN`. The world (`world`) fills the coast
group; every other area fills paths of the two other groups, and of the coast group where it is an island.

Edges are simplified to 0.03°, an edge that two areas share once, so the two keep the very same points
(195,623 points before, 87,489 after). At 716 pixels wide, New Zealand and Norway looked the same at 0.01°,
0.02° and 0.03°; the finer two cost 199 kB and 80 kB more (measured on the base of 4 December).

**The states are cut out of their country.** Natural Earth's file of states is drawn apart from its file of
countries: a state's outer edge runs near the country's edge, not on it (Mexico's and New Zealand's states
come from the 1:10m file and are far finer than the 1:50m coast). Filled side by side with a neighbouring
country, that left strips of bare land, or paint beyond the coast. So `map_fit.py` builds each state anew
from the country's own outline and the states' edges inside it: the edges inside the country are kept, an
edge that leaves the country is cut off, a loose end is joined to the nearest corner of the outline, and
every cell of that drawing goes to the state whose edges lie round it (a thin strip with no edge of its own
to the state beside it). For 14 countries and areas (the eleven, and Ukraine, Jammu and Kashmir and the cell
of Arunachal Pradesh for the units `borders.json` puts there): 1,207 cells; 938 by their own edges, 239
strips to the state beside (Mexico 116, New Zealand 101), 14 by the state's old shape; 11,405 edges kept,
1,380 cut off, 321 joins. A state's coast is now the country's 1:50m coast, point for point.

16 cells hold no state and stay the country's land alone, so a list that names every state of the country
leaves them in the land colour: Ukraine but for Crimea (it has no states here) and the part of Jammu and
Kashmir that no unit holds; and 14 islands that the file of states has not: Macquarie Island (Australia),
four in Indonesia, one of the Nicobar Islands (India), one in Russia, one in Ukraine, and six of the western
Aleutians (United States). `build-numbers.json` lists each with its place.

## The areas

| Level | Count | Id | Examples | From Natural Earth |
|---|---|---|---|---|
| World | 1 | `world` | | every country |
| Continent | 8 | `con-…` | `con-europe`, `con-north-america` | CONTINENT of the map subunits |
| UN region | 1 | `un-americas` | | REGION_UN of the map subunits |
| Sub-region | 24 | `sub-…` | `sub-northern-africa`, `sub-melanesia` | SUBREGION of the map subunits |
| Country | 241 | three letters | `NZL`, `MEX`, `GBR` | ADM0_A3 of the countries, 1:50m; three areas of `borders.json` under Natural Earth's code for the piece (`B00`, `B07`, `B17`) |
| Part of a country | 109 | `su-` + three letters (four keep the three letters they had as a country: `CYN`, `KOS`, `SOL`, `IOT`) | `su-USB` (the United States without Alaska and Hawaii), `su-PAZ` (Azores), `su-NSV` (Svalbard), `su-RUA` (Russia in Asia) | SU_A3 of the map subunits, 1:50m |
| Group of states | 29 | country code, `-region-…` | `US-region-west`, `CN-region-north-china`, `NZ-region-south-island` | `region` of the states file |
| State | 346 | ISO 3166-2 | `US-TX`, `MX-BCN`, `NZ-CAN` | `iso_3166_2` of the states, 1:50m; Mexico and New Zealand from 1:10m |

States exist for Australia, Brazil, Canada, China, India, Indonesia, Mexico, New Zealand, Russia, South
Africa and the United States. Groups of states exist for Canada, China, India, New Zealand, Russia and the
United States. No other country has anything below the country. Five units stand where `borders.json` puts
their land: `UA-43` and `UA-40` under Ukraine, `IN-JK` and `IN-LA` under Jammu and Kashmir, `IN-AR` under
Arunachal Pradesh; the last three join no group of states. A unit is cut out of every area its old shape
lies in: `IN-AR` is the cell of Arunachal Pradesh (68,929 km²) and 13,993 km² of India south of it; `IN-JK`
lies in Jammu and Kashmir but for 99 km² in India; `IN-LA` lies wholly in Jammu and Kashmir.

A continent or sub-region holds the parts that Natural Earth puts there, part by part. So French Guiana
counts for South America and not for Europe. Natural Earth files every part of Spain and of Portugal under
“Southern Europe”, also the Canary Islands and Madeira (which it puts in Africa) and the Azores (which it puts
in the open ocean). A sub-region does not follow it there: where the parts of a country all stand under one
sub-region and under more than one continent, the sub-region holds the parts in the country's own continent
and no other. So “Southern Europe” holds the main parts of Spain and of Portugal and the Balearic Islands,
and not the three island groups; they are filled by their own ids, or with “Spain” and “Portugal” whole. No
other sub-region changes by this: Spain and Portugal are the only countries it meets.

An id that is not in the list is an error. A phrase of a source that fits no area is not drawn. It goes
into the bird's list of words that are not drawn, with the reason.

## The extent of an area

The box of its polygons, leaving out any polygon under 2% of its largest one. For a country of several
parts: the parts in the country's own sub-region, and any other part whose box touches theirs. So France is
France in Europe, and the United States is drawn with Alaska. A group is the box of its members. The
east–west axis goes round: of the ways to lay the members out, the narrowest is taken.

## The frames, and the rule

| Frames | Count |
|---|---|
| The world (three fixed: 84° north to 58° south; the same with the Pacific in the middle; with Antarctica, to 90° south) | 3 |
| One per continent, UN region, sub-region | 6 + 1 + 22 |
| One per country | 240 |
| One per part of a country | 108 |
| One per group of states | 29 |
| One per state | 346 |
| One per two neighbours that share a border (`pair-MEX-su-USB`) | 335 |
| One per two sub-regions, or two continents, whose extents meet (`pair-sub-northern-africa-sub-southern-europe`) | 44 |
| One per area of `borders.json` and the group of states that its state was in (`pair-B00-IN-region-northeast`, `pair-KAS-IN-region-north`) | 2 |
| One per small part of a country that stands apart from it alone in the sea, with that country (`land-su-NZC`, “New Zealand and Chatham Islands”) | 6 |
| All | 1,142 |

A frame is the extent of what it is made for (its `cut_for`), 6% more on every side, at least 14° of
longitude wide, and grown until its width is between one and two times its height. 38 frames cross the cut.

No frame is cut for the two areas Natural Earth calls “Seven seas (open ocean)” (scattered ocean islands: a
box round them means nothing), nor for an area that goes all the way round (Antarctica, four areas): those
get “The world with Antarctica”. No frame of two sub-regions or two continents is wider than half the way
round (12 would have been on the base of 4 December; not counted again): past that width a map is a map of the world, and the three world frames serve.

**The rule.** From the filled areas only their extent is taken: the box round all of them. Then:

0. Where all that is filled lies in one small part of a country that stands apart from it alone in the sea, a
   group of islands, the frame is the one cut for that part with its country: the Chatham Islands are drawn
   with New Zealand's main islands, the Galapagos with Ecuador. Alone in a frame of their own such islands
   cannot be placed by a reader. “Small” is at most 5% of the country's land; “apart” is outside the country's
   own extent, and so near that the two together are at most 30° wide and high; “alone in the sea” is that the
   frame cut for the part itself shows no other land. The 6 parts: the Galapagos; the Bonin Islands (Japan);
   New Zealand's subantarctic islands and the Chatham Islands; the Azores; the Prince Edward Islands. A state
   or a group of states that lies inside such a part gets the same frame. A part that is farther off (Hawaii,
   Easter Island, Réunion) or larger (Ascension, French Guiana) keeps its own frame: with its country it would
   be a map of an ocean. So does a part whose own frame shows other land, by which a reader can place it: 8
   parts are small and near and keep their own frame for that (Bornholm, with the coasts of Sweden, Germany
   and Poland; the Canary Islands and Madeira, with the coast of Morocco; Corsica, with France's and Italy's;
   Nanseishoto, with Taiwan; Jejudo and Ulleungdo, with Korea's main part; Suqutra, with Somalia). Such a
   frame is given to no other list of areas.
1. The frame that was cut for exactly that extent, if the list has one. So an area filled alone gets the
   frame made for it (but for the parts of rule 0).
2. Else the smallest frame that holds the extent, and whose own `cut_for` holds the middle of the extent:
   a frame must be about the place, not merely wide enough.
3. Of frames of one size, the one whose middle is nearest the middle of the extent. Then the lesser id.
4. An extent that goes all the way round takes the smallest frame that goes all the way round and holds it
   from north to south. So Antarctica is in the picture when it is filled.

Nothing else enters: not how many areas are filled, not their kind, not their order, not the bird. Two
birds with the same extent get the same frame, to the unit.

**The frame's name.** The picture comes from the extent alone. A name is another matter: it is the name of
what the frame was cut for, and that need not be what the bird fills. The United Kingdom with the United
States gets the frame cut for the Americas, whose margin reaches the United Kingdom. So a page prints the
frame's edges always, and its name only when the name is true: when the areas the frame was cut for hold
every filled area, or the frame is one of the world (`frame_words` in `map_rule.py`). The three pages print
“New Zealand”, “The world”, “Mexico and United States (main part)”, each with its edges.

**What the rule gives, counted** (`COUNTS.json`, made by `map_count.py`):

- Each of the 759 areas, filled alone: 717 get the frame cut for them under their own id; 10 the frame of
  their country with them (rule 0: the 6 parts and four areas inside them, as “Chatham Islands Territory”
  and the Auckland Islands); 8 a frame of the same extent and the same name under another id; 18 a frame of
  the same extent under another name, a twin (“Spain (main part)” gets “Spain”, “China” gets “People's
  Republic of China”, “Christmas Island” gets “Australian Indian Ocean Territories”); 6 get “The world with
  Antarctica” (the four areas of Antarctica and the two of the Seven seas). None gets a neighbour's frame.
  The Bay of Plenty gets “Bay of Plenty”.
- Each of the 28,920 pairs of countries: 11,554 get a frame of the world. 17,366 get a smaller frame: for
  4,048 of them its name is true of both countries and is printed; for 13,318 it is not and the page prints
  the edges only (70 pairs of Spain or Portugal with a country of Southern Europe or of a sub-region beside it
  went from the first number to the second when the island groups left “Southern Europe”: the frame is the
  same, and its name is no longer true of Spain or Portugal whole, which hold islands outside it). By what
  the frame was cut for: two sub-regions 7,476, two continents 2,789, the Americas 1,861, a continent 1,901, a sub-region 1,712, two countries 1,220, a country 343, a part of a country 41,
  two parts 15, a group of states 5, a state 3. A pair of countries taken at random is not a bird's range;
  the count shows what the rule does everywhere, not how often a bird will meet it.

## Filling and rings

- A finer area keeps its kind inside a coarser one, in whatever order they are listed. Canterbury stays
  “breeds” inside a New Zealand that is “lives”. Of two fills of the same level, the later wins.
- No filled area has an outline, a named state neither. A fill ends where the area ends; where the
  neighbour has the same kind, nothing shows.
- A fill is painted without smoothing at its edge (`shape-rendering:crispEdges`): a pixel has the fill's
  colour or it has not. Smoothed, two fills that share an edge each cover a part of the pixels along it, and
  the land shows through: measured in Chromium with a 2-pixel stroke of the fill's colour added, Europe's
  countries filled alike kept 551 of 4,429 edge pixels off colour at one device pixel per CSS pixel, 76 at
  two, 90 at three. Unsmoothed: none (see “The test”). The price: where a fill ends on land, its edge is a
  staircase of one device pixel. The same along a filled coast: the fill lies over the land and over the
  inner half of the coast line.
- An area too small to see gets a ring: when its largest polygon is under 6 pixels wide and high on a map
  358 pixels wide (a phone). A filled sub-region is checked country by country. A filled continent, group of
  states or world gets no rings.
- The map's text for a screen reader says the areas per kind, then what is not drawn, and last what the
  picture shows: the frame's edges, with its name where the name is true.

Colours are not in the base. The page sets seven values: sea, land, the coast line, and one per kind.
(The value for a state line is gone: `--map-state-line` is read by nothing.)

## Words filled by a ruling

The rule of names fills an area when the book's words hold its name. One kind of word that rule fills too
far: a part of a continent named by the continent ("interior North America"). The set has no area for
the part, and the name fills the continent, from Greenland to Panama. `ruled-words.json` lists such
words, each with the areas a ruling fills for it in place of the continent, who ruled it and when. Today
it holds one: "interior North America" fills Canada and the United States (main part), each whole (ruled
on 6 Dec 2026). A place filled so is no match of a name: the page says under its map which lands are
filled for the words, and a second reader is given the ruling with the place and judges by it (does the
book set the bird in that land; does the book set that land apart). The list is short on purpose: a word
is added by a ruling, never by a writer.

## Sizes

| | Bytes | Compressed (gzip) |
|---|---|---|
| `base.svg` | 606,480 (493,223 with thin lines between areas, from `borders.json`; 488,186 before `borders.json`) | 244,242 (197,932; 195,959) |
| `areas.json` (needed to build a page, not sent to a reader) | 226,842 (228,169; 222,173) | 43,035 (43,307; 41,528) |
| `frames.json` (the same) | 273,765 (273,765; 269,001) | 62,598 (62,598; 61,541) |
| The style every map shares | 558 (604; 604) | |

The base is 113,257 bytes larger than with lines (46,310 compressed): the coast is written once more as a
path of its own (118,361 bytes), so that the land can be drawn with no edge inside it, and the states'
paths changed with their new shapes.

| What one bird adds | Its list | Its markup without the base |
|---|---|---|
| Peregrine Falcon | 123 | 393 |
| Acorn Woodpecker | 664 | 590 |
| Wrybill | 210 | 453 |
| Snow Bunting (the hard case) | 1,571 | 1,798 |

As built, the base stands inside each map, the same bytes every time (a test compares the hash). One map
with its base, measured on 5 December for the Peregrine Falcon's page: 607,030 bytes, 244,544 compressed
(493,916 and 198,255 with lines; 488,879 and 196,287 before `borders.json`). A site of many birds should
send the base once and the bird's part per page; that is not built here.

## The samples

| Bird | Filled | Frame |
|---|---|---|
| Peregrine Falcon | the world, lives | `world` |
| Acorn Woodpecker | Texas, New Mexico, Arizona, California, Oregon, Mexico, Baja California; all year | `pair-MEX-su-USB`, “Mexico and United States (main part)”, 128° W to 64° W, 51° N to 12° N |
| Wrybill | New Zealand, lives; Canterbury, breeds | `NZL`, 164° E to 179° W, 34° S to 47° S |
| Snow Bunting | 12 areas, three kinds | `world`, with rings at the Faroes, Ireland, Georgia (US), Malta and the Azores |
| Alaska, Kamchatka, Chukotka (made up, to cross the cut) | | `world-pacific`, with the second copy of the base (no frame smaller than the world is cut for the two shores of the Bering Strait) |
| Fiji, Tonga, Samoa (made up, to cross the 180th meridian) | | `sub-polynesia`, rings at Tonga and Samoa |

The pictures of these six, at 716 and 390 pixels wide, and their lists are in `samples/`. They were drawn
before the four colours were checked (`PALETTE.txt`): the pages use the checked set, the sample pictures an
earlier one. The twelve pictures were taken again on 4 December 2026 after the rule was changed: the frames
are the same six, the words under each map are the new ones. The Snow Bunting's list is a sample typed from the range words quoted in the first twenty's
hand-over, to try the rings and the phrases with no area; it is not a page and was not read a second time.

The twelve pictures were taken once more on 5 December 2026, on the base as it is now: built from
`borders.json`, with no line between two areas. The frames and the words under each map are the same six.
Every picture differs from the one before wherever a line stood. Each was looked at: no line between two
countries or two states; the Wrybill's Canterbury ends at the 1:50m coast, and the scribble at Banks
Peninsula is gone.

Other answers of the rule: California alone gets `US-CA`. California, Oregon and Arizona get `su-USB`, and so
do the same three with Nevada. Fiji alone gets `FJI`, which holds the 180th meridian in one piece. Kiribati
gets `KIR`, which crosses the cut.

**The Snow Bunting's words with no area.** Seven phrases of the sample could not be drawn and are listed
instead: Franz Josef Land and Novaya Zemlya (each is part of one Russian province), “the Arctic regions
generally”, Turkestan (no area of today has the name), South Russia, “the shores of the Mediterranean”,
Grinnell Land (part of one Canadian territory). Two were drawn by judgment: “Siberia” as Russia in Asia, and
“Northern China” as Natural Earth's group North China. Whoever writes a bird's list must say such a judgment
beside the map.

## As used on the three pages

The samples above were drawn while the system was built. The three pages carry their own lists, made from
the books' words (`birds/<scientific name>.json`; each fill names its words and its statement, each phrase
that is not drawn says why):

| Bird | Filled | Frame | Its list (bytes, without line breaks) | Its markup without the base |
|---|---|---|---|---|
| Wrybill | North Island and South Island, lives; Canterbury, breeds; Bay of Plenty, winters; 6 phrases not drawn | `NZL` | 1,399 | 1,031 |
| Peregrine Falcon | the world, lives; 3 phrases not drawn | `world` | 520 | 523 |
| Acorn Woodpecker | Texas, New Mexico, Arizona, Mexico, all year; California, Oregon, Baja California, lives; 2 phrases not drawn | `pair-MEX-su-USB` | 866 | 801 |

The Wrybill's book says “in both the North and South Islands”: the two island areas are filled, not the
country, so the Chatham Islands stay unfilled. A place is drawn when the book says the bird is there and its
words hold an area's name (or an older name of it); then the whole area is filled. A place whose name is no
area's name is listed and not drawn, also where an area holds it (the Manukau basin lies in a region of the
set and fills nothing). That choice is before the owner as decision 12 of `MOCKUPS.md`.

## The test

`test_seams.py`, 8 tests. Four read the base and the rules, with no browser: nothing but the coast has a
stroke (not in the base, not in the style of a page, not in the rules of a bird); the coast is the outline
of the land and no more (no edge of it lies between two areas, no edge of the outline is missing; one edge,
in a narrow inlet of India's coast, has India on both sides and is allowed); every border between two areas
is one line of points that both have; the states are cut out of their country. Four measure pictures taken
in a headless Chromium at one, two and three device pixels per CSS pixel (`map_seams.py`): the bare land
shows no line between two countries; all countries filled alike show no seam; all states filled alike, with
every other country, show no seam; one country filled state by state beside its whole neighbours shows no
seam. The measure knows every edge of the base. Every pixel through which an edge between two filled paths
runs must have exactly the fill's colour (not counted: a pixel within a pixel and a half of a place where a
fill ends, and the bottom row of a map, which the browser does not draw whole); so must every pixel that
lies two pixels or more inside the land and whose middle lies in a filled path. On the base as it is
(`SEAMS.txt`): 222 pictures, 1,756,228 pixels on shared edges, 1,714,277 of them counted, 0 of another
colour, 0 unpainted inside a filled path; 677,314 pixels of land that lies in no filled path when a country
is filled by its states (of the 16 cells named under “The base”; nearly all of them the part of Jammu and
Kashmir that no unit holds). The picture
tests take about eight minutes. `TEST-SEAMS-RED.txt` shows the tests red on the base and rule of 4 December
and on the base and rule with thin lines of 5 December, and on five changed copies of today's tools: the
land paths with a stroke again, the coast written with every ring of every area, the fills smoothed again,
the states left as Natural Earth's file has them, a stroke on a filled area in a bird's rules (made by
`seams_red_run.py` on scratch copies).

`test_borders.py`, 51 tests: one per entry of `borders.json` (43 cases, 2 groupings) and six of the file
itself. A test of a case asks the built base at points of longitude and latitude: is this point filled when
a list names this area, and do these two points lie in one path or in two. No test holds a line: the file
chooses none. Two of the six hold the list whole: every piece of Natural Earth's two layers of disputed
areas (1:50m, and 1:10m where that file is held) that touches the base's land must be named by a case, and
the corner points of every piece and a grid of points inside it are tried, not one point; one holds that
the file chooses no line. `TEST-BORDERS-RED.txt` shows every case built another way and its test red, each
new area filed under another sub-region, and five changed copies of the file or the list: a case taken out,
a piece moved, the list as it stood when the piece `B50` was held to touch no land, a sentence about how a
source was fetched, a sentence that chooses a line (57 runs, made by `borders_red_run.py` on scratch
copies).

`test_map.py`, 33 tests: 12 of the base and the files, 21 of the rule. The same-extent test takes five pairs
of lists with the same extent and asks for the same frame. `TEST-RED.txt` shows the test on two changed
copies of the rule, made by `map_red_run.py` in a scratch folder (the tool itself holds no wrong rule):

1. “zoom to the bird's land”: 17 tests fail and 6 break, among them all five pairs of the same extent;
2. the rule as it stood before the second reading (the smallest frame that holds the extent, ties to the
   lesser id, every extent that goes all the way round sent to “The world”): 5 tests fail, the ones that
   hold that an area alone gets the frame cut for it, that of frames of one size the nearest is taken, that
   a frame is about the place it shows, that a name is printed only when it is true, and that Antarctica is
   in the picture.

On the rule as it is: 33 pass.

## Known faults

1. **Borders.** The base draws none. Natural Earth ends an area where one state's administration ends.
   Where a state disputes that, `borders.json` says with which area the land is filled, case by case (see
   “Borders” below). Every case but Crimea is a choice that can be turned in that file. What follows from
   the choices as built is listed under “Borders”.
2. Natural Earth files the Chatham Islands under “Melanesia”. The sub-regions follow it. So Fiji with Tonga
   gets the Melanesia frame, which reaches to the Chathams. (It files Russia in Asia under “Central Asia”;
   `borders.json` files that part under no sub-region, so “Central Asia” is the five states from Kazakhstan
   to Tajikistan.)
3. Norway's frame includes Svalbard, because their boxes touch. It is tall.
4. There is no frame between a state and its neighbours' states. Three western states get the whole of the
   United States without Alaska. The group “West” holds Alaska and Hawaii and is wide.
5. Alaska with Russia fits no frame smaller than the world. There is no frame for the North Pacific, the
   North Atlantic or the Arctic: a frame is cut for land that has a name in Natural Earth, never for a sea.
6. The states of Mexico and New Zealand come from a finer map than the coast. They are cut out of the
   country's 1:50m shape now (see “The base”), so a state ends at the coast and the scribble at Banks
   Peninsula is gone. What it costs: a state's shape is not Natural Earth's any more where the two files
   differ (Auckland has 47.6 square units for 52.7 before: its small islands and inlets follow the coarser
   coast), and 14 islands that the file of states has not belong to no state.
7. Left out: four outlying island groups of New Zealand that the 1:50m coast does not have (Antipodes,
   Kermadec, Snares, Three Kings), and one Mexican unit with no name.
8. The Chatham Islands lie outside New Zealand's frame (under 2% of the largest island). A bird of the
   Chathams must fill `su-NZC` or `NZ-CIT`, and then gets a wider frame.
9. No ring inside a filled continent or world. A bird of “Europe” gets no ring at Malta.
10. A ring sits at the middle of the area's box. For a scattered group that may be open sea.
11. A map smaller than 358 pixels wide may lose areas that have no ring.
12. Old names (Turkestan, Lower California, the Færoes) are matched to areas by hand. Nothing here does it.
13. **A frame can be cut for one side of what it shows.** Two lands across an ocean may get the frame of one
    of them with the other at its edge: the United Kingdom with the United States gets the frame cut for
    the Americas; Aruba with Andorra the same. The picture holds everything filled, and the page does not
    print the name (13,318 of the 28,920 pairs of countries are so; `COUNTS.json` has twelve examples). A
    rule that knew which areas lie in which could do better, but then two ranges of one extent could get
    two frames, which the owner ruled out.
14. A frame of two sub-regions follows Natural Earth's sub-regions, with its odd one (fault 2): “Melanesia”
    there holds the Chatham Islands, so its frames reach far south.
15. Twins: 18 areas have the same extent as another area of another name and get that one's frame (list in
    `COUNTS.json`). The picture is the same; the name printed is the twin's, and it is true of the area
    (“Spain” for the main part of Spain).

## Borders

Built from `borders.json` on 5 December 2026. The map draws no border, so the file states one thing for
each place: the area with which the land is filled. The file's ten lines:

1. A bird map shows where a bird lives. It fills land with a colour. It says nothing about who owns the land.
2. No line is drawn between two areas. The land has one colour, and the coast is the only line of the map.
3. The shapes are Natural Earth's (1:50m). Natural Earth ends an area where one state's administration ends.
4. Where a state disputes that, the base follows the United Nations' own map of the world (No. 4651,
   October 2022).
5. Land that the UN sheet draws inside a state: filled with that state.
6. Land that the UN sheet draws as a place of its own (named, or a cell with a line on every side): an area
   of its own. It is filled when a bird's list names it, the world, its continent or the sub-region this
   file states for it; never with a neighbour.
7. So a choice of this file shows on a map only where a fill ends: one of two areas is filled and the other
   is not, or the two are filled as different kinds.
8. An area carries the name the UN sheet prints for it; where the sheet prints none, Natural Earth's.
9. Where the UN sheet does not show a place, or the place is too small for the 1:50m shapes, the base keeps
   Natural Earth's areas and the case stays open.
10. Every such choice is one entry of this file. The base is rebuilt from it, and a test holds each entry.

The UN sheet says of itself: “The boundaries and names shown and the designations used on this map do not
imply official endorsement or acceptance by the United Nations.” No shape was taken from it: every shape is
Natural Earth's, cut out of one country and joined to another along the points the two already share.

| Filled | Cases (the id of the area, where there is one) |
|---|---|
| With a state | Crimea with Ukraine (`su-RUC`, `UA-43`, `UA-40`); Northern Cyprus with Cyprus (`CYN`); Somaliland with Somalia (`SOL`); Kosovo with Serbia (`KOS`); the Chagos Archipelago with Mauritius (`IOT`) |
| An area of its own | Jammu and Kashmir (`KAS`); Western Sahara (`SAH`); Aksai Chin (`B07`); Arunachal Pradesh (`B00`); the Ilemi Triangle (`B17`); the Falkland Islands (Malvinas) (`FLK`); the State of Palestine (`PSX`) |
| As Natural Earth has it, another way written in the file | Taiwan; Mayotte; the Golan Heights; the southern Kuril Islands; the Shaksgam Valley; the headwaters of the Courantyne and of the Lawa; Abyei; Abkhazia; South Ossetia; Transnistria; Nagorno-Karabakh; Donetsk; Luhansk; North Borneo; Junagadh |
| As Natural Earth has it, no other way | the land west of the Essequibo; Belize; Israel; Baykonur; Guantanamo Bay; four small valleys between India and China; two pieces between Bhutan and China; the Southern Patagonian Ice Field; twelve small pieces; the Halayib Triangle and Bir Tawil; Sudan and South Sudan, the two Koreas, Ethiopia and Somalia, each as far as Natural Earth's edge between the two; South Georgia; Antarctica |

For every case the file says when the choice can be seen on a map (`"shows"`): only where a fill ends at the
edge in question.

No area lost its id. Seven are new: `B00`, `B07`, `B17`, and the main parts `su-CYP`, `su-MUS`,
`su-SOM`, `su-UKR` of four countries that gained a part. `CYN`, `KOS`, `SOL` and `IOT` were countries and
are parts now. Five names changed: `KAS` (“Siachen Glacier” to “Jammu and Kashmir”), `IOT` (“Chagos
Archipelago”), `CYN` (“Northern Cyprus”), `FLK` (“Falkland Islands (Malvinas)”), `PSX` (“State of Palestine”).

What follows from the choices as built:

- **An area of its own is never filled with a neighbour.** A list that names India leaves Jammu and
  Kashmir and the cell of Arunachal Pradesh in the land colour; China leaves Aksai Chin so; Kenya, South
  Sudan and Ethiopia leave the Ilemi Triangle so. There the fill ends, and that edge is what a reader sees
  of the choice. Whoever writes a bird's list must name `KAS`, `B00`, `B07` or `B17` where the bird lives
  there (or the units `IN-JK`, `IN-LA`, `IN-AR`), or its sub-region or its continent.
- `IN-AR` holds the cell and the 13,993 km² of the Indian state that lie south of it, in India's land.
  `IN-LA` ends at the edge of Jammu and Kashmir (it reached about 1,500 km² past it before the states were
  cut out of their areas).
- A list that names every state of India leaves no land of the mainland unfilled but the two areas named
  above; one of the Nicobar Islands is in no state.
- **Under which sub-region a new area is filed is a line of `borders.json`** (`"subregion"` in the way
  `"own area"`; the build stops when it is missing). As built it is the sub-region under which Natural
  Earth files the piece: Aksai Chin under Eastern Asia, the cell of Arunachal Pradesh under Southern Asia,
  the Ilemi Triangle under Eastern Africa. So a list that names Eastern Asia fills Aksai Chin in one
  colour with China and Southern Asia does not; Southern Asia fills the cell east of Bhutan with India
  and Eastern Asia does not. The UN sheet shows no sub-regions. The other ways (the other sub-region, or
  none: then only the area's own id, its continent and the world fill it) are written in the file under
  `"filed"`, and each is a choice of the owner.
- No ring is drawn round an area that `borders.json` cut out of a country (`B00`, `B07`, `B17`):
  a ring would point at it. Named in a wide frame, such an area is filled and may be a few pixels.
- The Chagos Archipelago is one island of 132 km² at 1:50m. A list that names Mauritius fills it; the frame of
  Mauritius stays on Mauritius, so the island is outside that picture.
- Five frames are gone: `pair-CHN-PAK` (the two no longer meet), `pair-CYN-CYP`, `pair-KOS-SRB`,
  `pair-SOL-SOM` and `pair-UKR-su-RUC` (a part with its own country gets the country's frame).
- The base draws no line, so a line that the UN sheet draws dashed or dotted is not drawn at all. Where
  two states meet at such a line, each is filled as far as Natural Earth's edge between the two.
- The Halayib Triangle and Bir Tawil have no shape at 1:50m: their land is filled with Egypt and with
  Sudan, as Natural Earth has it. The 28 pieces listed in `borders.json` under `not_on_the_base` touch
  no land of the base. Nothing is filled for either.
- Abyei is filled as Natural Earth has it, with Sudan: the UN sheet draws one dashed line between Sudan
  and South Sudan and no mark at Abyei.

## Not checked

- Firefox, Safari, print. The maps were looked at in headless Chromium only, at 716 and 390 pixels wide,
  with every host blocked; no request left the page.
- The second copy of the base (across the cut) in any other browser.
- Whether the simplified edges ever cross each other. None was seen in the six pictures.
- `shape-rendering:crispEdges` in any browser but Chromium. It is a hint: a browser may smooth the fills all
  the same, and then seams may show. The seam measure was taken in headless Chromium only.
- How the staircase at a fill's end on land looks on a screen of one device pixel per CSS pixel at other
  sizes than the two that were looked at.
- Any country's shape against a second source.
- Dark mode. (The four colours were checked afterwards, for light mode, against the land and the sea
  colour: `PALETTE.txt`, all checks pass for all pairs.)

## The source

Natural Earth, public domain, from `github.com/nvkelso/natural-earth-vector` (branch master, folder
`geojson`). Three files were already held. One, the map subunits, was fetched for this work on 4 December
2026 at 20:18:42 UTC. The fifth, Natural Earth's layer of disputed and breakaway areas, was fetched on 5
December 2026 at 02:08:33 UTC; only the pieces that `borders.json` names are taken from it. A sixth, the
same layer at 1:10m (`ne_10m_admin_0_disputed_areas.geojson`, 701,323 bytes, SHA-256
`9cafef8b7dfb6b164dc58f218f981f4ace9f716f6c03795d4c62d1ac9f3d50f5`, fetched on 5 December 2026 at 02:08:36 UTC), is read by one test only,
to hold the list of cases whole; the build does not read it.

| File | Bytes | SHA-256 |
|---|---|---|
| `ne_50m_admin_0_countries.geojson` | 3,083,490 | `3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb` |
| `ne_50m_admin_0_map_subunits.geojson` | 3,330,118 | `b1df8433477614c89e6b724990a7ab3733ec647559863321b6255c3fa3fce3ec` |
| `ne_50m_admin_1_states_provinces.geojson` | 2,325,694 | `69a0e06e640b2d505858ae1cb63034e4677f3000b35a98e16312932b98c426b9` |
| `ne_10m_admin_1_states_provinces.geojson` | 40,726,851 | `22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5` |
| `ne_50m_admin_0_breakaway_disputed_areas.geojson` | 147,141 | `e91f0f9518b24355ceec6668f4df874d6f39db7d0bc9ec22d9b14429bfb6be01` |

The United Nations sheet that `borders.json` follows: “Map of the World”, Map No. 4651, October 2022, United
Nations Geospatial, `https://www.un.org/geospatial/content/map-world`; read on 5 December 2026; SHA-256 of
the file read `c549e144a4e558b55c8e82d32d08d7e9f2d512bad089518d42715b2fa933d94a`. It is not copied here.
