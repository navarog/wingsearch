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

No box lies across the meridian of 180 degrees. A square is named by its south-west corner, and its longitude
runs from 180 west (lon_cell -360) to the square that ends at 180 east (lon_cell 359): east of that square the
next is the first again. So a region that reaches over the meridian has a box that ends at 180 east and
another that begins at 180 west, and a box whose edges do not run from south to north and from west to east
inside the world is refused. A record at 180 degrees exactly is counted with the square that begins at 180
west: the reader folds it there (sightings_read.py).

Standard library only. No request.
"""

# name: (the short word a legend's line says, the boxes)
# The numbers in the reasons are of the coast's outline in the map base (scripts/bird-side/map/base.svg), in
# degrees and hundredths; test_sightings.py reads them from the base again.
# The mainland of Australia and Tasmania: the first region, and a part of every region that holds Australia.
_AUSTRALIA = (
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
)

# The Americas, as the map base draws them (its area `un-americas`): North, Central and South America with
# Greenland, the Caribbean, the Galapagos Islands, the Falkland Islands, South Georgia and the South Sandwich
# Islands. Hawaii and Easter Island are no land of the Americas there, and are out. West longitudes are written
# as "west" in the reasons.
_AMERICAS = (
        (67.5, 84.0, -168.5, -11.0,
         'the north of North America and of Greenland, from 67.5 north on',
         {'south': 'north of 67.5 north Greenland reaches east as far as 11.43 west; Iceland, which ends at 66.53 north, lies south '
                   'of this edge and is left out by the second box',
          'north': 'Greenland ends at 83.60 north, in the row that ends at 84.0 north',
          'west': 'north of 64 north Alaska begins at 168.09 west, in the column that begins at 168.5 west; the land of Asia '
                  'ends at 169.73 west, and two columns of sea lie between',
          'east': 'Greenland ends at 11.43 west, in the column that ends at 11.0 west; Jan Mayen, the nearest land to the east, '
                  'begins at 9.10 west'}),
        (64.0, 67.5, -168.5, -29.0,
         'North America and Greenland between 64 and 67.5 north',
         {'south': 'south of 64 north the islands of Alaska reach west of this box, as far as 178.17 west, and no land of Asia '
                   'lies on that side of the meridian of 180 degrees: its land at west longitudes ends at 64.28 north. The third box '
                   'holds what lies south of here',
          'north': 'where the first box begins',
          'west': 'as the first box',
          'east': 'in the strait between Greenland and Iceland: south of 67.5 north Greenland ends at 33.29 west, and Iceland begins '
                  'at 24.48 west'}),
        (30.0, 64.0, -180.0, -31.5,
         'North America between 30 and 64 north, with the Aleutian Islands as far as the meridian of 180 degrees',
         {'south': 'south of 30 north the Pacific coast of the Americas lies east of 118.40 west, and Hawaii lies between 18.96 and 22.22 '
                   'north: the fourth box begins further east and leaves it out',
          'north': 'where the second box begins',
          'west': 'the meridian of 180 degrees: on this side of it the islands of Alaska reach 178.17 west, and south of 64 north the land '
                  'of Asia ends at 179.57 east, on the other side. The sixth box holds the Aleutian Islands beyond the meridian',
          'east': 'Newfoundland ends at 52.65 west, and Greenland south of 64 north at 40.55 west; the Azores begin at 31.28 west, in '
                  'the column that begins at 31.5 west'}),
        (10.5, 30.0, -130.0, -31.5,
         'Mexico, Central America north of 10.5 north and the Caribbean',
         {'south': 'where the fifth box begins',
          'north': 'where the third box begins',
          'west': 'in the sea between Hawaii, which ends at 154.80 west, and the westmost island of Mexico, which begins at 118.40 west',
          'east': 'as the third box; Cape Verde, the nearest land to the east in these rows, begins at 25.34 west'}),
        (-60.0, 10.5, -95.0, -26.0,
         'South America and Central America south of 10.5 north, with the Galapagos Islands, the Falkland Islands, South Georgia and '
         'the South Sandwich Islands',
         {'south': 'the mainland ends at 55.89 south and the South Sandwich Islands at 58.49 south; the nearest land of Antarctica begins '
                   'at 60.52 south, in the row below this edge',
          'north': 'south of 10.5 north the Americas lie east of 95 west, and their islands in the Atlantic reach east of 31.5 west; Cape '
                   'Verde, which ends at 14.83 north, lies north of this edge and east of the fourth box',
          'west': 'the Galapagos Islands begin at 91.65 west; Easter Island, at 109.43 west, is no land of the Americas in the map base '
                  'and is out',
          'east': 'the South Sandwich Islands end at 26.26 west, in the column that ends at 26.0 west; Ascension, the nearest land to the '
                  'east, begins at 14.41 west'}),
        (51.0, 53.5, 172.0, 180.0,
         'the Aleutian Islands beyond the meridian of 180 degrees',
         {'south': 'these islands begin at 51.38 north, in the row that begins at 51.0 north',
          'north': 'they end at 53.01 north, in the row that ends at 53.5 north',
          'west': 'they begin at 172.49 east, in the column that begins at 172.0 east; the nearest islands of Asia end at 168.08 east, '
                  'and seven columns of sea lie between',
          'east': 'the meridian of 180 degrees, where the third box begins: a region that reaches over it has a box on each side'}),
)

# The islands of the strait between the mainland of Australia and Tasmania, which the first region leaves out:
# its two rows of squares lie between the boxes of the mainland and the box of Tasmania.
_BASS_STRAIT = (
        (-40.5, -39.5, 143.5, 148.5,
         'the islands of the strait between the mainland of Australia and Tasmania',
         {'south': 'where the box of Tasmania begins',
          'north': 'where the boxes of the mainland end',
          'west': 'the westmost island of the strait begins at 143.84 east, in the column that begins at 143.5 east',
          'east': 'the eastmost islands of the strait end at 148.47 east, in the column that ends at 148.5 east'}),
)

# New Zealand, as the map base draws it south of 30 south: the North and South Islands, Stewart Island, the
# islands to their south, and the Chatham Islands beyond the meridian of 180 degrees.
_NEW_ZEALAND = (
        (-53.0, -34.0, 165.5, 180.0,
         'the North and South Islands of New Zealand, Stewart Island and the islands to their south',
         {'south': 'the southmost island of New Zealand ends at 52.57 south, in the row that begins at 53.0 south; Macquarie Island, '
                   'the nearest land beyond it, lies south of 54.47 south and west of 158.96 east',
          'north': 'the North Island reaches 34.43 south, in the row that ends at 34.0 south; Norfolk Island, the nearest land to the '
                   'north, ends at 29.09 south',
          'west': 'the islands south of New Zealand begin at 165.89 east, in the column that begins at 165.5 east, and the South Island '
                  'at 166.49 east',
          'east': 'the North Island ends at 178.54 east; the box runs on to the meridian of 180 degrees, and the next box holds the '
                  'Chatham Islands beyond it'}),
        (-44.5, -43.5, -177.0, -175.5,
         'the Chatham Islands, beyond the meridian of 180 degrees',
         {'south': 'the islands end at 44.33 south, in the row that begins at 44.5 south',
          'north': 'they reach 43.72 south, in the row that ends at 43.5 south',
          'west': 'they begin at 176.85 west, in the column that begins at 177.0 west',
          'east': 'the islands end at 176.12 west as the map base draws them, and the box holds one column more, to 175.5 west, for '
                  'the small islands of the group that the base does not draw: in the downloads of 9 and 10 December 2026 the squares '
                  'of the name this region was made for end in that column, and east of it the name has no square in the Pacific at all'}),
)

# South-East Asia and New Guinea, as the map base draws them: its area of South-Eastern Asia (Myanmar, Thailand,
# Laos, Cambodia, Vietnam, Malaysia, Singapore, Brunei, Indonesia, the Philippines, East Timor, the Andaman and
# Nicobar Islands, Christmas Island) and the main part of Papua New Guinea. Bougainville and the islands beyond it
# are left out. A box cannot follow a border over land: the first two boxes also hold what lies of India, of
# Bangladesh and of China between their edges, north of 21 north and west of 108 east. The reasons say where
# each land of the region ends; "the name" in them is the name the region was made for, Mirafra javanica.
_SOUTH_EAST_ASIA_AND_NEW_GUINEA = (
        (23.5, 29.0, 93.0, 99.0,
         'the north of Myanmar',
         {'south': 'where the second box ends',
          'north': 'Myanmar ends at 28.52 north, in the row that ends at 29.0 north; the name has no square north of 21 north east of '
                   'this region\'s west edge',
          'west': 'north of 23.5 north Myanmar begins at 93.31 east, in the column that begins at 93.0 east',
          'east': 'north of 23.5 north Myanmar ends at 98.84 east, in the column that ends at 99.0 east'}),
        (-11.0, 23.5, 92.0, 108.0,
         'the mainland of South-East Asia west of 108 east, with Sumatra, the west of Java and the Andaman and Nicobar Islands',
         {'south': 'Indonesia ends at 10.91 south, in the row that begins at 11.0 south; the boxes of Australia begin further south',
          'north': 'Vietnam reaches 23.35 north, in the row that ends at 23.5 north; north of it Myanmar alone is South-East Asia, in '
                   'the first box',
          'west': 'Myanmar begins at 92.18 east, in the column that begins at 92.0 east. Over land this edge parts two birds by a gap '
                  'in the name\'s own squares: in the downloads of 9 and 10 December 2026 the squares of the name end at 86.0 east on '
                  'the side of India and begin again at 98.5 east, a gap 12.5 degrees wide, and the edge lies in it',
          'east': 'north of 18 north Vietnam ends at 107.97 east, in the column that ends at 108.0 east; the third box holds its coast '
                  'further south'}),
        (-11.0, 18.0, 108.0, 112.0,
         'the east of Vietnam\'s coast, the west of Borneo and the middle of Java',
         {'south': 'as the second box',
          'north': 'east of 108 east Vietnam ends at 16.33 north; the south of China begins at 18.22 north, in the row above this edge',
          'west': 'where the second box ends',
          'east': 'south of 21 north the land of China ends at 111.01 east: the fourth box, from 112 east on, reaches further north '
                  'and holds none of it'}),
        (-11.0, 21.0, 112.0, 127.0,
         'Borneo, the east of Java, the Philippines, Sulawesi and the islands as far as Timor',
         {'south': 'as the second box',
          'north': 'the Philippines reach 20.84 north, in the row that ends at 21.0 north; Taiwan begins at 21.93 north',
          'west': 'where the third box ends',
          'east': 'the Philippines end at 126.58 east, in the column that ends at 127.0 east; the fifth box holds what lies east of it'}),
        (-10.5, 3.0, 127.0, 144.0,
         'the Moluccas, the east end of Timor and New Guinea west of 144 east, with the islands of the strait south of it',
         {'south': 'west of 144 east New Guinea ends at 9.32 south; the box runs on to 10.5 south, where the third box of Australia '
                   'begins, and holds the islands of the strait between the two',
          'north': 'east of 127 east Indonesia reaches 2.60 north, in the row that ends at 3.0 north; Palau begins at 3.03 north',
          'west': 'where the fourth box ends',
          'east': 'east of 144 east the islands off New Guinea reach further south: the sixth box'}),
        (-12.0, 3.0, 144.0, 154.5,
         'New Guinea east of 144 east, with the islands off it',
         {'south': 'the islands off the south-east end of New Guinea end at 11.63 south, in the row that begins at 12.0 south; the '
                   'fourth box of Australia begins two degrees further south',
          'north': 'as the fifth box',
          'west': 'where the fifth box ends',
          'east': 'the main part of Papua New Guinea ends at 154.28 east, in the column that ends at 154.5 east; Bougainville begins at '
                  '154.54 east, and it and the islands beyond it are left out'}),
)

REGIONS = {
    'mainland Australia and Tasmania': ('Australia', _AUSTRALIA),
    'the Americas': ('the Americas', _AMERICAS),
    'Australia, Tasmania and New Zealand': ('Australia and New Zealand', _AUSTRALIA + _BASS_STRAIT + _NEW_ZEALAND),
    'South-East Asia, New Guinea and Australia': ('South-East Asia to Australia', _SOUTH_EAST_ASIA_AND_NEW_GUINEA + _AUSTRALIA),
}


def short_of(region):
    """The short word a legend's line says of a region."""
    return REGIONS[region][0]


def boxes_of(region):
    """[(south, north, west, east)] of a region, in half-degree squares: lat_cell and lon_cell of the edges."""
    out = []
    for south, north, west, east, _, _ in REGIONS[region][1]:
        edges = [edge * 2 for edge in (south, north, west, east)]
        if any(edge != int(edge) for edge in edges) or not (-90.0 <= south < north <= 90.0 and -180.0 <= west < east <= 180.0):
            raise ValueError('a box of the region "%s" has an edge that is no whole or half degree, or does not run from south to north '
                             'and from west to east inside the world (no box lies across the meridian of 180 degrees)' % region)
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
