#!/usr/bin/env python3
"""wikidata_figures.py: holds the figures of Wikidata that a page shows (page/wikidata-figures.json) against
the item pages they were read from (sources/wikidata/Q….html, listed in sources.json with their sha256).

    python3 -I wikidata_figures.py            prints what does not hold; nothing when all holds

A figure of Wikidata may stand on a page only where (the owner's decision 6, as built):
  - the statement is on the item page as the list has it: its value, its qualifiers, its reference;
  - it has a reference;
  - it is not marked "birth weight", and a mass is marked as the grown bird's ("adult weight");
  - a wingspan is taken from Wikidata only where the bird's data has no wingspan from a book.
What the page says about the reference (an item of Wikidata) is held against that item's page too: each
"label: value" the list names must stand on it. What a reference means beyond that no script can judge:
the lines are read by a second reader (second/wikidata-lines*.json).

No request is made. The item page is HTML made for readers: this is a reading of a web page.
"""
import html
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from booktext import source_path  # noqa: E402
import wikidata_read  # noqa: E402

PID = {'mass': 'P2067', 'wingspan': 'P2050'}
LIST = os.path.join(os.path.dirname(HERE), 'page', 'wikidata-figures.json')


def text(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


def reference_of(st):
    """The words of a statement's reference as the item page shows them, without the page's own markup around."""
    r = st['reference_says']
    r = r.split('"> ', 1)[1] if '"> ' in r else r
    return r.split(' <div', 1)[0].strip()


def compose(prop, st):
    """One line for a statement of an item page: its property, value, qualifiers, reference."""
    out = '%s: %s' % (prop, st['value'])
    if st['qualifiers']:
        out += '; ' + st['qualifiers']
    return out + '; %d reference%s: %s' % (st['references'], '' if st['references'] == 1 else 's', reference_of(st))


def all_statements(path):
    """[(label of the property, value)] of every statement the item page shows."""
    with open(path, encoding='utf-8') as f:
        s = f.read()
    out = []
    for g in s.split('<div class="wikibase-statementgroupview" ')[1:]:
        lab = re.search(r'wikibase-statementgroupview-property-label[^>]*>(.*?)</div>', g, re.S)
        for st in g.split('class="wikibase-statementview wikibase-statement-')[1:]:
            main = re.search(r'wikibase-statementview-mainsnak".*?wikibase-snakview-value [^>]*>(.*?)</div>', st, re.S)
            out.append((text(lab.group(1)) if lab else '', text(main.group(1)) if main else ''))
    return out


def problems(figures=None, data_dir=None):
    if figures is None:
        with open(LIST, encoding='utf-8') as f:
            figures = json.load(f)['figures']
    data_dir = data_dir or os.path.join(os.path.dirname(HERE), 'data')
    bad = []
    for bird, figs in figures.items():
        for key, w in figs.items():
            where = '%s, %s' % (bird, key)
            sts = wikidata_read.read(source_path(w['file']))['statements'].get(PID[w['property']], [])
            if len(sts) < w['statement_no']:
                bad.append('%s: the item page has no statement %d of %s' % (where, w['statement_no'], w['property']))
                continue
            st = sts[w['statement_no'] - 1]
            if st['value'] != '%s %s' % (w['value'], w['unit']):
                bad.append('%s: the list says “%s %s”, the item page says “%s”' % (where, w['value'], w['unit'], st['value']))
            if compose(w['property'], st) != w['statement']:
                bad.append('%s: the statement of the list is not the item page’s (“%s”)' % (where, compose(w['property'], st)))
            if st['references'] < 1:
                bad.append('%s: the statement has no reference' % where)
            if 'birth weight' in st['qualifiers']:
                bad.append('%s: the statement is marked “birth weight”' % where)
            if w['property'] == 'mass' and 'adult weight' not in st['qualifiers']:
                bad.append('%s: the mass is not marked as the grown bird’s' % where)
            if w['property'] == 'wingspan':
                with open(os.path.join(data_dir, bird + '.json'), encoding='utf-8') as f:
                    data = json.load(f)
                held = [i['id'] for i in data['items'] if i.get('kind') == 'number' and re.match(r'(Extent|Wingspan|Expanse)', i.get('label', ''))]
                if held:
                    bad.append('%s: a book gives a wingspan (%s); Wikidata’s is not to be shown' % (where, ', '.join(held)))
            if w.get('reference_file'):
                there = all_statements(source_path(w['reference_file']))
                for label, value in w['reference_gives']:
                    if (label, value) not in there:
                        bad.append('%s: the reference item does not say “%s: %s”' % (where, label, value))
                    if '%s: %s' % (label, value) not in w['reference_read']:
                        bad.append('%s: “%s: %s” is not in what the page says of the reference' % (where, label, value))
            for other in w.get('also_statements', []):       # another statement of the same property that the page tells of
                if not any(compose(w['property'], s) == other for s in sts):
                    bad.append('%s: the item page has no statement “%s”' % (where, other))
    return bad


if __name__ == '__main__':
    found = problems()
    print('\n'.join(found))
    sys.exit(1 if found else 0)
