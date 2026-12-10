#!/usr/bin/env python3
"""sightings_region.py: the regions a name can be joined for, in whole and half degrees.

    from sightings_region import REGIONS, inside, short_of

A name of the table of names (names.tsv) can be joined to its card for a region alone: the name is then filed
by GBIF for more birds than the card's, and only the squares inside the region are the card's. A square of that
name outside the region is read and counted apart in the report ("outside the card's region"); it is never
drawn and never added to the card's numbers.

A region is a short list of boxes. A box is (south, north, west, east) in degrees, every edge a whole or a half
degree, so that a square of the counts (half a degree each way, named by its south-west corner) lies wholly
inside a box or wholly outside it: a square is in the region when its south-west corner is at or beyond a box's
south and west edges and before its north and east edges. Every edge has its reason beside it.

Boxes, and not the outline of the land in the map base. The base's outline says of a square whether its middle
lies on land, which leaves out the squares of a coast whose middle lies in a bay (by that rule the squares of
Darwin, of Brisbane and of the tip of Cape York are no land at all), and it changes when the base does. A box
holds squares of sea as well; nothing is recorded there of a land bird, and a record that were would be drawn.

An island close to the coast is in when its squares lie inside a box: a square is some 55 kilometres from south
to north, and cannot tell an island a few kilometres off from the coast beside it. So Kangaroo Island, Melville
Island and K'gari are in, each in squares the coast's own boxes hold. King Island and Flinders Island, in the
strait between the mainland and Tasmania, are out: their squares lie between the two boxes' rows.

No edge of a box lies on the border of a state, and nothing of a region is drawn: a region only says which
squares are counted.

Standard library only. No request.
"""

# name: (the short word a legend's line says, the boxes)
# The numbers in the reasons are of the coast's outline in the map base (scripts/bird-side/map/base.svg), in
# degrees and hundredths; test_sightings.py reads them from the base again.
REGIONS = {
    'mainland Australia and Tasmania': ('Australia', (
        # (south, north, west, east), what the box holds, and the reason for each edge
        (-39.5, -13.5, 112.5, 127.5,
         'the mainland from its west coast to the north of the Kimberley',
         {'south': 'the mainland ends at 39.14 south, in the row of squares that begins at 39.5 south; the four boxes of the mainland '
                   'share this edge, and south of the coast they hold sea alone',
          'north': 'west of 127.5 east the mainland reaches 13.74 south, in the row that ends at 13.5 south; Rote, the nearest land '
                   'to the north, ends at 10.91 south, and no land of another country lies within five squares of the box',
          'west': 'the mainland begins at 113.18 east and the island off that coast at 112.91 east, in the column that begins at 112.5 east',
          'east': 'in the sea east of the Kimberley, where the coast turns south: from here to 142 east the mainland reaches further north'}),
        (-39.5, -11.0, 127.5, 142.0,
         'the north between the Kimberley and Cape York Peninsula, and the mainland south of it',
         {'south': 'as the first box',
          'north': 'between 127.5 and 142 east the mainland reaches 11.18 south, in the row that ends at 11.0 south; no land of '
                   'another country lies within three squares of the box',
          'west': 'where the first box ends',
          'east': 'east of 142 east Cape York Peninsula reaches further north than 11 south: the third box holds it'}),
        (-39.5, -10.5, 142.0, 144.0,
         'Cape York Peninsula',
         {'south': 'as the first box',
          'north': 'the tip of Cape York lies at 10.71 south, in the row that ends at 10.5 south; New Guinea\'s coast lies three '
                   'squares north of that row',
          'west': 'where the second box ends',
          'east': 'east of 144 east the mainland ends at 14.24 south: what lies north of 14 south is west of 144 east'}),
        (-39.5, -14.0, 144.0, 154.0,
         'the east of the mainland',
         {'south': 'as the first box',
          'north': 'east of 144 east the mainland reaches 14.24 south, in the row that ends at 14.0 south; the islands off the '
                   'south-east end of New Guinea reach 11.63 south, and no land of another country lies within seven squares of the box',
          'west': 'where the third box ends',
          'east': 'the mainland ends at 153.60 east, in the column that ends at 154.0 east'}),
        (-44.0, -40.5, 144.5, 148.5,
         'Tasmania',
         {'south': 'Tasmania ends at 43.61 south, in the row that begins at 44.0 south',
          'north': 'Tasmania reaches 40.67 south, in the row that ends at 40.5 south; the islands of the strait lie from 40.50 south '
                   'northwards, in the rows between this box and the mainland\'s',
          'west': 'Tasmania begins at 144.65 east, in the column that begins at 144.5 east',
          'east': 'Tasmania ends at 148.34 east, in the column that ends at 148.5 east'}),
    )),
}


def short_of(region):
    """The short word a legend's line says of a region."""
    return REGIONS[region][0]


def boxes_of(region):
    """[(south, north, west, east)] of a region, in half-degree squares: lat_cell and lon_cell of the edges."""
    out = []
    for south, north, west, east, _, _ in REGIONS[region][1]:
        edges = [edge * 2 for edge in (south, north, west, east)]
        if any(edge != int(edge) for edge in edges) or not (south < north and west < east):
            raise ValueError('a box of the region "%s" has an edge that is no whole or half degree, or no room' % region)
        out.append(tuple(int(edge) for edge in edges))
    return out


_boxes = {}


def inside(region, lat_cell, lon_cell):
    """Whether the square (lat_cell, lon_cell) lies in a region."""
    boxes = _boxes.get(region)
    if boxes is None:
        boxes = _boxes[region] = boxes_of(region)
    for south, north, west, east in boxes:
        if south <= lat_cell < north and west <= lon_cell < east:
            return True
    return False


def squares_of(region):
    """Every square of a region."""
    return {(lat, lon) for south, north, west, east in boxes_of(region) for lat in range(south, north) for lon in range(west, east)}
