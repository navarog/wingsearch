#!/usr/bin/env python3
"""made_up_site.py: MADE-UP maps of recorded sightings in the shape the site serves, for the browser tests and for pictures.

    python3 -I -B scripts/bird-side/sightings/made_up_site.py <a folder outside the repository>

Nothing this program writes is data, and nothing it writes comes onto the site. The site has no bird with a
map of recorded sightings until a download of counts is taken in (sightings_take_in.py), and that tool refuses
made-up counts. So that the frame of the two maps can be tried in a browser before then, this program makes

    <folder>/counts/made-up-counts-site.zip    made-up counts, by made_up.py's own run of numbers, for eight birds
    <folder>/run/                              what sightings.py makes of them: every picture carries the band
                                               "Made-up counts, not data", every record says `made_up`
    <folder>/site/index.json, <bird>.json      the same pieces in the shape of the files the site serves, for a
                                               test to answer the site's requests with
    <folder>/birds.json                        the eight birds: the card, the name of the files, the hexagons
                                               drawn, whether the bird has the part "The bird", whether it gets the view

The eight birds:

    the five of made_up.py        four get the view (both maps, the sightings first); the Wrybill has too few
                                  records and keeps its range map alone
    American Robin                a card without the part "The bird": the sightings alone. Its counts lie inside
                                  lands that were picked for the picture; they say nothing of where the bird lives
    Trumpeter Swan                a row of eight hexagons: the fewest that give the view
    Red Junglefowl                a row of seven: no view

A piece of `site/` is the tool's own piece without the band: the band is a rectangle and a line of text inside
the picture, which the site's lists of what a page is made of do not hold, and no list is widened for a made-up
map. The words stay in every such piece: its heading says "(made-up counts, not data)", and its picture's
description says that it is drawn from made-up counts. A test or a picture that shows such a piece lays the
band over the map itself. Every file of `site/` says `made_up`, which the site's own files never do.

The folder has to lie outside every repository and every build: the program stops before it writes anything
when the folder, or a folder above it, is a checkout (`.git`), holds an `angular.json`, or is a built site
(`ngsw.json`, `index.html`). `sightings_check.py` names a made-up piece that is put into the repository's data
all the same, and the build's own test fails on a build that holds one.

The folder is the program's own. `site/` and `run/` are emptied of what an earlier run left before they are
written again, and only of that: the program stops before it writes anything when `site/` holds anything but
`.json` files that say `made_up`, or `run/` anything but the files of an earlier run of the tool.

Standard library only. No request.
"""
import contextlib
import io
import json
import os
import random
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import made_up  # noqa: E402
import sightings  # noqa: E402
import sightings_site  # noqa: E402
from sightings_land import Land  # noqa: E402
from sightings_read import read_keys  # noqa: E402

ABOUT = 'MADE-UP counts, not data. Written by made_up_site.py for the browser tests and for pictures; nothing here is a fact about a bird.'
# The card without the part, and the lands its made-up counts are made inside (picked for the picture).
ALONE = (11, ('MEX', 'GTM'))
# The birds of the one number: (the card, how many hexagons its row of squares falls into, records a square).
ROWS = ((235, 8, 10), (417, 7, 100))
STAMP = re.compile(r'\n<g class="stamp">.*?</g>', re.S)
# What says that a folder is a checkout or a build.
NEVER_INSIDE = ('.git', 'angular.json', 'ngsw.json', 'index.html')


def not_here(folder):
    """Why nothing may be written into the folder, or None."""
    at = os.path.abspath(folder)
    while True:
        for name in NEVER_INSIDE:
            if os.path.exists(os.path.join(at, name)):
                return '%s lies in a repository or a built site (%s holds %s): made-up counts are written outside both.' % (
                    os.path.basename(os.path.abspath(folder)) or folder, 'it' if at == os.path.abspath(folder) else 'a folder above it', name)
        above = os.path.dirname(at)
        if above == at:
            return None
        at = above


def not_ours(served):
    """What the folder of the served files holds that no run of this program wrote. Its own files are regular
    `.json` files that say `made_up`; the folder is emptied of those, and of nothing else."""
    if not os.path.lexists(served):
        return []
    if os.path.islink(served) or not os.path.isdir(served):
        return ['']
    foreign = []
    for name in sorted(os.listdir(served)):
        path = os.path.join(served, name)
        mine = False
        if name.endswith('.json') and os.path.isfile(path) and not os.path.islink(path):
            try:
                with open(path, encoding='utf-8') as f:
                    doc = json.load(f)
                mine = isinstance(doc, dict) and doc.get('made_up') is True
            except (OSError, ValueError):
                mine = False
        if not mine:
            foreign.append(name)
    return foreign


def lines(land, by_card, lists):
    """The lines of the made-up counts: the five as made_up.py makes them, the card alone, the two rows."""
    out = []
    for card in made_up.FIVE:
        c = by_card[card]
        with open(os.path.join(lists, c['scientific'] + '.json'), encoding='utf-8') as f:
            inside = made_up.filled_squares(land, json.load(f))
        squares = made_up.bird_squares(random.Random(made_up.SEED * 1000 + card), land, inside, sparse=card in made_up.SPARSE)
        out += [(c['keys'][0], c['scientific'], lat, lon) + v for (lat, lon), v in sorted(squares.items())]
    card, lands = ALONE
    c = by_card[card]
    inside = made_up.filled_squares(land, {'fills': [{'area': area} for area in lands]})
    squares = made_up.bird_squares(random.Random(made_up.SEED * 1000 + card), land, inside)
    out += [(c['keys'][0], c['scientific'], lat, lon) + v for (lat, lon), v in sorted(squares.items())]
    for card, hexagons, records in ROWS:
        c = by_card[card]
        # squares on the equator, each in a hexagon of its own, side by side (hexagons one degree wide)
        out += [(c['keys'][0], c['scientific'], 0, 22 + 2 * k, records, 2, 1) for k in range(hexagons)]
    return out


def main(argv):
    if len(argv) != 1 or argv[0].startswith('-'):
        print(__doc__)
        return 2
    folder = os.path.abspath(argv[0])
    why = not_here(folder)
    if why:
        sys.stderr.write('made_up_site: nothing was written. %s\n' % why)
        return 2
    counts = os.path.join(folder, 'counts', 'made-up-counts-site.zip')
    run = os.path.join(folder, 'run')
    served = os.path.join(folder, 'site')
    foreign = ['/'.join(('site', name)).rstrip('/') for name in not_ours(served)] + ['run/' + name for name in sightings.earlier_run(run)[1]]
    if foreign:
        sys.stderr.write('made_up_site: nothing was written. The folder holds what this program did not write (%s%s): give it a folder of its own.\n'
                         % (', '.join(foreign[:5]), ', …' if len(foreign) > 5 else ''))
        return 2
    site = sightings_site.Site()
    land = site.land
    keys = os.path.join(HERE, 'keys.tsv')
    cards, _, _ = read_keys(keys)
    by_card = {c['card']: c for c in cards}
    for made in (os.path.dirname(counts), served):
        os.makedirs(made, exist_ok=True)
    made_up._write(counts, made_up._shuffled(random.Random(made_up.SEED), lines(land, by_card, os.path.join(HERE, 'made-up-lists'))), 'squares')
    said = io.StringIO()
    with contextlib.redirect_stdout(said), contextlib.redirect_stderr(said):
        code = sightings.main([counts, '--keys', keys, '--map', os.path.join(site.root, sightings_site.MAP), '--out', run, '--cards', 'all',
                               '--index', os.path.join(site.root, sightings_site.PARTS, 'index.json')])
    if code != 0:
        sys.stderr.write('made_up_site: the tool did not draw the made-up maps.\n%s' % said.getvalue())
        return 1
    with open(os.path.join(site.root, sightings_site.PARTS, 'index.json'), encoding='utf-8') as f:
        parts = json.load(f)['birds']

    for name in sorted(os.listdir(served)):                          # what an earlier run left
        os.remove(os.path.join(served, name))
    records = {}
    for name in sorted(os.listdir(run)):
        if not name.endswith('.json'):
            continue
        with open(os.path.join(run, name), encoding='utf-8') as f:
            record = json.load(f)
        with open(os.path.join(run, name[:-5] + '.html'), encoding='utf-8', newline='') as f:
            piece = f.read()
        if record.get('made_up') is not True or 'Made-up counts, not data' not in piece:
            sys.stderr.write('made_up_site: %s is not marked as made up: nothing of it is written.\n' % name)
            return 1
        # without the band, which is no element of a page; the words stay in the heading and in the description
        piece, cut = STAMP.subn('', piece)
        wrong = site.markup_problems(piece, '')
        if cut != 1 or wrong or '(made-up counts, not data)' not in piece or 'drawn from made-up counts, not data' not in piece:
            sys.stderr.write('made_up_site: the piece of %s is not one a page can hold without its band (%s).\n' % (name, '; '.join(wrong) or 'its words'))
            return 1
        doc = {'made_up': True, 'bird': record['scientific'], 'slug': record['slug'], 'labels': sightings_site.labels_of(piece), 'piece': piece}
        with open(os.path.join(served, name), 'w', encoding='utf-8', newline='') as f:
            f.write(sightings_site.as_json(doc))
        records[record['card']] = record
    index = {'about': ABOUT, 'made_up': True, 'birds': {r['scientific']: r['slug'] for r in sorted(records.values(), key=lambda r: r['scientific'])}}
    with open(os.path.join(served, 'index.json'), 'w', encoding='utf-8', newline='') as f:
        f.write(sightings_site.as_json(index))

    with open(os.path.join(run, 'birds.tsv'), encoding='utf-8') as f:
        table = [line.rstrip('\n').split('\t') for line in f]
    rows = {int(row[0]): dict(zip(table[0], row)) for row in table[1:]}
    birds = []
    for card in made_up.FIVE + (ALONE[0],) + tuple(row[0] for row in ROWS):
        c, row, record = by_card[card], rows[card], records.get(card)
        birds.append({'card': card, 'bird': c['name'], 'scientific': c['scientific'], 'slug': record['slug'] if record else None,
                      'hexagons': int(row['hexagons_drawn'] or 0), 'records': int(row['records_drawn'] or 0),
                      'part': c['scientific'] in parts, 'view': record is not None})
    with open(os.path.join(folder, 'birds.json'), 'w', encoding='utf-8', newline='') as f:
        f.write(sightings_site.as_json({'about': ABOUT, 'made_up': True, 'birds': birds}))
    print('made_up_site: MADE-UP counts, not data. %d birds; %d get the view: %s.' % (
        len(birds), len(records), ', '.join('%s (%d hexagons)' % (b['bird'], b['hexagons']) for b in birds if b['view'])))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
