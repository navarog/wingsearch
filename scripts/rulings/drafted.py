#!/usr/bin/env python3
"""Which rows of rulings.tsv the repository shows to be drafted with a language model.

The site marks every ruling's text as a summary, with its source one press away. Where this file
says so it adds that the text was drafted with a language model. That sentence stands only on a
row for which a record in this folder says it, on one of three grounds:

    proposal   the row's text is the text of an accepted proposal in proposals.json, or the row
               has the ruling id and a card of one (its text was edited after it was accepted).
               A proposal names the model that wrote it.
    curation   the row's text is an entry of that card's applied plan in curation.json that
               curate.py rewrote or merged. A plan names the model that wrote it.
    commit     model-edits.json lists the row, with the commit that first held its present text
               and the language model that commit names as a co-author.

The second half of the first ground goes by id and card and not by the text, so it cannot tell
an edited proposal from a row that stood before the pipeline and later got an accepted proposal
with its own id and card. No row was of that kind on 6 December 2026 (the older rows that share
an id with an accepted proposal are all on other cards); one that ever is would have the
sentence without a record of its text.

A row with none of these gets no such sentence. That is so for the texts that stood in the file
before the pipeline (30 August 2026), whose writer the repository does not name, and for a text
that is edited later by hand: the record of a commit holds a hash of the text and no longer fits.
Nothing here says that a row was *not* written with a model. It says where a record shows it.

json-transformer.ipynb imports this file and writes the result into the card data as
`modelDrafted`, so the first two grounds follow the pipeline by themselves: a row that
propose.py or curate.py writes is found here the next time the notebook runs.

    scripts/rulings/drafted.py                 # the rows by ground, as a table
    scripts/rulings/drafted.py --json          # every row with its ground, for a test
    scripts/rulings/drafted.py --check         # model-edits.json fits the rows as they are
    scripts/rulings/drafted.py --record        # write model-edits.json again from git's history

`--record` is the one mode that reads git, and it needs the whole history (not a shallow clone).
For every row that the first two grounds do not cover it finds the oldest commit whose copy of
the file holds the row's present text, and lists the row if that commit has a `Co-Authored-By`
line with a language model's address. Run it after texts were edited in such a commit; a record
that no longer fits its row makes `--check`, and the data test that runs it, fail until then.

Plain Python, no package to install, and no request to anywhere.
"""

import argparse
import collections
import csv
import hashlib
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TSV_PATH = os.path.join(HERE, 'rulings.tsv')
PROPOSALS_PATH = os.path.join(HERE, 'proposals.json')
CURATION_PATH = os.path.join(HERE, 'curation.json')
EDITS_PATH = os.path.join(HERE, 'model-edits.json')

# The file had other names before it was moved here.
TSV_NAMES = re.compile(r'(^|/)(Wingspan - Rulings|rulings)\.tsv$')
# A co-author with one of these addresses is a language model.
MODEL_ADDRESSES = ('noreply@anthropic.com',)

README = [
    'Rows of rulings.tsv whose present text was first committed in a commit that names a language',
    'model as co-author, and that neither proposals.json nor curation.json accounts for: a text',
    'edited in a review, a row split in two, a ruling promoted from a card to a general one.',
    'drafted.py reads this file as its third ground for saying that a text was drafted with a',
    'language model (its docstring has all three), and writes it: `drafted.py --record`.',
    '',
    '`text` is the first 16 hex digits of the SHA-256 of the row\'s text as the file holds it. A',
    'record stands for that text only: when the text is edited, the record no longer fits, and',
    '`drafted.py --check` fails until the file is written again or the record is taken out.',
    '`on` is the row\'s card, or its heading for a general ruling.',
    'Never add a record by hand for a text that a person wrote alone.',
]


def text_hash(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()[:16]


def read_rows(lines=None):
    """The file's rows as dicts, in file order.

    Read as pandas reads it for the notebook, so that the two agree on every text: tab-separated,
    with a cell in double quotes where its text holds one (the notebook asserts that they agree).
    """
    if lines is None:
        with open(TSV_PATH, encoding='utf-8', newline='') as f:
            lines = f.read().split('\n')
    rows = []
    for cells in csv.reader((line for line in lines if line.strip()), delimiter='\t'):
        if len(cells) != 5:
            raise ValueError(f'a row of the rulings file has {len(cells)} cells, not 5: {cells[:3]!r}')
        rows.append(dict(zip(('id', 'general', 'specific', 'text', 'source'), cells)))
    return rows


def name_of(row):
    return row['specific'].strip() or row['general'].strip()


def load_records(path=None):
    path = path or EDITS_PATH
    if not os.path.exists(path):
        return []
    with open(path, encoding='utf-8') as f:
        return json.load(f)['rows']


def grounds(rows, records=None):
    """For each row its ground (`proposal`, `curation`, `commit`) or None, and what shows it."""
    with open(PROPOSALS_PATH, encoding='utf-8') as f:
        accepted = [p for p in json.load(f)['proposals'].values() if p.get('review') == 'accept']
    with open(CURATION_PATH, encoding='utf-8') as f:
        plans = json.load(f)['plans']
    records = load_records() if records is None else records

    by_text = {p['text']: p for p in accepted}
    by_id = collections.defaultdict(list)
    for p in accepted:
        by_id[p['ruling_id']].append(p)
    rewritten = collections.defaultdict(dict)
    for card, plan in plans.items():
        if not plan.get('applied'):
            continue
        for entry in plan['entries']:
            if entry.get('rewritten') or len(entry['ids']) > 1:
                rewritten[card][entry['text']] = plan
    recorded = {(r['id'], r['on'], r['text']): r for r in records}

    out = []
    for row in rows:
        card = row['specific'].strip()
        proposal = by_text.get(row['text']) or next(
            (p for p in by_id.get(row['id'], ())
             if (card in p['cards'] if card else p['scope'] == 'general')), None)
        plan = rewritten.get(card, {}).get(row['text']) if card else None
        record = recorded.get((row['id'], name_of(row), text_hash(row['text'])))
        if proposal:
            out.append(('proposal', proposal['model']))
        elif plan:
            out.append(('curation', plan['model']))
        elif record:
            out.append(('commit', f"{record['commit']} ({record['coauthor']})"))
        else:
            out.append((None, None))
    return out


def model_drafted(rows=None):
    """One True or False for each row of the file, in file order: what the notebook writes."""
    rows = read_rows() if rows is None else rows
    return [ground is not None for ground, _ in grounds(rows)]


def stale_records(rows, records):
    """Records that fit no row as it is now, and records of a row that needs none."""
    have = {(r['id'], name_of(r), text_hash(r['text'])) for r in rows}
    without = dict(zip(((r['id'], name_of(r), text_hash(r['text'])) for r in rows),
                       (ground for ground, _ in grounds(rows, records=[]))))
    problems = []
    for record in records:
        key = (record['id'], record['on'], record['text'])
        if key not in have:
            problems.append(f"{record['id']}@{record['on']}: no row has this text any more "
                            f"(text {record['text']}, commit {record['commit']})")
        elif without[key]:
            problems.append(f"{record['id']}@{record['on']}: the row is accounted for by "
                            f"{without[key]} and needs no record")
    return problems


def git(*args):
    return subprocess.run(['git', *args], cwd=HERE, check=True, capture_output=True, text=True).stdout


def history():
    """Every commit that changed the file, oldest first, with the texts its copy holds."""
    if git('rev-parse', '--is-shallow-repository').strip() == 'true':
        sys.exit('drafted.py --record needs the whole history, and this clone is shallow')
    commits = git('log', '--follow', '--format=%H', '--', TSV_PATH).split()
    out = []
    for commit in reversed(commits):
        names = [n for n in git('ls-tree', '-r', '--full-tree', '--name-only', '-z', commit).split('\0') if TSV_NAMES.search(n)]
        if len(names) != 1:
            sys.exit(f'commit {commit[:10]} holds {len(names)} files that could be the rulings file: {names}')
        texts = {row['text'] for row in read_rows(git('show', f'{commit}:{names[0]}').split('\n'))}
        out.append((commit, texts))
    return out


def model_coauthor(commit):
    """The language model a commit names as co-author, by its name, or None."""
    trailers = git('log', '-1', '--format=%(trailers:key=Co-Authored-By,valueonly)', commit)
    for line in trailers.splitlines():
        match = re.match(r'\s*(.+?)\s*<([^>]+)>\s*$', line)
        if match and match.group(2).lower() in MODEL_ADDRESSES:
            return match.group(1)
    return None


def record(rows):
    commits = history()
    coauthors = {}
    records, left = [], []
    for row, (ground, _) in zip(rows, grounds(rows, records=[])):
        if ground:
            continue
        first = next(commit for commit, texts in commits if row['text'] in texts)
        if first not in coauthors:
            coauthors[first] = model_coauthor(first)
        if coauthors[first]:
            records.append({
                'id': row['id'], 'on': name_of(row), 'text': text_hash(row['text']),
                'commit': first[:10], 'date': git('log', '-1', '--format=%as', first).strip(),
                'coauthor': coauthors[first],
            })
        else:
            left.append((row, first))
    with open(EDITS_PATH, 'w', encoding='utf-8') as f:
        json.dump({'_README': README, 'rows': records}, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'model-edits.json: {len(records)} rows')
    by_commit = collections.Counter(first[:10] for _, first in left)
    print(f'{len(left)} rows have no ground; the commits that first held their texts: {dict(by_commit)}')


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--json', action='store_true', help='print every row with its ground')
    parser.add_argument('--check', action='store_true', help='fail when model-edits.json does not fit the rows')
    parser.add_argument('--record', action='store_true', help='write model-edits.json again from git history')
    parser.add_argument('--edits', help='another file in the place of model-edits.json (for a test)')
    parser.add_argument('--tsv', help='another file in the place of rulings.tsv (for a test)')
    args = parser.parse_args()

    if args.tsv:
        with open(args.tsv, encoding='utf-8', newline='') as f:
            rows = read_rows(f.read().split('\n'))
    else:
        rows = read_rows()
    if args.record:
        return record(rows)
    records = load_records(args.edits)
    found = grounds(rows, records)
    if args.json:
        json.dump([{'id': row['id'], 'on': name_of(row), 'general': not row['specific'].strip(),
                    'text': row['text'], 'source': row['source'], 'ground': ground, 'shown_by': shown}
                   for row, (ground, shown) in zip(rows, found)], sys.stdout, ensure_ascii=False)
        return None
    if args.check:
        problems = stale_records(rows, records)
        for problem in problems:
            print(f'drafted.py: {problem}', file=sys.stderr)
        if problems:
            sys.exit('model-edits.json does not fit rulings.tsv. Run scripts/rulings/drafted.py --record, '
                     'or take out the records of texts a person has written since.')
        print(f'model-edits.json fits: {len(records)} records, each for a row as it is now')
        return None
    counts = collections.Counter(ground or 'none' for ground, _ in found)
    for ground in ('proposal', 'curation', 'commit', 'none'):
        print(f'{counts[ground]:4d}  {ground}')
    print(f'{len(rows):4d}  rows, {len(rows) - counts["none"]} of them drafted with a language model')
    return None


if __name__ == '__main__':
    main()
