#!/usr/bin/env python3
"""wikidata_entity.py: what a pinned copy of a bird's Wikidata item says, statement by statement.

    python3 -I wikidata_entity.py <entity.json> <item-page.html>      prints the reading as JSON
    read(entity_path, page_path) -> {'item', 'revision', 'modified', 'label', 'statements': {Pnnn: [...]}}

Two pinned files per bird, both of Wikidata's own making and of the same revision (the reading refuses a pair
whose revisions differ):

    the entity data (Special:EntityData/Q….json)   every value, qualifier and reference, exactly, in the data's own form
    the item page (/wiki/Q…)                       the English words Wikidata shows for the items and properties named there

A statement is read with its rank, its value, every qualifier and every reference. An item a statement names
(a status, a work, a unit) is shown in the words the item page shows for it; where the item page has no words
for it, the reading keeps the Q-id and says so ('labelled': False), and a page may not show such a value.
A statement without any reference is read and marked ('referenced': False): a page may not rest on it. A reference
that only says from which Wikimedia project the value was imported (IMPORT_ONLY) names no source of its own: a statement
with no other reference is marked the same way, and 'imported_only': True.

Standard library only. No request.
"""
import html
import json
import re
import sys

MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
# The properties a page may show, with the words the reading uses for each. The item page is asked for the
# property's own words too; these are the fall-back and the test compares the two.
PROPS = {
    'P141': 'IUCN conservation status', 'P2067': 'mass', 'P2050': 'wingspan', 'P2043': 'length', 'P7725': 'litter size',
    'P7770': 'egg incubation period', 'P183': 'endemic to', 'P1034': 'main food source', 'P9566': 'diel cycle',
    'P181': 'taxon range map image', 'P2974': 'habitat',
}
REF_PROPS = {'P248': 'stated in', 'P813': 'retrieved', 'P627': 'IUCN taxon ID', 'P854': 'reference URL', 'P577': 'publication date',
             'P143': 'imported from Wikimedia project', 'P9889': 'NZTCS ID', 'P1476': 'title', 'P304': 'page(s)', 'P3831': 'object has role',
             'P585': 'point in time', 'P518': 'applies to part', 'P21': 'sex or gender', 'P1480': 'sourcing circumstances'}


def day_words(time):
    """'+2021-12-27T00:00:00Z' with its precision: '27 December 2021', 'December 2021', '2021'."""
    t, prec = time['time'], time['precision']
    y, m, d = int(t[1:5]), int(t[6:8]), int(t[9:11])
    if prec >= 11:
        return '%d %s %d' % (d, MONTHS[m - 1], y)
    if prec == 10:
        return '%s %d' % (MONTHS[m - 1], y)
    return str(y)


def labels_of(page):
    """The words the item page shows for every item and property it links: {id: words}. An id the page shows
    in two wordings is left out (none was seen; the reading would then keep the id)."""
    seen = {}
    for m in re.finditer(r'<a [^>]*title="((?:Property:)?[QP]\d+)"[^>]*>(.*?)</a>', page, re.S):
        key = m.group(1).replace('Property:', '')
        words = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', m.group(2)))).strip()
        if words:
            seen.setdefault(key, set()).add(words)
    return {k: next(iter(v)) for k, v in seen.items() if len(v) == 1 and next(iter(v)) != k}


def unit_words(page, pid, amount):
    """The word the item page writes after a quantity of a property's statements (“1.02 metre”): the unit as
    Wikidata shows it. None when the page does not show this amount with a unit under this property."""
    at = page.find('<div class="wikibase-statementgroupview" id="%s"' % pid)
    if at < 0:
        return None
    end = page.find('<div class="wikibase-statementgroupview" ', at + 10)
    m = re.search(r'(?<![\d.,])%s\s*<span class="wb-unit">([^<]+)</span>' % re.escape(amount), page[at:end if end > 0 else len(page)])
    return html.unescape(m.group(1)).strip() if m else None


def _snak(snak, labels):
    """A value as the reading holds it: {'kind', 'value' (words), and what it was made of}."""
    if snak['snaktype'] != 'value':
        return {'kind': snak['snaktype'], 'value': snak['snaktype'], 'labelled': True}
    v, t = snak['datavalue']['value'], snak['datavalue']['type']
    if t == 'wikibase-entityid':
        return {'kind': 'item', 'id': v['id'], 'value': labels.get(v['id'], v['id']), 'labelled': v['id'] in labels}
    if t == 'quantity':
        unit = v['unit'].rsplit('/', 1)[-1] if v['unit'] != '1' else ''
        amount = v['amount'].lstrip('+')
        out = {'kind': 'quantity', 'amount': amount, 'unit_id': unit, 'unit': labels.get(unit, unit) if unit else '',
               'labelled': (unit in labels) if unit else True}
        if v.get('lowerBound') is not None or v.get('upperBound') is not None:
            out['lower'], out['upper'] = (v.get('lowerBound') or '').lstrip('+'), (v.get('upperBound') or '').lstrip('+')
        out['value'] = ('%s %s' % (amount, out['unit'])).strip()
        return out
    if t == 'time':
        return {'kind': 'time', 'time': v['time'], 'precision': v['precision'], 'value': day_words(v), 'year': int(v['time'][1:5]), 'labelled': True}
    if t == 'monolingualtext':
        return {'kind': 'text', 'value': v['text'], 'language': v['language'], 'labelled': True}
    return {'kind': 'string', 'value': str(v), 'labelled': True}


def read(entity_path, page_path):
    with open(entity_path, encoding='utf-8') as f:
        data = json.load(f)
    with open(page_path, encoding='utf-8') as f:
        page = f.read()
    if len(data.get('entities', {})) != 1:
        raise SystemExit('%s: not the entity data of one item' % entity_path)
    item, e = next(iter(data['entities'].items()))
    rev = re.search(r'"wgRevisionId":(\d+)', page)
    title = re.search(r'"wgTitle":"(Q\d+)"', page)
    if not rev or not title or title.group(1) != item:
        raise SystemExit('%s: not the item page of %s' % (page_path, item))
    if int(rev.group(1)) != e['lastrevid']:
        raise SystemExit('%s and %s are not of the same revision of %s (%s and %s)' % (entity_path, page_path, item, e['lastrevid'], rev.group(1)))
    labels = labels_of(page)
    statements = {}
    for pid, claims in e['claims'].items():
        if pid not in PROPS:
            continue
        out = []
        for c in claims:
            main = _snak(c['mainsnak'], labels)
            if main['kind'] == 'quantity' and main['unit_id'] and not main['labelled']:
                unit = unit_words(page, pid, main['amount'])      # a unit is no link on the item page: its word stands after the amount
                if unit:
                    main.update(unit=unit, labelled=True, value='%s %s' % (main['amount'], unit))
            quals = [{'property_id': qp, 'property': labels.get(qp, REF_PROPS.get(qp, qp)), **_snak(s, labels)}
                     for qp in c.get('qualifiers-order', list(c.get('qualifiers', {}))) for s in c['qualifiers'][qp]]
            refs = []
            for r in c.get('references', []):
                refs.append([{'property_id': rp, 'property': labels.get(rp, REF_PROPS.get(rp, rp)), **_snak(s, labels)}
                             for rp in r.get('snaks-order', list(r['snaks'])) for s in r['snaks'][rp]])
            own = [r for r in refs if any(x['property_id'] not in IMPORT_ONLY for x in r)]
            out.append({'statement': c['id'], 'property_id': pid, 'property': labels.get(pid, PROPS[pid]), 'rank': c['rank'], **main,
                        'qualifiers': quals, 'references': refs, 'referenced': bool(own), 'imported_only': bool(refs) and not own})
        statements[pid] = out
    return {'item': item, 'revision': e['lastrevid'], 'modified': e['modified'], 'label': e['labels'].get('en', {}).get('value', ''),
            'url': 'https://www.wikidata.org/wiki/' + item,
            'permalink': 'https://www.wikidata.org/w/index.php?title=%s&oldid=%s' % (item, e['lastrevid']),
            'statements': statements}


def statement(reading, key):
    """A statement by its key: 'P141' (the property's one statement of the best rank) or 'P2067:2' (its second)."""
    pid, _, n = key.partition(':')
    sts = reading['statements'].get(pid, [])
    if not sts:
        raise SystemExit('%s has no statement of %s' % (reading['item'], pid))
    if n:
        return sts[int(n) - 1]
    best = [s for s in sts if s['rank'] == 'preferred'] or [s for s in sts if s['rank'] == 'normal']
    if len(best) != 1:
        raise SystemExit('%s has %d statements of %s of the best rank; name one (“%s:1”)' % (reading['item'], len(best), pid, pid))
    return best[0]


# “imported from Wikimedia project”, “Wikimedia import URL”: where a value was copied from, not what it rests on
IMPORT_ONLY = ('P143', 'P4656')


def reference_words(st):
    """What a statement's references name, in words: one clause per reference."""
    out = []
    for ref in st['references']:
        out.append(', '.join('%s: %s' % (s['property'], s['value']) for s in ref))
    return '; '.join(out)


def reference_year(st):
    """The year a statement's first reference names: of its publication date, else in the title of the work it
    is stated in (“… 2021.3”), else of the day it was retrieved; with which of the three it is."""
    for ref in st['references']:
        for s in ref:
            if s['property_id'] == 'P577' and s['kind'] == 'time':
                return s['year'], 'published'
        for s in ref:
            if s['property_id'] == 'P248':
                m = re.search(r'\b(1[89]\d\d|20\d\d)\b', s['value'])
                if m:
                    return int(m.group(1)), 'edition'
        for s in ref:
            if s['property_id'] == 'P813' and s['kind'] == 'time':
                return s['year'], 'retrieved'
    return None, None


if __name__ == '__main__':
    json.dump(read(sys.argv[1], sys.argv[2]), sys.stdout, indent=1, ensure_ascii=False)
    sys.stdout.write('\n')
