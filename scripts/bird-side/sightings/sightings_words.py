#!/usr/bin/env python3
"""sightings_words.py: the words that stand with a map of recorded sightings.

    from sightings_words import words

Every word a page shows with the map is made here, from the numbers of the rule (sightings_rule.py) and from
what the map draws: the heading, the line under it, the legend, the line on what is left out, the credit, and
the text a screen reader is given in place of the picture. Nothing here knows a bird.

Standard library only. No request.
"""
import math
import re

from sightings_rule import MIN_HEXAGONS, MIN_RECORDS, MIN_RECORDS_WITHOUT_YEARS, MIN_YEARS, NORTH, PERIOD, STEPS
from sightings_grid import Grid
from sightings_region import short_of

SINCE = 2000
HEADING = 'Recorded sightings since %d' % SINCE
MADE_UP = 'Made-up counts, not data'
LEGEND_TITLE = 'Records in a hexagon'
# The legend's line under a map whose records came under a name that is the bird's in one region alone: the
# name with its first word cut to a letter, and the region's short word.
FILED_UNDER = 'records filed under %s, %s only'
# What the line under the map always says.
# ("has been reported", not "people have reported": the counts hold what machines recorded too.)
NOT_A_RANGE = ('This map shows where the bird has been reported since %d. It is not a range map: '
               'empty land can simply mean that nobody reported a sighting there.' % SINCE)
SHADE = 'The darker a hexagon, the more records it holds.'
# (A place: one of the half-degree squares the counts come by. The file says how many years each square has
# reports from, not which years, so the years of two squares cannot be added up. "Far from all others": a
# single report in a hexagon beside a drawn one does show, so the sentence does not say "no single report".)
RULE = ('A hexagon is drawn when one place in it has reports from at least %s different years, or when it touches '
        'a hexagon that is drawn. So a single report far from all others does not show.' % {2: 'two', 3: 'three'}.get(MIN_YEARS, MIN_YEARS))
RULE_WITHOUT_YEARS = ('A hexagon is drawn when it holds at least %s records, or when it touches a hexagon that is drawn. '
                      'So a single report far from all others does not show.' % {2: 'two', 3: 'three'}.get(MIN_RECORDS_WITHOUT_YEARS, MIN_RECORDS_WITHOUT_YEARS))
# Only under a map from a download whose request left eBird's dataset out (the command's --without-ebird).
WITHOUT_EBIRD = 'eBird’s records are not counted.'
# The counts come under the licence the download states, which can be one that allows no commercial use.
NON_COMMERCIAL = 'This site uses the counts for no commercial purpose.'
COUNTED_BY = 'Counted by half-degree square.'
BASE_CREDIT = 'Coast: Natural Earth, public domain.'


def number(n):
    return '{:,}'.format(n)


def legend():
    """[(the step, its words)] from the lightest: "1 to 9", ..., "10,000 or more"."""
    out = []
    for i, least in enumerate(STEPS):
        if i + 1 < len(STEPS):
            out.append((i, '%s to %s' % (number(least), number(STEPS[i + 1] - 1))))
        else:
            out.append((i, '%s or more' % number(least)))
    return out


def _deg(v, pos, neg, turn=False):
    if turn:
        v = (v + 180.0) % 360.0 - 180.0
    v = int(round(v))
    return '%d° %s' % (abs(v), pos if v > 0 else neg) if v else '0°'


def frame_edges(frame):
    """The edges of a frame in whole degrees, in the words the filled maps use."""
    ll = frame['lonlat']
    ns = '%s to %s' % (_deg(ll['north'], 'N', 'S'), _deg(ll['south'], 'N', 'S'))
    if frame['box'][2] >= PERIOD - 1e-6:
        return '%s (all the way round, %s)' % (frame['name'], ns) if frame['id'].startswith('world') else 'all the way round, ' + ns
    return '%s to %s, %s' % (_deg(ll['west'], 'E', 'W', True), _deg(ll['east'], 'E', 'W', True), ns)


def hexagon_km(plan):
    """How wide a hexagon is on the ground at the middle of the picture, to two figures."""
    ll = plan['frame']['lonlat']
    km = plan['width'] / 10.0 * 111.32 * math.cos(math.radians((ll['north'] + ll['south']) / 2.0))
    scale = 10 ** max(0, int(math.floor(math.log10(km))) - 1)
    return int(round(km / scale) * scale)


def _and(names):
    names = list(names)
    if len(names) < 2:
        return ''.join(names)
    return ', '.join(names[:-1]) + ' and ' + names[-1]


# The names of the base's areas that are said with "the": a union, a republic, a kingdom, islands, a region.
_THE = re.compile(r"^(United |People's |Democratic Republic|Republic of|Central African|Czech Republic|Dominican Republic|Federated States"
                  r"|Netherlands|Philippines|Maldives|Seychelles|Comoros|Ivory Coast|Isle of|State of|District of|Northern Territory"
                  r"|Northwest Territories|Australian |Midwest|Northeast \(|South \(|West \(|Northwestern \(|North Island|South Island"
                  r"|West Coast|Chukchi|Brussels Capital|Flemish Region|Walloon Region)|^[^()]*\bIslands\b")
_NO_THE = re.compile(r'^(Heard Island|South Georgia)')


def in_words(name):
    """An area's name as it stands in the middle of a sentence: "the United States of America", "the Bahamas"."""
    if name.startswith('The '):
        return 'the ' + name[4:]
    if _THE.search(name) and not _NO_THE.search(name):
        return 'the ' + name
    return name


def where(plan, land, squares):
    """Where the drawn records lie: each square of a drawn hexagon is counted in the area its middle falls into.

    (By the squares and not by the middles of the hexagons: a hexagon six degrees wide whose middle lies in one
    country holds the records of its neighbours too, and the sentence would name the wrong country.)

    Gives {'countries': [(name, records)], 'states_of': name or None, 'states': [(name, records)],
           'sea': the records in squares whose middle lies on no land of the base, 'records': all drawn records}.
    'sea' is the open sea as much as a coast, and an island too small for the base to name: no more is known."""
    grid = Grid(plan['width'], land.period)
    by_country, by_state, sea = {}, {}, 0
    for lat_cell, lon_cell, records, _ in squares:
        if grid.of_point(*land.projection.square_middle(lat_cell, lon_cell)) not in plan['drawn']:
            continue
        area = land.area_of_square(lat_cell, lon_cell)
        if area is None:
            sea += records
            continue
        country = land.country_of(area)
        by_country[country] = by_country.get(country, 0) + records
        if country != area:
            by_state.setdefault(country, {})
            by_state[country][area] = by_state[country].get(area, 0) + records
    ranked = sorted(by_country.items(), key=lambda kv: (-kv[1], land.name(kv[0])))
    out = {'countries': [(land.name(c), n) for c, n in ranked], 'states_of': None, 'states': [], 'sea': sea,
           'records': plan['records']}
    if ranked and ranked[0][0] in by_state:
        top = ranked[0][0]
        states = sorted(by_state[top].items(), key=lambda kv: (-kv[1], land.name(kv[0])))
        out['states_of'] = land.name(top)
        out['states'] = [(land.name(s), n) for s, n in states]
    return out


def where_words(plan, land, squares):
    """One or two sentences that name where most of the drawn records are."""
    w = where(plan, land, squares)
    total = float(w['records']) or 1.0
    parts = []
    top = [(name, n) for name, n in w['countries'][:3] if 100.0 * n / total >= 0.5]
    if top:
        named = ['%s (%d%%)' % (in_words(name), int(round(100.0 * n / total))) for name, n in top]
        parts.append('Most records lie in %s.' % _and(named))
        if w['states_of'] and len(w['states']) > 1:
            parts.append('In %s most lie in %s.' % (in_words(w['states_of']), _and(in_words(name) for name, n in w['states'][:3])))
    if 100.0 * w['sea'] / total >= 0.5:
        parts.append('%d%% lie at sea or on small islands the map does not name.' % int(round(100.0 * w['sea'] / total)))
    return ' '.join(parts)


def left_out_words(plan):
    n, h = plan['records_left_out'], len(plan['left_out'])
    if not h:
        return ''
    return 'Left out here: %s in %s.' % ('1 record' if n == 1 else '%s records' % number(n),
                                         '1 hexagon' if h == 1 else '%s hexagons' % number(h))


def beyond_words(plan):
    """The hexagons that pass the rule and lie wholly north of where the frames of the world end, in one sentence."""
    n, h = plan.get('records_beyond', 0), len(plan.get('beyond', ()))
    if not h:
        return ''
    return 'Not shown, north of %d° N: %s in %s.' % (NORTH, '1 record' if n == 1 else '%s records' % number(n),
                                                    '1 hexagon' if h == 1 else '%s hexagons' % number(h))


def sightings_credit(download=None):
    """The download's own credit: the citation as GBIF asks for it, then the licence as the download states it, by
    its name and its address. download: {'date', 'doi', 'licence', 'licence_address'}; a place is marked where one
    is missing."""
    d = download or {}
    licence = d.get('licence') or '<the licence the download states>'
    if d.get('licence') and d.get('licence_address'):
        licence = '%s (%s)' % (d['licence'], d['licence_address'])
    return 'Sightings: GBIF.org (%s) GBIF Occurrence Download https://doi.org/%s. Licence: %s.' % (
        d.get('date') or '<date of the download>', d.get('doi') or '<DOI>', licence)


def filed_under_line(name, region):
    """The legend's line for a name that is joined for a region alone: "records filed under T. guttata, Australia only"."""
    words = name.split()
    return FILED_UNDER % ('%s. %s' % (words[0][0], ' '.join(words[1:])), short_of(region))


def credit(download=None):
    """The credit under the map, whole."""
    return '%s %s %s %s' % (sightings_credit(download), NON_COMMERCIAL, COUNTED_BY, BASE_CREDIT)


def words(plan, land, squares, made_up=False, download=None, ebird_included=True, has_years=True, filed_under=()):
    """Everything a page says with the map. squares: the bird's squares, as the plan was made from.
    download: the download the bird's lines came from, or a list of them where they came from several files (each
    has its own sentence of the credit). filed_under: [(name, region)] of the names the lines came under that are
    the bird's in one region alone (each has its line of the legend)."""
    downloads = download if isinstance(download, (list, tuple)) else [download]
    filed = [filed_under_line(name, region) for name, region in filed_under]
    heading = HEADING + (' (%s)' % MADE_UP.lower() if made_up else '')
    lie = where_words(plan, land, squares)
    alt = ['Map of recorded sightings since %d%s.' % (SINCE, ', drawn from made-up counts, not data' if made_up else ''),
           '%s hexagons hold %s records.' % (number(len(plan['drawn'])), number(plan['records'])), lie, SHADE]
    if plan['left_out']:
        alt.append('Not drawn: %s.' % left_out_words(plan)[len('Left out here: '):-1])
    alt.append(beyond_words(plan))
    alt.append('The picture shows: %s.' % frame_edges(plan['frame']))
    # Each piece of text with what it is: 'label' for words that are the same under every map, and a name for
    # words that hold a number or a name of this map's own.
    parts = {
        'heading': [('label', HEADING)] + ([('made-up', '(%s)' % MADE_UP.lower())] if made_up else []),
        'line': [('label', NOT_A_RANGE), ('label', SHADE)],
        'rule': [('label', RULE if has_years else RULE_WITHOUT_YEARS), ('left-out', left_out_words(plan)),
                 ('beyond', beyond_words(plan)),
                 ('hexagon', 'A hexagon is about %s km wide in the middle of the map.' % number(hexagon_km(plan)))]
                + ([] if ebird_included else [('label', WITHOUT_EBIRD)]),
        'credit': [('credit', sightings_credit(d)) for d in downloads] + [('label', NON_COMMERCIAL), ('label', COUNTED_BY), ('label', BASE_CREDIT)],
    }
    parts = {name: [(kind, text) for kind, text in pieces if text] for name, pieces in parts.items()}
    said = {name: ' '.join(text for _, text in pieces) for name, pieces in parts.items()}
    out = {
        'heading': said['heading'],
        'line': said['line'],
        'legend_title': LEGEND_TITLE,
        'legend': [w for _, w in legend()],
        'rule': said['rule'],
        'credit': said['credit'],
        'alt': ' '.join(p for p in alt if p),
        'where': lie,
        'stamp': MADE_UP if made_up else None,
        'parts': parts,
    }
    if filed:                                            # only such a map has the field: every other map's words are as they were
        out['filed_under'] = filed
    return out


def fallback_words(plan, apart=None):
    """Why a bird has no map of sightings, in one sentence for the report. `apart`: why every line of the bird is
    counted apart, for a bird that has lines in the file and none that is its own."""
    if apart and plan['why'] == 'no lines':
        return 'Every line of this bird is counted apart (%s) and gives it no square. The page keeps its map filled by named lands.' % apart
    why = {'no lines': 'The file has no line for this bird.',
           'nothing drawn': 'No place has reports from %d different years.' % MIN_YEARS,
           'beyond the map': 'Every hexagon that would be drawn lies north of %d° N, where no map reaches.' % NORTH,
           'few hexagons': 'Only %d hexagon%s would be drawn; a map needs %d.' % (len(plan['drawn']), '' if len(plan['drawn']) == 1 else 's', MIN_HEXAGONS),
           'few records': 'The drawn hexagons hold %s records; a map needs %d.' % (number(plan['records']), MIN_RECORDS)}
    return why[plan['why']] + ' The page keeps its map filled by named lands.'
