#!/usr/bin/env python3
"""page_copy.py: a copy of a bird's handed-over page with the map of recorded sightings put into it, to look at.

    python3 -I page_copy.py <the page> <the bird's .html from sightings.py> --map <folder> -o <the copy>

The piece is put into the section "Range", right under the map that is filled by named lands (the first
`.sx-map` of the section) and before the lines that follow it; the map base is put into the piece's empty
place, as the site does for a page's own map; and the piece's style (sightings_draw.BLOCK_STYLE) is added to
the page's head. Nothing else of the page is changed, and the page itself is not written to.

This is a tool for looking, not a part of the site.

Standard library only. No request.
"""
import argparse
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import sightings_draw  # noqa: E402
from sightings_land import BASE_FROM, BASE_TO, Land  # noqa: E402


def end_of_div(text, start):
    """Where the <div> that opens at `start` ends (the place after its </div>)."""
    depth = 0
    for m in re.finditer(r'<div\b|</div>', text[start:]):
        depth += 1 if m.group(0) != '</div>' else -1
        if depth == 0:
            return start + m.end()
    raise ValueError('a <div> that does not end')


def place_of_the_piece(page):
    """Where the piece goes in a page, or in a page's part: right after the first map of the section "Range"."""
    a = page.find('<section class="part sx-part sx-range')
    if a < 0:
        raise ValueError('the page has no section "Range"')
    first = page.find('<div class="sx-map">', a)
    if first < 0 or first > page.find('</section>', a):
        raise ValueError('the section "Range" has no map')
    return end_of_div(page, first)


def with_the_piece(page, piece, base):
    if piece.count(BASE_FROM + BASE_TO) != 1:
        raise ValueError('the piece does not have the place of the map base once')
    at = place_of_the_piece(page)
    piece = piece.strip().replace(BASE_FROM + BASE_TO, base)
    page = page[:at] + piece + page[at:]
    if page.count('</head>') != 1:
        raise ValueError('the page does not have one </head>')
    return page.replace('</head>', '<style>%s</style>\n</head>' % sightings_draw.BLOCK_STYLE)


def main(argv):
    p = argparse.ArgumentParser(description='A copy of a bird\'s page with the map of recorded sightings in it.')
    p.add_argument('page')
    p.add_argument('piece')
    p.add_argument('--map', default=None)
    p.add_argument('-o', '--out', required=True)
    args = p.parse_args(argv)
    land = Land(args.map)
    with open(args.page, encoding='utf-8', newline='') as f:
        page = f.read()
    with open(args.piece, encoding='utf-8', newline='') as f:
        piece = f.read()
    with open(args.out, 'w', encoding='utf-8', newline='') as f:
        f.write(with_the_piece(page, piece, land.base))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
