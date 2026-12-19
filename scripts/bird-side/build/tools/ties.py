#!/usr/bin/env python3
"""ties.py: the list of ties. For each of the 44 birds whose Wikidata item is odd, for the three birds held by a name that
were answered on 13 December 2026, and for the one bird held by a name that was answered on 17 December 2026: what its
page takes from where.

    python3 -I ties.py make                          writes tools/in/ties.json from the two files it is made from
    python3 -I ties.py check                         makes the list again and holds tools/in/ties.json against it
    python3 -I ties.py show ["<Scientific name>" …]  a bird's row in words (every bird of the list without a name)
    python3 -I ties.py hold --cache <cache folder> ["<Scientific name>" …]
                                                     holds rows against the data files of the fetch tool's cache

The list is made from two files that lie in the build, each a copy, byte for byte, of the file it was handed over as:

    lists/THE-44.tsv            one line a bird: what is odd, its kind, the recommendation, the card's own item and the
                                other item with their revisions, the statements that tie the two, which item gives the
                                status and which the article. The 44, after them the lines of cards 22, 297 and 707,
                                and after those the line of card 672
    lists/THE-44-ANSWERS.md     the answers of 6 Dec 2026, with the two changes to the lines: the three birds that no
                                statement ties are taken (the site's own species link is tie enough), and card 99
                                takes its link as it stands; and one part more, answered on 13 December 2026: cards 22
                                and 707 are taken as those three are, and card 297 takes its link as it stands, as card
                                99 does, where the page that the link leads to is the article of the line's other item;
                                and one part after it, answered on 17 December 2026: card 672 is taken as cards 22 and
                                707 are, and takes its status and its article both from the other item

Nothing in tools/in/ties.json is typed: `make` writes it, and tools/test_ties.py makes it a second time, by its own
reading of the two files, and compares.

A row (tools/in/ties.json, "birds", by the card's scientific name):

    card, name, kind             the card's number and English name; the kind of the line (BOTH, STATUS, NONE, UNTIED,
                                 ARTICLE, SPECIES, NO-ARTICLE)
    card_item, other_item,       the card's own item ("" for the bird that has none), the other item, and the item a
    through_item                 tie by two steps goes through
    status_item                  the item whose conservation status the page shows ("" for kind NONE: no status with a
    status_statement, status,    reference, the build's words for that stand), with the statement, its value, its
    status_id, status_year,      year and the name under which Wikidata holds it
    status_year_is,
    status_held_under_the_name
    article_item, article,       the item whose link gives the article, the title it links, the name under which
    article_held_under_the_name, Wikidata links it, and whether the link is “an article” or “a redirect” (card 99: the
    article_link_is              link is taken as it stands, and the page says under which title the article stands)
    tie, tie_statements          how the two items are tied: the statements (each with the item it stands on, its
                                 property, the item it names, and whether it has a reference), or “the site’s own
                                 species link” for the birds that no statement ties, or “” (one item), or, for card
                                 297, that the link of the card's own item leads to the other item's article
    leads_to_item                card 297 alone has the field: the item whose article the link of the card's own item
                                 leads to. The link is one to a redirect and is taken as it stands; the fetch (step 1)
                                 takes the page it leads to only where that page names this item as its own. Nothing of
                                 this item is shown on a page
    items                        every item the row names, with the revision the line was read at, its taxon names
                                 (the deprecated ones left out), its rank and its English link
    says                         the fixed words the page shows (page/sections.py, TIE_WORDS): “status-name”,
                                 “article-name”, “site-link”, “subspecies-held”, “subspecies”, “title”
    by                           where the row's way is from: the line's recommendation, or the note's change

hold(row, entity_of) holds a row against the items' data (the cache at step 0 and after the fetch, the pinned files in
the generator and the checker): each item's data is there, names the row's taxon names and links what the row says;
the card's own item names the card's scientific name; every statement of the tie stands on its item with its property
and the item it names, and is not deprecated; the status item has one conservation status of the best rank, with a
reference of its own, and it is the statement the row names with the value the row names. A revision later than the
row's is no failure: the row is held by what the data says, and the revision that was read is written down.

Standard library only. No request.
"""
import csv
import glob
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.dirname(HERE)
LIST = os.path.join(HERE, 'in', 'ties.json')
THE_44 = os.path.join(BUILD, 'lists', 'THE-44.tsv')
ANSWERS = os.path.join(BUILD, 'lists', 'THE-44-ANSWERS.md')
SITE_LINK = 'the site’s own species link'
LINK_LEADS = 'the link of the card’s own item, which leads to the other item’s article'      # card 297: no statement ties the two, the page the link leads to does
REDIRECT_BADGE = 'Q70893996'                  # Wikidata's mark on a link that leads to a redirect
SPECIES = 'Q7432'                             # Wikidata's item of the taxon rank “species”
IMPORT_ONLY = ('P143', 'P4656')               # as tools/wikidata_entity.py: where a value was copied from, no source of its own
KINDS = ('BOTH', 'STATUS', 'NONE', 'UNTIED', 'ARTICLE', 'SPECIES', 'NO-ARTICLE')
SAYS = ('status-name', 'article-name', 'site-link', 'subspecies-held', 'subspecies', 'title')
# what a line's recommendation says, by its words: (the item of the status, the item of the article); None: the line's own column
WAYS = {
    'No status with a reference: the Conservation part says so (ruled on 6 Dec 2026). The article is the card\'s own item\'s.': ('', 'card'),
    'Article from the card\'s own item; status from the other item, and say on the page under which name Wikidata holds the status.': ('other', 'card'),
    'Use the other item for status and article, and say on the page under which name Wikidata holds the bird.': ('other', 'other'),
    'Status from the card\'s own item; article from the other item, and say on the page under which name Wikidata links the article.': ('card', 'other'),
    'Use the species\' item, and say that the card names a subspecies.': ('other', None),
}
ANSWERED_LATER = 'answered on 13 December 2026'      # the words by which the note's later part is known; a note without them is the note of the 44
ANSWERED_LAST = 'answered on 17 December 2026'       # the words by which the part after it is known; a note without them is made as the list of 47 birds was
HELD_BACK = ('No statement on Wikidata ties the card to the item that has what the page needs. Hold the bird back until Wikidata ties them, '
             'unless the owner says that the site\'s own species link is tie enough.')
NO_ARTICLE = ('No article that may be used: the page rests on the book, Wikidata and the card. A status with a reference is kept, '
              'with the name it is held under.')
COLUMNS = ['tie_kind', 'card_item', 'status_item', 'status_held_under_the_name', 'article_item', 'article_held_under_the_name',
           'article_link_is', 'tie_items', 'tie', 'the_page_says']          # what step 0 adds to BIRDS.tsv for a list that has a bird of this list


def sha256(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


# ---- the list is made ----
def read_note(text):
    """The two changes the note makes to the lines, read from its own sentences. A note that says them in other words
    stops the make: the maker is then changed with it."""
    t = re.sub(r'\s+', ' ', text.replace('*', ''))
    m = re.search(r"Cards ([\d, and]+) \(kind ([\w-]+)\) are no longer held back \(W\d+, way \(\w\)\): (.*?) "
                  r"Each page says that the tie is the site's own species link\.", t)
    if not m:
        raise SystemExit('the note does not say which cards are no longer held back, and how each is taken')
    untied = {'cards': re.findall(r'\d+', m.group(1)), 'kind': m.group(2), 'ways': {}}
    for part in m.group(3).split(';'):
        c = re.fullmatch(r"\s*(\d+) takes (its status from the card's own item and its article from the other item|both from the other item|"
                         r"both from the species' item)(, and the page says that the card names a subspecies where Wikidata holds a species)?\.?\s*", part)
        if not c:
            raise SystemExit('the note says of a card that is no longer held back: “%s”, which this tool cannot read' % part.strip())
        untied['ways'][c.group(1)] = {'status': 'card' if c.group(2).startswith('its status from the card') else 'other',
                                      'article': 'other', 'subspecies': bool(c.group(3))}
    if sorted(untied['ways']) != sorted(untied['cards']):
        raise SystemExit('the note names the cards %s as no longer held back, and says how of %s' % (', '.join(untied['cards']), ', '.join(sorted(untied['ways']))))
    m = re.search(r"Card (\d+) \(kind ([\w-]+)\) takes the link as it stands \(W\d+, way \(\w\)\): the article is the one the title leads to, "
                  r"the page says under which title the article stands, and the status of the tied item is kept\.", t)
    if not m:
        raise SystemExit('the note does not say which card takes its link as it stands')
    for words in ("Wherever a status or an article comes from another item than the card's own, the page says under which name Wikidata holds it.",
                  'The tie itself is never shown as a fact.'):
        if words not in t:
            raise SystemExit('the note does not say: “%s”' % words)
    out = {'untied': untied, 'as_it_stands': {'card': m.group(1), 'kind': m.group(2)}, 'leads': [], 'last': []}
    if ANSWERED_LAST in t and ANSWERED_LATER not in t:
        raise SystemExit('the note has the part that was answered on 17 December 2026 without the part that was answered on 13 December 2026, after which it stands')
    # the part that was answered on 13 December 2026: two more birds that no statement ties, and one more link taken as it stands
    if ANSWERED_LATER not in t:
        return out
    card_way = (r"\s*(\d+) takes (its status from the card's own item and its article from the other item|both from the other item)\.?\s*")
    m = re.search(r"Cards ([\d, and]+) \(kind ([\w-]+)\) are taken as cards ([\d, and]+) are \(answered on 13 December 2026\): (.*?) "
                  r"Each page says that the tie is the site's own species link\.", t)
    if not m or m.group(2) != untied['kind'] or re.findall(r'\d+', m.group(3)) != untied['cards']:
        raise SystemExit('the note’s part that was answered on 13 December 2026 does not say which cards are taken as the cards %s are, and how each is taken'
                         % ', '.join(untied['cards']))
    more, ways = re.findall(r'\d+', m.group(1)), {}
    for part in m.group(4).split(';'):
        c = re.fullmatch(card_way, part)
        if not c:
            raise SystemExit('the note says of a card that was answered on 13 December 2026: “%s”, which this tool cannot read' % part.strip())
        ways[c.group(1)] = {'status': 'card' if c.group(2).startswith('its status from the card') else 'other', 'article': 'other', 'subspecies': False}
    if sorted(ways) != sorted(more) or set(more) & set(untied['cards']):
        raise SystemExit('the note names the cards %s as answered on 13 December 2026, and says how of %s' % (', '.join(more), ', '.join(sorted(ways))))
    untied['cards'] = untied['cards'] + more
    untied['ways'].update(ways)
    m = re.search(r"Card (\d+) \(kind ([\w-]+)\) takes the link as it stands, as card (\d+) does \(answered on 13 December 2026\): the article is the one the title "
                  r"leads to, the page says under which title the article stands, and the status of the card's own item is kept\. The page the title leads to is the "
                  r"article of the line's other item, and is taken only where it names that item as its own\.", t)
    if not m or m.group(2) != out['as_it_stands']['kind'] or m.group(3) != out['as_it_stands']['card'] or m.group(1) == m.group(3):
        raise SystemExit('the note’s part that was answered on 13 December 2026 does not say which card takes its link as it stands, as card %s does' % out['as_it_stands']['card'])
    out['leads'] = [m.group(1)]
    # the part that was answered on 17 December 2026: one more bird that no statement ties, taken as the two of the part before
    if ANSWERED_LAST not in t:
        return out
    m = re.search(r"Card (\d+) \(kind ([\w-]+)\) is taken as cards ([\d, and]+) are \(answered on 17 December 2026\): (.*?) "
                  r"The page says that the tie is the site's own species link\.", t)
    if not m or m.group(2) != untied['kind'] or re.findall(r'\d+', m.group(3)) != list(ways):
        raise SystemExit('the note’s part that was answered on 17 December 2026 does not say which card is taken as the cards %s are, and how it is taken' % ', '.join(ways))
    c = re.fullmatch(card_way, m.group(4))
    if not c or c.group(1) != m.group(1) or m.group(1) in untied['cards']:
        raise SystemExit('the note says of the card that was answered on 17 December 2026: “%s”, which this tool cannot read' % m.group(4).strip())
    untied['cards'] = untied['cards'] + [m.group(1)]
    untied['ways'][m.group(1)] = {'status': 'card' if c.group(2).startswith('its status from the card') else 'other', 'article': 'other', 'subspecies': False}
    out['last'] = [m.group(1)]
    return out


def names_of_column(cell):
    """“A b (deprecated); C d (normal)” -> the names that are not deprecated."""
    out = []
    for part in [p.strip() for p in cell.split(';') if p.strip()]:
        m = re.fullmatch(r'(.+?) \((normal|preferred|deprecated)\)', part)
        if not m:
            raise SystemExit('a taxon name of the list is not “name (rank)”: “%s”' % part)
        if m.group(2) != 'deprecated':
            out.append(m.group(1))
    return out


def statements_of_column(cell):
    out = []
    for part in [p.strip() for p in cell.split(';') if p.strip()]:
        f = part.split('|')
        if len(f) != 5 or f[4] not in ('reference', 'no reference') or not re.fullmatch(r'P\d+', f[2]):
            raise SystemExit('a statement of a tie is not “id|item|property|item|reference or no reference”: “%s”' % part)
        out.append({'statement': f[0], 'on': f[1], 'property': f[2], 'names': f[3], 'reference': f[4] == 'reference'})
    return out


def make_row(t, note):
    card, kind, rec = t['card_id'], t['kind'], t['recommendation']
    own, other, through = t['card_item'], t['other_item'], t['tie_through_item']
    which = {'card': own, 'other': other, '': ''}
    by = 'the line’s recommendation'
    if rec in WAYS and kind not in (note['untied']['kind'], note['as_it_stands']['kind']):
        status, article = WAYS[rec]
        status_item = which[status]
        article_item = which[article] if article is not None else t['article_from_item']
        if article is None and article_item not in (own, other):
            raise SystemExit('card %s: the line takes its article from %s, which is neither of its items' % (card, article_item or 'no item'))
    elif rec == HELD_BACK and kind == note['untied']['kind'] and card in note['untied']['ways']:
        way = note['untied']['ways'][card]
        status_item, article_item = which[way['status']], which[way['article']]
        by = 'the note’s change to the lines of kind %s: no longer held back, the site’s own species link is tie enough' % kind
    elif rec == NO_ARTICLE and kind == note['as_it_stands']['kind'] and card == note['as_it_stands']['card']:
        status_item, article_item = other, own
        by = 'the note’s change to the line of card %s: the link is taken as it stands, the status of the tied item is kept' % card
    elif rec == NO_ARTICLE and kind == note['as_it_stands']['kind'] and card in note['leads']:
        status_item, article_item = own, own
        by = ('the note’s change to the line of card %s: the link is taken as it stands, the status of the card’s own item is kept, '
              'and the page the link leads to is the article of the other item' % card)
    else:
        raise SystemExit('card %s (kind %s): neither the recommendation’s words nor the note say how the bird is taken: “%s”' % (card, kind, rec))
    # the line's own columns say the same (the note's changes are in them as “what would be used”)
    as_stands = re.fullmatch(r'article “(.+)” from (Q\d+); (?:kind STATUS|the page it leads to is the article of (Q\d+))', t['if_the_link_is_taken_as_it_stands'] or '')
    leads_to = as_stands.group(3) if as_stands else None
    if (card in note['leads']) != bool(leads_to):
        raise SystemExit('card %s: the note and the line do not both say that the link leads to the article of another item' % card)
    said = (t['status_from_item'], as_stands.group(2) if as_stands else t['article_from_item'])
    if said != (status_item, article_item):
        raise SystemExit('card %s: the recommendation and the note give the status from %s and the article from %s, the line’s columns %s and %s'
                         % (card, status_item or 'no item', article_item or 'no item', said[0] or 'no item', said[1] or 'no item'))
    items = {}
    if own:
        items[own] = {'is': 'the card’s own item', 'revision': int(t['card_item_revision']), 'taxon_names': names_of_column(t['card_item_taxon_name']),
                      'rank': t['card_item_rank'], 'english_link': t['card_item_english_link'],
                      'english_link_is': ('a redirect' if REDIRECT_BADGE in t['card_item_english_link_badges'] else 'an article') if t['card_item_english_link'] else ''}
    if through:
        name = [p.split('|')[1] for p in t['also_read'].split('; ') if p.split('|')[0] == '%s@%s' % (through, t['tie_through_item_revision'])]
        if len(name) != 1:
            raise SystemExit('card %s: the line does not say under which name the item %s, which the tie goes through, was read' % (card, through))
        items[through] = {'is': 'the item the tie goes through', 'revision': int(t['tie_through_item_revision']), 'taxon_names': name, 'rank': '',
                          'english_link': '', 'english_link_is': ''}
    if other:
        items[other] = {'is': 'the other item', 'revision': int(t['other_item_revision']), 'taxon_names': names_of_column(t['other_item_taxon_name']),
                        'rank': t['other_item_rank'], 'english_link': t['other_item_english_link'],
                        'english_link_is': ('a redirect' if REDIRECT_BADGE in t['other_item_english_link_badges'] else 'an article') if t['other_item_english_link'] else ''}
    read = dict(p.split('@') for p in t['items_read'].split('; ') if p)
    for q, it in items.items():
        if read.get(q) != str(it['revision']):
            raise SystemExit('card %s: the line read %s at revision %s, and names revision %s for it' % (card, q, read.get(q), it['revision']))
    row = {'card': card, 'name': t['name'], 'kind': kind, 'card_item': own, 'other_item': other, 'through_item': through}
    if status_item:
        sts = [p.split('|') for col in ('card_item_status_statements', 'other_item_status_statements') for p in t[col].split('; ') if p]
        st = [s for s in sts if s[0].lower() == t['status_statement'].lower()]
        if len(st) != 1 or st[0][0].split('$')[0].upper() != status_item or st[0][3] != t['status'] or st[0][5] != 'reference':
            raise SystemExit('card %s: the status statement %s is not one statement of %s with a reference' % (card, t['status_statement'], status_item))
        if t['status_held_under_the_name'] not in items[status_item]['taxon_names']:
            raise SystemExit('card %s: “%s” is no taxon name of %s' % (card, t['status_held_under_the_name'], status_item))
        row.update(status_item=status_item, status_statement=t['status_statement'], status=t['status'], status_id=st[0][2],
                   status_year=t['status_year'], status_year_is=t['status_year_is'], status_held_under_the_name=t['status_held_under_the_name'])
    else:
        if t['status_from_item'] or t['status']:
            raise SystemExit('card %s: the line names a status, and its recommendation none' % card)
        row.update(status_item='', status_statement='', status='', status_id='', status_year='', status_year_is='', status_held_under_the_name='')
    link = items[article_item]
    if len(link['taxon_names']) != 1 or not link['english_link']:
        raise SystemExit('card %s: the item %s of the article has %d taxon names and the link “%s”' % (card, article_item, len(link['taxon_names']), link['english_link']))
    title = as_stands.group(1) if as_stands else t['english_article']
    if title != link['english_link']:
        raise SystemExit('card %s: the article is “%s”, and %s links “%s”' % (card, title, article_item, link['english_link']))
    row.update(article_item=article_item, article=title, article_held_under_the_name=link['taxon_names'][0], article_link_is=link['english_link_is'])
    sts = statements_of_column(t['tie_statements'])
    if kind == note['untied']['kind']:
        if sts or t['tie'] != 'none':
            raise SystemExit('card %s: a bird that no statement ties has statements of a tie' % card)
        row.update(tie=SITE_LINK, tie_statements=[])
        if t['other_item_found_by'] != 'the site\'s own species link' or t['site_record_item'] != other:
            raise SystemExit('card %s: the other item %s is not the one the site’s own species record names' % (card, other))
    elif leads_to:
        # no statement ties the two items: the link of the card's own item, one to a redirect, leads to the other item's article
        if sts or t['tie'] != 'none' or leads_to != other or article_item != own:
            raise SystemExit('card %s: a bird whose link leads to the article of another item has statements of a tie, or the line names another item than its other item' % card)
        if link['english_link_is'] != 'a redirect' or items[other]['english_link_is'] != 'an article':
            raise SystemExit('card %s: the link of %s is not one to a redirect, or %s links no article' % (card, own, other))
        row.update(tie=LINK_LEADS, tie_statements=[], leads_to_item=other)
    elif other:
        if not sts or any(s['on'] not in items or s['names'] not in items for s in sts):
            raise SystemExit('card %s: the statements of the tie do not stand on the row’s items' % card)
        row.update(tie=t['tie'], tie_statements=sts)
    else:
        row.update(tie='', tie_statements=[])
    says = []
    if status_item:
        says.append('status-name')
    if article_item != own:
        says.append('article-name')
    if kind == note['untied']['kind']:
        says.append('site-link')
        if note['untied']['ways'][card]['subspecies']:
            says.append('subspecies-held')
    if kind == 'SPECIES':
        says.append('subspecies')
    if kind == note['as_it_stands']['kind']:
        says.append('title')
    row.update(items=items, says=says, by=by)
    return row


def make(the_44=THE_44, answers=ANSWERS):
    with open(answers, encoding='utf-8') as f:
        note = read_note(f.read())
    with open(the_44, encoding='utf-8', newline='') as f:
        lines = list(csv.DictReader(f, delimiter='\t'))
    birds = {}
    for t in lines:
        if t['kind'] not in KINDS:
            raise SystemExit('card %s: “%s” is no kind' % (t['card_id'], t['kind']))
        if t['scientific_name'] in birds:
            raise SystemExit('%s stands twice in the list' % t['scientific_name'])
        birds[t['scientific_name']] = make_row(t, note)
    by_kind = {}
    for r in birds.values():
        by_kind.setdefault(r['kind'], []).append(r['card'])
    if (sorted(by_kind.get(note['untied']['kind'], [])) != sorted(note['untied']['cards'])
            or sorted(by_kind.get(note['as_it_stands']['kind'], [])) != sorted([note['as_it_stands']['card']] + note['leads'])):
        raise SystemExit('the cards the note names are not the list’s cards of those kinds')
    later = len(note['untied']['cards']) - 3 + len(note['leads']) - len(note['last'])         # the birds of the note's later part; none in the note of the 44
    return {'about': 'The list of ties: for each of the 44 birds whose Wikidata item is odd%s%s, what its page takes from where. Made by tools/ties.py make '
                     'from the two files named under “from”; never typed. tools/ties.py says what each field is.'
                     % (', and for the %d birds held by a name that were answered on 13 December 2026' % later if later else '',
                        ', and for the one bird held by a name that was answered on 17 December 2026' if note['last'] else ''),
            'from': {'lists/THE-44.tsv': sha256(the_44), 'lists/THE-44-ANSWERS.md': sha256(answers)},
            'birds': birds}


def text_of(doc):
    return json.dumps(doc, indent=1, ensure_ascii=False) + '\n'


# ---- the list is read ----
_rows = {}


def rows(path=LIST):
    """{scientific name: row}; {} when the build has no list."""
    if path not in _rows:
        if os.path.exists(path):
            with open(path, encoding='utf-8') as f:
                _rows[path] = json.load(f)['birds']
        else:
            _rows[path] = {}
    return _rows[path]


def of(name, path=LIST):
    """The row of a bird that is taken by the list: None for a bird without a row, and for a bird of kind NONE, which
    is taken exactly as a bird without a row (its own item, its own link, no status with a reference)."""
    r = rows(path).get(name)
    return r if r and r['kind'] != 'NONE' else None


def items_of(row):
    return list(row['items'])


# ---- a row is held against the items' data ----
def taxon_names(e):
    return [c['mainsnak']['datavalue']['value'] for c in e.get('claims', {}).get('P225', [])
            if c.get('rank') != 'deprecated' and c['mainsnak'].get('snaktype') == 'value']


def english_link(e):
    """(the title, the address, whether Wikidata marks the link as one to a redirect)."""
    link = e.get('sitelinks', {}).get('enwiki', {})
    return link.get('title', ''), link.get('url', ''), REDIRECT_BADGE in link.get('badges', [])


def best(claims):
    return [c for c in claims if c.get('rank') == 'preferred'] or [c for c in claims if c.get('rank') == 'normal']


def cached(cache, q):
    """(the entity, '') from the one data file of an item in the fetch tool's cache, or (None, why not)."""
    found = sorted(glob.glob(os.path.join(cache, 'www.wikidata.org', 'wiki_Special_EntityData_%s-*.json' % q)))
    if len(found) != 1:
        return None, 'the cache holds %d files of the data of %s' % (len(found), q)
    with open(found[0], encoding='utf-8') as f:
        data = json.load(f)
    if list(data.get('entities', {})) != [q]:
        return None, '%s is not the data of %s alone' % (os.path.basename(found[0]), q)
    return data['entities'][q], ''


def pinned(q, folder=None):
    """(the entity, '') from the pinned data file of an item (sources/sections/wikidata/<Q…>.json), or (None, why not)."""
    folder = folder or os.path.join(os.environ.get('BIRD_SIDE_SOURCES') or os.path.join(BUILD, 'sources'), 'sections', 'wikidata')
    path = os.path.join(folder, q + '.json')
    if not os.path.exists(path):
        return None, 'the data of %s is not pinned (sources/sections/wikidata/%s.json)' % (q, q)
    with open(path, encoding='utf-8') as f:
        data = json.load(f)
    if list(data.get('entities', {})) != [q]:
        return None, 'sources/sections/wikidata/%s.json is not the data of %s alone' % (q, q)
    return data['entities'][q], ''


def hold(row, entity_of, name=None):
    """(what was read, '') when the row holds against the items' data, else (None, the reason in words).
    `entity_of(Q…)` gives (the entity, '') or (None, why not). `name` is the card's scientific name."""
    got = {}
    for q, it in row['items'].items():
        e, why = entity_of(q)
        if e is None:
            return None, why
        names = taxon_names(e)
        if sorted(names) != sorted(it['taxon_names']):
            return None, 'the data of %s names %s as its taxon name, the row of the list of ties says %s' % (
                q, ' and '.join(names) or 'nothing', ' and '.join(it['taxon_names']))
        title, address, redirect = english_link(e)
        if title != it['english_link']:
            return None, 'the data of %s links %s of the English Wikipedia, the row of the list of ties says %s' % (
                q, ('“%s”' % title) if title else 'no article', ('“%s”' % it['english_link']) if it['english_link'] else 'none')
        if title and redirect != (it['english_link_is'] == 'a redirect'):
            return None, 'the data of %s marks its link “%s” as %s, the row of the list of ties says %s' % (
                q, title, 'a link to a redirect' if redirect else 'a link to an article', it['english_link_is'])
        got[q] = {'entity': e, 'revision': e.get('lastrevid'), 'names': names, 'title': title, 'address': address}
    own = row['card_item']
    if own and name is not None and name not in got[own]['names']:
        return None, 'the data of %s names %s as its taxon name, the row says %s' % (own, ' and '.join(got[own]['names']) or 'nothing', name)
    for s in row['tie_statements']:
        claims = got[s['on']]['entity'].get('claims', {}).get(s['property'], [])
        hit = [c for c in claims if c.get('id', '').lower() == s['statement'].lower()]
        if (len(hit) != 1 or hit[0].get('rank') == 'deprecated' or hit[0]['mainsnak'].get('snaktype') != 'value'
                or hit[0]['mainsnak']['datavalue']['value'].get('id') != s['names']):
            return None, 'the statement of the tie %s (%s of %s names %s) does not stand in the data of %s' % (
                s['statement'], s['property'], s['on'], s['names'], s['on'])
    out = {'items': {q: {k: v for k, v in g.items() if k != 'entity'} for q, g in got.items()}, 'status': ''}
    if row['status_item']:
        q = row['status_item']
        sts = best(got[q]['entity'].get('claims', {}).get('P141', []))
        if len(sts) != 1:
            return None, 'the data of %s has %d conservation statuses of the best rank, the row of the list of ties names one' % (q, len(sts))
        st = sts[0]
        if not [r for r in st.get('references', []) if any(p not in IMPORT_ONLY for p in r.get('snaks', {}))]:
            return None, 'the conservation status of %s has no reference of its own' % q
        if st.get('id', '').lower() != row['status_statement'].lower():
            return None, 'the conservation status of the best rank of %s is not the statement the row of the list of ties names (%s)' % (q, row['status_statement'])
        if st['mainsnak'].get('snaktype') != 'value' or st['mainsnak']['datavalue']['value'].get('id') != row['status_id']:
            return None, 'the conservation status of %s is not the one the row of the list of ties names (%s, %s)' % (q, row['status'], row['status_id'])
        out['status'] = row['status_id']
    a = got[row['article_item']]
    if not a['address'].startswith('https://en.wikipedia.org/wiki/'):
        return None, 'the data of %s links no article of the English Wikipedia' % row['article_item']
    out.update(article_address=a['address'], article_title=a['title'])
    return out, ''


def held_words(row, read):
    """The words step 0 writes into BIRDS.tsv (the column “held”) for a bird taken by its row."""
    words = ['tie: the row of the list of ties holds against the data of %s' % ', '.join(
        '%s (revision %s%s)' % (q, g['revision'], '' if g['revision'] == row['items'][q]['revision'] else '; the row was read at %s' % row['items'][q]['revision'])
        for q, g in read['items'].items())]
    if row['status_item']:
        words.append('status: of %s, held under the name %s (%s)' % (row['status_item'], row['status_held_under_the_name'], row['status_id']))
    words.append('article: “%s”, the link of %s, held under the name %s%s' % (
        row['article'], row['article_item'], row['article_held_under_the_name'], ' (a link to a redirect, taken as it stands)' if row['article_link_is'] == 'a redirect' else ''))
    words.append('tied by: %s' % (row['tie'] if not row['tie_statements'] else '%s (%s)' % (row['tie'], ', '.join(s['statement'] for s in row['tie_statements']))))
    return words


def columns_of(row, read):
    """What step 0 adds to a bird's line of BIRDS.tsv (COLUMNS). `read` is what hold() read; None for a bird of kind NONE."""
    return {'tie_kind': row['kind'], 'card_item': row['card_item'], 'status_item': row['status_item'],
            'status_held_under_the_name': row['status_held_under_the_name'], 'article_item': row['article_item'],
            'article_held_under_the_name': row['article_held_under_the_name'], 'article_link_is': row['article_link_is'],
            'tie_items': ' '.join('%s@%s' % (q, g['revision']) for q, g in read['items'].items()) if read else '',
            'tie': row['tie'], 'the_page_says': ' '.join(row['says'])}


def items_of_line(line):
    """The items a line of BIRDS.tsv asks for at the fetch and the pin: the row's items for a bird taken by its row
    (the column tie_items), else the bird's one item."""
    named = [p.split('@')[0] for p in (line.get('tie_items') or '').split()]
    return named or [line['wikidata_item']]


def redirected_from(page):
    """The title a pinned or cached page of the English Wikipedia was reached under, when that title is a redirect:
    the page says it itself ("wgRedirectedFrom"). '' for a page reached under its own title."""
    with open(page, encoding='utf-8', errors='replace') as f:
        m = re.search(r'"wgRedirectedFrom":"((?:[^"\\]|\\.)*)"', f.read())
    return json.loads('"%s"' % m.group(1)).replace('_', ' ') if m else ''


def in_words(name, row):
    out = ['%s (%s, card %s): kind %s' % (name, row['name'], row['card'], row['kind'])]
    out.append('  status   %s' % ('%s (%s, %s %s), statement %s of %s, held under the name %s' % (
        row['status'], row['status_id'], row['status_year_is'], row['status_year'], row['status_statement'], row['status_item'],
        row['status_held_under_the_name']) if row['status_item'] else 'none with a reference: the build’s words for that stand'))
    out.append('  article  “%s”, the link of %s (%s), held under the name %s' % (row['article'], row['article_item'], row['article_link_is'], row['article_held_under_the_name']))
    if row.get('leads_to_item'):
        out.append('           the link leads to the article of %s (“%s”): the page is taken only where it names that item as its own'
                   % (row['leads_to_item'], row['items'][row['leads_to_item']]['english_link']))
    out.append('  tie      %s' % (row['tie'] or 'none needed: one item'))
    for s in row['tie_statements']:
        out.append('             %s: %s of %s names %s (%s)' % (s['statement'], s['property'], s['on'], s['names'], 'with a reference' if s['reference'] else 'no reference'))
    for q, it in row['items'].items():
        out.append('  item     %s, %s: %s, revision %s%s' % (q, it['is'], ' and '.join(it['taxon_names']), it['revision'],
                                                             (', links “%s” (%s)' % (it['english_link'], it['english_link_is'])) if it['english_link'] else ', links no English article'))
    out.append('  the page says: %s' % (', '.join(row['says']) or 'nothing of a tie'))
    out.append('  by       %s' % row['by'])
    return '\n'.join(out)


def main(argv):
    if argv[:1] == ['make']:
        text = text_of(make())
        with open(LIST, 'w', encoding='utf-8') as f:
            f.write(text)
        doc = json.loads(text)
        kinds = {}
        for r in doc['birds'].values():
            kinds[r['kind']] = kinds.get(r['kind'], 0) + 1
        print('tools/in/ties.json: %d birds (%s)' % (len(doc['birds']), ', '.join('%s %d' % kv for kv in sorted(kinds.items(), key=lambda kv: -kv[1]))))
        return 0
    if argv[:1] == ['check']:
        if not os.path.exists(LIST):
            print('tools/in/ties.json is not there: python3 -I tools/ties.py make')
            return 1
        with open(LIST, encoding='utf-8') as f:
            have = f.read()
        if have != text_of(make()):
            print('tools/in/ties.json is not what lists/THE-44.tsv and lists/THE-44-ANSWERS.md make: python3 -I tools/ties.py make')
            return 1
        print('tools/in/ties.json is what lists/THE-44.tsv and lists/THE-44-ANSWERS.md make (%d birds)' % len(json.loads(have)['birds']))
        return 0
    if argv[:1] == ['show']:
        all_rows = rows()
        for name in argv[1:] or sorted(all_rows, key=lambda n: int(all_rows[n]['card'])):
            if name not in all_rows:
                raise SystemExit('%s has no row in the list of ties' % name)
            print(in_words(name, all_rows[name]))
        return 0
    if argv[:1] == ['hold'] and argv[1:2] == ['--cache'] and len(argv) > 2:
        all_rows, bad = rows(), 0
        for name in argv[3:] or sorted(all_rows, key=lambda n: int(all_rows[n]['card'])):
            row = of(name)
            if row is None:
                print('%s: %s' % (name, 'kind NONE: taken as a bird without a row' if name in all_rows else 'no row in the list of ties'))
                continue
            read, why = hold(row, lambda q: cached(argv[2], q), name)
            print('%s: %s' % (name, '; '.join(held_words(row, read)) if read else 'DOES NOT HOLD: ' + why))
            bad += read is None
        return 1 if bad else 0
    sys.stderr.write(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
