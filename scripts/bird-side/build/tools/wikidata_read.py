#!/usr/bin/env python3
"""wikidata_read.py: what the Wikidata records of the twenty birds hold for a weight, a wingspan and a range.

    python3 -I wikidata_read.py <folder of cached item pages> <ids.json> <out.json>

ids.json: [[scientific name, Q-id, name of the cached page or ""], ...]. The pages are the plain item pages
(https://www.wikidata.org/wiki/Q…), fetched one by one before; this script makes no request.
It reads, per item, the statements of seven properties and for each statement its value, its qualifiers and
how many references it carries:

    P2067 mass · P2050 wingspan · P2043 length · P183 endemic to · P9714 taxon range ·
    P181 taxon range map image · P2974 habitat

The page is HTML made for readers, so this is a reading of a web page, not of the data's own format: a
statement the page folds away or words differently would be missed. The counts say "found on the page".
"""
import html
import json
import os
import re
import sys

PROPS = {'P2067': 'mass', 'P2050': 'wingspan', 'P2043': 'length', 'P183': 'endemic to', 'P9714': 'taxon range',
         'P181': 'taxon range map image', 'P2974': 'habitat'}


def text(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


def read(path):
    with open(path, encoding='utf-8') as f:
        s = f.read()
    out = {}
    groups = s.split('<div class="wikibase-statementgroupview" ')
    for g in groups[1:]:
        m = re.match(r'id="(P\d+)"', g)
        if not m or m.group(1) not in PROPS:
            continue
        sts = []
        for st in g.split('class="wikibase-statementview wikibase-statement-')[1:]:
            st = re.sub(r'<[^<>]*$', '', st)       # the cut falls inside the opening tag of the next statement: its beginning is no text
            main = re.search(r'wikibase-statementview-mainsnak".*?wikibase-snakview-value [^>]*>(.*?)</div>', st, re.S)
            refs = re.search(r'wikibase-statementview-references-heading">(\d+) references?', st)
            quals = re.search(r'wikibase-statementview-qualifiers">(.*?)<div class="wikibase-statementview-references-container', st, re.S)
            ref_text = st.split('<div class="wikibase-statementview-references ', 1)[1] if '<div class="wikibase-statementview-references ' in st else ''
            ref_text = ref_text.split('>', 1)[1] if '>' in ref_text else ref_text      # the rest of the opening tag is no text
            sts.append({'value': text(main.group(1)) if main else '', 'references': int(refs.group(1)) if refs else 0,
                        'qualifiers': text(quals.group(1))[:200] if quals else '', 'reference_says': text(ref_text)[:220]})
        out[m.group(1)] = sts
    label = re.search(r'<title>(.*?) - Wikidata</title>', s)
    return {'label': html.unescape(label.group(1)) if label else '', 'statements': out}


def main():
    folder, ids, dest = sys.argv[1:4]
    rows = []
    for name, q, _ in json.load(open(ids)):
        pages = sorted(f for f in os.listdir(folder) if f.startswith('wiki_%s-' % q))
        if not pages:
            rows.append({'bird': name, 'item': q, 'read': False})
            continue
        r = read(os.path.join(folder, pages[0]))
        rows.append({'bird': name, 'item': q, 'read': True, 'page_file': pages[0], 'label': r['label'],
                     **{PROPS[p]: r['statements'].get(p, []) for p in PROPS}})
    read_rows = [r for r in rows if r['read']]
    count = lambda key, test=lambda s: True: sum(1 for r in read_rows if any(test(s) for s in r[key]))
    summary = {
        'birds': len(rows), 'read': len(read_rows), 'not read': [r['bird'] for r in rows if not r['read']],
        'with a mass': count('mass'), 'with a mass that has a reference': count('mass', lambda s: s['references'] > 0),
        'with a mass of a grown bird (not marked “birth weight”)': count('mass', lambda s: 'birth weight' not in s['qualifiers']),
        'with a mass marked “birth weight” only': sum(1 for r in read_rows if r['mass'] and all('birth weight' in s['qualifiers'] for s in r['mass'])),
        'with a wingspan': count('wingspan'), 'with a wingspan that has a reference': count('wingspan', lambda s: s['references'] > 0),
        'with a length': count('length'),
        'with “endemic to”': count('endemic to'), 'with “endemic to” that has a reference': count('endemic to', lambda s: s['references'] > 0),
        'with “taxon range”': count('taxon range'), 'with a range map image': count('taxon range map image'), 'with a habitat': count('habitat'),
    }
    with open(dest, 'w', encoding='utf-8') as f:
        json.dump({'about': 'What the Wikidata item pages of the twenty birds hold for a weight, a wingspan and a range, as read from the pages by tools/wikidata_read.py. Wikidata is CC0 1.0.',
                   'summary': summary, 'birds': rows}, f, indent=1, ensure_ascii=False)
        f.write('\n')
    print(json.dumps(summary, indent=1, ensure_ascii=False))
    for r in read_rows:
        print('%-26s %-9s mass %s | wingspan %s | endemic %s | range %s | map %d' % (
            r['bird'], r['item'], [(s['value'], s['references'], s['qualifiers'][:40]) for s in r['mass']][:3],
            [(s['value'], s['references']) for s in r['wingspan']][:2], [(s['value'], s['references']) for s in r['endemic to']][:3],
            [s['value'] for s in r['taxon range']][:6], len(r['taxon range map image'])))


if __name__ == '__main__':
    main()
