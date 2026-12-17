#!/usr/bin/env python3
"""map_ruled.py: the map's list of ruled words (map/ruled-words.json): read, held, and looked for on the pages.

    python3 -I -B tools/map_ruled.py [<build>] [--only "<Scientific name>" …] [--tsv <file>]
                                      every place whose words hold a ruled word, with how it is drawn
    python3 -I -B tools/map_ruled.py check              the list itself: every entry whole, every area an area of the set
    python3 -I -B tools/map_ruled.py show ["<words>"]   the entries (or one) as a writer reads them

Why. Some words of a source name a region for which the map's set has no area ("Eastern N. Am.", "Scandinavia"), or
are drawn by a ruling otherwise than the rule of names would draw them ("Southern Russia", "Asia down to the
Himalayas"). The list holds each such word once: the areas it fills (none for a word that is ruled not drawn), its
other spellings, who ruled it and when, and the words a second reader is given with each of its places. It also
holds the rows of a ruling that have no fixed words (a land a book calls rare; a visitor of a season) and every
ruling on the map, word for word: those are for the second readers.

A spec names the ruled word a place rests on:

    {"area": ["CAN", "su-USB"], "kind": "lives", "ruled": "Eastern N. Am.",
     "word": {"id": "map1", "word": "range", "from": "Eastern N. Am.", "to": "Eastern N. Am."}}        a book's fill
    {"area": ["GUY", "SUR", "su-GUF"], "kind": "lives", "ruled": "the Guianas",
     "word": {"id": "mapw1", "wpw": "wp:Distribution/p1/s2", "from": "the Guianas"}}                  a sentence's fill
    {"word": {"id": "nd3", "word": "range", "from": "Palestine", "to": "Palestine"}, "ruled": "Palestine",
     "why": "an old book’s Palestine may be wider than the area of that name; ruled not drawn"}      a book's words, not drawn

The generator (page/sections.py) refuses that (place(), below) unless the ruled word stands in the place's own
words, in one of the entry's spellings, and the areas are the entry's: all of them and no other. Fewer are taken
only where the entry itself says so (the lands that the same sentence excepts by name), or with a ground ("why")
and the ruling that narrows the row ("narrower": the name of one of the list's rulings). A word that is ruled
"not drawn" fills nothing: a fill that names it is refused, and its words stand among the places not drawn.

The command lists and decides nothing, as tools/map_named.py does. It reads every spec under page/sections/specs/
of a copy of the build (<build>: the folder that holds page/ and tools/; without it, the build this file stands
in), and for each bird the passages of its book (data/<Scientific name>.json) and the sentences of its pinned
article, and prints one line for every place where a ruled word stands, between tabs: the bird, the slug, the
entry, where the words stand (a fill, a place not drawn, a land "not here", or words of a source on which no place
of the map rests), the place's id, how it is drawn ("as the row", "the row and more", "otherwise", "not drawn",
"not at all"; "the row and more" fills all that the row fills and other land beside it, as a place does that rests
on other words too), the
areas, the legend's word, whether the spec names the entry, and the words (a book's; of a sentence of Wikipedia's
only the ruled word itself and the sentence's place: no list that is handed over holds a sentence of Wikipedia's).
A place that is drawn otherwise than its row is not thereby wrong: a narrower ruling, a hedge of the source or a
limit may be the reason, and only a reading tells. It ends with 1 when a spec or a source cannot be read, with 2
when the folder holds no specs.

For another tool:

    doc(map_dir=None)                        the list as it is read ({} entries where the file is not there)
    for_their_words_alone(d)                 the entries that fill for their words alone, without a word in the spec
                                             (the second build's one entry; every page made on it rests on that)
    stands(form, text, known), held_in(d, text, areas)    does a ruled word stand in these words; which entries do
    faults(d, areas)                         what is not whole in the list ([] when it is)
    place(d, areas, key, words, filled, …)   None when a place may rest on the ruled word; else the sentence that says why not
    told(d, areas, what, texts, filled)      what a second reader of a place ("place") or of a line of the map ("line") is told
    holds(area, areas)                       the names of what an area of the set holds
    beside(area, areas)                      for a part of a land: the land, and its other parts
    places(build_root, only=None)            (the rows of the command, what could not be read)

Standard library only. No request.
"""
import collections
import csv
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.dirname(HERE)
SPECS = os.path.join('page', 'sections', 'specs')
FILE = 'ruled-words.json'
GAP = ' … '                       # in an entry's words: other words of the source stand between the two pieces
DRAWN = ('filled', 'not drawn')
TOLD = ('place', 'line')
COLUMNS = ['bird', 'slug', 'entry', 'where', 'id', 'drawn', 'areas', 'legend', 'the_spec_names_the_entry', 'words']
# said with every entry a reader is given: an entry draws words that are a place; it makes no words a place
ENTRY_IS_NO_PLACE = ('The entry says as what its words are drawn where the source gives them as a place of the bird. It does not make them one: whether the source '
                     'gives them here as a place, or only as a limit of a range or of a journey (“south to …”, “as far as …”, “migrating in winter to …”), with a '
                     'hedge, of a straggler, or of something else than the bird, is judged as it was before the entry; words that are no place are not drawn, and '
                     'that goes against no entry.')
# the first thing a reader is told: what the rest is for
HOW_TO_READ = {
    'place': ('What follows is what the rulings on the map say that may touch this place. A ruling says how a place is drawn (whole, in its parts, as its main part), or '
              'that words are not drawn; judge by it whether the place is drawn as it should be for the words it rests on.'),
    'line': ('What follows is what the rulings on the map say that may touch this line. Judge what the line says: it is at fault where it says of the map, of a source '
             'or of a ruling something that is not so. It is not at fault because the map could have been drawn otherwise: each place of the map is read by itself, as '
             'an item of the kind “map”. A ruling says how a place is drawn where the page draws one; no ruling asks that every land a source names be a place of '
             'the map. A map may show less than the lines beside it, and the line under the map then says so.'),
}
LAST_WORDS = ('The tool lists and decides nothing. A place that is drawn otherwise than its row is not thereby wrong: a narrower ruling, '
              'a hedge of the source or a limit may be the reason; read each against the entry (map_ruled.py show).')
_docs = {}


def map_dir(build_root=None):
    """The folder of the map's set: the one BIRD_MAP_DIR names, else the folder `map` beside the build."""
    for d in ([os.environ.get('BIRD_MAP_DIR')] if build_root is None else []) + [os.path.join(build_root or BUILD, '..', 'map')]:
        if d and os.path.exists(os.path.join(d, 'areas.json')):
            return os.path.normpath(d)
    raise SystemExit('map_ruled: no folder of the map’s set (areas.json) beside %s; set BIRD_MAP_DIR' % (build_root or BUILD))


def doc(folder=None):
    """The list of ruled words of a map's folder, as it is read. A folder without the file has no ruled word."""
    folder = folder or map_dir()
    path = os.path.join(folder, FILE)
    if path not in _docs:
        d = {}
        if os.path.exists(path):
            with open(path, encoding='utf-8') as f:
                d = json.load(f)
        _docs[path] = {'words': d.get('words', {}), 'kinds': d.get('kinds', {}), 'rulings': d.get('rulings', {})}
    return _docs[path]


def areas_of(folder=None):
    with open(os.path.join(folder or map_dir(), 'areas.json'), encoding='utf-8') as f:
        return json.load(f)['areas']


def for_their_words_alone(d):
    """The entries that fill a place for its words alone, without a word in the spec: {the words: the entry}."""
    return {k: e for k, e in d['words'].items() if e.get('filled_for_its_words_alone')}


def forms(key, entry):
    """The ways an entry's words are written: its key, then its other spellings."""
    return [key] + list(entry.get('spellings', []))


# a word of a part of a land: where one of them stands before a ruled word that begins with one, joined by “and” or
# “or”, the words are other words than the ruled ones (“Central and Southern Russia” is not “Southern Russia”), unless
# they name two things that are known: the first of the two makes a name that the list or the map's set has (“Eastern
# and Western U. S.”), or the ruled word is by itself the name of an area of the set (“western and Central America”)
PART_WORDS = ('northern', 'southern', 'eastern', 'western', 'central', 'middle', 'north', 'south', 'east', 'west')
_PAIRED = re.compile(r'(?<![A-Za-z])(%s)\s+(?:and|or)\s+$' % '|'.join(PART_WORDS), re.I)
Known = collections.namedtuple('Known', 'names areas')
NONE_KNOWN = Known(frozenset(), frozenset())
_known = {}


def known_names(d, areas=None):
    """The names that the list and the map's set have, in small letters. names: every spelling of every entry and the
    name of every area (with and without “(main part)”); areas: the areas' names alone."""
    at = (id(d), id(areas))
    if at not in _known:
        of_areas = set(' '.join(n.lower().split()) for a in areas or {} for n in (areas[a]['name'], plain_name(a, areas)))
        of_list = set(' '.join(form.lower().split()) for key, entry in d['words'].items() for form in forms(key, entry))
        _known[at] = (d, areas, Known(frozenset(of_areas | of_list), frozenset(of_areas)))      # d and areas are held, so that their ids stay theirs
    return _known[at][2]


def _pattern(form):
    pieces = [r'\s+'.join(re.escape(w) for w in piece.split()) for piece in form.split(GAP.strip()) if piece.strip()]
    return re.compile(r'(?<![A-Za-z])(?<![A-Za-z]-)' + r'(?![A-Za-z]).*?(?<![A-Za-z])'.join(pieces) + r'(?![A-Za-z])', re.I | re.S)


def stands_at(form, text, known=NONE_KNOWN):
    """Where a ruled word stands in a text, as whole words and whatever its capitals: (begin, end), or None.
    It does not stand as the end of a longer word of the same kind: not after a hyphen that joins it to a word
    (“South-western U. S.” is not “Western U. S.”), and not as the second of two words of a part joined by “and” or
    “or” (“Central and Southern Russia” is not “Southern Russia”: there is no Central Russia in the list or in the
    map's set, so the words name one stretch, which has no entry, and a ruling is not widened). It does stand there
    where the words name two things that are `known` (known_names): the first of the two makes a name of the list or
    of the set (“Eastern and Western U. S.”), or the ruled word is by itself the name of an area of the set (“South
    and Central America”, “western and Central America”)."""
    return next(iter(stands_all(form, text, known)), None)


def stands_all(form, text, known=NONE_KNOWN):
    """Every place at which a ruled word stands in a text (stands_at says what standing is), in the text's order."""
    text = text or ''
    words = form.lower().split()
    for m in _pattern(form).finditer(text):
        pair = _PAIRED.search(text[:m.start()]) if words and words[0] in PART_WORDS else None
        if pair and ' '.join(words) not in known.areas and ' '.join([pair.group(1).lower()] + words[1:]) not in known.names:
            continue                # the second of two words of a part that name one stretch, and the stretch has no entry
        yield m.span()


def stands(form, text, known=NONE_KNOWN):
    return stands_at(form, text, known) is not None


def held_in(d, text, areas=None):
    """The entries of which a spelling stands in the text: [(the entry's words, the spelling found, (begin, end))]."""
    out, known = [], known_names(d, areas)
    for key, entry in d['words'].items():
        for form in forms(key, entry):
            at = stands_at(form, text, known)
            if at:
                out.append((key, form, at))
                break
    return out


def plain_name(area, areas):
    """An area's name as a source writes it: “Chile (main part)” is “Chile”."""
    return re.sub(r'\s*\(main part\)$', '', areas[area]['name'])


def faults(d, areas):
    """What is not whole in the list: a list of sentences, none when every entry holds."""
    bad, seen = [], {}
    for key, e in d['words'].items():
        who = 'the entry “%s”' % key
        if e.get('drawn') not in DRAWN:
            bad.append('%s does not say how it is drawn ("drawn": %s)' % (who, ' or '.join('"%s"' % x for x in DRAWN)))
        fills = e.get('fills')
        if not isinstance(fills, list):
            bad.append('%s has no list of areas ("fills"; an empty list for a word that is ruled not drawn)' % who)
            fills = []
        for a in fills:
            if a not in areas:
                bad.append('%s fills “%s”, which is no area of the map’s set' % (who, a))
        if len(set(fills)) != len(fills):
            bad.append('%s names an area twice' % who)
        if e.get('drawn') == 'filled' and not fills:
            bad.append('%s is ruled filled and names no area' % who)
        if e.get('drawn') == 'not drawn' and fills:
            bad.append('%s is ruled not drawn and names areas to fill (%s): a word that is not drawn fills nothing' % (who, ', '.join(fills)))
        if 'by_the_rule_of_names' not in e or (e['by_the_rule_of_names'] is not None and e['by_the_rule_of_names'] not in areas):
            bad.append('%s does not say what the rule of names would fill ("by_the_rule_of_names": an area of the set, or null where no area has the name)' % who)
        for k in ('ruled', 'says'):
            if not (isinstance(e.get(k), str) and e[k].strip()):
                bad.append('%s does not say %s ("%s")' % (who, 'who ruled it and when' if k == 'ruled' else 'what a second reader is told', k))
        if e.get('follows') is not None:
            other = d['words'].get(e['follows'])
            if other is None or sorted(other.get('fills', [])) != sorted(fills) or other.get('drawn') != e.get('drawn'):
                bad.append('%s follows the row “%s”, and is not drawn as that row is' % (who, e['follows']))
        for form in forms(key, e):
            low = ' '.join(form.lower().split())
            if low in seen:
                bad.append('%s is written “%s”, which is a spelling of %s too' % (who, form, seen[low]))
            seen[low] = who
            if not form.strip() or not [p for p in form.split(GAP.strip()) if p.strip()]:
                bad.append('%s has a spelling without words' % who)
    for key, e in d['kinds'].items():
        for k in ('example', 'table', 'ruling', 'ruled', 'says'):
            if not (isinstance(e.get(k), str) and e[k].strip()):
                bad.append('the row without fixed words “%s” lacks "%s"' % (key, k))
    for key, e in d['rulings'].items():
        for k in ('words', 'ruled'):
            if not (isinstance(e.get(k), str) and e[k].strip()):
                bad.append('the ruling “%s” lacks "%s"' % (key, k))
        if not e.get('told') or set(e['told']) - set(TOLD):
            bad.append('the ruling “%s” does not say whose reader is given it ("told": %s)' % (key, ', '.join(TOLD)))
        if e.get('read_with') is not None and e['read_with'] not in d['rulings']:
            bad.append('the ruling “%s” is read with “%s”, which the list does not hold' % (key, e['read_with']))
    return bad


# The answers of the list that narrow no row: a place does not name one as its "narrower". No field of the list says what an answer narrows, so the one is named here.
NARROWS_NO_ROW = ('an end that joins',)


def place(d, areas, key, words, filled, ground=None, narrower=None, sentence=None, not_drawn=False):
    """A place of a map whose spec says that it rests on the ruled word `key`. words: the place's own words (what the
    legend quotes); filled: the areas the spec fills for them; ground: the fill's ground ("why") or None; narrower:
    the ruling the spec names for filling fewer areas than the row; sentence: the whole sentence, for a place that
    rests on one; not_drawn: the spec lists the words as not drawn. None when the place holds, else why it does not."""
    entry = d['words'].get(key)
    if entry is None:
        return ('the list of ruled words has no entry “%s” (map/%s; `python3 -I -B tools/map_ruled.py show` lists them). A place rests on a ruled word '
                'of the list, or on the rule of names without "ruled"' % (key, FILE))
    if not any(stands(form, words, known_names(d, areas)) for form in forms(key, entry)):
        return ('the ruled word “%s” does not stand in the place’s own words (“%s”). A place rests on a ruled word only where the words it shows hold '
                'that word, in one of the entry’s spellings: %s' % (key, words, ', '.join('“%s”' % f for f in forms(key, entry))))
    if narrower is not None and narrower not in d['rulings']:
        return '"narrower" names “%s”, which is no ruling of the list (they are: %s)' % (narrower, ', '.join(sorted(d['rulings'])))
    if narrower in NARROWS_NO_ROW:
        return ('"narrower" names “%s”, an answer that narrows no row: it says by which clause the land of a sentence is filled, and is for the readers. A place '
                'that fills fewer areas than its ruled word’s names the ruling that narrows the row, with a ground ("why"; "narrower": one of %s); take "narrower" '
                'out, or name that ruling' % (narrower, ', '.join('"%s"' % r for r in sorted(d['rulings']) if r not in NARROWS_NO_ROW)))
    if not_drawn:
        if narrower is not None:
            return '"narrower" names the ruling by which a place fills fewer areas than its row, and these words are not drawn at all'
        if entry['drawn'] != 'not drawn':
            return ('“%s” is ruled filled (%s), and the spec lists the words as not drawn under that entry’s name. Fill the entry’s areas; or leave the '
                    'words not drawn without "ruled" and say why in the reason' % (key, ', '.join(areas[a]['name'] for a in entry['fills'])))
        return None
    if entry['drawn'] == 'not drawn':
        return ('“%s” is ruled not drawn, and the spec fills %s for it. A word that is ruled not drawn fills nothing: its words go into not_drawn (with '
                '"ruled": "%s"), and the line under the map names them' % (key, ', '.join(areas[a]['name'] if a in areas else a for a in filled), key))
    more = [a for a in filled if a not in entry['fills']]
    if more:
        return ('the spec fills %s for the ruled word “%s”, and the entry’s areas are: %s. A place that rests on a ruled word fills the entry’s areas and '
                'no other' % (', '.join('%s (%s)' % (areas[a]['name'], a) if a in areas else a for a in more), key, ', '.join(entry['fills'])))
    left = [a for a in entry['fills'] if a not in filled]
    if entry.get('less_what_the_sentence_names'):
        left = [a for a in left if not stands(plain_name(a, areas), sentence or words, known_names(d, areas))]
    if narrower is not None and not left:
        return ('the place names a ruling for filling fewer areas than its row ("narrower": "%s"), and leaves out none of the areas of the ruled word “%s”%s. '
                'Take "narrower" out' % (narrower, key, ' but those that the sentence excepts by name' if entry.get('less_what_the_sentence_names') else ''))
    if left and not (ground and narrower):
        return ('the spec leaves out %s of the areas of the ruled word “%s”%s. A place that rests on a ruled word fills all of the entry’s areas; fewer only '
                'with a ground ("why") and the name of the ruling that narrows the row ("narrower": one of %s)'
                % (', '.join('%s (%s)' % (areas[a]['name'], a) for a in left), key,
                   ', and the sentence does not except them by name' if entry.get('less_what_the_sentence_names') else '',
                   ', '.join('"%s"' % r for r in sorted(d['rulings']) if r not in NARROWS_NO_ROW)))
    return None


def holds(area, areas):
    """The names of what an area of the set holds: the members of a continent or a sub-region, the parts of a land
    that the set has in parts (its main part and its far parts), the states of a region. None for an area in one piece."""
    a = areas[area]
    if a.get('members'):
        return [areas[m]['name'] for m in a['members']]
    kind = {'country': 'subunit', 'region': 'state'}.get(a['level'])
    inside = sorted(x['name'] for x in areas.values() if x['level'] == kind and area in x.get('parents', [])) if kind else []
    return inside if len(inside) > 1 else []


def beside(area, areas):
    """For an area that is one part of a land which the set also has in other parts (a main part; Russia in Asia):
    (the land's name, the names of its other parts). None for any other area."""
    a = areas[area]
    if a['level'] != 'subunit':
        return None
    land = next((p for p in a.get('parents', []) if areas.get(p, {}).get('level') == 'country'), None)
    others = sorted(x['name'] for k, x in areas.items() if k != area and x['level'] == 'subunit' and land in x.get('parents', [])) if land else []
    return (areas[land]['name'], others) if others else None


def told(d, areas, what, texts=(), filled=()):
    """What a second reader is told beside an item's line and grounds: for a place of a map ('place') or for a line of
    a map ('line'). The entries of the list whose words stand in one of the texts; the rows that have no fixed words;
    the rulings given to such a reader, word for word; for a line what each filled area holds; and for both, of each
    filled area that is one part of a land, which other parts the land has. filled: the areas of the place, or every
    area the map fills. A list of strings, in the list's own order; none where the list holds nothing."""
    if what not in TOLD:
        raise ValueError('told: %r is not one of %s' % (what, ', '.join(TOLD)))
    out, seen = [HOW_TO_READ[what]], set()
    for text in texts:
        for key, form, _ in held_in(d, text, areas):
            if key not in seen:
                seen.add(key)
                e = d['words'][key]
                out.append('The list of ruled words has an entry for words that stand here, “%s” (%s; ruled by: %s). %s %s' % (
                    key, 'ruled not drawn' if e['drawn'] == 'not drawn' else 'it fills: ' + ', '.join(areas[a]['name'] for a in e['fills']), e['ruled'], e['says'], ENTRY_IS_NO_PLACE))
    for key, e in d['kinds'].items():
        out.append('A row of the table of ruled words that has no fixed words: %s (the row’s example: “%s”; ruled by: %s; the ruling: “%s”). %s' % (
            key, e['example'], e['ruled'], e['ruling'], e['says']))
    for key, e in d['rulings'].items():
        if what in e['told']:
            out.append('A ruling on the map (%s): “%s”%s' % (e['ruled'], e['words'], (' ' + e['of']) if e.get('of') else ''))
    for a in dict.fromkeys(filled):
        inside = holds(a, areas) if what == 'line' else []
        if inside:
            out.append('The filled area “%s” holds: %s.' % (areas[a]['name'], ', '.join(inside)))
        part = beside(a, areas)
        if part:
            out.append('The filled area “%s” is one part of the land “%s”; the map’s set has the land’s other parts as areas of their own, and they are not filled with it: %s.'
                       % (areas[a]['name'], part[0], ', '.join(part[1])))
    return out


# ---- every place whose words hold a ruled word -------------------------------------------------------------------------------

def _words(entry):
    """The words of a passage of the proved data, joined as the data says its parts join (page/make.py: words)."""
    out = ''
    for k, part in enumerate(entry['parts']):
        joins = part.get('joins', '')
        out = part['text'] if k == 0 else out + ('' if 'word' in joins else ' ' if joins else ' … ') + part['text']
    return out


def _stretch(text, a, b):
    if a is None:
        return text, 0
    i = text.find(a)
    j = text.find(b if b is not None else a, i) if i >= 0 else -1
    if i < 0 or j < 0:
        return None, -1
    return text[i:j + len(b if b is not None else a)], i


def _lands(f):
    return f['area'] if isinstance(f.get('area'), list) else [f['area']] if f.get('area') else []


def _paths(ids, areas):
    """The paths of the base that a list of areas fills; None where one of them is no area of the set."""
    return set(leaf for i in ids for leaf in areas[i]['leaves']) if all(i in areas for i in ids) else None


def _how(entry, filled, not_drawn, areas):
    """How a place is drawn, held against its entry: "as the row" (the row's areas, or others that fill the same
    land), "the row and more" (all that the row fills, and other land beside it: the place may rest on other words
    too), "otherwise", "not drawn"."""
    if not_drawn:
        return 'as the row' if entry['drawn'] == 'not drawn' else 'not drawn'
    if entry['drawn'] == 'not drawn':
        return 'otherwise'
    if sorted(filled) == sorted(entry['fills']):
        return 'as the row'
    have, row = _paths(filled, areas), _paths(entry['fills'], areas)
    if not have or not row or not row <= have:
        return 'otherwise'
    return 'the row and more' if row < have else 'as the row'


def places(build_root=None, only=None, folder=None):
    """(rows, what could not be read). One row for every place of a bird of the build at which a ruled word stands."""
    build_root = os.path.abspath(build_root or BUILD)
    specs = os.path.join(build_root, SPECS)
    if not os.path.isdir(specs) or not [n for n in os.listdir(specs) if n.endswith('.json')]:
        raise FileNotFoundError('%s holds no %s' % (build_root, SPECS))
    folder = folder or map_dir(build_root)
    d, areas = doc(folder), areas_of(folder)
    sys.path.insert(0, HERE)
    import wikipedia_read  # noqa: E402  (a reader of a pinned article; it makes no request)
    sources = os.environ.get('BIRD_SIDE_SOURCES') or os.path.join(build_root, 'sources')
    rows, problems = [], []
    for name in sorted(os.listdir(specs)):
        if not name.endswith('.json') or (only is not None and name[:-len('.json')] not in only):
            continue
        bird = name[:-len('.json')]
        try:
            with open(os.path.join(specs, name), encoding='utf-8') as f:
                spec = json.load(f)
            rng = next((p for p in spec['parts'] if p['part'] == 'range'), {})
            slug = spec['slug']
        except (ValueError, KeyError, TypeError, OSError) as e:
            problems.append('%s cannot be read as a spec (%s: %s)' % (name, type(e).__name__, e))
            continue
        passages, sentences = {}, {}
        try:
            data_file = os.path.join(build_root, 'data', bird + '.json')
            if os.path.exists(data_file):
                with open(data_file, encoding='utf-8') as f:
                    data = json.load(f)
                passages = {e['id']: _words(e) for e in data.get('items', [])}
                passages.update({'H:' + e['id']: _words(e) for e in data.get('headings', [])})
            article = os.path.join(sources, 'sections', 'wikipedia', '%s.html' % spec['sources']['wikipedia'])
            sentences = {'wp:' + k: v['text'] for k, v in wikipedia_read.read(article)['sentences'].items()}
        except (ValueError, KeyError, TypeError, OSError) as e:
            problems.append('%s: a source of the bird cannot be read (%s: %s)' % (name, type(e).__name__, e))
        used = []                         # (the source's id, begin, end) of the words every place of the map rests on

        def row(key, where, fid, drawn, lands=(), kind='', named=False, words=''):
            rows.append({'bird': bird, 'slug': slug, 'entry': key, 'where': where, 'id': fid, 'drawn': drawn, 'areas': ', '.join(lands), 'legend': kind,
                         'the_spec_names_the_entry': 'yes' if named else 'no', 'words': words})
        m = rng.get('map') or {}
        for f, not_drawn in [(f, False) for f in m.get('fills', [])] + [(n, True) for n in m.get('not_drawn', [])]:
            w = f['word']
            text = passages.get(w['word'], '')
            shown, at = _stretch(text, w.get('from'), w.get('to'))
            if shown is None:
                shown, at = ' … '.join(x for x in dict.fromkeys([w.get('from'), w.get('to')]) if x), -1
            if at >= 0:
                used.append((w['word'], at, at + len(shown)))
            for key, form, _ in held_in(d, shown, areas):
                row(key, 'a place not drawn, for a book’s words' if not_drawn else 'a fill, for a book’s words', w['id'], _how(d['words'][key], _lands(f), not_drawn, areas),
                    _lands(f), f.get('kind', ''), f.get('ruled') == key, shown)
        for f in rng.get('map_wikipedia', []):
            w = f['word']
            text = sentences.get(w['wpw'], '')
            shown, at = _stretch(text, w.get('from'), w.get('to'))
            if shown is None:
                shown, at = w.get('from') or '', -1
            if at >= 0:
                used.append((w['wpw'], at, at + len(shown)))
            gone = f.get('kind') == 'not-here'
            for key, form, span in held_in(d, shown, areas):
                row(key, 'a land “not here”, for a sentence’s words' if gone else 'a fill, for a sentence’s words', w['id'], _how(d['words'][key], _lands(f), gone, areas),
                    _lands(f), f.get('kind', ''), f.get('ruled') == key, '%s: “%s”' % (w['wpw'], shown[span[0]:span[1]]))
        for kind_of, texts in (('book', passages), ('sentence', sentences)):
            for sid, text in texts.items():
                for key, entry in d['words'].items():
                    for form in forms(key, entry):
                        hits = list(stands_all(form, text, known_names(d, areas)))
                        hits = [h for h in hits if not any(u[0] == sid and u[1] <= h[0] and h[1] <= u[2] for u in used)]
                        for h in hits:
                            if kind_of == 'book':
                                a, b = max(0, h[0] - 60), min(len(text), h[1] + 60)
                                row(key, 'words of the book on which no place of the map rests', sid, 'not at all',
                                    words=('… ' if a else '') + text[a:b] + (' …' if b < len(text) else ''))
                            else:
                                row(key, 'words of a sentence on which no place of the map rests', sid, 'not at all', words='%s: “%s”' % (sid, text[h[0]:h[1]]))
                        if hits:
                            break
    return rows, problems


def show(d, areas, only=None):
    for key, e in d['words'].items():
        if only and key != only:
            continue
        print('“%s”%s' % (key, ('  (also written: %s)' % ', '.join('“%s”' % s for s in e['spellings'])) if e.get('spellings') else ''))
        print('    %s' % ('not drawn: no area is filled' if e['drawn'] == 'not drawn' else 'fills: ' + ', '.join('%s (%s)' % (areas[a]['name'], a) for a in e['fills'])))
        if e.get('less_what_the_sentence_names'):
            print('    less every land of these that the same sentence excepts by name')
        print('    ruled: %s' % e['ruled'])
        if e.get('open'):
            print('    open: %s' % e['open'])
        print('    the reader is told: %s' % e['says'])
    if not only:
        for key, e in d['kinds'].items():
            print('a row without fixed words: %s (“%s”: %s)\n    ruled: %s\n    the reader is told: %s' % (key, e['example'], e['table'], e['ruled'], e['says']))
        for key, e in d['rulings'].items():
            print('a ruling, “%s” (%s; told to the reader of: %s): “%s”' % (key, e['ruled'], ', '.join('a ' + t for t in e['told']), e['words']))
    elif only not in d['words']:
        print('the list of ruled words has no entry “%s”' % only)
        return 1
    return 0


def main(argv):
    if argv[:1] == ['check']:
        folder = map_dir()
        bad = faults(doc(folder), areas_of(folder))
        for b in bad:
            print(b)
        d = doc(folder)
        print('map/%s: %d ruled words (%d of them ruled not drawn), %d rows without fixed words, %d rulings; %s' % (
            FILE, len(d['words']), sum(e.get('drawn') == 'not drawn' for e in d['words'].values()), len(d['kinds']), len(d['rulings']),
            '%d faults' % len(bad) if bad else 'every entry is whole'))
        return 1 if bad else 0
    if argv[:1] == ['show']:
        folder = map_dir()
        return show(doc(folder), areas_of(folder), argv[1] if len(argv) > 1 else None)
    build_root, only, tsv = None, None, None
    args = list(argv)
    while args:
        a = args.pop(0)
        if a == '--only':
            only = []
            while args and not args[0].startswith('--'):
                only.append(args.pop(0))
        elif a == '--tsv':
            tsv = args.pop(0)
        elif build_root is None:
            build_root = a
        else:
            print(__doc__)
            return 2
    try:
        rows, problems = places(build_root, only)
    except FileNotFoundError as e:
        print('map_ruled: %s' % e, file=sys.stderr)
        return 2
    for r in rows:
        print('\t'.join(r[c] for c in COLUMNS))
    for p in problems:
        print('map_ruled: %s' % p, file=sys.stderr)
    if tsv:
        with open(tsv, 'w', encoding='utf-8', newline='') as f:
            w = csv.DictWriter(f, COLUMNS, delimiter='\t', lineterminator='\n', quoting=csv.QUOTE_NONE, escapechar='\\', quotechar=None)
            w.writeheader()
            for r in rows:
                w.writerow({c: r[c].replace('\t', ' ').replace('\n', ' ') for c in COLUMNS})
    by = {}
    for r in rows:
        by[r['drawn']] = by.get(r['drawn'], 0) + 1
    print('%d places at which a ruled word stands, on the pages of %d birds: %s. %s' % (
        len(rows), len({r['bird'] for r in rows}), '; '.join('%s %d' % (k, by[k]) for k in ('as the row', 'the row and more', 'otherwise', 'not drawn', 'not at all') if k in by) or 'none', LAST_WORDS))
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
