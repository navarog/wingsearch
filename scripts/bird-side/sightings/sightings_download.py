#!/usr/bin/env python3
"""sightings_download.py: what GBIF says of a download, read from the file it answered with.

    from sightings_download import read_meta, of_options, citation

A download of counts comes as two files: `gbif-<key>.zip`, the counts, and `gbif-<key>.meta.json`, GBIF's own
record of the download (what its service answers when it is asked for the download `<key>`), saved as it came.
A map's credit takes its date, its DOI and its licence from that record, so nobody types them.

The record is read as data and held to what a credit needs. One plain sentence stops the command, and nothing is
written, when

    a key the credit needs is missing     `key`, `doi`, `license`, `created`, `status`
    the status is not a finished one      FINISHED, below
    the record is of another download     its `key` is not the key in the name of the file of counts
    the licence has no name here          LICENCES, below: the three licences the request asks records under
    the request is not the words' own     where the record holds the request (`request.sql`): see held_to()

`totalRecords` and `numberDatasets` are quoted in the report where the record has them; nothing rests on them.

Nothing here asks GBIF, or any host, for anything. Standard library only. No request.
"""
import datetime
import json
import os
import re

from sightings_read import Broken

# The word GBIF's record gives a download that is finished and can be read. It was written here from memory
# of GBIF's service and has not been read in GBIF's documents: if a finished download's record says another
# word, this is the one line to change, and the sentence that stops the command prints the word the record has.
FINISHED = 'SUCCEEDED'

# The licences a download of the request can state (the strictest among its datasets), each with the name a
# credit prints and its address without what varies in how it is written (the scheme, `www.`, `/legalcode`).
LICENCES = (
    ('CC0 1.0', 'creativecommons.org/publicdomain/zero/1.0'),
    ('CC BY 4.0', 'creativecommons.org/licenses/by/4.0'),
    ('CC BY-NC 4.0', 'creativecommons.org/licenses/by-nc/4.0'),
)
# The keys of the record a credit cannot be written without.
NEEDED = ('key', 'doi', 'license', 'created', 'status')
# eBird's dataset at GBIF: a request that leaves eBird out names it.
EBIRD = '4fa7b334-ce0d-4e88-aaae-2e0c138d049e'
# The first year the request counts, which the maps' heading says (sightings_words.SINCE).
SINCE = 2000

_DOI = re.compile(r'^10\.\d{4,9}/[A-Za-z0-9._;()/-]+$')
_KEY = re.compile(r'^[0-9A-Za-z][0-9A-Za-z._-]*$')
_NAMED = re.compile(r'^gbif-(.+?)(?:\.meta\.json|\.zip|\.tsv|\.csv|\.txt)$')
_MONTHS = ('January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December')


def key_in_name(path):
    """The download's key as a file's name has it (`gbif-<key>.zip`, `gbif-<key>.meta.json`), or None."""
    m = _NAMED.match(os.path.basename(path))
    return m.group(1) if m else None


def meta_beside(counts):
    """The record that lies beside a file of counts named `gbif-<key>.zip`, or None."""
    key = key_in_name(counts)
    if key is None:
        return None
    path = os.path.join(os.path.dirname(os.path.abspath(counts)), 'gbif-%s.meta.json' % key)
    return path if os.path.isfile(path) else None


def _plain(address):
    """A licence's address without what varies in how it is written."""
    a = re.sub(r'^https?://', '', address.strip().lower())
    a = re.sub(r'^www\.', '', a)
    return re.sub(r'/legalcode(\.[a-z-]+)?$', '', a.rstrip('/')).rstrip('/')


def licence_of(address):
    """(the name a credit prints, the address as it was stated) of a licence's address, or None."""
    for name, plain in LICENCES:
        if _plain(address) == plain:
            return name, address.strip()
    return None


def of_name(name):
    """(the name, its address) of a licence given by name, as --licence gives it, or None."""
    for known, plain in LICENCES:
        if name.strip().lower() == known.lower():
            return known, 'http://%s/legalcode' % plain
    return None


def the_names():
    return ', '.join(name for name, _ in LICENCES)


def day_of(created):
    """The day a time of GBIF's lies on, as its citation writes it: "08 December 2026". The day is the one the
    time itself names, before any hour or zone."""
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])', created.strip()) if isinstance(created, str) else None
    try:
        day = datetime.date(int(m.group(1)), int(m.group(2)), int(m.group(3))) if m else None
    except ValueError:
        day = None
    if day is None:
        return None
    return '%02d %s %d' % (day.day, _MONTHS[day.month - 1], day.year)


def citation(date, doi):
    """The citation as GBIF asks for it."""
    return 'GBIF.org (%s) GBIF Occurrence Download https://doi.org/%s' % (date, doi)


def _show(value):
    said = json.dumps(value, ensure_ascii=False)
    return said if len(said) <= 80 else said[:77] + '…'


def held_to(sql, ebird_counted):
    """What the record's own request is held to, and what was read of it for the report.

    Two sentences on a page rest on the request: the heading says the sightings are "since 2000", and the line
    on eBird's records says they are not counted (or, by saying nothing, that they are). So where the record
    holds the request, the request has to count from that year on, and has to leave eBird's dataset out exactly
    when the words say so. Nothing else of the request is held: the reader of the counts checks the columns
    itself, and the licence is the one the record states, not the ones the request names.

    Gives [a line for the report, ...]; raises Broken where the words would be untrue."""
    said = []
    without_ebird = EBIRD in sql.lower()
    if without_ebird and ebird_counted:
        raise Broken('The download\'s own record holds a request that leaves eBird\'s dataset out (%s), and the maps\' words '
                     'would count eBird\'s records: run with --without-ebird, or take the download of the request without that line.' % EBIRD)
    if not without_ebird and not ebird_counted:
        raise Broken('The download\'s own record holds a request that does not leave eBird\'s dataset out, and --without-ebird '
                     'would say on every map that eBird\'s records are not counted: run without it.')
    said.append('The request %s.' % ('leaves eBird\'s dataset out, and the maps say so' if without_ebird
                                     else 'does not leave eBird\'s dataset out: eBird\'s records are counted, and no map says otherwise'))
    if not re.search(r'year"?\s*>=\s*%d\b' % SINCE, sql, re.I):
        raise Broken('The download\'s own record holds a request that does not say `"year" >= %d`, and every map\'s heading '
                     'says "since %d".' % (SINCE, SINCE))
    said.append('The request counts from the year %d on, as the maps\' heading says.' % SINCE)
    named = sorted(set(re.findall(r'CC0_1_0|CC_BY_NC_4_0|CC_BY_4_0', sql)))
    said.append('Licences the request names: %s.' % (', '.join('`%s`' % n for n in named) or 'none was found in its text'))
    return said


def read_meta(path, counts=None, ebird_counted=True):
    """The download as its own record states it, held to what a credit needs.

    path: the record (`gbif-<key>.meta.json`). counts: the file of counts, whose name has to hold the same key.
    Gives {'key', 'doi', 'date', 'created', 'licence', 'licence_address', 'total_records', 'datasets',
           'request': [lines for the report]}; raises Broken with one plain sentence."""
    name = os.path.basename(path)
    try:
        with open(path, encoding='utf-8') as f:
            doc = json.load(f)
    except (OSError, ValueError):
        doc = None
    if not isinstance(doc, dict):
        raise Broken('The download\'s own record (%s) could not be read as the file GBIF answers with.' % name)
    for key in NEEDED:
        if doc.get(key) in (None, ''):
            raise Broken('The download\'s own record (%s) has no `%s`: a map\'s credit cannot be written without it.' % (name, key))
        if not isinstance(doc[key], str):
            raise Broken('The download\'s own record (%s) has %s as its `%s`, which is no text.' % (name, _show(doc[key]), key))
    key = doc['key'].strip()
    if not _KEY.match(key):
        raise Broken('The download\'s own record (%s) has %s as its `key`, which is no key of a download.' % (name, _show(doc['key'])))
    if doc['status'] != FINISHED:
        raise Broken('The download\'s own record (%s) says its `status` is %s, not %s: only a finished download is read.'
                     % (name, _show(doc['status']), FINISHED))
    for other in ([counts] if counts else []) + [path]:
        named = key_in_name(other)
        if named is None and other is counts:
            raise Broken('The file of counts (%s) is not named gbif-<key>.zip, so it cannot be told whether the record %s is its own.'
                         % (os.path.basename(counts), name))
        if named is not None and named != key:
            raise Broken('The download\'s own record says its `key` is %s, and the file %s is named for the download %s: '
                         'they are not one download.' % (key, os.path.basename(other), named))
    doi = re.sub(r'^(?:https?://(?:dx\.)?doi\.org/|doi:)', '', doc['doi'].strip(), flags=re.I)
    if not _DOI.match(doi):
        raise Broken('The download\'s own record (%s) has %s as its `doi`, which is no DOI.' % (name, _show(doc['doi'])))
    date = day_of(doc['created'])
    if date is None:
        raise Broken('The download\'s own record (%s) says it was `created` %s, which is no time that begins with a day.'
                     % (name, _show(doc['created'])))
    licence = licence_of(doc['license'])
    if licence is None:
        raise Broken('The download\'s own record (%s) states the licence %s, which is none this tool has a name for (it knows %s).'
                     % (name, _show(doc['license']), the_names()))
    request = doc.get('request')
    sql = request.get('sql') if isinstance(request, dict) else None
    if isinstance(sql, str) and sql.strip():
        asked = held_to(sql, ebird_counted)
    else:
        asked = ['The record does not hold the request (`request.sql`): nothing of the request was held.']
    return {'key': key, 'doi': doi, 'date': date, 'created': doc['created'].strip(), 'licence': licence[0], 'licence_address': licence[1],
            'total_records': doc.get('totalRecords'), 'datasets': doc.get('numberDatasets'), 'request': asked}


def of_options(date, doi, licence):
    """The download as --date, --doi and --licence state it, for a run without the record."""
    known = of_name(licence)
    if known is None:
        raise Broken('--licence takes the name of a licence the download can state (%s); it was given "%s".' % (the_names(), licence))
    doi = re.sub(r'^(?:https?://(?:dx\.)?doi\.org/|doi:)', '', doi.strip(), flags=re.I)
    if not _DOI.match(doi):
        raise Broken('--doi takes a DOI such as 10.15468/dl.abc123; it was given "%s".' % doi)
    return {'key': None, 'doi': doi, 'date': date.strip(), 'created': None, 'licence': known[0], 'licence_address': known[1],
            'total_records': None, 'datasets': None, 'request': []}
