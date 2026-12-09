#!/usr/bin/env python3
"""sightings_request.py: writes the request the file of counts is made from. It asks nobody for anything.

    python3 -I -B sightings_request.py                              the full request: every name it asks
    python3 -I -B sightings_request.py --other-names                the request that follows it: the further names
    python3 -I -B sightings_request.py --cards 95,99                the full request's names of these cards alone
    python3 -I -B sightings_request.py --cards 95,99 --other-names  the further names of these cards alone
            [--keys <table of keys>] [--names <table of names>] [--json]

The request is a text in GBIF's SQL for downloads: it counts the records of the named birds by half-degree
square. A person sends it; this program prints it, and with --json the file a person sends it as (the address
for GBIF's notice is a place to fill in).

The text is one: SQL below, with the names in the one place that changes. It is the text of the request the
tool's first download was made from, with two changes. That request asked for records whose status is
`PRESENT`; in a download a record's status is `DETECTED` or `NOT_DETECTED`, so the word is `DETECTED`. And it
asked for the birds by numbers (`specieskey IN`) beside six names; a download's own keys are codes and not
those numbers, so the birds are asked by name alone (`species IN`), the names in their order and each in
single quotes.

Which names. The table of names (names.tsv) says of every name whether a request asks for it (its column
`asked`):

    yes          the full request asks for it: every card's own name, and a few beside
    follow-up    a request that follows the full one asks for it: a name that GBIF files a card's bird under
                 and that is not the card's own
    no           no request asks for it

A name is asked in one request and its lines lie in one file: the full request never asks a name of the second
kind, and a request that follows it never asks a name of the first. The two files are read as one
(sightings.py takes both).

Standard library only. No request is made.
"""
import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sightings_read import Broken, names_beside, read_keys, read_names  # noqa: E402

# The request, with the place of the names. One line, as it is sent.
SQL = ('SELECT specieskey, species, FLOOR(decimallatitude * 2) AS lat_cell, FLOOR(decimallongitude * 2) AS lon_cell, '
       'COUNT(*) AS records, COUNT(DISTINCT "year") AS years, COUNT(DISTINCT datasetkey) AS datasets FROM occurrence '
       'WHERE occurrencestatus = \'DETECTED\' AND hascoordinate = TRUE AND hasgeospatialissues = FALSE '
       'AND basisofrecord IN (\'HUMAN_OBSERVATION\', \'MACHINE_OBSERVATION\', \'OBSERVATION\') '
       'AND license IN (\'CC0_1_0\', \'CC_BY_4_0\', \'CC_BY_NC_4_0\') AND "year" >= 2000 '
       'AND (coordinateuncertaintyinmeters IS NULL OR coordinateuncertaintyinmeters <= 30000) '
       'AND species IN (%s) '
       'GROUP BY specieskey, species, FLOOR(decimallatitude * 2), FLOOR(decimallongitude * 2)')
# What the file a person sends holds beside the text, in this order.
ADDRESS = '<the e-mail address of the GBIF account>'
FORMAT = 'SQL_TSV_ZIP'


def names_asked(cards, which='yes', only=None):
    """The names a request asks, in their order: the names of the table whose `asked` is `which` (yes for the full
    request, follow-up for a request that follows it), of every card or of the cards `only`."""
    return sorted(name['name'] for c in cards if only is None or c['card'] in only for name in c['names'] if name['request'] == which)


def sql_of(names):
    """The request for these names. A name of the table is plain letters, so it stands between two quotation
    marks as it is."""
    if not names:
        raise Broken('the request would name no bird')
    if any("'" in name or '\\' in name for name in names):
        raise Broken('a name with a quotation mark cannot stand in the request as it is')
    return SQL % ', '.join("'%s'" % name for name in names)


def file_of(sql):
    """The file a person sends the request as."""
    return json.dumps({'sendNotification': True, 'notificationAddresses': [ADDRESS], 'format': FORMAT, 'sql': sql}, indent=1) + '\n'


def main(argv):
    p = argparse.ArgumentParser(description='Writes the request the file of counts is made from. Sends nothing.')
    p.add_argument('--keys', default=os.path.join(HERE, 'keys.tsv'))
    p.add_argument('--names', default=None, help='the table of names (names.tsv); without it, the one beside the table of keys')
    p.add_argument('--cards', default=None, help='card ids divided by commas: the request names these cards alone')
    p.add_argument('--other-names', action='store_true',
                   help='the request that follows the full one: the names whose `asked` is follow-up, and none the full request asks')
    p.add_argument('--json', action='store_true', help='the file a person sends, in place of the text alone')
    args = p.parse_args(argv)
    try:
        cards, _ = read_keys(args.keys)
        read_names(args.names or names_beside(args.keys), cards)
        only = None
        if args.cards is not None:
            try:
                only = {int(c) for c in args.cards.split(',') if c.strip()}
            except ValueError:
                raise Broken('--cards takes the numbers of cards divided by commas; it was given "%s"' % args.cards)
            unknown = sorted(only - {c['card'] for c in cards})
            if unknown or not only:
                raise Broken('there is no card %s in the table of keys' % ', '.join(str(c) for c in unknown) if unknown else '--cards names no card')
        names = names_asked(cards, 'follow-up' if args.other_names else 'yes', only)
        if not names:
            raise Broken('the table of names has no name that %s asks for %s'
                         % ('a request that follows the full one' if args.other_names else 'the full request',
                            'these cards' if only is not None else 'any card'))
        sql = sql_of(names)
    except Broken as e:
        sys.stderr.write('sightings_request: nothing was written. %s.\n' % str(e).rstrip('.'))
        return 2
    sys.stdout.write(file_of(sql) if args.json else sql + '\n')
    sys.stderr.write('sightings_request: %d names of %d cards\n' % (len(names), len({c['card'] for c in cards if (only is None or c['card'] in only)
                                                                                    and any(n['name'] in names for n in c['names'])})))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
