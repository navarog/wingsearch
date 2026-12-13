#!/usr/bin/env python3
"""anage_stands.py: where a line that rests on AnAge may stand on a page that exists, and when it is held back.

The rule: a figure of the data set stands only where the page has no figure of that kind from a book, from Wikipedia
or from Wikidata. Where the page has one, AnAge's is not shown; where the two are not the same figure, the pair is
listed for a person to read. Where it cannot be told whether the page has one, the line is held back as well, and
what the page says is listed beside it.

What a page has is read in its record (one line for each thing a statement rests on). The record marks a figure by its
`kind` (`fig` a figure of Wikipedia's, `number` a book's, `wd` a value of Wikidata's) and by the unit at the end of
`shown`. What the figure is a figure OF, the record says outright for Wikidata alone (the passage names the property,
and for a mass its role: “adult weight”, “birth weight”). For a figure of Wikipedia's or of a book it is told here
from three things together: the unit, the part of the page, and the words of the statement's own id (`weight`,
`clutch`, `incub`, `life`, `oldest`, `firstbreed`), which a page's writer chose freely. So each finding says how it
was told:

    wikidata    Wikidata's own words name the kind
    id          the unit fits, and the id's words name the kind
    part        the unit fits, the id names no other kind, and the figure stands where such a figure stands (a mass in
                “Its size” or the lead, a number of eggs in “Nesting”)
    maybe       the unit fits and nothing tells what the figure is of: the line is held back, the page is to be read
    sentence    no figure, and a sentence of the page (its own, or a source's own words) has words that may state the
                thing: the line is held back, the page is to be read

**The sentences are read with nets of words, and a net proves nothing.** “A captive bird can reach 24 years of age”
states a longest life; “lays a single egg, and only every second year” states how often a bird lays. A net finds a
sentence by words it knows (`SENTENCE`), and a page can state the thing in words that no net has. The nets are wide on
purpose: of what they catch, the larger part states nothing of the kind, and all of it is held back and listed. What
they do not catch stands. So “stands” means: no figure of the kind, and no sentence a net knows. Before a page shows
such a line, a person reads the part of the page it would stand in.

A page may say itself that it looked for a figure and found none (a line of the record of kind `none`, whose id names
the thing: `nf-weight`, `nf-clutch`). Such a page has no figure of that kind by its own word: where no figure is
found for certain, AnAge's line stands there, and the table says that the page's note would have to go.

How a figure of the page and AnAge's number stand to each other (`relation`): the same number; inside the page's span,
or outside it; another number; not compared (the page has words, another unit, or no plain number). A page's kilograms
are compared as grams and its weeks as days of seven; nothing is shown in another unit for that.

Standard library only. No request. Nothing of the build's own code is loaded.
"""
import re

FIGURE_KINDS = ('fig', 'number', 'wd')
WORDS_KINDS = ('wpw', 'wpq', 'word', 'quote')
SENTENCE_KINDS = ('say',)

SHOWN = re.compile(r'(?P<hedge>[A-Za-z][A-Za-z ]*? )?(?P<lo>[0-9][0-9,]*(?:\.[0-9]+)?)(?:–(?P<hi>[0-9][0-9,]*(?:\.[0-9]+)?))?(?: ?(?P<unit>[^0-9 ].*?))?\s*\Z')
MASS = {'g': 1.0, 'kg': 1000.0}
TIME_DAYS = {'day': 1.0, 'days': 1.0, 'week': 7.0, 'weeks': 7.0}
TIME_YEARS = {'year': 1.0, 'years': 1.0}
EGGS = ('egg', 'eggs')
BROODS = ('brood', 'broods', 'clutches', 'clutch')
MONTHS = ('month', 'months')


def any_of(*words):
    """One pattern of several: it finds a text that has any one of them."""
    return re.compile('|'.join(words), re.I)


# The words of a statement's id that name a kind, and those that name another thing measured in the same unit.
ID = {
    'weight': any_of(r'weight', r'^w(?:t|eigh)?(?:$|[-_0-9])', r'^w[mf]$', r'mass', r'heavy', r'^adult'),
    # a mass that is not the grown bird's own: an egg, a young bird, a meal, a load, what a bird puts on or loses
    'not-weight': any_of(r'egg', r'hatch', r'chick', r'young', r'birth', r'born', r'nestl', r'duckl', r'^wduck$', r'juv', r'fledg', r'[0-9]d$', r'prey', r'food', r'eat',
                         r'fish', r'load', r'carr', r'meal', r'seed', r'bird[0-9]', r'yolk', r'store', r'cache', r'fat', r'gain', r'lose', r'loss', r'daily', r'leav'),
    'life': any_of(r'life', r'live', r'old', r'longev', r'captiv', r'record', r'surviv', r'age-(?:max|cap|wild|other|c$|w$|life)'),
    'maturity': any_of(r'matur', r'^mat-', r'first-?breed', r'age-breed', r'breed-?age', r'^adult', r'pairage'),
    'clutch': any_of(r'clutch', r'^eggs?(?:$|[-_0-9])', r'^lay'),
    # a number of eggs that is not one clutch: another bird's eggs in the nest, the eggs of a year or of a life
    'not-clutch': any_of(r'par(?:$|[-_])', r'parasit', r'cuckoo', r'cowbird', r'dump', r'year', r'season', r'total', r'life', r'record'),
    'incubation': any_of(r'incub', r'^hatch(?:$|[0-9]|time)'),
    # a number of days that is not the time on the eggs
    'not-incubation': any_of(r'fledg', r'fly', r'flight', r'nestl', r'nest-?days', r'leave', r'left', r'indep', r'^dep', r'care', r'fed', r'feed', r'build', r'lay',
                             r'guard', r'tend', r'age', r'grow', r'^g-', r'again', r'second', r'replace', r'prep', r'^rw-', r'brood', r'moult', r'molt',
                             r'strong', r'own', r'climb', r'mem', r'mig', r'spring', r'autumn', r'trip', r'lesson'),
    'clutches': any_of(r'brood', r'clutch'),
}
# Words and a number in a sentence that may state a thing no figure of the page gives. A kind has the parts it is looked
# for in (None: every part) and one or more ways; a way is the words a sentence must have and the words it must have as
# well (None: no more). The nets are wide on purpose: what they catch is held back and read by a person, and a
# sentence that says nothing of the kind is held back with it.
A_NUMBER = (r'(?:\b[0-9][0-9,.]*|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|'
            r'nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|a dozen|a single|single|couple)\b)')
SOME_YEARS = A_NUMBER + r'(?:\s+and\s+a\s+half)?[ -](?:years?|months?|decades?)\b'
SOME_DAYS = A_NUMBER + r'[ -](?:days?|weeks?)\b'
SOME_MONTHS = A_NUMBER + r'[ -]months?\b'
A_WHILE = r'\b(?:a|one) (?:week|fortnight|month)\b'
A_YEAR_OF_LIFE = r'\b(?:first|second|third|fourth|fifth|sixth|seventh)[- ](?:year|summer|winter|spring|autumn|season)\b'
A_YEAR = r'(?:a|each|per|every|in a|in one|in the) (?:year|season|summer)\b'
A_FEW = r'\b(?:a few|several|some) (?:days|weeks|months|years)\b'
SENTENCE = {
    'weight': (('size', 'lead', 'fun'), ((any_of(r'\bweigh', r'[0-9]\s?(?:g|kg)\b', r'\b(?:grams?|kilograms?|kilos?)\b'), None),)),
    'life': (None, ((any_of(SOME_YEARS),
                     any_of(r'\bold(?:er|est)?\b', r'\bage[ds]?\b', r'\blife', r'\bliv(?:e|es|ed|ing)\b', r'\blongevity', r'\bsurviv', r'\brecord',
                            r'\breach(?:es|ed|ing)?\b', r'\bexpectancy\b', r'\bdie[ds]?\b', r'\bdeath', r'\bcaptiv', r'\bzoo', r'\bring(?:ed|ing)\b',
                            r'\bband(?:ed|ing)\b', r'\brecaptur', r'\brecover', r'\battain', r'\bmaximum\b', r'\bgreatest\b')),)),
    'clutch': (('nesting', 'lead', 'fun'), ((any_of(r'\bclutch', r'\b(?:lays?|laid|laying)\b[^.;]*?' + A_NUMBER + r'[^.;]*?\beggs?\b',
                                                    A_NUMBER + r'(?:\s+\w+){0,2}\s+eggs\b'), None),)),
    'incubation': (None, ((any_of(r'\bincubat', r'\bhatch', r'\b(?:sits?|sat|sitting) on\b', r'\bon (?:the|her|his|its|their) eggs?\b'),
                           any_of(SOME_DAYS, SOME_MONTHS, A_WHILE, r'\bnot known\b', r'\bunknown\b')),)),
    'clutches': (None, ((any_of(r'\bbroods?\b', r'\bclutch(?:es)?\b'),
                         any_of(r'\byears?\b', r'\bseasons?\b', r'\bsecond\b', r'\bthird\b', r'\btwice\b', r'\bagain\b', r'\bdouble\b', r'\bnext\b', r'\banother\b',
                                r'\bfurther\b',
                                A_NUMBER + r'(?:\s+\w+)?\s+(?:broods?|clutch(?:es)?)\b')),
                        (any_of(r'\blay(?:s|ing)?\b', r'\blaid\b', r'\beggs?\b', r'\bnest(?:s|ed|ing)?\b', r'\bbreed(?:s|ing)?\b', r'\bbred\b',
                                r'\brais(?:e|es|ed|ing)\b', r'\brear(?:s|ed|ing)?\b', r'\byoung\b', r'\bchicks?\b'),
                         any_of(r'\bevery (?:second|other|third|fourth|two|three|four|2|3|4) years?\b', r'\b(?:once|twice|thrice) ' + A_YEAR,
                                r'\b(?:two|three|four|2|3|4) times ' + A_YEAR, r'\balternate years\b', r'\bnot (?:in )?every year\b',
                                r'\b(?:second|third) (?:nest|nesting|family|set)\b', r'\b(?:two|three|four|2|3|4) (?:nests|nestings|families|sets) ' + A_YEAR)),
                        (any_of(r'\b(?:breeding|nesting) attempts?\b', r'\battempts? (?:at|to) (?:nest|breed)'), None))),
    'maturity': (None, ((any_of(r'\bfirst breed', r'\bbreeds? (?:first|for the first time)', r'\b(?:begins?|starts?) (?:to )?breed', r'\bbreed(?:s|ing)? (?:at|from|when)\b',
                                r'\bmatur', r'\bpairs? up from\b', r'\bold enough to breed', r'\bbreeding age\b', r'\badult(?:’s|\'s)? (?:full )?(?:plumage|feathers)\b'),
                         any_of(SOME_YEARS, A_YEAR_OF_LIFE)),
                        # the age told by another thing than breeding: when a bird courts, pairs or bonds …
                        (any_of(r'\bcourt(?:ed|ing|ship)\b', r'\bpairs? up\b', r'\bbonds?\b'), any_of(SOME_YEARS, A_YEAR_OF_LIFE, A_FEW)),
                        # … and when a young bird gets the grown bird's look
                        (any_of(r'\bplumage\b', r'\bfull(?:y)?[- ]grown\b', r'\byoung (?:bird|male|female|duck|drake|cock|hen)s?\b'),
                         any_of(SOME_YEARS, A_YEAR_OF_LIFE)))),
}
SAME, INSIDE, OUTSIDE, OTHER, NOT_COMPARED = 'the same number', 'inside the page’s span', 'outside the page’s span', 'another number', 'not compared'
AT_MOST, AT_LEAST = ('up to', 'under', 'less than'), ('over', 'at least', 'more than')


def read_shown(shown):
    """What a figure of a page shows: {'hedge', 'lo', 'hi', 'unit'}; None when it is no number with a unit."""
    m = SHOWN.match(shown.strip())
    if not m:
        return None
    lo = float(m.group('lo').replace(',', ''))
    hi = float(m.group('hi').replace(',', '')) if m.group('hi') else lo
    return {'hedge': (m.group('hedge') or '').strip(), 'lo': lo, 'hi': hi, 'unit': (m.group('unit') or '').strip()}


def wikidata_says(passage):
    """(the property's words, the role it is marked with) of a line that rests on Wikidata, as its passage names them."""
    m = re.search(r'\bsays: ([^:]+): ', passage)
    role = re.search(r'has role: ([^.;]+)', passage)
    return (m.group(1) if m else ''), (role.group(1).strip() if role else '')


def kind_of(r):
    """[(kind, how it was told)] for one line of a page's record that is a figure: every kind it is, or may be, a figure of."""
    fid, part = r['fact'].lower(), r['part']
    if r['source_kind'] == 'wikidata' and r['kind'] in FIGURE_KINDS + SENTENCE_KINDS:
        # The three properties of these kinds that the pages' records name today. A value of any other property is
        # read by its unit below, as any figure is.
        what, role = wikidata_says(r['passage'])
        if what == 'mass':
            return [('weight', 'wikidata')] if role in ('', 'adult weight') else []
        if what == 'litter size':
            return [('clutch', 'wikidata')]
        if what == 'egg incubation period':
            return [('incubation', 'wikidata')]
    got = read_shown(r['shown']) if r['kind'] in FIGURE_KINDS else None
    if got is None:
        return []
    unit, out = got['unit'], []
    if unit in MASS:
        if ID['weight'].search(fid) and not ID['not-weight'].search(fid):
            out.append(('weight', 'id'))
        elif ID['not-weight'].search(fid):
            pass
        elif part in ('size', 'lead'):
            out.append(('weight', 'part'))
        else:
            out.append(('weight', 'maybe'))
    if unit in TIME_YEARS or unit in MONTHS:
        if ID['maturity'].search(fid):
            out.append(('maturity', 'id'))
        elif ID['life'].search(fid) and unit in TIME_YEARS:
            out.append(('life', 'id'))
        elif unit in TIME_YEARS:
            out += [('life', 'maybe'), ('maturity', 'maybe')]
        elif part == 'nesting':
            out.append(('maturity', 'maybe'))
    if unit in EGGS:
        if ID['clutch'].search(fid) and not ID['not-clutch'].search(fid):
            out.append(('clutch', 'id'))
        elif ID['not-clutch'].search(fid):
            out.append(('clutch', 'maybe'))
        elif part == 'nesting':
            out.append(('clutch', 'part'))
        else:
            out.append(('clutch', 'maybe'))
    if unit in TIME_DAYS:
        if ID['incubation'].search(fid):
            out.append(('incubation', 'id'))
        elif ID['maturity'].search(fid):
            out.append(('maturity', 'id'))
        elif not ID['not-incubation'].search(fid):
            out.append(('incubation', 'maybe'))
    if unit in BROODS:
        out.append(('clutches', 'id' if ID['clutches'].search(fid) else 'part'))
    return out


def words_kind_of(r):
    """The kinds a line of a source's own words may be a figure of: a clutch, days on the eggs, a weight or the age of
    the oldest bird, given in words."""
    fid = r['fact'].lower()
    if r['kind'] not in WORDS_KINDS:
        return []
    out = []
    if ID['clutch'].search(fid) and not ID['not-clutch'].search(fid) and not ID['weight'].search(fid):
        out.append(('clutch', 'id'))
    if ID['incubation'].search(fid):
        out.append(('incubation', 'id'))
    if ID['weight'].search(fid) and not ID['not-weight'].search(fid) and re.search(r'[0-9]', r['shown']):
        out.append(('weight', 'id'))
    if ID['life'].search(fid) and re.search(r'\byears?\b', r['shown']):
        out.append(('life', 'id'))
    return out


def sentence_kinds(r):
    """The kinds a sentence of a page may state, by its words: a plain sentence of the page, or a source's own words."""
    if r['kind'] not in SENTENCE_KINDS + WORDS_KINDS:
        return []
    out = []
    for kind, (parts, ways) in SENTENCE.items():
        if parts is not None and r['part'] not in parts:
            continue
        if any(first.search(r['shown']) and (second is None or second.search(r['shown'])) for first, second in ways):
            out.append((kind, 'sentence'))
    return out


# The ids of a page's own note that it looked for a figure of a kind and found none.
NOT_FOUND = {'weight': re.compile(r'^nf-weight'), 'clutch': re.compile(r'^nf-clutch')}


def says_not_found(record):
    """{kind: the words of the page's own note that it looked for such a figure and found none}."""
    out = {}
    for r in record:
        if r['kind'] == 'none':
            for kind, rx in NOT_FOUND.items():
                if rx.search(r['fact'].lower()):
                    out.setdefault(kind, ' '.join(r['shown'].split()))
    return out


def page_has(record):
    """{kind: [finding]} of a page's record: every line that is, or may be, a figure of one of the six kinds. A finding:
    {'told', 'fact', 'kind', 'shown', 'source_kind', 'source', 'entry', 'part'}; a statement counts once for a kind, by the
    first line of the record it has (a statement that rests on two sentences has two lines)."""
    out, seen = {}, set()
    for r in record:
        for kind, told in kind_of(r) + words_kind_of(r) + sentence_kinds(r):
            key = (kind, r['fact'])
            if key in seen:
                continue
            seen.add(key)
            out.setdefault(kind, []).append({'told': told, 'fact': r['fact'], 'kind': r['kind'], 'shown': r['shown'], 'part': r['part'],
                                             'source_kind': r['source_kind'], 'source': r['book'], 'entry': r['entry']})
    return out


def relation(finding, kind, cells):
    """How a figure of the page stands to AnAge's number or numbers (the cells of the fact, as the file has them)."""
    if finding['kind'] not in FIGURE_KINDS:
        return NOT_COMPARED
    got = read_shown(finding['shown'])
    if got is None:
        return NOT_COMPARED
    scale = {'weight': MASS, 'life': TIME_YEARS, 'incubation': TIME_DAYS, 'maturity': dict(TIME_DAYS, year=365.0, years=365.0, month=30.4375, months=30.4375)}.get(kind)
    by = 1.0 if scale is None else scale.get(got['unit'])
    if by is None:
        return NOT_COMPARED
    lo, hi = got['lo'] * by, got['hi'] * by
    values = sorted({float(c) for c in cells})
    hedge = got['hedge'].lower()
    if lo != hi:
        return INSIDE if all(lo <= v <= hi for v in values) else OUTSIDE
    if hedge in AT_MOST:
        return INSIDE if all(v <= lo for v in values) else OUTSIDE
    if hedge in AT_LEAST:
        return INSIDE if all(v >= lo for v in values) else OUTSIDE
    return SAME if values == [lo] else OTHER


STANDS, HAS, MAYBE = 'stands', 'held back: the page has the figure', 'held back: it cannot be told whether the page has the figure'


def decide(kind, findings, note=''):
    """(STANDS | HAS | MAYBE, the findings that decide) for one kind on one page; `note` is the page's own note that
    it found no figure of the kind, where it has one."""
    sure = [f for f in findings if f['told'] in ('wikidata', 'id', 'part')]
    if sure:
        return HAS, sure
    if note:
        return STANDS, []
    return (MAYBE, findings) if findings else (STANDS, [])
