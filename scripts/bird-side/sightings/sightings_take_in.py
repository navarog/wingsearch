#!/usr/bin/env python3
"""sightings_take_in.py: brings the maps of recorded sightings into the repository. The one way in.

    python3 -I -B scripts/bird-side/sightings/sightings_take_in.py <run>            takes a run in, says what changed, and runs the check
    python3 -I -B scripts/bird-side/sightings/sightings_take_in.py <run> --check    writes nothing; exit 1 when it would change a file
    python3 -I -B scripts/bird-side/sightings/sightings_take_in.py --again          makes every piece again from the records that are here
    python3 -I -B scripts/bird-side/sightings/sightings_take_in.py --none           no bird has a map of sightings

<run> is the folder a run of sightings.py wrote for every card (`--cards all`) from a download: its table of
the birds (birds.tsv) and, for each bird that gets a map, the bird's record (<bird>.json) and the piece of a
page (<bird>.html). This tool decides nothing about a bird. It

  1. holds every record and its piece to the rule (sightings_site.problems_of): a record of a download and
     not of made-up counts, which names the file of counts, the DOI, the date and the licence (of every file,
     where the lines came from several files read as one); a bird that is a card of the site; a piece that the record makes again, byte for byte, with the map of the repository;
     every text accounted for; markup the site lets in; no line drawn but the coast's;
  2. holds the run to being whole: every bird its table gives a map has its record, and no record is there
     without its line; and all the records to one download;
  3. writes each bird's record (scripts/bird-side/sightings/record/), the file the site serves for the bird
     and the list of the birds (src/assets/data/bird-sightings/), and scripts/bird-side/sightings/taken-in.json,
     which names every file it wrote with its SHA-256;
  4. takes out the files that an earlier run of its own wrote and that this run does not give.

One thing that does not pass and nothing is written: the tool says what, bird by bird. The same run a second
time changes nothing. **No file it writes is changed by hand**: `npm run test:data` holds each to its SHA-256
and to the rule (sightings_check.py).

`--again` is for the day a later hand-over of the bird pages changes the map: a piece is drawn from its record
with the map of the repository, so the pieces are then made again from the records that are here, which do
not change, and the check passes again. `--none` takes every map of sightings off the site.

`--into <folder>` writes the files under another folder than the repository (the tests' way to try the tool);
the rule is read from the repository either way.

Standard library only. No request.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sightings  # noqa: E402
import sightings_rule  # noqa: E402
import sightings_site  # noqa: E402
import sightings_check  # noqa: E402
from sightings_site import FOLDERS, MANIFEST, INDEX, RECORDS, SERVED, sha256  # noqa: E402


class Refused(Exception):
    pass


def _read(path):
    with open(path, 'rb') as f:
        return f.read()


def _record(data, name):
    try:
        doc = json.loads(data.decode('utf-8'))
    except (UnicodeDecodeError, ValueError):
        doc = None
    if not isinstance(doc, dict):
        raise Refused('%s is not a bird\'s record as sightings.py writes one.' % name)
    return doc


def of_run(folder):
    """[(the record, its bytes, the piece)] of a run of sightings.py for every card, and what the table says of the run."""
    table = os.path.join(folder, 'birds.tsv')
    if not os.path.isfile(table):
        raise Refused('%s holds no birds.tsv: it is not a folder that sightings.py wrote.' % folder)
    lines = _read(table).decode('utf-8').split('\n')
    head = lines[0].split('\t')
    if tuple(head) != sightings.BIRDS_COLUMNS:
        raise Refused('The run\'s birds.tsv does not have the columns sightings.py writes today: run the tool of this repository.')
    rows = [dict(zip(head, line.split('\t'))) for line in lines[1:] if line]
    not_download = sorted({row['counts'] for row in rows} - {sightings.COUNTS_DOWNLOAD})
    if not_download:
        raise Refused('The run\'s table says its numbers are “%s”: only the maps of a download come onto the site.' % '”, “'.join(not_download))
    entries = []
    for name in sorted(os.listdir(folder)):
        if not name.endswith('.json'):
            continue
        data = _read(os.path.join(folder, name))
        record = _record(data, name)
        if record.get('slug') != name[:-5]:
            raise Refused('The run\'s %s does not name itself (`slug`): it is not a bird\'s record.' % name)
        piece = os.path.join(folder, name[:-5] + '.html')
        if not os.path.isfile(piece):
            raise Refused('The run has the record %s and no piece %s.html beside it.' % (name, name[:-5]))
        entries.append((record, data, _read(piece).decode('utf-8')))
    # the run is whole: the table and the records name the same birds
    maps = {row['card_id']: row['name'] for row in rows if row['outcome'] == 'map'}
    have = {str(record.get('card')): record.get('bird') for record, _, _ in entries}
    missing = sorted(set(maps) - set(have), key=int)
    if missing:
        raise Refused('The run\'s table gives %d birds a map and the folder holds the records of %d: %s%s has none. '
                      'Run sightings.py with `--cards all`.' % (len(maps), len(maps) - len(missing), ', '.join(maps[c] for c in missing[:5]),
                                                               ' and %d more' % (len(missing) - 5) if len(missing) > 5 else ''))
    extra = sorted(set(have) - set(maps))
    if extra:
        raise Refused('The run holds a record that its table gives no map: %s.' % ', '.join(str(have[c]) for c in extra[:5]))
    return entries, len(rows)


def of_repository(site, listed):
    """[(the record, its bytes, the piece made again from it)] of the records that are here, by this tool's own list."""
    entries = []
    for rel in sorted(rel for rel in listed if rel.startswith(RECORDS + '/')):
        try:
            data = _read(site.kept(rel))
        except OSError:
            raise Refused('%s is named in %s and is not there.' % (rel, MANIFEST))
        record = _record(data, rel)
        try:
            piece = sightings.again(record, site.land)[1]
        except Exception as e:
            raise Refused('%s: no piece can be made of the record (%s: %s).' % (rel, type(e).__name__, e))
        entries.append((record, data, piece))
    return entries


def plan(entries, site):
    """{file: bytes} of everything the tool writes for these birds; raises Refused with every problem, a line each."""
    bad = []
    seen = {}
    for record, _, piece in entries:
        bad += sightings_site.problems_of(record, piece, site)
        slug, scientific = record.get('slug'), record.get('scientific')
        for what, value in (('files named', slug), ('the bird', scientific)):
            if (what, value) in seen:
                bad.append('%s: two records have %s %s' % (slug, what, value))
            seen[(what, value)] = True
        drawn = record.get('drawn')
        if not isinstance(drawn, list) or len(drawn) < sightings_rule.MIN_HEXAGONS or record.get('hexagons') != len(drawn):
            bad.append('%s: the record draws %s hexagons, and a map needs %d' % (slug, len(drawn) if isinstance(drawn, list) else 'no',
                                                                               sightings_rule.MIN_HEXAGONS))
        elif record.get('records') != sum(h[2] for h in drawn) or record['records'] < sightings_rule.MIN_RECORDS:
            bad.append('%s: the record\'s hexagons hold %d records and it says %s; a map needs %d'
                       % (slug, sum(h[2] for h in drawn), record.get('records'), sightings_rule.MIN_RECORDS))
    bad += sightings_site.one_download([record for record, _, _ in entries])
    if bad:
        raise Refused('\n'.join(bad))
    files = {}
    for record, data, piece in entries:
        files['%s/%s.json' % (RECORDS, record['slug'])] = data
        files['%s/%s.json' % (SERVED, record['slug'])] = sightings_site.site_file(record, piece).encode('utf-8')
    files[INDEX] = sightings_site.index_file([record for record, _, _ in entries]).encode('utf-8')
    return files


def manifest(files, entries):
    return sightings_site.as_json({
        'about': sightings_site.ABOUT_MANIFEST,
        # the download the maps rest on; and, where the lines came from several files read as one, every further one
        'download': sightings_site.listed_download([entry[0] for entry in entries]),
        'birds': len(entries),
        'files': {rel: sha256(files[rel]) for rel in sorted(files)},
    }).encode('utf-8')


def here_now(site):
    """(the files an earlier run of this tool wrote, by its own list; what else its two folders hold)."""
    listed = set()
    path = site.kept(MANIFEST)
    if os.path.isfile(path):
        try:
            listed = set(json.loads(_read(path).decode('utf-8'))['files'])
        except (ValueError, KeyError, TypeError):
            raise Refused('%s cannot be read: it is this tool\'s own list, and it was changed by hand.' % MANIFEST)
    there = set()
    for folder in FOLDERS:
        for where, _, names in os.walk(site.kept(folder)):
            for name in names:
                there.add(os.path.relpath(os.path.join(where, name), site.into).replace(os.sep, '/'))
    return listed, there - listed


def main(argv):
    flags = [a for a in argv if a.startswith('--')]
    args = [a for a in argv if not a.startswith('--')]
    into = None
    if '--into' in argv:
        at = argv.index('--into')
        if at + 1 >= len(argv) or argv[at + 1].startswith('--'):
            print(__doc__)
            return 2
        into = os.path.abspath(argv[at + 1])
        args.remove(argv[at + 1])
        flags.remove('--into')
    modes = [f for f in flags if f in ('--again', '--none')]
    check = '--check' in flags
    if any(f not in ('--check', '--again', '--none') for f in flags) or len(modes) + len(args) != 1:
        print(__doc__)
        return 2
    site = sightings_site.Site(into=into)
    try:
        listed, foreign = here_now(site)
        if args:
            entries, cards = of_run(os.path.abspath(args[0]))
            said = 'the run names %d cards and gives %d of them a map' % (cards, len(entries))
        elif modes == ['--again']:
            entries = of_repository(site, listed)
            said = '%d records are here, and each one\'s piece was made again with the map of the repository' % len(entries)
        else:
            entries, said = [], 'no bird is to have a map of sightings'
        files = plan(entries, site)
        files[MANIFEST] = manifest(files, entries)
        foreign -= set(files)
        if foreign:
            raise Refused('The folders of the sightings hold what this tool did not write (%s%s): take it out by hand.'
                          % (', '.join(sorted(foreign)[:5]), ', …' if len(foreign) > 5 else ''))
    except Refused as e:
        print('sightings_take_in: refused, and nothing written.\n%s' % e)
        return 2

    differ = [rel for rel in sorted(files) if not os.path.isfile(site.kept(rel)) or _read(site.kept(rel)) != files[rel]]
    gone = sorted(rel for rel in listed - set(files) if os.path.isfile(site.kept(rel)))
    print('sightings_take_in: %s.' % said)
    if not differ and not gone:
        print('sightings_take_in: the repository is what this gives. Nothing to change.')
    else:
        print('sightings_take_in: %d files %s, %d %s' % (len(differ), 'would be written' if check else 'written',
                                                        len(gone), 'would be taken out' if check else 'taken out'))
        new = [rel for rel in differ if rel.startswith(SERVED + '/') and rel != INDEX and not os.path.isfile(site.kept(rel))]
        for what, rels in (('new', new), ('changed', [rel for rel in differ if rel.startswith(SERVED + '/') and rel != INDEX and rel not in new]),
                           ('out', [rel for rel in gone if rel.startswith(SERVED + '/')])):
            names = [os.path.basename(rel)[:-5] for rel in rels]
            if names:
                print('  %s (%d): %s%s' % (what, len(names), ', '.join(names[:40]), ', …' if len(names) > 40 else ''))
    if check:
        return 1 if differ or gone else 0

    for rel in differ:
        path = site.kept(rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(files[rel])
    for rel in gone:
        os.remove(site.kept(rel))
    for folder in FOLDERS:                               # a folder left empty
        if os.path.isdir(site.kept(folder)) and not os.listdir(site.kept(folder)):
            os.rmdir(site.kept(folder))

    print('The check (scripts/bird-side/sightings/sightings_check.py):')
    return sightings_check.main(['--into', into] if into else [])


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
