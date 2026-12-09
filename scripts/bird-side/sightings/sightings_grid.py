#!/usr/bin/env python3
"""sightings_grid.py: from a half-degree square to a place on the map, and to its hexagon.

    from sightings_grid import Projection, Grid, LADDER, size_for

The counts come by half-degree square: the square (lat_cell, lon_cell) has its south-west corner at
lat_cell / 2, lon_cell / 2 degrees. Its middle is put on the map with the map's own projection (areas.json says
which: Miller cylindrical, 11 degrees east in the middle, ten units to a degree of longitude, the world 3,600
units round) and falls into one hexagon of a grid that is fixed in the map's units.

The grid. Hexagons stand on a point, in rows. A hexagon is `width` units wide from flat side to flat side; the
rows lie 0.866 widths apart and every other row is moved half a width to the side. Row 0 has its middles on the
equator (y = 0) and a middle at x = 0. Nothing else enters: not the bird, not the frame, not the order of the
lines. So a square falls into the same hexagon for every bird and on every run.

A width is one of LADDER, all whole degrees of longitude: with such a width no square's middle lies on the edge
between two columns of hexagons, every column of hexagons holds the same number of columns of squares, and the
grid joins itself where the map repeats (3,600 units on).

Standard library only. No request.
"""
import math

SQRT3 = math.sqrt(3.0)

# The widths a hexagon may have, in units of the map (ten to a degree of longitude): 1, 2, 3, 4, 6 and 8 degrees.
LADDER = (10, 20, 30, 40, 60, 80)
# A frame shows at most this many hexagons side by side. On a phone the map is 358 pixels wide, so a hexagon is
# never under 358 / 45 = 7.96 pixels wide there.
ACROSS_MOST = 45
# The side of a square, in degrees.
SQUARE = 0.5
# The squares of the world: lat_cell from -180 (the square from 90 S to 89.5 S) to 179, lon_cell from -360 to 359.
LAT_CELLS = (-180, 179)
LON_CELLS = (-360, 359)


class Projection:
    """The map's projection, with the three numbers areas.json gives for it."""

    def __init__(self, meta):
        self.central = float(meta['central_meridian'])
        self.units = float(meta['units_per_degree_of_longitude'])
        self.period = float(meta['period'])
        if abs(self.period - 360.0 * self.units) > 1e-9:
            raise ValueError('the map does not repeat after 360 degrees of longitude')

    def x(self, lon):
        return ((lon - self.central + 180.0) % 360.0 - 180.0) * self.units

    def y(self, lat):
        return -(180.0 * self.units / math.pi) * 1.25 * math.log(math.tan(math.pi / 4.0 + 0.4 * math.radians(lat)))

    def lat(self, y):
        return math.degrees((math.atan(math.exp(-y * math.pi / (180.0 * self.units * 1.25))) - math.pi / 4.0) / 0.4)

    def square_middle(self, lat_cell, lon_cell):
        """Where the middle of a square lies on the map."""
        return self.x(lon_cell * SQUARE + SQUARE / 2.0), self.y(lat_cell * SQUARE + SQUARE / 2.0)

    def square_height(self, lat):
        """How tall a square is on the map at this latitude, in units. It is `SQUARE * units` wide everywhere."""
        return SQUARE * self.units / math.cos(math.radians(0.8 * lat))


class Grid:
    """The hexagons of one width. A hexagon is named (c, r): r is its row, and its middle lies at
    x = c * width / 2, y = r * width * 0.866; c is even in an even row and odd in an odd one, and runs from
    -n to n - 1, where n hexagons stand side by side round the world."""

    def __init__(self, width, period=3600.0):
        if width not in LADDER:
            raise ValueError('a hexagon is %s units wide, never %r' % (', '.join(str(w) for w in LADDER), width))
        self.width = width
        self.period = period
        self.n = int(round(period / width))
        if abs(self.n * width - period) > 1e-9:
            raise ValueError('hexagons %r units wide do not go round the map a whole number of times' % (width,))
        self.side = width / SQRT3                      # from the middle to a point, and the length of a side
        self.row = 1.5 * self.side                     # from one row to the next

    def of_point(self, x, y):
        """The hexagon a point of the map lies in."""
        rf = y / self.row
        qf = x / self.width - rf / 2.0
        # round in the three directions of the grid, and mend the one that was rounded furthest
        sf = -qf - rf
        q, r, s = round(qf), round(rf), round(sf)
        dq, dr, ds = abs(q - qf), abs(r - rf), abs(s - sf)
        if dq > dr and dq > ds:
            q = -r - s
        elif dr > ds:
            r = -q - s
        return self.wrapped(2 * q + r, r)

    def wrapped(self, c, r):
        """The same hexagon under its one name: c between -n and n - 1."""
        n2 = 2 * self.n
        return ((c + self.n) % n2) - self.n, r

    def middle(self, hexagon):
        c, r = hexagon
        return c * self.width / 2.0, r * self.row

    def neighbours(self, hexagon):
        """The six hexagons that share a side with this one."""
        c, r = hexagon
        return [self.wrapped(c + dc, r + dr) for dc, dr in ((2, 0), (-2, 0), (1, 1), (-1, 1), (1, -1), (-1, -1))]

    def corners(self, shrink=1.0):
        """The six corners of a hexagon, from its middle, beginning at the top and going round by the right."""
        w, s = self.width / 2.0 * shrink, self.side * shrink
        return ((0.0, -s), (w, -s / 2.0), (w, s / 2.0), (0.0, s), (-w, s / 2.0), (-w, -s / 2.0))

    def box(self, hexagon):
        """(x0, y0, x1, y1) of the whole hexagon."""
        x, y = self.middle(hexagon)
        return x - self.width / 2.0, y - self.side, x + self.width / 2.0, y + self.side


def width_no_hexagon_stays_empty(projection, lat):
    """The least width at which every hexagon inside a region whose every square has records holds the middle
    of a square, at this latitude.

    A hexagon on its point holds an upright box as wide as itself and one side tall, and narrower, taller boxes
    up to its points: a box `a` wide holds one that is (2 - 2a / width) sides tall. A box as large as a square
    always holds the middle of one. So the width must be at least (a + 1.732 b) / 2 for squares a wide and b tall."""
    a = SQUARE * projection.units
    return (a + SQRT3 * projection.square_height(lat)) / 2.0


def size_for(frame, projection):
    """The width of the hexagons on a map that shows this frame: the least of LADDER with which

    1. the frame shows at most ACROSS_MOST hexagons side by side, and
    2. no hexagon between hexagons of a fully reported region can stay empty, as far north and south as the frame
       reaches (that asks for 2 degrees where a frame reaches beyond 68.4 degrees, and for no more anywhere).

    From the frame alone: two birds in one frame have the same hexagons."""
    need = frame['box'][2] / float(ACROSS_MOST)
    ll = frame['lonlat']
    reach = min(max(abs(ll['north']), abs(ll['south'])), LAT_CELLS[1] * SQUARE + SQUARE / 2.0)
    need = max(need, width_no_hexagon_stays_empty(projection, reach))
    for width in LADDER:
        if width >= need - 1e-9:
            return width
    return LADDER[-1]
