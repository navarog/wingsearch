#!/usr/bin/env python3
"""Which rows of rulings.tsv the repository shows a language model to have drafted or edited.

The site marks every ruling's text as a summary, with its source one press away. Where this file
says so it adds one of two sentences: that the text was drafted with a language model, or that it
was edited with one. Either stands only on a row for which a record in this folder shows that a
model worded the text as it is now, on one of three grounds:

    proposal   the row's text is the text of an accepted proposal in proposals.json, or the row
               has the ruling id and a card of one (its text was edited after it was accepted).
               A proposal names the model that wrote it.
    curation   the row's text is an entry of that card's applied plan in curation.json that
               curate.py rewrote or merged. A plan names the model that wrote it.
    commit     model-edits.json lists the row, with the commit that first held its present text
               and the language model that commit names as a co-author.

A ground says that a model had a hand in the words as they are. It does not say that the ruling
began with a model. curate.py marks an entry as rewritten when all it did was put the card's name
in the place of "this bird", and a commit that names a model holds the present text of a ruling
that stood for years and that the commit changed by a word. So which sentence a row with a ground
gets goes by before-pipeline.json, the record of the file as it stood in the last commit before
the first one that names a language model (30 August 2026):

    drafted    the row has a ground and its ruling id is not in that file. The ruling came with
               the pipeline, and every row of that kind was first committed in a commit that
               names a model.
    edited     the row has a ground, its id is in that file, and its words are not: no text the
               file had under that id is the row's text, spaces aside. The ruling stood before
               the pipeline and a model changed its words since, by one word or by most of them.
               The record does not say by how much.
    nothing    the row has no ground, or its words are the ones the old file had under its id
               (one row's present text differs from the old one by a space at its end).

It goes by the id and not by the id and the card, because the same ruling can be filed anew: five
rows on 6 December 2026 carry the id of a ruling that the old file had as a general one, or under
a card's name that was spelt another way. They are edited rulings, not drafted ones.

The second half of the first ground goes by id and card and not by the text, so it cannot tell
an edited proposal from a text that a person wrote later under a proposal's id and card. Either
would be said to be drafted with a model; the first is, and of the second no row is known.

A row with no ground gets neither sentence. That is so for the texts that stood in the file
before the pipeline and stand there unchanged, whose writer the repository does not name, and for
a text that is edited later by hand: the record of a commit holds a hash of the text and no longer
fits. Nothing here says that a row was *not* written with a model. It says where a record shows it.

json-transformer.ipynb imports this file and writes the result into the card data as
`modelDrafted` and `modelEdited`, so the first two grounds follow the pipeline by themselves: a
row that propose.py or curate.py writes is found here the next time the notebook runs.

    scripts/rulings/drafted.py                 # the rows by ground and by sentence, as a table
    scripts/rulings/drafted.py --json          # every row with its ground and its sentence, for a test
    scripts/rulings/drafted.py --check         # the two records fit the rows as they are
    scripts/rulings/drafted.py --record        # write the two records again from git's history

`--record` is the one mode that reads git, and it needs the whole history (not a shallow clone).
For every row that the first two grounds do not cover it finds the oldest commit whose copy of
the file holds the row's present text, and lists the row in model-edits.json if that commit has a
`Co-Authored-By` line with a language model's address. Run it after texts were edited in such a
commit; a record that no longer fits its row makes `--check`, and the data test that runs it, fail
until then. It also writes before-pipeline.json, which never changes: the data test pins it.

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
BEFORE_PATH = os.path.join(HERE, 'before-pipeline.json')

# The file had other names before it was moved here.
TSV_NAMES = re.compile(r'(^|/)(Wingspan - Rulings|rulings)\.tsv$')
# A co-author with one of these addresses is a language model.
MODEL_ADDRESSES = ('noreply@anthropic.com',)

README = [
    'Rows of rulings.tsv whose present text was first committed in a commit that names a language',
    'model as co-author, and that neither proposals.json nor curation.json accounts for: a text',
    'edited in a review, a row split in two, a ruling promoted from a card to a general one.',
    'drafted.py reads this file as its third ground for saying that a text was drafted with a',
    'language model, or edited with one (its docstring has all three and says which of the two',
    'sentences a row gets), and writes it: `drafted.py --record`.',
    '',
    '`text` is the first 16 hex digits of the SHA-256 of the row\'s text as the file holds it. A',
    'record stands for that text only: when the text is edited, the record no longer fits, and',
    '`drafted.py --check` fails until the file is written again or the record is taken out.',
    '`on` is the row\'s card, or its heading for a general ruling.',
    'Never add a record by hand for a text that a person wrote alone.',
]

BEFORE_README = [
    'The rulings file as it stood before the pipeline: its copy in the last commit before the first',
    'commit to the file that names a language model as co-author. `rows` is how many rows that copy',
    'had. `texts` has, for each ruling id, the texts the copy had under it, each as the first 16',
    'hex digits of the SHA-256 of its words (the text with every run of spaces made one space and',
    'none at its ends); a text that stood under one id on several cards is there once.',
    'drafted.py reads this file to tell a ruling that came with the pipeline from one that stood',
    'before it: a text that a model worded is said to be drafted with a model only where its id',
    'is not here, and to be edited with one where its id is here and its words are not.',
    'Written by `drafted.py --record`, from git. That copy of the file never changes, so neither',
    'does this record, and test/ruling-notes.test.mjs pins it. Never change it by hand.',
]


def text_hash(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()[:16]


def words_hash(text):
    """A text's hash with its spacing left out: what before-pipeline.json holds."""
    return text_hash(' '.join(text.split()))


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


def load_before(path=None):
    """For each ruling id of the file before the pipeline, the hashes of the texts it had."""
    with open(path or BEFORE_PATH, encoding='utf-8') as f:
        return {ruling: set(texts) for ruling, texts in json.load(f)['texts'].items()}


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


def sentences(rows, records=None, before=None):
    """For each row `drafted`, `edited` or None: which sentence about a model its note has."""
    before = load_before() if before is None else before
    out = []
    for row, (ground, _) in zip(rows, grounds(rows, records)):
        old = before.get(row['id'])
        if not ground:
            out.append(None)
        elif old is None:
            out.append('drafted')
        elif words_hash(row['text']) in old:
            out.append(None)
        else:
            out.append('edited')
    return out


def model_flags(rows=None):
    """Two lists of True or False, one value for each row in file order: what the notebook writes
    as `modelDrafted` and as `modelEdited`. No row has both."""
    said = sentences(read_rows() if rows is None else rows)
    return [s == 'drafted' for s in said], [s == 'edited' for s in said]


def before_problems(path=None):
    """What is wrong with the form of before-pipeline.json; its content is pinned by the data test."""
    try:
        with open(path or BEFORE_PATH, encoding='utf-8') as f:
            record = json.load(f)
    except (OSError, ValueError) as error:
        return [f'before-pipeline.json cannot be read: {error}']
    texts = record.get('texts')
    if not isinstance(texts, dict) or not texts:
        return ['before-pipeline.json has no texts']
    problems = []
    for ruling, hashes in texts.items():
        if not isinstance(hashes, list) or not hashes or any(not re.fullmatch(r'[0-9a-f]{16}', str(h)) for h in hashes):
            problems.append(f'before-pipeline.json: the texts of {ruling} are not a list of hashes')
    if not isinstance(record.get('rows'), int) or record['rows'] < len(texts):
        problems.append('before-pipeline.json: `rows` is not the number of rows the old file had')
    return problems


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
    """Every commit that changed the file, oldest first, with the file's name and rows in it."""
    if git('rev-parse', '--is-shallow-repository').strip() == 'true':
        sys.exit('drafted.py --record needs the whole history, and this clone is shallow')
    commits = git('log', '--follow', '--format=%H', '--', TSV_PATH).split()
    out = []
    for commit in reversed(commits):
        names = [n for n in git('ls-tree', '-r', '--full-tree', '--name-only', '-z', commit).split('\0') if TSV_NAMES.search(n)]
        if len(names) != 1:
            sys.exit(f'commit {commit[:10]} holds {len(names)} files that could be the rulings file: {names}')
        out.append((commit, names[0], read_rows(git('show', f'{commit}:{names[0]}').split('\n'))))
    return out


def model_coauthor(commit):
    """The language model a commit names as co-author, by its name, or None."""
    trailers = git('log', '-1', '--format=%(trailers:key=Co-Authored-By,valueonly)', commit)
    for line in trailers.splitlines():
        match = re.match(r'\s*(.+?)\s*<([^>]+)>\s*$', line)
        if match and match.group(2).lower() in MODEL_ADDRESSES:
            return match.group(1)
    return None


def record_before(commits, coauthors):
    """Write before-pipeline.json: the copy of the last commit before the first that names a model."""
    last = None
    for commit, name, rows in commits:
        if commit not in coauthors:
            coauthors[commit] = model_coauthor(commit)
        if coauthors[commit]:
            break
        last = (commit, name, rows)
    if last is None:
        sys.exit('no commit to the rulings file is older than the first one that names a language model')
    commit, name, rows = last
    texts = collections.defaultdict(set)
    for row in rows:
        texts[row['id']].add(words_hash(row['text']))
    with open(BEFORE_PATH, 'w', encoding='utf-8') as f:
        json.dump({'_README': BEFORE_README, 'commit': commit[:10],
                   'date': git('log', '-1', '--format=%as', commit).strip(), 'file': name,
                   'rows': len(rows),
                   'texts': {ruling: sorted(texts[ruling]) for ruling in sorted(texts)}},
                  f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'before-pipeline.json: {len(rows)} rows of {name} at {commit[:10]}, {len(texts)} ruling ids')


def record(rows):
    commits = history()
    coauthors = {}
    record_before(commits, coauthors)
    records, left = [], []
    for row, (ground, _) in zip(rows, grounds(rows, records=[])):
        if ground:
            continue
        first = next(commit for commit, _, held in commits if any(row['text'] == other['text'] for other in held))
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
    parser.add_argument('--json', action='store_true', help='print every row with its ground and its sentence')
    parser.add_argument('--check', action='store_true', help='fail when a record does not fit the rows')
    parser.add_argument('--record', action='store_true', help='write the two records again from git history')
    parser.add_argument('--edits', help='another file in the place of model-edits.json (for a test)')
    parser.add_argument('--before', help='another file in the place of before-pipeline.json (for a test)')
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
    if args.check:
        problems = before_problems(args.before)
        for problem in problems:
            print(f'drafted.py: {problem}', file=sys.stderr)
        if problems:
            sys.exit('before-pipeline.json is not the record drafted.py --record writes.')
        problems = stale_records(rows, records)
        for problem in problems:
            print(f'drafted.py: {problem}', file=sys.stderr)
        if problems:
            sys.exit('model-edits.json does not fit rulings.tsv. Run scripts/rulings/drafted.py --record, '
                     'or take out the records of texts a person has written since.')
        print(f'model-edits.json fits: {len(records)} records, each for a row as it is now')
        return None
    found = grounds(rows, records)
    said = sentences(rows, records, load_before(args.before))
    if args.json:
        json.dump([{'id': row['id'], 'on': name_of(row), 'general': not row['specific'].strip(),
                    'text': row['text'], 'source': row['source'], 'ground': ground, 'shown_by': shown,
                    'says': says}
                   for row, (ground, shown), says in zip(rows, found, said)], sys.stdout, ensure_ascii=False)
        return None
    counts = collections.Counter(ground or 'none' for ground, _ in found)
    for ground in ('proposal', 'curation', 'commit', 'none'):
        print(f'{counts[ground]:4d}  {ground}')
    by_sentence = collections.Counter(says or 'nothing' for says in said)
    print(f'{len(rows):4d}  rows: {by_sentence["drafted"]} drafted with a language model, '
          f'{by_sentence["edited"]} edited with one, {by_sentence["nothing"]} with neither sentence')
    return None


if __name__ == '__main__':
    main()
