#!/usr/bin/env python3
"""Apply a reviewer's decisions file to proposals.json, then run the pipeline's checks.

proposals.json is a review queue: `propose.py` writes every judged thread as
"review": "pending", and a human sets "accept" or "reject". Doing that by hand in a
460-entry JSON file is slow and easy to get subtly wrong, so a review can instead be
recorded elsewhere (a spreadsheet, a page, a note) and exported as a decisions file:

    {
      "format": "wingsearch-proposal-decisions",
      "version": 1,
      "decisions": [
        {"thread": 39534, "review": "reject", "reject_reason": "Snow Bunting already says so."},
        {"thread": 43914, "review": "accept"},
        {"thread": 115200, "review": "accept",
         "text": "...", "cards": ["Galah"], "scope": "card", "source_comment": 115201},
        {"thread": 142540, "review": "pending"}
      ]
    }

`review` is "accept", "reject" or "pending" (leave it in the queue; a no-op). A reject
needs a `reject_reason`, written as the reviewer wants it kept. An accept may supply
`text` (house-style TeX, as in rulings.tsv), `cards`, `scope` and `source_comment` to
replace what the model proposed -- that is how a thread the model dismissed as "not a
ruling" gets accepted, since such an entry has no text of its own.

This script is deliberately strict, because the next `refresh.sh` turns every accepted
entry straight into rows of rulings.tsv:

- the whole file is checked before anything is written; one bad decision writes nothing;
- an accept with no ruling text is refused (`--emit-tsv` would publish empty rows);
- cards must be real card names, a source comment must be an official answer in the
  same thread, and the text must pass `propose.validate` (markup the site can render);
- entries that are already decided are not overwritten unless `--force` is given.

It writes proposals.json in exactly the format propose.py does, so an empty decisions
file is a byte-identical no-op. It never touches rulings.tsv, rejections.json or the
app's data: what reaches players is still decided by the next refresh run, and
`--emit-tsv` is run at the end so you can see what that run would append.

    python3 apply_decisions.py decisions.json --dry-run
    python3 apply_decisions.py decisions.json
"""

import argparse
import contextlib
import copy
import io
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import corpus as rc  # noqa: E402
import propose  # noqa: E402

FORMAT = 'wingsearch-proposal-decisions'
REVIEWS = ('accept', 'reject', 'pending')
SCOPES = ('card', 'general')
KEYS = {'thread', 'review', 'reject_reason', 'text', 'cards', 'scope', 'source_comment'}


class DecisionError(Exception):
    pass


def load_decisions(path):
    with open(path, encoding='utf-8') as f:
        doc = json.load(f)
    if not isinstance(doc, dict) or doc.get('format') != FORMAT:
        raise DecisionError(f'{path}: not a decisions file (expected "format": "{FORMAT}")')
    if doc.get('version') != 1:
        raise DecisionError(f'{path}: unsupported version {doc.get("version")!r}')
    if not isinstance(doc.get('decisions'), list):
        raise DecisionError(f'{path}: "decisions" must be a list')
    return doc['decisions']


def save(store, path):
    """Exactly propose.save's format, to any path."""
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(store, f, indent=2, ensure_ascii=False, sort_keys=True)
        f.write('\n')
    os.replace(tmp, path)


def apply(store, decisions, cards, threads, force=False, applied=frozenset()):
    """Apply decisions to `store` in place. Returns (changes, warnings); raises
    DecisionError listing every problem if any decision is invalid.

    `applied` is propose.applied_comment_ids(): comments the TSV already publishes."""
    props = store['proposals']
    errors, warnings, changes = [], [], []
    seen = set()

    for i, d in enumerate(decisions):
        where = f'decision {i + 1}'
        if not isinstance(d, dict):
            errors.append(f'{where}: not an object')
            continue
        key = str(d.get('thread', ''))
        where = f'thread {key}'
        unknown = set(d) - KEYS
        if unknown:
            errors.append(f'{where}: unknown field(s) {", ".join(sorted(unknown))}')
        if key not in props:
            errors.append(f'{where}: not in proposals.json')
            continue
        if key in seen:
            errors.append(f'{where}: decided twice in this file')
            continue
        seen.add(key)
        review = d.get('review')
        if review not in REVIEWS:
            errors.append(f'{where}: review must be one of {", ".join(REVIEWS)}, got {review!r}')
            continue
        p = props[key]
        if review == 'pending':
            continue
        if p['review'] != 'pending' and not force:
            if p['review'] != review:
                errors.append(f'{where}: already "{p["review"]}"; pass --force to change it')
            continue

        new = copy.deepcopy(p)
        new['review'] = review
        if review == 'reject':
            reason = d.get('reject_reason')
            if not isinstance(reason, str) or not reason.strip():
                errors.append(f'{where}: a reject needs a reject_reason')
                continue
            new['reject_reason'] = ' '.join(reason.split())
        else:
            if 'reject_reason' in d:
                errors.append(f'{where}: reject_reason given on an accept')
            if 'text' in d:
                if not isinstance(d['text'], str):
                    errors.append(f'{where}: text must be a string')
                    continue
                new['text'] = ' '.join(d['text'].split())
            if not new['text'].strip():
                errors.append(f'{where}: accept with no ruling text -- the model proposed none, '
                              'so supply "text" (refresh.sh would otherwise publish empty rows)')
                continue
            if 'cards' in d:
                if not isinstance(d['cards'], list) or not all(isinstance(c, str) for c in d['cards']):
                    errors.append(f'{where}: cards must be a list of names')
                    continue
                canon = [rc.canonical(cards, c) for c in d['cards']]
                bad = [c for c in canon if c not in cards]
                if bad:
                    errors.append(f'{where}: not card names: {", ".join(bad)}')
                    continue
                new['cards'] = list(dict.fromkeys(canon))
            if 'scope' in d:
                if d['scope'] not in SCOPES:
                    errors.append(f'{where}: scope must be card or general')
                    continue
                new['scope'] = d['scope']
            elif new['scope'] not in SCOPES:
                new['scope'] = 'card'
            if 'source_comment' in d:
                t = threads.get(key)
                c = t and {str(c['id']): c for c in t['comments']}.get(str(d['source_comment']))
                if not c:
                    errors.append(f'{where}: comment {d["source_comment"]} is not in this thread')
                    continue
                if c['author'] not in rc.TRUSTED:
                    errors.append(f'{where}: comment {c["id"]} is by {c["author"]}, '
                                  'who is not an official voice')
                    continue
                new.update({
                    'source': f'{c["link"].split("#")[0]}#comment-{c["id"]}',
                    'ruling_id': c['date'][:10].replace('-', ''),
                    'answered_by': c['author'],
                    'answered_on': c['date'][:10],
                    'source_resolved': True,
                })
            # The entry is a ruling now, whatever the model thought, and an empty
            # reject_reason is what every other accepted entry carries.
            new['is_ruling'] = True
            new['reject_reason'] = ''
            if not new['cards']:
                warnings.append(f'{where}: accepted with no cards, so it reaches no card page '
                                'until a predicate is written for it in general_map.py')
            if new['answered_by'] not in rc.TRUSTED:
                errors.append(f'{where}: cited comment is by {new["answered_by"]}; '
                              'give a source_comment from an official answer')
                continue
            # emit_tsv skips an entry whose source is already published, so editing one here
            # (only reachable with --force) changes nothing players see.
            m = re.search(r'#comment-(\d+)', new['source'])
            if m and m.group(1) in applied and any(new[f] != p[f] for f in ('text', 'cards')):
                warnings.append(f'{where}: comment {m.group(1)} is already published, so the next '
                                'refresh will not re-emit this entry; edit rulings.tsv to change '
                                'the live ruling')
        changes.append((key, p, new))

    # Markup the site cannot render is a hard error, but only for what this file touched:
    # the queue's existing state is not this run's business.
    trial = {'proposals': {k: n for k, _, n in changes if n['review'] == 'accept'}}
    for thread, problem in propose.validate(trial):
        errors.append(f'thread {thread}: {problem}')

    if errors:
        raise DecisionError('\n'.join(errors))
    for key, _, new in changes:
        props[key] = new
    return changes, warnings


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('decisions', help='exported decisions file')
    ap.add_argument('--proposals', default=propose.OUT_PATH, help=argparse.SUPPRESS)
    ap.add_argument('--dry-run', action='store_true', help='check and report, write nothing')
    ap.add_argument('--force', action='store_true', help='allow changing decided entries')
    args = ap.parse_args(argv)

    try:
        decisions = load_decisions(args.decisions)
    except (OSError, ValueError, DecisionError) as e:
        print(f'error: {e}', file=sys.stderr)
        return 2
    with open(args.proposals, encoding='utf-8') as f:
        store = json.load(f)
    cards = rc.load_cards()
    threads = {str(t['root']): t for t in rc.load_threads()}

    try:
        changes, warnings = apply(store, decisions, cards, threads, force=args.force,
                                  applied=propose.applied_comment_ids())
    except DecisionError as e:
        print('nothing written; fix these first:', file=sys.stderr)
        for line in str(e).splitlines():
            print(f'  {line}', file=sys.stderr)
        return 1

    for w in warnings:
        print(f'warning: {w}', file=sys.stderr)
    n = {r: sum(1 for _, _, x in changes if x['review'] == r) for r in ('accept', 'reject')}
    left = sum(1 for p in store['proposals'].values() if p['review'] == 'pending')
    verb = 'would set' if args.dry_run else 'set'
    print(f'{verb} {n["accept"]} accept, {n["reject"]} reject; {left} left pending')

    if not args.dry_run and changes:
        save(store, args.proposals)
        print(f'wrote {os.path.relpath(args.proposals)}')

    # The pipeline's own check of what the next refresh would publish. emit_tsv prints the
    # rows refresh.sh appends to rulings.tsv; show them indented so they are not mistaken
    # for this script's output.
    buf, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(err):
        propose.emit_tsv(copy.deepcopy(store), cards)
    print('\nnext refresh.sh would append (propose.py --emit-tsv):')
    for line in (buf.getvalue() + err.getvalue()).rstrip('\n').splitlines():
        print(f'  {line}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
