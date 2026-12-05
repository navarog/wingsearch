#!/usr/bin/env python3
"""Checks the record of every historical plate and writes the credits the site shows.

    scripts/plates/import-plates.py            # check, then write plates.json and the pack's index
    scripts/plates/import-plates.py --check    # check only; also fails if plates.json would change
    scripts/plates/import-plates.py --list     # print every credit with what its ground rests on

A plate is a picture cut to the card (src/assets/cards/birds-plates/<id>.webp) and a record in
scripts/plates/records.json: the credit (artist, work, date), the source and the address of its
page, the address of the scan's own page, the two files the plate was fetched as, the ground on
which the plate is in the public domain, what that ground rests on, where each thing the site
shows was read, and the page's own words. The source can be any that gives such a record: a file
page on Wikimedia Commons, or a book in a library with the leaf the plate is on.

A plate can also be under a licence that asks for credit ("licence" in the record): in the place of
a ground, or beside one where the page of a scan states both, a public-domain mark for the plate
and a licence for the scan. The record then names the licence, its version, the address of its text
and whom it asks to be named, and quotes the page for the licence and for that name. Only the
licences of ALLOWED_LICENCES pass, and a page whose statement is not clear keeps its plate out.

A plate can be held back: it keeps its record, and scripts/plates/decisions.json names it under
"held" with the reason. A plate that is held back has no picture in the pack, no credit and no
place in the index, and this script takes its picture out of the pack if it finds it there. To
bring it back, take its line out of "held" and run this script with the folder that holds its
picture (--pictures); the record still pins the picture's size and SHA-256.

This script reads the records, the list of plates that are held back, the pictures and the card
data (to see that a card id still belongs to the bird the plate was picked for), and nothing else.
It asks no server for anything and needs no page of any source at hand: what a page said is in the
record. A record that lacks what its ground or its licence needs is refused, and the message names
the field.

What it writes:
    src/assets/data/plates.json     the credits the app shows, by card id
and it then runs scripts/images/index-extra-assets.sh, so extra-assets.json lists the pack.
test/plates.test.mjs holds the record, the pictures and both files to each other.

To add plates, put their records into records.json and pass the folder that holds their pictures,
named <id>.webp and already cut to the card (446 by 684, with transparency). A picture that is not
in that folder is looked for in the pack:

    scripts/plates/import-plates.py --pictures <folder>

    --records <file>    another record file                (the tests use these four
    --decisions <file>  another list of plates held back     to try the import on a
    --pictures <folder> where the pictures are               made-up plate and on a
    --out <folder>      write there, not into src/           plate that is held back)

Card ids are positional. A regenerated master.json that shifts them makes this script refuse: the
record's bird no longer has that id.
"""
import argparse
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
ASSETS = REPO / 'src/assets'
PACK = 'cards/birds-plates'
MANIFEST = 'data/plates.json'
RECORDS = REPO / 'scripts/plates/records.json'
DECISIONS = REPO / 'scripts/plates/decisions.json'
CARD_SIZE = (446, 684)

# The four grounds, as dates. Fixed years and not "years ago": a rule that loosens by itself
# every January is one nobody decided.
ARTIST_DIED_BY = 1925            # 'artist': everyone named died more than 100 years ago
MADE_BEFORE = 1870               # 'before-1870'
US_PUBLISHED_BEFORE = 1929       # 'us-before-1929'
OLD_PUBLICATION_LATEST = 1885    # 'old-publication': published more than 140 years ago
GROUNDS = ('artist', 'before-1870', 'us-before-1929', 'old-publication')

# Licences that ask for credit and that the site owner has allowed (4 December 2026): Creative
# Commons Attribution, with or without ShareAlike. Never NonCommercial or NoDerivatives, and no plate
# whose licence is not clear. They are listed by version, as the pages of the pack's scans state them,
# and nothing else is: another version is another text, which somebody reads before it is listed.
# Each has the address of its text, which the credit links, and "sameLicence" where the licence asks
# that a changed picture is offered under the same licence (the site then says so in the credit).
ALLOWED_LICENCES = {
    ('CC BY', '2.0'): {'url': 'https://creativecommons.org/licenses/by/2.0/'},
    ('CC BY-SA', '4.0'): {'url': 'https://creativecommons.org/licenses/by-sa/4.0/', 'sameLicence': True},
}
# A Creative Commons licence that asks for credit, as a page names it: with a tag or a short name
# (CC-BY-2.0, cc-by-sa-4.0, CC BY 2.0) or in words (Creative Commons Attribution-Share Alike 4.0
# International). The parts after BY and the version are read by licences_in().
LICENCE_TAG = re.compile(r'\bCC[- ]BY((?:[- ](?:NC|ND|SA)\b)*)(?:[- ](\d\.\d)\b)?', re.I)
LICENCE_WORDS = re.compile(r'Creative Commons Attribution((?:[- ]?(?:Non-?Commercial|No-?Deriv(?:ative)?s?|Share[- ]?Alike))*)'
                           r'(?:[- ](\d\.\d)\b)?', re.I)
# The parts a licence's name can have after BY, by how a tag or a page's words begin them.
LICENCE_PARTS = (('NC', ('nc', 'non')), ('ND', ('nd', 'no-d', 'nod')), ('SA', ('sa', 'share')))
KEPT_OUT = ('NC', 'ND')
# What a licensed plate's record has besides its credit, each with what the message says is missing.
LICENCE_FIELDS = (('name', 'the licence\'s short name, as ALLOWED_LICENCES lists it'),
                  ('version', 'the licence\'s version'),
                  ('url', 'the address of the licence\'s text'),
                  ('author', 'whom the licence asks to be named, in the words of the scan\'s page'))

# What a source's own statement has to say, in the words sources use. Commons says it with a tag
# (PD-old-100, PD-old-70); a library says it in a sentence.
PUBLIC_DOMAIN = re.compile(r'PD|[Pp]ublic domain')
AUTHOR_DIED_100_YEARS_AGO = re.compile(r'PD-old-100|[Dd]ied more than 100 years ago')
AUTHOR_DIED_70_YEARS_AGO = re.compile(r'PD-old|[Dd]ied more than (?:70|100) years ago')

COMMONS = 'Wikimedia Commons'
COMMONS_PAGE = re.compile(r'https://commons\.wikimedia\.org/wiki/File:\S+')
COMMONS_ORIGINAL = re.compile(r'https://upload\.wikimedia\.org/wikipedia/commons/\S+')
ADDRESS = re.compile(r'https://\S+')
SHA256 = re.compile(r'[0-9a-f]{64}')
# What the site shows about a plate, and the record's entry that says where it was read.
READ = ('artist', 'work', 'date', 'died', 'also', 'scanBy', 'licence', 'licenceAuthor')


def latest_year(date):
    """The latest year a printed date allows, or None for a date that names no year."""
    for pattern, year in ((r'(\d{4})', lambda m: int(m.group(1))),
                          (r'\d{4}–(\d{4})', lambda m: int(m.group(1))),
                          (r'c\. (\d{4})', lambda m: int(m.group(1))),
                          (r'(\d{4})s', lambda m: int(m.group(1)) + 9),
                          (r'(\d\d)th century', lambda m: int(m.group(1)) * 100),
                          (r'before (\d{4})', lambda m: int(m.group(1)))):
        match = re.fullmatch(pattern, date or '')
        if match:
            return year(match)
    return None


def webp_size(data):
    """Canvas size of a WebP with the extended header, which is what an image with alpha has."""
    if data[:4] != b'RIFF' or data[8:16] != b'WEBPVP8X':
        return None
    return (1 + int.from_bytes(data[24:27], 'little'), 1 + int.from_bytes(data[27:30], 'little'))


def card_names():
    names = {}
    for name in ('master.json', 'hummingbirds.json'):
        for card in json.loads((ASSETS / 'data' / name).read_text()):
            names[str(card['id'])] = (card['Common name'], card['Scientific name'])
    return names


def text(value):
    return value.strip() if isinstance(value, str) else ''


def ground_problems(record):
    """What the record's ground still needs, each naming the field."""
    ground = record.get('ground')
    evidence, says = record.get('evidence') or {}, record.get('pageSays') or {}
    statement, date = text(says.get('licence')), text(record.get('date'))
    if ground is None and record.get('licence') is not None:
        return []    # the plate rests on its licence alone: licence_problems()
    if ground not in GROUNDS:
        return [f'"ground": {ground!r} is none of {", ".join(GROUNDS)}']

    found = []
    if not text(evidence.get('read')):
        found.append('"evidence.read": where the year the ground rests on was read')

    if ground == 'artist':
        last, died, names = text(evidence.get('last')), evidence.get('died'), evidence.get('names')
        if not last or not isinstance(died, int):
            found.append('"evidence.last" and "evidence.died": who of the artists died last, and the year')
        elif died > ARTIST_DIED_BY:
            found.append(f'"evidence.died": {last} died in {died}, less than 100 years ago')
        # "The artist died more than 100 years ago" has to hold for everyone the source names.
        field, people = text(says.get('artist')), says.get('people') or []
        if names == 'one':
            if not (field == text(record.get('artist')) == last):
                found.append(f'"evidence.names": the source names {field!r} as the artist, which is not simply {last}; '
                             f'say who the names are ("review") or give the plate another ground')
        elif names == 'linked':
            if not people or ' / '.join(str(person[0]) for person in people) != field:
                found.append(f'"pageSays.people": the life dates of everyone in {field!r}, in that order')
            elif [last, died] != list(max(people, key=lambda person: person[1])):
                found.append('"evidence.last" and "evidence.died": not the person in "pageSays.people" who died last')
        elif names != 'review':
            found.append('"evidence.names": how every name the source gives is accounted for: "one", "linked" or "review"')
        if not field:
            found.append('"pageSays.artist": who the source names as the artist, in its own words')
        return found

    # The three grounds that rest on a year.
    latest, year = evidence.get('latest'), latest_year(date)
    if ground == 'old-publication' and not re.fullmatch(r'(?:\d{4}–)?\d{4}', date):
        found.append('"date": a year, or a span of years, of publication')
    elif year is None:
        found.append(f'"date": {date!r} names no year')
    elif latest != year:
        found.append(f'"evidence.latest": {latest!r} is not the latest year of {date!r}, which is {year}')
    elif ground == 'before-1870' and year >= MADE_BEFORE:
        found.append(f'"evidence.latest": made in {year}, not before {MADE_BEFORE}')
    elif ground == 'us-before-1929' and year >= US_PUBLISHED_BEFORE:
        found.append(f'"evidence.latest": published in {year}, not before {US_PUBLISHED_BEFORE}')
    elif ground == 'old-publication' and year > OLD_PUBLICATION_LATEST:
        found.append(f'"evidence.latest": published in {year}, which is not more than 140 years ago '
                     f'({OLD_PUBLICATION_LATEST} or earlier)')

    if ground == 'before-1870' and not AUTHOR_DIED_100_YEARS_AGO.search(statement):
        found.append('"pageSays.licence": the source\'s statement that the author died more than 100 years ago')
    if ground == 'old-publication' and not AUTHOR_DIED_70_YEARS_AGO.search(statement):
        found.append('"pageSays.licence": the source\'s statement that the author died more than 70 years ago')
    if ground == 'us-before-1929' and evidence.get('publishedIn') != 'United States':
        found.append('"evidence.publishedIn": "United States", with where that was read in "evidence.read"')
    return found


def squash(words):
    """Words without their spaces: a page breaks its lines where it likes."""
    return re.sub(r'\s+', '', words)


def licences_in(words):
    """Every Creative Commons licence that asks for credit named in the words: [short name, version or None]."""
    found = []
    for pattern in (LICENCE_TAG, LICENCE_WORDS):
        for match in pattern.finditer(words):
            said = [word.lower() for word in re.findall(r'Non-?Commercial|No-?Deriv|Share[- ]?Alike|NC|ND|SA', match.group(1), re.I)]
            parts = [part for part, begins in LICENCE_PARTS if any(word.startswith(begins) for word in said)]
            licence = ['-'.join(['CC BY'] + parts), match.group(2)]
            if licence not in found:
                found.append(licence)
    return found


def kept_out(licence):
    """Whether the licence keeps commercial use back (NC) or allows no changed picture (ND)."""
    return any(part in KEPT_OUT for part in licence[0].split('-')[1:])


def title(licence):
    return ' '.join(part for part in licence if part)


def licence_problems(record, held=False):
    """What the plate's licence still needs, each naming the field, and what keeps a licence out.

    A licence that asks for credit is in the record ("licence") with its short name, its version, the
    address of its text and whom it asks to be named; "read" quotes the page for the licence and for
    that name. The licence has to be one the site owner allowed, and the page has to state that one
    licence and no other. A plate that is held back may be held for what its page states."""
    licence, read = record.get('licence'), record.get('read') or {}
    stated = licences_in(text((record.get('pageSays') or {}).get('licence')))
    barred = [title(named) for named in stated if kept_out(named)]
    if barred and not held:
        return [f'"pageSays.licence": the page states {", ".join(barred)}. A licence that keeps commercial use back (NC) '
                f'or allows no changed picture (ND) stays out of the pack; hold the plate back ("held" in decisions.json)']
    if licence is None:
        if stated and not held:
            return [f'"pageSays.licence": the page states {", ".join(map(title, stated))}, a licence that asks for credit, and '
                    f'the record has no "licence". Give it the licence\'s name, version, address and whom it asks to be '
                    f'named, or hold the plate back ("held" in decisions.json)']
        return []
    if not isinstance(licence, dict):
        return ['"licence": ' + '; '.join(f'"{field}", {what}' for field, what in LICENCE_FIELDS)]
    found = [f'"licence.{field}": {what}' for field, what in LICENCE_FIELDS if not text(licence.get(field))]
    if found:
        return found

    mine = [licence['name'].strip(), licence['version'].strip()]
    listed = ', '.join(title(allowed) for allowed in ALLOWED_LICENCES)
    if any(kept_out(named) for named in licences_in(title(mine))):
        return [f'"licence": {title(mine)} keeps commercial use back (NC) or allows no changed picture (ND). Such a licence '
                f'stays out of the pack, whatever else the record says']
    allowed = ALLOWED_LICENCES.get(tuple(mine))
    if allowed is None:
        return [f'"licence": {title(mine)} is not a licence the site owner has allowed, which are {listed}. A licence is '
                f'allowed by version, by listing it in ALLOWED_LICENCES once its text has been read']
    if licence['url'].strip() != allowed['url']:
        found.append(f'"licence.url": the text of {title(mine)} is at {allowed["url"]}')

    # What the page states: this licence, with its version, and no other licence that asks for credit.
    if not held:
        if not stated:
            found.append(f'"pageSays.licence": the source\'s own statement of {title(mine)}')
        elif any(named[1] is None for named in stated):
            found.append(f'"pageSays.licence": the page states {", ".join(map(title, stated))} and gives no version. Which '
                         f'licence the plate is under is not clear, and such a plate stays out of the pack')
        elif stated != [mine]:
            found.append(f'"pageSays.licence": the page states {", ".join(map(title, stated))}, and the record says '
                         f'{title(mine)}. A page that states another licence, or more than one, does not say clearly '
                         f'which one the plate is under, and such a plate stays out of the pack')

    # The page's words for the licence, and for whom it asks to be named.
    quoted = [text(entry.get('words')) for entry in read.get('licence') or [] if isinstance(entry, dict)]
    named = [name for words in quoted for name in licences_in(words)]
    if quoted and all(quoted):
        others = [title(name) for name in named if name != mine]
        if others:
            found.append(f'"read.licence": the quoted words name {", ".join(others)}, and the record says {title(mine)}. '
                         f'Words that name another licence, or none with its version, do not say clearly which one the '
                         f'plate is under')
        elif mine not in named:
            found.append(f'"read.licence": the words of the page that name {title(mine)}, with its version')
    credited = [text(entry.get('words')) for entry in read.get('licenceAuthor') or [] if isinstance(entry, dict)]
    if credited and all(credited) and not any(squash(licence['author']) in squash(words) for words in credited):
        found.append(f'"read.licenceAuthor": the words of the page that name {licence["author"].strip()}, whom the record '
                     f'says the licence asks to be named')
    return found


def fetched_problems(record):
    """The two files the plate was fetched as: the page and the rendition the picture was cut from."""
    found, fetched = [], record.get('fetched') or {}
    for name, what in (('page', 'the scan\'s page'), ('rendition', 'the file the picture was cut from')):
        entry = fetched.get(name) or {}
        if not ADDRESS.fullmatch(text(entry.get('address'))) or not SHA256.fullmatch(text(entry.get('sha256'))):
            found.append(f'"fetched.{name}": the address {what} was fetched from and the SHA-256 of what came back')
        elif '//thumb.wikimedia.org/' in entry['address']:
            found.append(f'"fetched.{name}.address": a file of thumb.wikimedia.org is not taken')
    if not found and (record.get('source') or {}).get('name') == COMMONS and fetched['page']['address'] != (record.get('scan') or {}).get('page'):
        found.append('"fetched.page.address": not the scan\'s page')
    return found


def read_problems(record):
    """Where each thing the site shows was read: an entry for everything shown, and nothing for what is not."""
    found, read = [], record.get('read') or {}
    shown = {'artist': True, 'date': True, 'work': 'work' in record, 'died': record.get('ground') == 'artist',
             'also': 'also' in record, 'scanBy': 'by' in (record.get('scan') or {}),
             'licence': record.get('licence') is not None, 'licenceAuthor': record.get('licence') is not None}
    for name in READ:
        entries = read.get(name)
        if shown[name] and not (isinstance(entries, list) and entries
                                and all(isinstance(entry, dict) and text(entry.get('words')) for entry in entries)):
            found.append(f'"read.{name}": the words of a fetched page that state it')
        elif not shown[name] and entries is not None:
            found.append(f'"read.{name}": words for something the record does not show')
    scan = record.get('scan') or {}
    if 'by' in scan and not text(scan['by']):
        found.append('"scan.by": empty; leave the field out where the page names no institution')
    if 'cite' in scan and not (text(scan['cite']) and 'by' in scan):
        found.append('"scan.cite": the citation the institution in "scan.by" asks for')
    evidence = record.get('evidence') or {}
    if record.get('ground') == 'artist' and not found:
        if not any(entry.get('who') == evidence.get('last') and entry.get('died') == evidence.get('died')
                   and str(evidence.get('died')) in entry['words'] for entry in read['died']):
            found.append('"read.died": the words that give the year in "evidence.died" for the person in "evidence.last"')
        elif any(not isinstance(entry.get('died'), int) or entry['died'] > evidence['died'] for entry in read['died']):
            found.append('"evidence.last" and "evidence.died": not the person in "read.died" who died last')
    return found


def record_problems(key, record, cards, picture, held=False):
    """Everything that keeps this plate out, as sentences that name the field. `picture` is the file's bytes or None.

    A plate that is held back is checked like any other, but for its picture, which must not be there, and
    for the licence its page states, which may be why it is held."""
    found = []
    if not re.fullmatch(r'[1-9]\d*', key):
        found.append('the key is not a card id')
    elif cards.get(key) != (record.get('bird'), record.get('scientific')):
        found.append(f'"bird" and "scientific": card {key} is {cards.get(key)} in the card data and '
                     f'{(record.get("bird"), record.get("scientific"))} in the record; the ids have moved')
    for name, what in (('artist', 'who made the plate'), ('date', 'when')):
        if not text(record.get(name)):
            found.append(f'"{name}": {what}')
    if 'work' in record and not text(record['work']):
        found.append('"work": empty; leave the field out where the work is not known')

    source, scan = record.get('source') or {}, record.get('scan') or {}
    if not text(source.get('name')):
        found.append('"source.name": what the source is called')
    if not ADDRESS.fullmatch(text(source.get('page'))):
        found.append('"source.page": the address of the source\'s page')
    if not ADDRESS.fullmatch(text(scan.get('page'))):
        found.append('"scan.page": the address of the scan\'s page')
    elif source.get('name') == COMMONS:
        if not COMMONS_PAGE.fullmatch(scan['page']):
            found.append('"scan.page": not a file page of Wikimedia Commons')
        if not COMMONS_ORIGINAL.fullmatch(text(scan.get('original'))):
            found.append('"scan.original": the address of the file on Wikimedia Commons')

    statement = text((record.get('pageSays') or {}).get('licence'))
    if not PUBLIC_DOMAIN.search(statement) and (record.get('ground') is not None or record.get('licence') is None):
        found.append('"pageSays.licence": the source\'s own statement that the plate is in the public domain')
    found += ground_problems(record)
    found += licence_problems(record, held)
    found += fetched_problems(record)
    found += read_problems(record)

    also = record.get('also')
    if also is not None and not (isinstance(also, list) and also and all(text(name) for name in also)):
        found.append('"also": a list of scientific names')

    pinned = record.get('picture') or {}
    if held:
        if not (isinstance(pinned.get('bytes'), int) and SHA256.fullmatch(text(pinned.get('sha256')))):
            found.append('"picture": the size and SHA-256 of the picture as it was cut')
    elif picture is None:
        found.append(f'the picture {key}.webp is not there')
    elif webp_size(picture) != CARD_SIZE:
        found.append(f'the picture is {webp_size(picture)}, not a WebP with transparency of {CARD_SIZE}: it is not cut to the card')
    elif [len(picture), hashlib.sha256(picture).hexdigest()] != [pinned.get('bytes'), pinned.get('sha256')]:
        found.append('"picture": the size and SHA-256 are not those of the picture file')
    return found


def credit(record):
    """The plate's entry in plates.json: what the site shows."""
    evidence, ground = record.get('evidence') or {}, record.get('ground')
    entry = {
        'artist': record['artist'],
        'work': record.get('work'),
        'year': record['date'],
        'source': record['source']['name'],
        'scan': record['scan'].get('cite') or record['scan'].get('by'),
        'page': record['scan']['page'],
        'ground': ground,
        'last': evidence.get('last') if ground == 'artist' else None,
        'died': evidence.get('died') if ground == 'artist' else None,
        'licence': licence_credit(record),
        'also': record.get('also'),
    }
    return {name: value for name, value in entry.items() if value is not None}


def licence_credit(record):
    """What the site shows of a plate's licence: its name with its version, the address of its text, whom it
    asks to be named, and whether the picture, changed as it is by being cut, is offered under the same licence."""
    licence = record.get('licence')
    if licence is None:
        return None
    name, version = licence['name'].strip(), licence['version'].strip()
    entry = {'name': name, 'version': version, 'url': licence['url'].strip(), 'author': licence['author'].strip()}
    if ALLOWED_LICENCES[(name, version)].get('sameLicence'):
        entry['sameLicence'] = True
    return entry


def one_per_line(mapping):
    rows = [f' {json.dumps(key)}: {json.dumps(value, ensure_ascii=False)}' for key, value in mapping.items()]
    return '{\n' + ',\n'.join(rows) + '\n }'


def manifest_text(records):
    return ('{\n "about": "Credits of the historical plates in assets/cards/birds-plates, by card id. \\"scan\\" is the '
            'institution that made the scan, where the scan\'s page names one. \\"licence\\" is the licence that '
            'the scan\'s page states and that asks for credit, with whom it asks to be named; the picture was cut to the '
            'card, so it is an adapted one. '
            'Written by scripts/plates/import-plates.py from scripts/plates/records.json; do not edit by hand.",\n'
            f' "plates": {one_per_line({key: credit(record) for key, record in records.items()})}\n}}\n')


def summary(record):
    evidence, ground, licence = record.get('evidence') or {}, record.get('ground'), licence_credit(record)
    under = f"{licence['name']} {licence['version']}, credit to {licence['author']}, adapted" if licence else ''
    if ground is None:
        return under
    if ground == 'artist':
        rests = f"artist: {evidence['last']} died in {evidence['died']} (names: {evidence['names']})"
    else:
        place = f", in the {evidence['publishedIn']}" if evidence.get('publishedIn') else ''
        rests = f"{ground}: latest year {evidence['latest']}{place}"
    return f'{rests} | {under}' if under else rests


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('--check', action='store_true', help='write nothing; fail if plates.json would change')
    parser.add_argument('--list', action='store_true', help='print the credits and write nothing')
    parser.add_argument('--records', type=Path, default=RECORDS, help='the record file (default: records.json here)')
    parser.add_argument('--decisions', type=Path, default=DECISIONS,
                        help='the file whose "held" lists the plates that are held back (default: decisions.json here)')
    parser.add_argument('--pictures', type=Path, help='a folder that holds <id>.webp; what is not there is looked for in the pack')
    parser.add_argument('--out', type=Path, help='write plates.json and the pictures under this folder, not into src/assets')
    args = parser.parse_args()

    everything = json.loads(args.records.read_text())['plates']
    held = {key: entry for key, entry in (json.loads(args.decisions.read_text()).get('held') or {}).items()
            if isinstance(entry, dict)}
    records = {key: record for key, record in everything.items() if key not in held}
    target = args.out or ASSETS
    pack = target / PACK
    cards = card_names()

    problems, data = [], {}
    for key, entry in held.items():
        if key not in everything:
            problems.append(f'{key}: held back in {args.decisions.name}, and there is no such record')
        elif not text(entry.get('why')):
            problems.append(f'{key} {everything[key].get("bird", "")}: held back without a reason ("why" in {args.decisions.name})')
    for key, record in everything.items():
        paths = [folder / f'{key}.webp' for folder in (args.pictures, pack) if folder]
        path = next((path for path in paths if path.exists()), None)
        if key not in held:
            data[key] = path.read_bytes() if path else None
        problems += [f"{key} {record.get('bird', '')}: {problem}"
                     for problem in record_problems(key, record, cards, data.get(key), held=key in held)]
    by_scan = {}
    for key, record in everything.items():
        by_scan.setdefault((record.get('scan') or {}).get('page'), []).append(key)
    problems += [f'{", ".join(keys)}: one scan is used for more than one bird ({page})'
                 for page, keys in by_scan.items() if page and len(keys) > 1]
    writing = not (args.list or args.check)
    if pack.is_dir():
        for path in sorted(pack.glob('*')):
            if path.stem in held and path.suffix == '.webp':
                # In a run that writes, the picture of a plate that is held back is taken out below.
                if not writing:
                    problems.append(f'{path.name}: the picture of a plate that is held back is in the pack. '
                                    f'Run scripts/plates/import-plates.py, which takes it out.')
            elif path.stem not in records or path.suffix != '.webp':
                problems.append(f'{path.name}: a picture in the pack that has no record')
    if problems:
        sys.exit('\n'.join(problems) + f'\n{len(problems)} problem(s); nothing written.')

    manifest = manifest_text(records)
    if args.list:
        for key, record in records.items():
            line = ' · '.join(filter(None, (record['artist'], record.get('work'), record['date'])))
            scan = record['scan'].get('cite') or record['scan'].get('by')
            source = f"{scan}, via {record['source']['name']}" if scan else record['source']['name']
            print(f"{key} {record['bird']} | {line} | {source} | {summary(record)}")
        for key, entry in held.items():
            print(f"{key} {everything[key]['bird']} | held back: {entry['why']}")
    elif args.check:
        written = target / MANIFEST
        if not written.exists() or written.read_text().replace('\r\n', '\n') != manifest:
            sys.exit(f'{written} is not what the records give. Run scripts/plates/import-plates.py.')
    else:
        pack.mkdir(parents=True, exist_ok=True)
        for key in records:
            (pack / f'{key}.webp').write_bytes(data[key])
        for key in held:
            if (pack / f'{key}.webp').exists():
                (pack / f'{key}.webp').unlink()
                print(f"{key} {everything[key]['bird']}: held back, its picture is taken out of the pack", file=sys.stderr)
        (target / MANIFEST).parent.mkdir(parents=True, exist_ok=True)
        (target / MANIFEST).write_text(manifest)
        if not args.out:
            subprocess.run([str(REPO / 'scripts/images/index-extra-assets.sh')], check=True)

    grounds = [record.get('ground') for record in records.values()]
    licences = [title(list(key)) for record in records.values() if record.get('licence') for key in ALLOWED_LICENCES
                if [record['licence']['name'].strip(), record['licence']['version'].strip()] == list(key)]
    print(f"{len(records)} plates pass: " + ', '.join(f'{grounds.count(ground)} {ground}' for ground in GROUNDS)
          + f"; {len(licences)} under a licence that asks for credit"
          + ''.join(f', {licences.count(name)} {name}' for name in dict.fromkeys(licences))
          + f"; {sum(len(picture) for picture in data.values())} bytes of pictures; {len(held)} held back", file=sys.stderr)


if __name__ == '__main__':
    main()
