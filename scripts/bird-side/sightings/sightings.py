#!/usr/bin/env python3
"""sightings.py: from the file of counts to the maps of recorded sightings, in one command.

    python3 -I sightings.py <the zip, or its table> --keys <table of keys> --map <folder> --out <folder>
            [--cards 2,194,435,232,357 | --cards all]
            [--meta gbif-<key>.meta.json | --date "08 December 2026" --doi 10.15468/dl.xxxxxx --licence "CC BY-NC 4.0"]
            [--without-ebird]
            [--cell-letters from-origin|as-read] [--cell-degrees nearest-corner|lower-edge]
            [--index <the site's index of its pages>]

What it writes into --out:

    REPORT.md          the file (its SHA-256, its table, its columns), the download as its own record states it,
                       the birds with lines and without, the keys of the file that belong to no card, which birds
                       get no map and why, the birds whose map a small far group of hexagons decides, and, with
                       --index, how many birds get which views on the site
    birds.tsv          a line for every card: its squares and records, its frame, its hexagons, the outcome
    no-card.tsv        the keys of the file that belong to no card
    <bird>.svg         the map of each card asked for with --cards (the base and the hexagons)
    <bird>.html        the piece of a page: heading, map, line, legend, credit; the base's place is left empty
    <bird>.json        the map's numbers, its drawn hexagons with their records, and its words: enough to make
                       the picture and the piece again without the file of counts (see again() below)
    seen.css           the style of that piece

<bird> is the bird's name in small plain letters with hyphens (`swainsons-hawk`, `kakapo`), as the site names its
pages; with --index (the site's `index.json`) a bird that has a page gets the name the site itself gave it.

The folder --out holds what the last run wrote and nothing else: what an earlier run of this command left there
is taken away before anything is written (a bird that had a map then and has none now keeps no old piece), and
a folder that holds anything this command did not write is refused.

A map drawn from a download carries the download's credit: its date, its DOI and its licence. They are read
from the download's own record, the file GBIF answers with when it is asked for the download: --meta, or the
file gbif-<key>.meta.json that lies beside a file of counts named gbif-<key>.zip (sightings_download.py says what
is held of it; one plain sentence stops the command, and nothing is written, where it does not hold). A run
without that record takes the three from --date, --doi and --licence; without either only the report is
written. A file whose name, or whose zip's comment, says "made-up" needs none of this: every map from it is
marked "Made-up counts, not data" inside the picture, and its credit keeps the three places open.

The request the download is made from counts eBird's records, and the maps say nothing of eBird. For a download
whose request left eBird's dataset out, --without-ebird puts the sentence that says so under every map.

The same file gives the same bytes on every run. Standard library only. No request.
"""
import argparse
import json
import os
import re
import sys
import time
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sightings_download  # noqa: E402
import sightings_draw  # noqa: E402
import sightings_rule  # noqa: E402
import sightings_words  # noqa: E402
from sightings_land import Land  # noqa: E402
from sightings_read import Broken, read  # noqa: E402

SAMPLE = (2, 194, 435, 232, 357)
BIRDS_COLUMNS = ('card_id', 'name', 'scientific_name', 'squares', 'records', 'joined_by', 'outcome', 'why', 'frame', 'hexagon_width',
                 'hexagons_drawn', 'records_drawn', 'hexagons_left_out', 'records_left_out', 'hexagons_beyond', 'records_beyond',
                 'far_groups_hexagons', 'far_groups_records', 'far_groups_decide', 'frame_without_far_groups',
                 'hexagon_width_without_far_groups', 'outcome_without_far_groups', 'counts')
# The last column of both tables: what the numbers of the line are.
COUNTS_MADE_UP, COUNTS_DOWNLOAD = 'made-up counts, not data', 'download'


_NAME = re.compile(r'^[a-z0-9]+(-[a-z0-9]+)*$')


def slug_of(name):
    """The name of a bird's files and of its piece's ids, from the bird's own name: small plain letters and figures
    with hyphens between. An apostrophe goes ("Swainson's Hawk": swainsons-hawk), and a letter with a mark stands
    without its mark ("Kākāpō": kakapo)."""
    plain = ''.join(ch for ch in unicodedata.normalize('NFKD', name) if not unicodedata.combining(ch))
    return re.sub(r'[^a-z0-9]+', '-', plain.lower().replace("'", '').replace('’', '')).strip('-')


def names_of_the_site(path):
    """{scientific name: the name of the bird's page}, from the site's index of its pages (the field `birds` of its
    index.json). What the index says is read as a name and nothing else: small letters, figures and hyphens, since
    it becomes the name of a file and an id."""
    try:
        with open(path, encoding='utf-8') as f:
            birds = json.load(f)['birds']
    except (OSError, ValueError, KeyError, TypeError):
        birds = None
    if not isinstance(birds, dict):
        raise Broken('The index of the site\'s pages (%s) is not a file with a field `birds`.' % os.path.basename(path))
    for scientific, name in sorted(birds.items()):
        if not isinstance(name, str) or not _NAME.match(name):
            raise Broken('The index of the site\'s pages names the page of %s %s: a name is small letters, figures and hyphens.'
                         % (scientific, json.dumps(name, ensure_ascii=False)))
    return birds


def names_of(cards, site=None):
    """{card: the name of its files}: the site's own name for the bird's page where the index has one, else slug_of.
    Two cards never share a name."""
    names, taken = {}, {}
    for c in cards:
        name = (site or {}).get(c['scientific']) or slug_of(c['name'])
        if not _NAME.match(name):
            raise Broken('No name for the files of card %d (%s) can be made of its name.' % (c['card'], c['name']))
        if name in taken:
            raise Broken('Cards %d and %d would both have files named %s.' % (taken[name], c['card'], name))
        names[c['card']], taken[name] = name, c['card']
    return names


OURS = ('REPORT.md', 'birds.tsv', 'no-card.tsv', 'seen.css')


def earlier_run(folder):
    """(the files an earlier run of this command left in the folder, what else the folder holds).
    A bird's three files are known by its record: a <name>.json that names itself and the file of counts."""
    if not os.path.isdir(folder):
        return [], ([] if not os.path.exists(folder) else [os.path.basename(folder)])
    names = sorted(os.listdir(folder))
    birds = set()
    for name in names:
        path = os.path.join(folder, name)
        if name.endswith('.json') and _NAME.match(name[:-5]) and os.path.isfile(path):
            try:
                with open(path, encoding='utf-8') as f:
                    doc = json.load(f)
            except (OSError, ValueError):
                continue
            if isinstance(doc, dict) and doc.get('slug') == name[:-5] and 'file_sha256' in doc and 'hexagon_width' in doc:
                birds.add(name[:-5])
    ours, others = [], []
    for name in names:
        stem, ext = os.path.splitext(name)
        mine = os.path.isfile(os.path.join(folder, name)) and (name in OURS or (ext in ('.svg', '.html', '.json') and stem in birds))
        (ours if mine else others).append(name)
    return ours, others


def again(numbers, land):
    """(the picture, the piece of a page) of a bird, from its .json alone, byte for byte as they were written.
    A check that holds a page to its record can redraw the map with this, without the file of counts."""
    frame = dict(land.frames[numbers['frame']], id=numbers['frame'])
    plan = {'map': True, 'width': numbers['hexagon_width'], 'frame': frame,
            'drawn': {(c, r): [records, None, 0] for c, r, records in numbers['drawn']}, 'left_out': {}, 'beyond': {},
            'records': numbers['records'], 'records_left_out': numbers['records_left_out']}
    w, slug = numbers['words'], numbers['slug']
    return (sightings_draw.svg(plan, land, 'map-%s-seen' % slug, w['alt'], w['stamp']) + '\n',
            sightings_draw.block(plan, land, slug, w) + '\n')


def _tsv(path, head, rows):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write('\t'.join(head) + '\n')
        for row in rows:
            f.write('\t'.join('' if v is None else str(v) for v in row) + '\n')


def _outcome(plan):
    """A plan in a few words, for the report's tables."""
    if 'frame' not in plan or 'width' not in plan:
        return 'no map (%s)' % sightings_rule.WHY[plan['why']]
    said = 'frame `%s`, hexagons %d° wide, %s drawn' % (plan['frame']['id'], plan['width'] // 10, sightings_words.number(len(plan['drawn'])))
    return said if plan['map'] else 'no map (%s; %s)' % (sightings_rule.WHY[plan['why']], said)


def _so_many(count, one, many):
    """'1 hexagon', '2,815 hexagons'."""
    return '1 %s' % one if count == 1 else '%s %s' % (sightings_words.number(count), many)


# What a bird's page shows, by whether the bird has the part "The bird" on the site (its filled map stands
# there) and whether it gets a map of sightings.
VIEWS = (('both views, Sightings first', True, True), ('Range only', True, False),
         ('Sightings alone', False, True), ('neither', False, False))


def views(cards, plans, site):
    """[(what a page shows, how many birds)] for the four cases, by the site's index of its pages."""
    count = {name: 0 for name, _, _ in VIEWS}
    for c in cards:
        plan = plans.get(c['card'])
        has = (c['scientific'] in site, bool(plan and plan['map']))
        count[next(name for name, part, seen in VIEWS if (part, seen) == has)] += 1
    return [(name, count[name]) for name, _, _ in VIEWS]


def views_table(cards, plans, site):
    out = ['| What the page shows | Birds |', '|---|---|']
    out += ['| %s | %s |' % (name, sightings_words.number(k)) for name, k in views(cards, plans, site)]
    return out


def report(got, plans, asked, download, drew, far=None, site=None):
    n = sightings_words.number
    cards = got['cards']
    with_lines = [c for c in cards if c['card'] in got['rows']]
    without = [c for c in cards if c['card'] not in got['rows']]
    maps = [c for c in with_lines if plans[c['card']]['map']]
    back = [c for c in with_lines if not plans[c['card']]['map']]
    out = ['# The file of counts, as it was read', '']
    if got['made_up']:
        out += ['**Made-up counts, not data.** The file says so itself (its name or its comment). Nothing below is a fact about a bird.', '']
    out += ['## The file', '',
            '- File: `%s`, %s bytes, SHA-256 `%s`.' % (got['file'], n(got['bytes']), got['sha256']),
            '- Table: `%s`, %s lines%s.' % (got['table'], n(got['lines']), ' after a header' if got['header'] else ', no header (the request\'s order was taken)'),
            '- Form: %s.' % ('the first (lat_cell and lon_cell)' if got['form'] == 'squares' else 'the second (a code of the grid in the column `cell`)'),
            '- Columns read: %s.' % ', '.join('`%s`' % c for c in got['columns'])]
    if got['not_read']:
        out.append('- Columns not read: %s.' % ', '.join('`%s`' % c for c in got['not_read']))
    if got['also_in_the_zip']:
        out.append('- Also in the zip, not read: %s.' % ', '.join('`%s`' % c for c in got['also_in_the_zip']))
    if not got['has_years']:
        out.append('- **The file has no column `years`.** The rule for single far records then goes by records: %s' % sightings_words.RULE_WITHOUT_YEARS)
    if got['folded']:
        out.append('- %s lines stood on an edge of the world exactly (a pole, or the meridian of 180°) and were counted with the square inside it.' % n(got['folded']))
    if got['cell']:
        c = got['cell']
        out += ['', '## The code of the second form: what was assumed', '',
                '- The degrees were read as `%s` and the letter as `%s` (sightings_read.cell_square says what each means).' % (c['degrees'], c['letters']),
                '- Lines whose code has zero degrees south or west: %s. Lines with zero degrees north or east: %s.' % (n(c['zero_south_or_west']), n(c['zero_north_or_east']))]
        if c['degrees'] == 'nearest-corner' and c['zero_south_or_west']:
            out.append('- A code with zero degrees south or west exists only when the degrees are counted from the equator and from Greenwich: the file agrees with that reading.')
        elif c['degrees'] == 'nearest-corner' and c['zero_north_or_east'] >= 100:
            out.append('- **Look at this.** The file has lines just north of the equator or just east of Greenwich and none just south or west. '
                       'The degrees may be counted from the square\'s other edge: read the file again with `--cell-degrees lower-edge` and compare.')
        else:
            out.append('- The file holds too few lines near the equator and Greenwich to say whether the degrees were read the right way.')
        out.append('- Which quarter a letter names could not be checked against the file. A wrong reading moves a square by half a degree inside its own one-degree square.')
    if download.get('doi'):
        out += ['', '## The download', '']
        if download.get('key'):
            out.append('- Read from the download\'s own record. Key: `%s`. Created: %s.' % (download['key'], download['created']))
        else:
            out.append('- As the command was told (`--date`, `--doi`, `--licence`); no record of the download was read.')
        out += ['- Citation: %s' % sightings_download.citation(download['date'], download['doi']),
                '- Licence: %s (%s).' % (download['licence'], download['licence_address'])]
        if download.get('total_records') is not None or download.get('datasets') is not None:
            out.append('- The record says: `totalRecords` %s, `numberDatasets` %s.' % (download.get('total_records'), download.get('datasets')))
        out += ['- %s' % line for line in download.get('request') or []]
    out += ['', '## The birds', '',
            '- Cards in the table of keys: %s. With lines in the file: %s. Without: %s.' % (n(len(cards)), n(len(with_lines)), n(len(without))),
            '- Found by their name, not by a key: %s.' % (', '.join('%s (card %d, %s lines)' % (c['name'], c['card'], n(got['joined_by_name'][c['card']]))
                                                          for c in cards if c['card'] in got['joined_by_name']) or 'none')]
    if got['merged']:
        out.append('- Squares that stood twice for one card (under two keys of the card, or on a line of the world\'s last edge) were made one: %s. '
                   'The records were added; of the years and datasets the greater number stands.'
                   % ', '.join('%s (card %d, %s squares)' % (c['name'], c['card'], n(got['merged'][c['card']])) for c in cards if c['card'] in got['merged']))
    out.append('- Lines of keys that belong to no card: %s, under %s (`no-card.tsv`).'
               % (n(sum(v[1] for v in got['no_card'].values())), _so_many(len(got['no_card']), 'key', 'keys')))
    if without and len(without) <= 60:
        out += ['', '### Birds without a line (%s)' % n(len(without)), '', '| Card | Bird | Asked by |', '|---|---|---|']
        out += ['| %d | %s | %s |' % (c['card'], c['name'], ', '.join(str(k) for k in c['keys']) or 'name') for c in without]
    elif without:
        out += ['', 'The %s birds without a line are listed in `birds.tsv` (outcome `no lines`).' % n(len(without))]
    out += ['', '## The maps', '',
            '- The rule\'s numbers: a hexagon needs a square with records from %d different years, or a drawn neighbour; a map needs %d drawn hexagons with %d records; '
            'the steps of shade begin at %s records.' % (sightings_rule.MIN_YEARS, sightings_rule.MIN_HEXAGONS, sightings_rule.MIN_RECORDS,
                                                         ', '.join(n(s) for s in sightings_rule.STEPS)),
            '- Birds that would get a map of sightings: %s. Birds with lines that fall back to their filled map: %s.' % (n(len(maps)), n(len(back)))]
    why = {}
    for c in back:
        why.setdefault(plans[c['card']]['why'], []).append(c)
    for reason in ('nothing drawn', 'few hexagons', 'few records'):
        if reason in why:
            out.append('  - %s: %s.' % (sightings_rule.WHY[reason], n(len(why[reason]))))
    widths = {}
    for c in maps:
        widths[plans[c['card']]['width']] = widths.get(plans[c['card']]['width'], 0) + 1
    if widths:
        out.append('- Hexagon widths of the maps, in degrees of longitude: %s.' % ', '.join('%d° on %s' % (w // 10, n(k)) for w, k in sorted(widths.items())))
    left = sum(plans[c['card']]['records_left_out'] for c in with_lines)
    total = sum(plans[c['card']]['records_left_out'] + plans[c['card']]['records'] for c in with_lines)
    beyond = sum(plans[c['card']].get('records_beyond', 0) for c in with_lines)
    total += beyond
    out.append('- Records in hexagons that the rule leaves out: %s of %s (%.2f%%).' % (n(left), n(total), 100.0 * left / total if total else 0.0))
    if beyond:
        out.append('- Records in hexagons that pass the rule and lie wholly north of %d° N, where no map reaches, so are not shown '
                   'and not counted as drawn: %s, in %s of %s (`birds.tsv`, columns `hexagons_beyond`, `records_beyond`).'
                   % (sightings_rule.NORTH, n(beyond), _so_many(sum(len(plans[c['card']].get('beyond', ())) for c in with_lines), 'hexagon', 'hexagons'),
                      _so_many(sum(1 for c in with_lines if plans[c['card']].get('beyond')), 'bird', 'birds')))
    if back and len(back) <= 60:
        out += ['', '### Birds that fall back (%s)' % n(len(back)), '', '| Card | Bird | Why | Drawn hexagons | Records in them |', '|---|---|---|---|---|']
        out += ['| %d | %s | %s | %d | %s |' % (c['card'], c['name'], sightings_rule.WHY[plans[c['card']]['why']], len(plans[c['card']]['drawn']),
                                               n(plans[c['card']]['records'])) for c in back]
    elif back:
        out += ['', 'The %s birds that fall back are listed in `birds.tsv` (outcome `falls back`).' % n(len(back))]
    # what the rule does not stop: a small far group that decides a map
    far = far or {}
    decided = [c for c in with_lines if c['card'] in far and far[c['card']]['decides']]
    share = '%g%%' % (100.0 * sightings_rule.SMALL_SHARE)
    out += ['', '### Birds whose map a small far group decides (%s)' % n(len(decided)), '',
            'The frame goes round every drawn hexagon, and one far square with records from %d years is drawn. So a few records far '
            'from the rest can widen a bird\'s frame, and with it the hexagons, until the bird has no map. This table names every bird '
            'for which that happens: its drawn hexagons that touch no other group and together hold under %s of its drawn records '
            '(its small far groups), and the map the bird would have without them. Such a group can be a stray place, and it can be '
            'a part of the range that is thinly reported: the table cannot tell which. The rule draws them all the same: whether it '
            'should is a decision to take with these birds in view. Birds with such groups in all: %s (`birds.tsv`, the columns '
            '`far_groups_…`).' % (sightings_rule.MIN_YEARS, share, n(len([c for c in with_lines if c['card'] in far])))]
    if decided and len(decided) <= 60:
        out += ['', '| Card | Bird | As built | Without its small far groups | The groups |', '|---|---|---|---|---|']
        out += ['| %d | %s | %s | %s | %s in %s |' % (
            c['card'], c['name'], _outcome(plans[c['card']]), _outcome(far[c['card']]['plan']),
            _so_many(far[c['card']]['records'], 'record', 'records'), _so_many(far[c['card']]['hexagons'], 'hexagon', 'hexagons')) for c in decided]
    elif decided:
        out += ['', 'They are listed in `birds.tsv` (column `far_groups_decide`).']
    out += ['', '## The views on the site', '']
    if site is None:
        out.append('Not counted: without `--index` (the site\'s index of its pages) it is not known which birds have the part with a filled map.')
    else:
        out += ['A bird that has the part "The bird" has a map filled by named lands there (the view "Range"); a bird with a map of '
                'sightings has the view "Sightings". Of the %s cards:' % n(len(cards)), '']
        out += views_table(cards, plans, site)
    out += ['', '## The maps that were drawn', '']
    if not drew and asked:
        out.append('None: a map from a download carries its credit. Give the download\'s own record (`--meta`), or `--date`, `--doi` and `--licence`.')
    for card, slug, plan, w in drew:
        c = next(c for c in cards if c['card'] == card)
        if plan['map']:
            out.append('- Card %d, %s: `%s.svg`. Frame `%s`, hexagons %d° wide; %s drawn with %s records; left out %s with %s. %s'
                       % (card, c['name'], slug, plan['frame']['id'], plan['width'] // 10, n(len(plan['drawn'])), n(plan['records']),
                          n(len(plan['left_out'])), n(plan['records_left_out']), w['where']))
        else:
            out.append('- Card %d, %s: no map. %s' % (card, c['name'], sightings_words.fallback_words(plan)))
    return '\n'.join(out) + '\n'


def main(argv):
    p = argparse.ArgumentParser(description='From the file of counts by square to the maps of recorded sightings.')
    p.add_argument('file')
    p.add_argument('--keys', required=True)
    p.add_argument('--map', default=None)
    p.add_argument('--out', required=True)
    p.add_argument('--cards', default=','.join(str(c) for c in SAMPLE), help='card ids divided by commas, or "all"')
    p.add_argument('--meta', default=None, help='the download\'s own record (gbif-<key>.meta.json): the date, the DOI and the licence are read from it')
    p.add_argument('--date')
    p.add_argument('--doi')
    p.add_argument('--licence')
    p.add_argument('--without-ebird', action='store_true', help='the download\'s request left eBird\'s dataset out: every map says so')
    p.add_argument('--cell-letters', choices=('from-origin', 'as-read'), default='from-origin')
    p.add_argument('--cell-degrees', choices=('nearest-corner', 'lower-edge'), default='nearest-corner')
    p.add_argument('--index', default=None, help='the site\'s index of its pages (index.json): a bird with a page gets the site\'s name for its files')
    args = p.parse_args(argv)

    t0 = time.time()
    try:
        asked = None if args.cards.strip() == 'all' else [int(c) for c in args.cards.split(',') if c.strip()]
    except ValueError:
        sys.stderr.write('sightings: nothing was written. --cards takes the numbers of cards divided by commas, or "all"; it was given "%s".\n' % args.cards)
        return 2
    old, foreign = earlier_run(args.out)
    if foreign:
        sys.stderr.write('sightings: nothing was written. %s holds what this command did not write (%s%s): give it a folder of its own.\n'
                         % (args.out, ', '.join(foreign[:5]), ', …' if len(foreign) > 5 else ''))
        return 2
    try:
        site = names_of_the_site(args.index) if args.index else None
    except Broken as e:
        sys.stderr.write('sightings: nothing was written. %s\n' % e)
        return 2
    # the download, before the file of counts is read: its own record, or the three options
    options = [name for name in ('date', 'doi', 'licence') if getattr(args, name)]
    meta = args.meta or (None if options else sightings_download.meta_beside(args.file))
    download = {'date': None, 'doi': None, 'licence': None, 'licence_address': None, 'key': None}
    try:
        if meta and options:
            raise Broken('The date, the DOI and the licence are read from the download\'s own record (%s): leave out %s.'
                         % (os.path.basename(meta), ', '.join('--' + name for name in options)))
        if meta:
            download = sightings_download.read_meta(meta, args.file, ebird_counted=not args.without_ebird)
        elif len(options) == 3:
            download = sightings_download.of_options(args.date, args.doi, args.licence)
    except Broken as e:
        sys.stderr.write('sightings: nothing was written. %s\n' % e)
        return 2
    try:
        got = read(args.file, args.keys, letters=args.cell_letters, degrees=args.cell_degrees)
    except Broken as e:
        sys.stderr.write('sightings: the file was refused. %s\n' % e)
        return 2
    try:
        names = names_of(got['cards'], site)
    except Broken as e:
        sys.stderr.write('sightings: nothing was written. %s\n' % e)
        return 2
    t1 = time.time()
    land = Land(args.map)
    by_card = {c['card']: c for c in got['cards']}
    if asked is None:
        asked = [c['card'] for c in got['cards']]
    for card in asked:
        if card not in by_card:
            sys.stderr.write('sightings: nothing was written. There is no card %d in the table of keys.\n' % card)
            return 2
    plans, far = {}, {}
    for card, rows in got['rows'].items():
        squares = rows.squares(got['has_years'])
        plans[card] = sightings_rule.plan(squares, land)
        groups = sightings_rule.far_groups(squares, land, plans[card])
        if groups:
            far[card] = groups
    t2 = time.time()

    os.makedirs(args.out, exist_ok=True)
    for name in old:                                     # what an earlier run left: a bird without a map keeps no old piece
        os.remove(os.path.join(args.out, name))
    may_draw = got['made_up'] or bool(download['doi'])
    drew = []
    if may_draw:
        for card in asked:
            c = by_card[card]
            slug = names[card]
            plan = plans.get(card) or sightings_rule.plan([], land)
            w = None
            if plan['map']:
                squares = got['rows'][card].squares(got['has_years'])
                w = sightings_words.words(plan, land, squares, made_up=got['made_up'], download=download,
                                          ebird_included=not args.without_ebird, has_years=got['has_years'])
                svg = sightings_draw.svg(plan, land, 'map-%s-seen' % slug, w['alt'], w['stamp'])
                with open(os.path.join(args.out, slug + '.svg'), 'w', encoding='utf-8', newline='') as f:
                    f.write(svg + '\n')
                with open(os.path.join(args.out, slug + '.html'), 'w', encoding='utf-8', newline='') as f:
                    f.write(sightings_draw.block(plan, land, slug, w) + '\n')
                # what the map rests on: the file of counts by its SHA-256, the download by its DOI, its date, its
                # licence and its key, and the bird by the keys its lines were asked under
                numbers = {'card': card, 'bird': c['name'], 'scientific': c['scientific'], 'slug': slug, 'made_up': got['made_up'],
                           'file_sha256': got['sha256'], 'keys': list(c['keys']),
                           'doi': download['doi'], 'date': download['date'], 'licence': download['licence'],
                           'licence_address': download['licence_address'], 'download_key': download['key'],
                           'drawn': [[h[0], h[1], plan['drawn'][h][0]] for h in sorted(plan['drawn'], key=lambda h: (h[1], h[0]))],
                           'frame': plan['frame']['id'], 'box': plan['frame']['box'], 'hexagon_width': plan['width'],
                           'hexagons': len(plan['drawn']), 'records': plan['records'],
                           'hexagons_left_out': len(plan['left_out']), 'records_left_out': plan['records_left_out'],
                           'hexagons_beyond': len(plan['beyond']), 'records_beyond': plan['records_beyond'],
                           'by_step': [sum(1 for v in plan['drawn'].values() if sightings_rule.step_of(v[0]) == i) for i in range(len(sightings_rule.STEPS))],
                           'where': sightings_words.where(plan, land, squares), 'words': w}
                with open(os.path.join(args.out, slug + '.json'), 'w', encoding='utf-8', newline='') as f:
                    f.write(json.dumps(numbers, ensure_ascii=False, indent=1, sort_keys=True) + '\n')
            drew.append((card, slug, plan, w))
        with open(os.path.join(args.out, 'seen.css'), 'w', encoding='utf-8', newline='') as f:
            f.write(sightings_draw.BLOCK_STYLE + '\n')
    t3 = time.time()

    rows = []
    counts = COUNTS_MADE_UP if got['made_up'] else COUNTS_DOWNLOAD      # every line says what its numbers are
    for c in got['cards']:
        r, plan, groups = got['rows'].get(c['card']), plans.get(c['card']), far.get(c['card'])
        if r is None:
            rows.append((c['card'], c['name'], c['scientific'], 0, 0, '', 'no lines') + ('',) * 15 + (counts,))
            continue
        other = groups['plan'] if groups else None
        rows.append((c['card'], c['name'], c['scientific'], len(r), r.total(),
                     'name' if c['card'] in got['joined_by_name'] else 'key',
                     'map' if plan['map'] else 'falls back', '' if plan['map'] else plan['why'],
                     plan['frame']['id'] if 'frame' in plan else '', plan.get('width', ''),
                     len(plan['drawn']), plan['records'], len(plan['left_out']), plan['records_left_out'],
                     len(plan['beyond']), plan['records_beyond'])
                    + ((groups['hexagons'], groups['records'], 'yes' if groups['decides'] else 'no',
                        other['frame']['id'] if 'frame' in other else '', other.get('width', ''),
                        'map' if other['map'] else 'falls back') if groups else ('',) * 6)
                    + (counts,))
    _tsv(os.path.join(args.out, 'birds.tsv'), BIRDS_COLUMNS, rows)
    _tsv(os.path.join(args.out, 'no-card.tsv'), ('specieskey', 'species', 'lines', 'records', 'counts'),
         [(k if k is not None else '', v[0], v[1], v[2], counts) for k, v in sorted(got['no_card'].items(), key=lambda kv: (kv[0] is None, kv[0] or 0))])
    with open(os.path.join(args.out, 'REPORT.md'), 'w', encoding='utf-8', newline='') as f:
        f.write(report(got, plans, asked, download, drew, far, site))
    t4 = time.time()
    print('sightings: %s lines read in %.1f s; %d birds planned in %.1f s; %d maps drawn in %.1f s; report in %.1f s'
          % (sightings_words.number(got['lines']), t1 - t0, len(plans), t2 - t1, sum(1 for d in drew if d[2]['map']), t3 - t2, t4 - t3))
    if site is not None:
        print('sightings: of %d cards: %s' % (len(got['cards']), '; '.join('%s: %d' % line for line in views(got['cards'], plans, site))))
    if not may_draw:
        sys.stderr.write('sightings: the report was written and no map was drawn. A map from a download carries its credit: '
                         'give the download\'s own record (--meta), or --date, --doi and --licence.\n')
        return 3
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
