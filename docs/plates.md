# The historical plates

What the plates of old bird books on Wingsearch are, where they come from and what was done to them. Back to the [README](../README.md#bird-pictures).

## What a visitor sees

A bird's page shows a plate from an old bird book where the site has one for the bird: the plate whole, with its credit under it, after everything the card says, in the part of the page that is about the bird.
The cards themselves are painted with the plates as well: a card whose bird has a plate shows it, cut to the card, and every other card keeps its silhouette.
That is the display "Historical plates", which a visitor has until they choose another in the "Bird display" list at the foot of the filter panel.

Most plates are by John James Audubon, by John Gerrard Keulemans, or from the books of John Gould.

## How many, and which are held back

The 676 plates are in the public domain; the scans of 48 of them are also under a Creative Commons licence (45 under CC BY 2.0, which is what two of those plates' records rest on, the Cocoi Heron's and the Willow Tit's, two under CC BY-SA 3.0 and one, the Scarlet Ibis's, under CC BY-SA 4.0, which is what that plate's record rests on), and the credit of each names that licence, with a link to its text, and whom it asks to be named: a library for 44 of those under CC BY 2.0 and for the one under CC BY-SA 4.0, the account at Flickr that the scan came from for the forty-fifth under CC BY 2.0, the Great Argus's, and the author of the scan for the two under CC BY-SA 3.0. A further 11 plates have a record and are held back, because the file was changed after the scan was made, because its page says that the plate shows another bird, because cutting the plate to the card loses a pale bird with the paper, because the bird cannot be taken out of its painted scene whole, or because the plate is to be looked at again.

## Every plate, from a scan to a card

Each was cut to the card from a scan, which is a file of [Wikimedia Commons](https://commons.wikimedia.org/) or a page of a book at the [Internet Archive](https://archive.org/). Some were then edited for the site: a frame or a painted background taken away, a cut edge softened.
The credit of each such plate says "Edited for Wingsearch" and what was done.
The bird itself is never repainted, recoloured or mirrored, and no model draws or fills a pixel.
15 plates stood in a painted scene of sky, water or land, and the scene around the bird was left out as the plate was cut; the credit of such a plate says "Edited for Wingsearch: painted scene removed." Four of the 15 were edited after that cut as well, and their credits say both.

## The credit and the record of every plate

Many of the scans come from a library or a museum, and where the page of a scan names who it comes from, the credit does too; for a book at the Internet Archive that is the library its record there names as the contributor.
The artist, book, year, source and scan of every plate, the ground on which it is in the public domain and the licence of its scan where the scan has one, are in [src/assets/data/plates.json](../src/assets/data/plates.json), which the site lists under "Plate credits"; what each ground rests on, the words of the scan's page for each thing a credit shows, the source's own public-domain statement, or what its record says of rights where it gives no such statement, and a hash of each picture are in [scripts/plates/records.json](../scripts/plates/records.json).
The scans, their pages and the records of the books were fetched from 4 to 15 December 2026, and [scripts/plates/fetched.tsv](../scripts/plates/fetched.tsv) lists every file with its address and its SHA-256.
A plate from another source can join the pack if it comes with the same record.

## The tools

The pictures are cut by [scripts/plates/cut-plate.py](../scripts/plates/cut-plate.py), which keeps or leaves out pixels of the scan and changes none.
An edit is made by [scripts/plates/style/plate_style.py](../scripts/plates/style/plate_style.py), which changes how much of a pixel shows and never its colour; where it has to know the bird from its background, a segmentation model marked the bird's outline once, and the outline is a file beside the tool, so that every edited picture is made again from its scan with no model running.
How the pack is made and reviewed is in [scripts/plates](../scripts/plates/README.md).
