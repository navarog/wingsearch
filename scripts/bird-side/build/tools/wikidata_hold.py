#!/usr/bin/env python3
"""wikidata_hold.py: a weight or a wingspan that a page takes from Wikidata, held against a pinned copy of
the item page. Added later (decision 6 of the mock-ups: Wikidata's figure where it is of the
grown bird and has a reference, shown as "Wikidata, which cites ...").

    python3 -I wikidata_hold.py take <letter of the list> <folder of the fetch cache> <fetch log>
            copies the item pages that in/wikidata-<letter>.json names out of the cache into the sources
            folder (sources/wikidata/Q....html), lists them in sources.json with address, sha256, bytes,
            time and the line of the fetch log, and writes ../page/wikidata-<letter>.json: per bird the
            figures chosen, each as the item page has it (value, unit, qualifiers, references), and per
            cited work what its own item says of it. No request is made.
    python3 -I wikidata_hold.py show <file of an item page>
            prints the mass, wingspan and length statements of a page, whole

What a page may take, and what the record test holds for every figure (problems()):
  * the copy of the item page is the listed file (sha256);
  * the statement stands on it: the property, the value and unit, every qualifier, every reference;
  * a mass is of the grown bird: it carries "object of statement has role: adult weight" and nothing that
    says "birth"; a figure marked "birth weight" is refused whatever else it says;
  * it has a reference, and the reference names a work ("stated in"); a figure whose only reference is a
    web address is not taken (the address may be of a host this site does not read);
  * the work's title and date are what the work's own item page says (a second pinned copy);
  * what the page shows is made from all of that by the functions below, and from nothing else.

The item page is HTML made for readers: this is a reading of a web page, not of the data's own format.
Standard library only.
"""
import hashlib
import html
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
WS = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from booktext import source_path  # noqa: E402

PROPS = {'P2067': 'mass', 'P2050': 'wingspan', 'P2043': 'length'}
UNITS = {'kilogram': ('kg', None), 'gram': ('g', None), 'centimetre': ('cm', None),
         'millimetre': ('cm', (0.1, 1, '10 mm = 1 cm')), 'metre': ('cm', (100.0, 1, '1 m = 100 cm'))}
SEX = {'male organism': 'male', 'female organism': 'female'}
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']


def text(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


def snaks(block):
    """[(property label, value, Q-id of the value or '')] of every snak in a piece of an item page."""
    out = []
    for sn in block.split('<div class="wikibase-snakview wikibase-snakview-')[1:]:
        prop = re.search(r'wikibase-snakview-property" dir="auto">(.*?)</div>', sn, re.S)
        val = re.search(r'wikibase-snakview-value wikibase-snakview-variation-[a-z]+">(.*?)</div>', sn, re.S)
        if not val:
            continue
        q = re.search(r'href="/wiki/(Q\d+)"', val.group(1))
        out.append([text(prop.group(1)) if prop else '', text(val.group(1)), q.group(1) if q else ''])
    return out


def read_item(path):
    """An item page as far as this tool reads it: its label, its description, and for every property a
    list of statements: id, value (as the page prints it), qualifiers, references."""
    with open(path, encoding='utf-8') as f:
        s = f.read()
    label = re.search(r'<title>(.*?) - Wikidata</title>', s)
    desc = re.search(r'wikibase-entitytermsview-heading-description[^>]*>(.*?)</', s, re.S)
    out = {'label': html.unescape(label.group(1)) if label else '', 'description': text(desc.group(1)) if desc else '', 'statements': {}}
    for g in s.split('<div class="wikibase-statementgroupview" ')[1:]:
        m = re.match(r'id="(P\d+)"', g)
        if not m:
            continue
        sts = []
        for st in g.split('class="wikibase-statementview wikibase-statement-')[1:]:
            sid = re.match(r'([^" ]+)', st).group(1)
            main_part, _, rest = st.partition('<div class="wikibase-statementview-qualifiers">')
            quals_part, _, refs_part = rest.partition('<div class="wikibase-statementview-references-container">')
            if not rest:
                main_part, _, refs_part = st.partition('<div class="wikibase-statementview-references-container">')
                quals_part = ''
            main = snaks(main_part)
            refs = [snaks(r) for r in refs_part.split('<div class="wikibase-referenceview wikibase-referenceview-')[1:]]
            sts.append({'id': sid, 'value': main[0][1] if main else '', 'qualifiers': [q[:2] for q in snaks(quals_part)], 'references': refs})
        out['statements'][m.group(1)] = sts
    return out


def figure_of(statement):
    """A statement's value as figure, margin and unit: '704±13 millimetre' is ('704', '13', 'millimetre')."""
    m = re.fullmatch(r'([0-9][0-9.,]*)(?:±([0-9.,]+))? ([a-z ]+)', statement['value'])
    return (m.group(1), m.group(2) or '', m.group(3)) if m else None


def shown(fig):
    """(figure, unit) as a page shows it: the figure in the unit's short form, or times the stated factor."""
    short, conv = UNITS[fig['unit']]
    if conv:
        return '%.*f' % (conv[1], float(fig['value']) * conv[0]), short
    return fig['value'], short


def whose(fig):
    """Of which bird the figure is, in the page's words, from the statement's qualifiers; '' when it has none."""
    q = dict(fig['qualifiers'])
    sex = SEX.get(q.get('sex or gender', ''), '')
    grown = q.get('object of statement has role') == 'adult weight'
    if sex and grown:
        return 'A grown %s' % sex
    if grown:
        return 'A grown bird'
    return ('A %s' % sex) if sex else ''


def date_words(work):
    return work.get('date', '')


def cites(fig, works):
    """The line under the figure: whose figure it is and what it rests on."""
    w = works[fig['cites']]
    return 'Wikidata, which cites “%s”%s.' % (w['title'], (', ' + w['date']) if w.get('date') else '')


def record_line(bird, fig):
    """Behind the (i): the statement as the item page has it."""
    quals = ''.join('; %s: %s' % (p, v) for p, v in fig['qualifiers'])
    refs = '; '.join(', '.join('%s: %s' % (p, v) for p, v, _ in r) for r in fig['references'])
    n = len(fig['references'])
    return 'Wikidata, item %s (“%s”), read on %s: %s %s%s %s%s. %s: %s.' % (
        bird['item'], bird['label'], bird['read_words'], PROPS[fig['property']], fig['value'], ('±' + fig['margin']) if fig['margin'] else '',
        fig['unit'], quals, 'One reference' if n == 1 else '%d references' % n, refs)


def work_line(fig, works):
    """Behind the (i): what the cited work is, in the words of its own item."""
    w = works[fig['cites']]
    return 'Wikidata describes that work (item %s) as: “%s”. We have not read the work itself.' % (fig['cites'], w['description'])


def conv_line(fig):
    short, conv = UNITS[fig['unit']]
    if not conv:
        return ''
    return '%s, so %s × %s = %s %s.' % (conv[2], fig['value'], ('%g' % conv[0]), shown(fig)[0], short)


def sha256(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def load(page_dir):
    """The record (page/wikidata-records.json): {'birds': {...}, 'works': {...}}."""
    out = {'birds': {}, 'works': {}}
    p = os.path.join(page_dir, 'wikidata-records.json')
    if os.path.exists(p):
        with open(p, encoding='utf-8') as f:
            r = json.load(f)
        out['birds'].update(r['birds'])
        out['works'].update(r['works'])
    return out


def problems(record, files, name, key):
    """What is wrong with the figure `key` of the bird `name`; empty when it stands on the pinned copies."""
    bad = []
    bird = record['birds'].get(name)
    if not bird or key not in bird['figures']:
        return ['no such figure in the Wikidata record: %s' % key]
    fig = bird['figures'][key]
    for rel in (bird['file'], record['works'].get(fig['cites'], {}).get('file')):
        if not rel or rel not in files:
            return ['the copy %s is not listed in sources.json' % rel]
        if not os.path.exists(source_path(rel)) or sha256(source_path(rel)) != files[rel]['sha256']:
            return ['the copy %s is not the listed file' % rel]
    page = read_item(source_path(bird['file']))
    if page['label'] != bird['label']:
        bad.append('the item’s label is “%s”, the record says “%s”' % (page['label'], bird['label']))
    st = [s for s in page['statements'].get(fig['property'], []) if s['id'] == fig['statement']]
    if not st:
        return bad + ['the statement %s is not on the item page' % fig['statement']]
    st = st[0]
    if figure_of(st) != (fig['value'], fig['margin'], fig['unit']):
        bad.append('the item page has “%s”, the record says %s %s' % (st['value'], fig['value'], fig['unit']))
    if st['qualifiers'] != fig['qualifiers']:
        bad.append('the qualifiers on the item page are not the record’s')
    if st['references'] != fig['references']:
        bad.append('the references on the item page are not the record’s')
    said = ' '.join(v for _, v in st['qualifiers']).lower()
    if 'birth' in said:
        bad.append('the figure is marked “%s”: a weight at birth is never shown' % said)
    if fig['property'] == 'P2067' and dict(st['qualifiers']).get('object of statement has role') != 'adult weight':
        bad.append('the mass is not marked as the weight of a grown bird')
    stated = [v for r in st['references'] for p, v, q in r if p == 'stated in' and q == fig['cites']]
    if not stated:
        bad.append('no reference of the statement names the work %s (“stated in”)' % fig['cites'])
    work = record['works'].get(fig['cites'])
    if work:
        wp = read_item(source_path(work['file']))
        titles = [re.sub(r' \([A-Za-z ]+\)$', '', s['value']) for s in wp['statements'].get('P1476', [])]
        dates = [s['value'] for s in wp['statements'].get('P577', [])]
        if stated and wp['label'] != stated[0]:
            bad.append('the work’s item is labelled “%s”, the bird’s item cites “%s”' % (wp['label'], stated[0]))
        if work['title'] not in titles:
            bad.append('the title “%s” is not the title on the work’s item page' % work['title'])
        if work.get('date', '') != (dates[0] if dates else ''):
            bad.append('the date “%s” is not the date on the work’s item page' % work.get('date', ''))
        if work['description'] != wp['description']:
            bad.append('the description of the work is not the one on its item page')
    if fig['unit'] not in UNITS:
        bad.append('no rule for the unit %s' % fig['unit'])
    return bad


# ---- taking the copies in and writing the record ----
def when_words(stamp):
    """'2026-12-04T21:05:59Z' as '4 December 2026 at 21:05 UTC'."""
    m = re.fullmatch(r'(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):\d\dZ', stamp)
    return '%d %s %s at %s:%s UTC' % (int(m.group(3)), MONTHS[int(m.group(2)) - 1], m.group(1), m.group(4), m.group(5))


def take(part, cache, log_path):
    import glob
    import shutil
    chosen = json.load(open(os.path.join(HERE, 'in', 'wikidata-%s.json' % part), encoding='utf-8'))
    listed_path = os.path.join(HERE, 'sources.json')
    listed = json.load(open(listed_path, encoding='utf-8'))
    log = {}
    with open(log_path, encoding='utf-8') as f:
        for n, line in enumerate(f, 1):
            p = line.rstrip('\n').split('\t')
            if len(p) > 5 and p[2] == 'www.wikidata.org' and p[4] == '200':
                log[p[3]] = (n, p[0], p[1], int(p[5]))
    dest = source_path('wikidata')
    os.makedirs(dest, exist_ok=True)

    def copy(q):
        rel = 'wikidata/%s.html' % q
        n, stamp, by, size = log['/wiki/' + q]
        if rel not in listed['files']:
            src = sorted(glob.glob(os.path.join(cache, 'www.wikidata.org', 'wiki_%s-*' % q)))[0]
            if os.path.getsize(src) != size:
                sys.exit('%s: the cached copy has %d bytes, the last line of the fetch log for it says %d: another fetch has replaced it'
                         % (q, os.path.getsize(src), size))
            shutil.copyfile(src, os.path.join(dest, q + '.html'))
            listed['files'][rel] = {'url': 'https://www.wikidata.org/wiki/' + q, 'sha256': sha256(os.path.join(dest, q + '.html')),
                                    'bytes': size, 'fetched': stamp, 'kind': 'Wikidata item page', 'fetched_by': by, 'log_line': n}
        return rel, listed['files'][rel]['fetched']

    record = {'about': 'The weights and wingspans that some pages take from Wikidata (CC0 1.0), each as the item page has it, '
                       'and the works they cite as their own item pages describe them. Written by tools/wikidata_hold.py take from pinned '
                       'copies of the pages; the record test reads the copies again.' % part,
              'licence': 'CC0 1.0', 'birds': {}, 'works': {}}
    for name, c in chosen['birds'].items():
        rel, stamp = copy(c['item'])
        page = read_item(os.path.join(dest, c['item'] + '.html'))
        bird = {'item': c['item'], 'label': page['label'], 'file': rel, 'url': 'https://www.wikidata.org/wiki/' + c['item'],
                'fetched': stamp, 'read_words': when_words(stamp), 'figures': {}, 'not_taken': c.get('not_taken', [])}
        for key, want in c.get('figures', {}).items():
            sts = [s for s in page['statements'].get(want['property'], []) if all([p, v] in s['qualifiers'] for p, v in want.get('qualifiers', []))]
            if len(sts) != 1:
                sys.exit('%s %s: %d statements fit' % (name, key, len(sts)))
            st = sts[0]
            value, margin, unit = figure_of(st)
            works = [q for r in st['references'] for p, v, q in r if p == 'stated in' and q]
            if not works:
                sys.exit('%s %s: no reference names a work' % (name, key))
            bird['figures'][key] = {'property': want['property'], 'statement': st['id'], 'value': value, 'margin': margin, 'unit': unit,
                                    'qualifiers': st['qualifiers'], 'references': st['references'], 'cites': works[0]}
            if works[0] not in record['works']:
                wrel, wstamp = copy(works[0])
                wp = read_item(os.path.join(dest, works[0] + '.html'))
                titles = [re.sub(r' \([A-Za-z ]+\)$', '', s['value']) for s in wp['statements'].get('P1476', [])]
                dates = [s['value'] for s in wp['statements'].get('P577', [])]
                record['works'][works[0]] = {'label': wp['label'], 'title': titles[0] if titles else wp['label'], 'date': dates[0] if dates else '',
                                             'description': wp['description'], 'file': wrel, 'url': 'https://www.wikidata.org/wiki/' + works[0],
                                             'fetched': wstamp}
        record['birds'][name] = bird
    with open(listed_path, 'w', encoding='utf-8') as f:
        json.dump(listed, f, indent=1, ensure_ascii=False)
        f.write('\n')
    out = os.path.join(WS, 'page', 'wikidata-%s.json' % part)
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(record, f, indent=1, ensure_ascii=False)
        f.write('\n')
    for name, b in record['birds'].items():
        for key in b['figures']:
            bad = problems(record, listed['files'], name, key)
            print('%-24s %-9s %s %s  %s' % (name, key, *shown(b['figures'][key]), 'held' if not bad else 'REFUSED: ' + '; '.join(bad)))
    print('record: %s; %d birds, %d works' % (os.path.relpath(out, WS), len(record['birds']), len(record['works'])))


def main():
    if len(sys.argv) >= 5 and sys.argv[1] == 'take':
        take(sys.argv[2], sys.argv[3], sys.argv[4])
    elif len(sys.argv) == 3 and sys.argv[1] == 'show':
        page = read_item(sys.argv[2])
        print(page['label'], '|', page['description'])
        for p, name in PROPS.items():
            for s in page['statements'].get(p, []):
                print(' ', name, '|', s['value'], '|', s['qualifiers'], '|', s['references'])
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
