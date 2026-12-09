#!/usr/bin/env python3
"""sightings_check.py: holds the maps of recorded sightings that the site serves to their records.

    python3 -I -B scripts/bird-side/sightings/sightings_check.py

Reads what sightings_take_in.py wrote and says, a line each, what is not as that tool leaves it:

    a file that is not the file its list names      every file of scripts/bird-side/sightings/taken-in.json, by its
                                                    SHA-256; a file of the two folders that the list does not name
    a bird's files that do not pass the rule        sightings_site.problems_of: a record of made-up counts, a record
                                                    without the file of counts, the DOI, the date or the licence, a
                                                    bird that is no card, a piece that the record does not make
                                                    again with the map of the repository, a text that nothing
                                                    accounts for, markup the site does not let in, a line that is
                                                    not the coast's
    records of more than one download
    a served file or a list of the birds that is    the file the site serves is the piece and its fixed words and
    not what the records give                       nothing else; the list names exactly the birds with a record

When a later hand-over of the bird pages has changed the map, every piece is named here as not being what its
record makes: `sightings_take_in.py --again` makes the pieces again from the records, and this passes.

Exit 0 when nothing is wrong, 1 otherwise. `--into <folder>` reads the files under another folder than the
repository (the tests' way). Standard library only. No request.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sightings  # noqa: E402
import sightings_site  # noqa: E402
from sightings_site import FOLDERS, INDEX, MANIFEST, RECORDS, SERVED, sha256  # noqa: E402


def problems(site):
    """(what is wrong, each in one sentence; how many birds have a record)."""
    bad = []
    try:
        with open(site.kept(MANIFEST), 'rb') as f:
            listed = json.loads(f.read().decode('utf-8'))
        files = listed['files']
        assert isinstance(files, dict) and all(isinstance(k, str) and isinstance(v, str) for k, v in files.items())
    except (OSError, ValueError, KeyError, TypeError, AssertionError):
        return ['%s is not there or cannot be read: sightings_take_in.py writes it (`--none` for no bird)' % MANIFEST], 0

    # ---- every file is the file the list names, and the two folders hold nothing else
    data = {}
    for rel in sorted(files):
        if not (rel == INDEX or rel.startswith((RECORDS + '/', SERVED + '/'))) or '..' in rel.split('/'):
            bad.append('%s names %s, which is no file of the sightings' % (MANIFEST, rel))
            continue
        try:
            with open(site.kept(rel), 'rb') as f:
                data[rel] = f.read()
        except OSError:
            bad.append('%s is named in %s and is not there' % (rel, MANIFEST))
            continue
        if sha256(data[rel]) != files[rel]:
            bad.append('%s is not the file that was taken in (its SHA-256 is not the one %s names): no file of the sightings is changed by hand'
                       % (rel, os.path.basename(MANIFEST)))
    for folder in FOLDERS:
        for where, _, names in os.walk(site.kept(folder)):
            for name in sorted(names):
                rel = os.path.relpath(os.path.join(where, name), site.into).replace(os.sep, '/')
                if rel not in files:
                    bad.append('%s is in a folder of the sightings and %s does not name it: only sightings_take_in.py writes there'
                               % (rel, os.path.basename(MANIFEST)))
    if INDEX not in files:
        bad.append('%s does not name the list of the birds (%s)' % (MANIFEST, INDEX))

    # ---- every bird's files pass the rule, and the served files are what the records give
    records = []
    for rel in sorted(data):
        if not rel.startswith(RECORDS + '/'):
            continue
        slug = os.path.basename(rel)[:-5]
        try:
            record = json.loads(data[rel].decode('utf-8'))
            assert isinstance(record, dict)
        except (ValueError, AssertionError):
            bad.append('%s cannot be read as a bird\'s record' % rel)
            continue
        if record.get('slug') != slug:
            bad.append('%s does not name itself (`slug`)' % rel)
            continue
        records.append(record)
        served = '%s/%s.json' % (SERVED, slug)
        if served not in data:
            bad.append('%s: the bird has a record and no file that the site serves (%s)' % (slug, served))
            continue
        try:
            doc = json.loads(data[served].decode('utf-8'))
            piece = doc['piece']
            assert isinstance(piece, str)
        except (ValueError, KeyError, TypeError, AssertionError):
            bad.append('%s cannot be read as the file the site serves for a bird' % served)
            continue
        wrong = sightings_site.problems_of(record, piece, site)
        bad += wrong
        if any('is not what its record makes' in line for line in wrong):
            bad.append('%s: if the map of the repository has changed since the piece was made, `sightings_take_in.py --again` makes it again from its record' % slug)
        try:
            whole = sightings_site.site_file(record, sightings.again(record, site.land)[1]).encode('utf-8')
        except Exception:
            whole = None
        if whole is not None and whole != data[served]:
            bad.append('%s: the file the site serves is not the piece of the record with its fixed words and nothing else' % slug)
        drawn = record.get('drawn')
        if not isinstance(drawn, list) or len(drawn) < sightings.sightings_rule.MIN_HEXAGONS:
            bad.append('%s: the record draws fewer hexagons than a map needs (%d)' % (slug, sightings.sightings_rule.MIN_HEXAGONS))
    have = {'%s/%s.json' % (SERVED, r['slug']) for r in records} | {INDEX}
    for rel in sorted(rel for rel in data if rel.startswith(SERVED + '/') and rel not in have):
        bad.append('%s is served and no record stands behind it' % rel)
    bad += sightings_site.one_download(records)
    if INDEX in data:
        try:
            index = sightings_site.index_file(records).encode('utf-8')
        except (KeyError, TypeError):
            index = None
        if index != data[INDEX]:
            bad.append('%s does not name exactly the birds that have a record' % INDEX)
    first = records[0] if records else None
    download = {key: first.get(key) for key in sightings_site.ONE_DOWNLOAD} if first else None
    if listed.get('download') != download or listed.get('birds') != len(records):
        bad.append('%s does not say the download and the number of birds that the records say' % MANIFEST)
    return bad, len(records)


def main(argv):
    into = None
    if argv[:1] == ['--into'] and len(argv) == 2:
        into = argv[1]
    elif argv:
        print(__doc__)
        return 2
    bad, birds = problems(sightings_site.Site(into=into))
    for line in bad:
        print('sightings_check: ' + line)
    if bad:
        print('sightings_check: %d things are not as sightings_take_in.py leaves them.' % len(bad))
        return 1
    print('sightings_check: %d birds have a map of recorded sightings; every file is the file that was taken in, and every piece is what its record makes.' % birds)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
