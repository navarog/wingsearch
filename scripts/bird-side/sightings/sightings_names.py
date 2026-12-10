#!/usr/bin/env python3
"""sightings_names.py: for the cards a run found no line for, the names GBIF's own list has that could be theirs.

    python3 -I -B sightings_names.py <GBIF's list of names> --run <folder of a run of sightings.py> --out <table.tsv>
            [--keys <table of keys>] [--names <table of names>]

GBIF's list of names is a small download: a table with a line for every name GBIF files records of birds under
(`specieskey`, `species`, `genus`, `family`, `records`), as a zip or as its table. A run's `birds.tsv` says which
cards the run found no line for. For each of those cards this command writes what the list holds that could be
the card's bird under another name:

    a name of the card's own      a name the table of names has for the card and that the list holds, with whether
                                  a request asks for it and whether it is joined
    a name in the card's genus    every name of the list in the genus of one of the card's names (the first word
                                  of the name), which is no card's name in the table of names

each with the list's key for it, its family and its records. A card that the list has nothing for gets one line
that says so.

It is a proposal for a person to read. **Nothing is joined by it**: no table is changed, and a name of the second
kind is tied to a card by nothing but its genus. A name comes into the table of names by a row that says where
it comes from, and a name that only the list ties to a card is joined there by a person's yes alone.

Standard library only. No request. The list and the run are read and never changed.
"""
import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sightings_read import (Broken, _columns, _first_line, _open, _split, _text, key_text, keys_first, names_beside,  # noqa: E402
                            read_keys, read_names, whole)

COLUMNS = ('card_id', 'name', 'scientific_name', 'outcome_of_the_run', 'what', 'species', 'specieskey', 'family', 'records',
           'in_the_table_of_names', 'asked', 'joined')
OWN, GENUS, NOTHING = 'a name of the card\'s own', 'a name in the card\'s genus', 'nothing in the list'
# The outcomes of birds.tsv that say a run found no line that is the card's.
WITHOUT = ('no lines', 'no map')


def read_list(path):
    """{name: [(key or None, genus, family, records)]} of GBIF's list, and what was counted of it: a dict of
    'lines', 'names', 'without_name' (lines whose species is empty), 'two_keys' (names under two keys)."""
    stream, table, _, _, close = _open(path)
    try:
        first = _first_line(stream, table)
        sep = b'\t' if b'\t' in first else b','
        at, header, _ = _columns(first, sep)
        fields = [_text(f).lower() for f in _split(first, sep)]
        if not header or 'species' not in at or 'records' not in at:
            raise Broken('the list of names has no header with the columns species and records (its first line: %s)' % ', '.join(fields)[:120])
        i_genus = fields.index('genus') if 'genus' in fields else None
        i_family = fields.index('family') if 'family' in fields else None
        names, lines, without = {}, 0, 0
        for n, line in enumerate(stream, 2):
            if not line.strip():
                continue
            f = _split(line, sep)
            if len(f) <= max(at['species'], at['records']):
                raise Broken('the list of names: line %d has %d columns' % (n, len(f)))
            lines += 1
            name = _text(f[at['species']])
            if not name:
                without += 1
                continue
            genus = _text(f[i_genus]) if i_genus is not None and len(f) > i_genus else ''
            family = _text(f[i_family]) if i_family is not None and len(f) > i_family else ''
            names.setdefault(name, []).append((key_text(f[at['key']]) if 'key' in at else None, genus or name.split()[0], family,
                                               whole(f[at['records']], 'records', n)))
    finally:
        close()
    if not lines:
        raise Broken('the list of names holds no line')
    return names, {'lines': lines, 'names': len(names), 'without_name': without, 'two_keys': sorted(name for name, got in names.items() if len(got) > 1)}


def read_run(folder):
    """{card: its outcome} of a run's birds.tsv."""
    path = os.path.join(folder, 'birds.tsv')
    if not os.path.isfile(path):
        raise Broken('%s holds no birds.tsv: it is not a folder that sightings.py wrote' % os.path.basename(os.path.abspath(folder)))
    with open(path, encoding='utf-8') as f:
        head = f.readline().rstrip('\n').split('\t')
        if 'card_id' not in head or 'outcome' not in head:
            raise Broken('the run\'s birds.tsv does not have the columns card_id and outcome')
        return {int(row[head.index('card_id')]): row[head.index('outcome')] for row in (line.rstrip('\n').split('\t') for line in f) if row[0]}


def proposal(cards, by_name, listed, outcomes):
    """The lines of the table, in the order of the cards."""
    rows = []
    for c in cards:
        outcome = outcomes.get(c['card'])
        if outcome not in WITHOUT:
            continue
        found = []
        for name in c['names']:                              # the card's own names that the list holds
            for key, _, family, records in listed.get(name['name'], ()):
                found.append((OWN, name['name'], key, family, records, name['kind'], name['request'],
                              'yes' if name['joined'] else 'no (%s)' % ('the whole species of a race' if name['apart'] == 'species' else name['apart'])))
        genera = sorted({name['name'].split()[0] for name in c['names']})
        for name in sorted(listed):                          # the list's names in the card's genera that are no card's
            if name.split()[0] in genera and name.lower() not in by_name:
                for key, _, family, records in listed[name]:
                    found.append((GENUS, name, key, family, records, '', '', ''))
        if not found:
            found.append((NOTHING, '', None, '', '', '', '', ''))
        rows += [(c['card'], c['name'], c['scientific'], outcome, what, name, key, family, records, kind, asked, joined)
                 for what, name, key, family, records, kind, asked, joined in found]
    return rows


def main(argv):
    p = argparse.ArgumentParser(description='For the cards a run found no line for: the names of GBIF\'s list that could be theirs. A proposal; nothing is joined.')
    p.add_argument('list', help='GBIF\'s list of names (specieskey, species, genus, family, records): the zip, or its table')
    p.add_argument('--run', required=True, help='the folder of a run of sightings.py (its birds.tsv)')
    p.add_argument('--out', required=True, help='the table to write')
    p.add_argument('--keys', default=os.path.join(HERE, 'keys.tsv'))
    p.add_argument('--names', default=None, help='the table of names (names.tsv); without it, the one beside the table of keys')
    args = p.parse_args(argv)
    try:
        cards, _ = read_keys(args.keys)
        by_name = read_names(args.names or names_beside(args.keys), cards)
        outcomes = read_run(args.run)
        listed, counted = read_list(args.list)
    except Broken as e:
        sys.stderr.write('sightings_names: nothing was written. %s.\n' % str(e).rstrip('.'))
        return 2
    rows = proposal(cards, by_name, listed, outcomes)
    rows.sort(key=lambda r: (r[0], (OWN, GENUS, NOTHING).index(r[4]), r[5], keys_first(r[6])))
    with open(args.out, 'w', encoding='utf-8', newline='') as f:
        f.write('\t'.join(COLUMNS) + '\n')
        for row in rows:
            f.write('\t'.join('' if v is None else str(v) for v in row) + '\n')
    without = sorted({r[0] for r in rows})
    print('sightings_names: the list holds %d lines and %d names (%d lines without a name; %d names under two keys)'
          % (counted['lines'], counted['names'], counted['without_name'], len(counted['two_keys'])))
    print('sightings_names: %d cards of the run have no line that is theirs: for %d the list holds a name of their own, for %d a name '
          'in their genus alone, for %d nothing. A proposal: nothing is joined by it.'
          % (len(without), len({r[0] for r in rows if r[4] == OWN}),
             len({r[0] for r in rows if r[4] == GENUS} - {r[0] for r in rows if r[4] == OWN}), len({r[0] for r in rows if r[4] == NOTHING})))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
