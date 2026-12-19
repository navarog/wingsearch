#!/usr/bin/env python3
"""Map every bird card to a real species, for the links in the card detail dialog.

Four inputs, two outputs:

  * the eBird/Clements taxonomy CSV, which Cornell publishes as a free download
    (https://www.birds.cornell.edu/clementschecklist/download/). Not committed:
    pass its path with --taxonomy. Its file name, URL and SHA-256 are recorded in
    `ebird-match.json`, so a later run can tell whether it used the same file.
  * `overrides.json`, the hand decisions, each with its reason.
  * `allaboutbirds-guide-pages.txt`, the guide pages known to exist, from the
    Internet Archive's index of the site (its header says how it was made).
  * `wikidata.json`, one batch query against Wikidata (CC0), committed so the
    build step needs no network. Refresh it with --fetch-wikidata, which needs
    --user-agent: the script has no User-Agent of its own, so the request goes out
    in the name of whoever runs it (see --help).

and it writes

  * `ebird-match.json` beside this script: the review record, one entry per
    card, saying which eBird species it got, how, and why;
  * `src/assets/data/species/<language>.json`, one per language the site offers:
    what the app reads. Each holds every card's eBird code and All About Birds
    page, and the Wikipedia article in that language -- or under `en` when there
    is none, which is the app's cue to label the link as English. Split by
    language because one file with all twelve editions' titles came to 224 kB,
    against 33 kB without them, and nobody reads more than one language at a time. The app fetches its file the first time a
    card dialog opens, so none of this is in the startup bundle.

The app's card ids are row positions and move when a bird is inserted (see
CLAUDE.md, "Card IDs are positional"), so both files are keyed by the card's own
`Scientific name` instead, which does not. Every card is in `ebird-match.json`;
a card with no confident species is there with `code: null` and gets no links.

Matching, in order, first hit wins:

  1. `overrides.json`, keyed by the card's scientific name;
  2. the card's scientific name against eBird's species-level `SCI_NAME`;
  3. the card's English name against eBird's `PRIMARY_COM_NAME`, ignoring case.

An override may also say `"wikipedia": "card name"`, for a bird eBird lumps and
Wikipedia splits: the article is then the one for the card's own name, not the
one carrying eBird's code.

Only `species` rows are matched: an issf, slash or form code has no species
page. Pass 2 can be wrong without looking wrong when eBird has split a species
since the card was printed and the printed name stayed with the other half
(Barn Owl, Yellow Warbler) -- those are corrected in `overrides.json`, and
--old-taxonomy lists every card whose species concept changed between two
taxonomy versions, which is how they were found.

The Wikipedia article is the one Wikidata attaches to the item carrying the same
eBird code (property P3444); failing that, the item whose taxon name (P225) is
eBird's scientific name, then the card's. A card with no eBird species gets no
Wikipedia link either, for the same reason it has no eBird one. All About Birds is Cornell's own guide and names its pages after eBird's
English names, so a species' page is predictable; it is linked only when that
page is in `allaboutbirds-guide-pages.txt`. (Wikidata's All About Birds IDs were
tried first and dropped: they cover half the guide, and some sit on the wrong half
of a split -- Northern_Goshawk is on the Eurasian bird, the page is about the
American one.)

    scripts/species/species-links.py --taxonomy eBird_taxonomy_v2025-4.csv
    scripts/species/species-links.py --taxonomy ... --fetch-wikidata --user-agent "..."
    scripts/species/species-links.py --taxonomy ... --old-taxonomy eBird_Taxonomy_v2021.csv

A language that joins the site needs its own file and nothing else of this: with
--from-record the script writes the app's files from what is committed beside it
(`ebird-match.json`, `wikidata.json`, `allaboutbirds-guide-pages.txt`), reads no
taxonomy, makes no request and leaves the record as it is. A language whose
Wikipedia `wikidata.json` has no titles of gets the English article, labelled as
English, until that file is refreshed with the language's edition in `WIKIS`.

    scripts/species/species-links.py --from-record            # every language's file
    scripts/species/species-links.py --from-record cs fi      # these two
    scripts/species/species-links.py --from-record --check    # write nothing; fail where a file differs

Standard library only.
"""
import argparse
import csv
import hashlib
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from datetime import date

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
HERE = os.path.join(ROOT, 'scripts', 'species')
DATA = os.path.join(ROOT, 'src', 'assets', 'data')

TAXONOMY_URL = 'https://www.birds.cornell.edu/clementschecklist/download/'
SPARQL = 'https://query.wikidata.org/sparql'
NO_USER_AGENT = '''--fetch-wikidata needs --user-agent "<text>".

The Wikimedia Foundation User-Agent Policy asks every script for a User-Agent
that names the person or project running it and a way to contact them, and
Wikidata's robots.txt disallows its query service (/sparql) for every robot.
So this script has no User-Agent of its own: decide for yourself whether to
send the query, say who you are, and run it once, not in a loop. For example:

    --user-agent "my-name-or-project/1.0 (contact: me@example.org)"

The committed wikidata.json is all the build needs; without --fetch-wikidata
the script reads it and makes no request.'''

# Wikipedia editions, by wiki code: English plus one per language the site offers.
WIKIS = ['en', 'da', 'de', 'es', 'fr', 'ja', 'lt', 'nl', 'pl', 'pt', 'tr', 'uk']
# The site's language codes (i18n/languages.json) -> Wikipedia's. They are the same codes now;
# until the site took `da` and `ja` it called Danish `dk` and Japanese `jp`.
APP_LANGUAGES = {
    'en': 'en',
    'de': 'de',
    'da': 'da',
    'es': 'es',
    'fr': 'fr',
    'ja': 'ja',
    'lt': 'lt',
    'nl': 'nl',
    'pl': 'pl',
    'pt-BR': 'pt',
    'tr': 'tr',
    'uk': 'uk',
    'fi': 'fi',
    'it': 'it',
    'sr': 'sr',
    'sv': 'sv',
    'et': 'et',
    'id': 'id',
    'lv': 'lv',
    'nb': 'no',
    'ro': 'ro',
    'cs': 'cs',
    'hu': 'hu',
    'pt-PT': 'pt',
    'bg': 'bg',
    'el': 'el',
    'ko': 'ko',
    'zh-Hans': 'zh',
    'zh-Hant': 'zh',
    'th': 'th',
    'hi': 'hi',
}


def load_cards():
    cards = []
    for name in ('master.json', 'hummingbirds.json'):
        with open(os.path.join(DATA, name), encoding='utf-8') as f:
            cards += json.load(f)
    return cards


def load_taxonomy(path):
    with open(path, encoding='utf-8-sig', newline='') as f:
        rows = list(csv.DictReader(f))
    missing = {'CATEGORY', 'SPECIES_CODE', 'PRIMARY_COM_NAME', 'SCI_NAME'} - set(rows[0])
    if missing:
        sys.exit(f'{path}: not an eBird taxonomy CSV, missing columns {sorted(missing)}')
    return rows


def sha256(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def match(cards, taxonomy, overrides):
    species = [t for t in taxonomy if t['CATEGORY'] == 'species']
    by_code = {t['SPECIES_CODE']: t for t in species}
    by_sci = {t['SCI_NAME']: t for t in species}
    by_name = {t['PRIMARY_COM_NAME'].casefold(): t for t in species}

    result = {}
    for card in cards:
        sci = card['Scientific name'].strip()
        name = card['Common name'].strip()
        entry = {'card': name, 'set': card['Set']}
        if sci in overrides:
            o = overrides[sci]
            if o['code'] is not None and o['code'] not in by_code:
                sys.exit(f'overrides.json: {sci}: {o["code"]} is not a species code in this taxonomy')
            entry.update(method='override', reason=o['reason'])
            if o.get('wikipedia'):
                entry['wikipediaFrom'] = o['wikipedia']
            hit = by_code.get(o['code']) if o['code'] else None
        elif sci in by_sci:
            entry['method'] = 'scientific name'
            hit = by_sci[sci]
        elif name.casefold() in by_name:
            entry['method'] = 'English name'
            hit = by_name[name.casefold()]
        else:
            entry['method'] = 'none'
            hit = None
        if hit:
            entry.update(code=hit['SPECIES_CODE'], ebirdName=hit['PRIMARY_COM_NAME'], ebirdSci=hit['SCI_NAME'])
        else:
            entry['code'] = None
        if sci in result:
            sys.exit(f'two cards share the scientific name {sci}; the mapping cannot be keyed by it')
        result[sci] = entry
    return result


def concept_changes(cards, matched, old_rows):
    """Cards whose eBird code differs from the one they had in an older taxonomy."""
    old = [t for t in old_rows if t['CATEGORY'] == 'species']
    old_sci = {t['SCI_NAME']: t for t in old}
    old_name = {t['PRIMARY_COM_NAME'].casefold(): t for t in old}
    for card in cards:
        sci = card['Scientific name'].strip()
        was = old_sci.get(sci) or old_name.get(card['Common name'].strip().casefold())
        now = matched[sci]
        if was and was['SPECIES_CODE'] != now['code']:
            yield (f"{card['Common name']} ({sci}): was {was['SPECIES_CODE']} {was['PRIMARY_COM_NAME']}, "
                   f"now {now['code']} {now.get('ebirdName', '-')} [{now['method']}]")


def fetch_wikidata(matched, user_agent, raw_cache=None):
    codes = sorted({e['code'] for e in matched.values() if e['code']})
    names = sorted(set(matched) | {e['ebirdSci'] for e in matched.values() if e.get('ebirdSci')})
    q = '''SELECT ?item ?code ?taxon ?aab ?wiki ?title WHERE {
  { VALUES ?code { %s } ?item wdt:P3444 ?code . }
  UNION
  { VALUES ?taxon { %s } ?item wdt:P225 ?taxon . }
  OPTIONAL { ?item wdt:P3444 ?code . }
  OPTIONAL { ?item wdt:P225 ?taxon . }
  OPTIONAL { ?item wdt:P10191 ?aab . }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf ?wiki ; schema:name ?title .
             VALUES ?wiki { %s } }
}''' % (' '.join(json.dumps(c) for c in codes),
        ' '.join(json.dumps(n) for n in names),
        ' '.join(f'<https://{w}.wikipedia.org/>' for w in WIKIS))
    req = urllib.request.Request(SPARQL, data=urllib.parse.urlencode({'query': q}).encode(),
                                 headers={'User-Agent': user_agent, 'Accept': 'application/sparql-results+json'})
    with urllib.request.urlopen(req, timeout=300) as r:
        rows = json.load(r)['results']['bindings']

    if raw_cache:
        with open(raw_cache, 'w', encoding='utf-8') as f:
            json.dump(rows, f)
    items = defaultdict(lambda: {'codes': set(), 'taxa': set(), 'aab': set(), 'wiki': {}})
    for row in rows:
        qid = row['item']['value'].rsplit('/', 1)[1]
        if not re.fullmatch(r'Q\d+', qid):
            continue  # P225 is also used on lexeme senses; only items have sitelinks
        it = items[qid]
        if 'code' in row: it['codes'].add(row['code']['value'])
        if 'taxon' in row: it['taxa'].add(row['taxon']['value'])
        if 'aab' in row: it['aab'].add(row['aab']['value'])
        if 'wiki' in row:
            it['wiki'][row['wiki']['value'].split('//')[1].split('.')[0]] = row['title']['value']
    out = {
        '_source': {'endpoint': SPARQL, 'fetched': date.today().isoformat(), 'licence': 'CC0 1.0 (Wikidata)',
                    'properties': {'P3444': 'eBird taxon ID', 'P225': 'taxon name', 'P10191': 'All About Birds ID'}},
        'items': {q: {'codes': sorted(v['codes']), 'taxa': sorted(v['taxa']), 'aab': sorted(v['aab']),
                      'wiki': dict(sorted(v['wiki'].items()))}
                  for q, v in sorted(items.items(), key=lambda kv: int(kv[0][1:]))},
    }
    with open(os.path.join(HERE, 'wikidata.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'wikidata.json: {len(rows)} rows, {len(out["items"])} items')


def pick_item(sci, entry, items):
    """The Wikidata item for a card, and which rule found it.

    Wikidata often has two items for one bird -- the species and a stale genus
    synonym or a subspecies that was handed the same eBird code -- and only one of
    them has articles. So each rule only considers items with at least one article
    in the editions we link, and prefers the one with the most.
    """
    if not entry['code']:
        # No species, so no article either: after a split the card's own scientific name is one of the new
        # species' (Campylorhynchus rufinucha's article is "Veracruz wren"). No card is without a species today.
        return None, None
    rules = [('eBird code', lambda v: entry['code'] in v['codes']),
             ('eBird name', lambda v: entry['ebirdSci'] in v['taxa']),
             ('card name', lambda v: sci in v['taxa'])]
    if entry.get('wikipediaFrom') == 'card name':
        # An override for a bird eBird lumps and Wikipedia does not: the article for the name on the
        # card is the right one, and the eBird code's item is the other half (Australian Zebra Finch).
        rules = rules[2:] + rules[:2]
    for how, test in rules:
        cands = [q for q, v in items.items() if v['wiki'] and test(v)]
        if cands:
            return min(cands, key=lambda q: (-len(items[q]['wiki']), int(q[1:]))), how
    return None, None


def aab_slug(name):
    """All About Birds' URL name for an eBird English name: Baird's Sparrow -> Bairds_Sparrow."""
    return re.sub(r"[’'.]", '', name).replace(' ', '_')


def build(matched, wikidata, aab_pages):
    items = wikidata['items']
    app = {}
    stats = Counter()
    for sci, entry in matched.items():
        q, how = pick_item(sci, entry, items)
        out = {}
        if entry['code']:
            out['e'] = entry['code']
        if q:
            entry['wikidata'] = q
            entry['wikidataBy'] = how
            stats[f'wikidata by {how}'] += 1
            out['w'] = items[q]['wiki']
        # All About Birds is Cornell's own guide and names its pages after eBird's English
        # names, so the page for a species is predictable -- but only exists for the ~600
        # species the guide covers. Link it only when that page is known to exist.
        if entry['code'] and aab_slug(entry['ebirdName']).casefold() in aab_pages:
            out['a'] = aab_slug(entry['ebirdName'])
        if out:
            app[sci] = out
        stats['eBird'] += 'e' in out
        stats['All About Birds'] += 'a' in out
        stats['Wikipedia (en)'] += 'en' in out.get('w', {})
        for w in WIKIS:
            stats[f'wiki {w}'] += w in out.get('w', {})
    return app, stats


def committed():
    """What the build step reads beside the matches: Wikidata's answer and the guide's pages, as committed."""
    with open(os.path.join(HERE, 'wikidata.json'), encoding='utf-8') as f:
        wikidata = json.load(f)
    with open(os.path.join(HERE, 'allaboutbirds-guide-pages.txt'), encoding='utf-8') as f:
        pages = [line.strip() for line in f if line.strip() and not line.startswith('#')]
    return wikidata, {p.casefold() for p in pages}


def app_file(lang):
    return os.path.join(DATA, 'species', f'{lang}.json')


def app_files(app, languages=None):
    """What the app reads, by language: every card's entry, and the file's text.

    A card's Wikipedia article is the one in the language's edition, as `w`; where the
    committed titles have none in that edition it is the English one, as `en`, which is
    the app's cue to label the link as English.
    """
    files = {}
    for lang, wiki in APP_LANGUAGES.items():
        if languages and lang not in languages:
            continue
        per_lang = {}
        for sci, links in sorted(app.items()):
            entry = {k: links[k] for k in ('e', 'a') if k in links}
            titles = links.get('w', {})
            if wiki in titles:
                entry['w'] = titles[wiki]
            elif 'en' in titles:
                entry['en'] = titles['en']
            if entry:
                per_lang[sci] = entry
        files[lang] = (per_lang, json.dumps(per_lang, ensure_ascii=False, separators=(',', ':')) + '\n')
    return files


def from_record(languages, check):
    """The app's files of `languages`, made from the committed record alone. Returns the exit code.

    The matches are the ones `ebird-match.json` holds, so no taxonomy is read; the titles are
    those of `wikidata.json`, so no request is made; and the record is not written.
    """
    unknown = [lang for lang in languages if lang not in APP_LANGUAGES]
    if unknown:
        print(f'not in APP_LANGUAGES: {", ".join(unknown)}', file=sys.stderr)
        return 2
    with open(os.path.join(HERE, 'ebird-match.json'), encoding='utf-8') as f:
        matched = json.load(f)['cards']
    app, _ = build(matched, *committed())
    differs = 0
    for lang, (per_lang, text) in app_files(app, languages).items():
        path = app_file(lang)
        before = None
        if os.path.exists(path):
            with open(path, encoding='utf-8', newline='') as f:
                before = f.read()
        if before == text:
            print(f'species/{lang}.json: as the record gives it, {len(per_lang)} cards')
            continue
        differs += 1
        if check:
            print(f'species/{lang}.json: not what the record gives' if before is not None else f'species/{lang}.json: no such file',
                  file=sys.stderr)
            continue
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.write(text)
        print(f'species/{lang}.json: written, {len(per_lang)} cards, {os.path.getsize(path)} bytes')
    return 1 if check and differs else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--taxonomy', help='eBird taxonomy CSV, e.g. eBird_taxonomy_v2025-4.csv')
    ap.add_argument('--from-record', nargs='*', metavar='LANGUAGE',
                    help="write the app's files of these languages (of every language where none is named) from "
                    'the committed record alone; reads no taxonomy and makes no request')
    ap.add_argument('--check', action='store_true', help='with --from-record: write nothing, fail where a file differs')
    ap.add_argument('--taxonomy-url', default=TAXONOMY_URL, help='where that file was downloaded from')
    ap.add_argument('--old-taxonomy', help='an older taxonomy CSV; lists cards whose species concept changed')
    ap.add_argument('--fetch-wikidata', action='store_true',
                    help='refresh wikidata.json (one query); needs --user-agent')
    ap.add_argument('--user-agent', help='with --fetch-wikidata, the User-Agent to send: who you are and how to '
                    'reach you, e.g. "my-name-or-project/1.0 (contact: me@example.org)"')
    ap.add_argument('--raw-cache', help='with --fetch-wikidata, also keep the raw query response here')
    args = ap.parse_args()
    # Before anything else, so that a missing --user-agent can never get as far as a request.
    if args.fetch_wikidata and not (args.user_agent or '').strip():
        sys.exit(NO_USER_AGENT)
    if args.from_record is not None:
        if args.taxonomy or args.old_taxonomy or args.fetch_wikidata:
            sys.exit('--from-record reads no taxonomy and makes no request: leave out --taxonomy, --old-taxonomy and --fetch-wikidata')
        sys.exit(from_record(args.from_record, args.check))
    if args.check:
        sys.exit('--check goes with --from-record')
    if not args.taxonomy:
        sys.exit('--taxonomy <eBird taxonomy CSV> is needed, or --from-record for the files of the committed record')

    cards = load_cards()
    taxonomy = load_taxonomy(args.taxonomy)
    with open(os.path.join(HERE, 'overrides.json'), encoding='utf-8') as f:
        overrides = {k: v for k, v in json.load(f).items() if not k.startswith('_')}
    unused = set(overrides) - {c['Scientific name'].strip() for c in cards}
    if unused:
        sys.exit(f'overrides.json names scientific names no card has: {sorted(unused)}')

    matched = match(cards, taxonomy, overrides)
    methods = Counter(e['method'] for e in matched.values())
    print(f'{len(cards)} cards: ' + ', '.join(f'{k} {v}' for k, v in methods.most_common()))
    print(f'  with an eBird species: {sum(1 for e in matched.values() if e["code"])}')
    codes = Counter(e['code'] for e in matched.values() if e['code'])
    for code, n in codes.items():
        if n > 1:
            print(f'  shared code {code}: ' + ', '.join(e['card'] for e in matched.values() if e['code'] == code))

    if args.old_taxonomy:
        print(f'species concept changed since {os.path.basename(args.old_taxonomy)}:')
        for line in concept_changes(cards, matched, load_taxonomy(args.old_taxonomy)):
            print('  ' + line)

    if args.fetch_wikidata:
        fetch_wikidata(matched, args.user_agent.strip(), args.raw_cache)
    wikidata, aab_pages = committed()
    app, stats = build(matched, wikidata, aab_pages)
    for k in sorted(stats):
        print(f'  {k}: {stats[k]}')

    record = {
        '_taxonomy': {'file': os.path.basename(args.taxonomy), 'url': args.taxonomy_url,
                      'sha256': sha256(args.taxonomy),
                      'species': sum(1 for t in taxonomy if t['CATEGORY'] == 'species')},
        '_wikidata': wikidata['_source'],
        'cards': dict(sorted(matched.items())),
    }
    with open(os.path.join(HERE, 'ebird-match.json'), 'w', encoding='utf-8') as f:
        json.dump(record, f, ensure_ascii=False, indent=1)
        f.write('\n')
    for lang, (per_lang, text) in app_files(app).items():
        path = app_file(lang)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'w', encoding='utf-8') as f:
            f.write(text)
        print(f'species/{lang}.json: {len(per_lang)} cards, {os.path.getsize(path)} bytes')


if __name__ == '__main__':
    main()
