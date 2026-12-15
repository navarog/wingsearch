#!/usr/bin/env python3
"""lists.py: the lists of the build, each read as the shared list of the first twenty birds with what later
birds added to it, one file a bird, a leaf, a figure, a person or a book.

    python3 -I lists.py          prints each list: the entries of the shared file, the files added, the sum

The shared files are the record of the first twenty and are never written again: tools/books.json,
tools/sources.json, tools/works.json, tools/in/site-cards.json, tools/in/figures.json, tools/in/people.json,
figures/figures-made.json, page/pictures-read.json. What a later bird brings lies beside them:

    tools/in/scans/<volume>/<leaf>.json        a page picture among the sources (tools/scan.py add): one file a leaf.
                                               Where the account on the leaf is signed by another hand than the
                                               work's writer, the record may say so (`account_signed_by`, `signature`:
                                               signed_leaves below).
                                               It joins the volume's `scans` and the list of the sources' files.
    tools/in/cards/<Scientific name>.json      the bird's card as the site's data has it (tools/batch_card.py)
    tools/in/figures/<figure id>.json          a figure's box on its page and who made it (set by eye, by a writer)
    figures/made/<figure id>.json              what tools/figures.py cut for it, with the figure's ground
    tools/in/people/<person id>.json           a maker or a writer, with the year of death and where it was read
    page/pictures-read/<Scientific name>.json  a second reader's verdicts on the lines about a bird's picture
    tools/in/works/<work id>.json              a book's record (author, title, year, imprint), for a new book
    tools/in/volumes/<volume id>.json          a volume of a book, with the files of it that lie among the sources

A file a bird (or a leaf) holds only what the bird's own step gives, and no time of the run: two builders who
take the same step write the same bytes, and two builders who work on different birds never write one file.
An added file may not put another entry in the place of one the shared list has: the loader refuses it and
names the file. Every tool reads a list through this module and nowhere else.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


class ListError(SystemExit):
    """An added file that the lists cannot take."""


_MEMO = {}


def _memo(fn):
    """A list is read once in a run; forget() makes the next call read it anew (after a tool has added a file)."""
    def wrapped(root=ROOT):
        key = (fn.__name__, root)
        if key not in _MEMO:
            _MEMO[key] = fn(root)
        return _MEMO[key]
    wrapped.__name__, wrapped.__doc__ = fn.__name__, fn.__doc__
    return wrapped


def forget():
    _MEMO.clear()


def read_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def write_json(path, doc):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(doc, f, indent=1, ensure_ascii=False)
        f.write('\n')


def added(folder):
    """[(name without .json, path)] of the files added in a folder, in the order of their names; none when it is not there."""
    if not os.path.isdir(folder):
        return []
    return [(f[:-5], os.path.join(folder, f)) for f in sorted(os.listdir(folder)) if f.endswith('.json')]


def _join(shared, more, what):
    """The shared entries with the added ones; an added entry under a name the shared list has is refused."""
    out = dict(shared)
    for key, value, path in more:
        if key in shared:
            raise ListError('%s: %s holds “%s”, which the shared list has already; an added file may not take the place of an '
                            'entry of the shared list' % (what, os.path.relpath(path, ROOT), key))
        if key in out and out[key] != value:
            raise ListError('%s: two added files hold “%s” and do not agree (%s)' % (what, key, os.path.relpath(path, ROOT)))
        out[key] = value
    return out


# ---- the books: works, volumes, the files among the sources, the page pictures

@_memo
def scan_files(root=ROOT):
    """Every added page picture: [(volume, leaf, record, path)]."""
    out = []
    base = os.path.join(root, 'tools', 'in', 'scans')
    if os.path.isdir(base):
        for volume in sorted(os.listdir(base)):
            for name, path in added(os.path.join(base, volume)):
                rec = read_json(path)
                if rec.get('volume') != volume or str(rec.get('leaf')) != name:
                    raise ListError('%s: the file does not name its own volume and leaf' % os.path.relpath(path, root))
                out.append((volume, int(name), rec, path))
    return out


SIGNED_BY, SIGNATURE = 'account_signed_by', 'signature'


@_memo
def signed_leaves(root=ROOT):
    """{(volume, leaf): the id of the person who signed the account that stands on the leaf}, for every added page picture
    whose record says so: `account_signed_by`, the id of a person of the build's people, and `signature`, the words
    that say where on the leaf the signature was read and what it reads. An account within a work may be signed by
    another hand than the work's writer: every credit of a passage of such a leaf names the signer beside the writer
    (page/make.py), and the ground of its words asks for the signer's year of death as it asks for the writer's
    (tools/grounds.py). A signer who is not among the build's people, or for whom no year of death is on record, is
    refused here, and so is a record that does not say where the signature was read. A leaf whose record has neither
    field is credited as before. The people are read where a record names a signer and not before: a copy that keeps
    no list of people (the site's repository keeps none) makes the pages that cite no signed account as it did."""
    people, out = None, {}
    for volume, leaf, rec, path in scan_files(root):
        if SIGNED_BY not in rec and SIGNATURE not in rec:
            continue
        if people is None:
            people = people_doc(root)['people']
        rel, pid = os.path.relpath(path, root), rec.get(SIGNED_BY)
        if not isinstance(pid, str) or pid not in people:
            raise ListError('%s: the account on this leaf is said to be signed by “%s”, and the build’s people (tools/in/people.json, tools/in/people/) '
                            'have no such person: a signer is named by the id of a person whose year of death is on record' % (rel, pid))
        if not isinstance(people[pid].get('died'), int):
            raise ListError('%s: the account on this leaf is said to be signed by %s (“%s”), and no year of death is on record for that person: '
                            'the ground of the account’s words cannot be shown, and no page credits it' % (rel, people[pid].get('name', pid), pid))
        if not isinstance(rec.get(SIGNATURE), str) or not rec[SIGNATURE].strip():
            raise ListError('%s: the record names who signed the account on this leaf (“%s”) and does not say where the signature was read (“%s”)'
                            % (rel, SIGNED_BY, SIGNATURE))
        out[(volume, leaf)] = pid
    return out


@_memo
def volume_files(root=ROOT):
    return [(name, read_json(path), path) for name, path in added(os.path.join(root, 'tools', 'in', 'volumes'))]


@_memo
def works(root=ROOT):
    shared = read_json(os.path.join(root, 'tools', 'works.json'))['works']
    more = [(name, read_json(path), path) for name, path in added(os.path.join(root, 'tools', 'in', 'works'))]
    return _join(shared, more, 'the works')


@_memo
def books(root=ROOT):
    """{volume: its record}, each with `scans` {leaf: the picture's name among the sources}."""
    shared = read_json(os.path.join(root, 'tools', 'books.json'))['books']
    out = _join(shared, [(name, doc['book'], path) for name, doc, path in volume_files(root)], 'the volumes')
    out = {k: dict(v) for k, v in out.items()}
    for volume, leaf, rec, path in scan_files(root):
        if volume not in out:
            raise ListError('%s: no volume “%s” in the lists' % (os.path.relpath(path, root), volume))
        scans = dict(out[volume].get('scans', {}))
        if str(leaf) in shared.get(volume, {}).get('scans', {}):
            raise ListError('the page pictures: %s names leaf %d of %s, whose picture the shared list has already'
                            % (os.path.relpath(path, root), leaf, volume))
        scans[str(leaf)] = rec['file']
        out[volume]['scans'] = dict(sorted(scans.items(), key=lambda kv: int(kv[0])))
    return out


@_memo
def sources(root=ROOT):
    """{name in the sources folder: {url, sha256, bytes, fetched, kind}}: the shared list, the files of added volumes,
    the added page pictures."""
    shared = read_json(os.path.join(root, 'tools', 'sources.json'))['files']
    more = []
    for name, doc, path in volume_files(root):
        more += [(rel, rec, path) for rel, rec in doc.get('files', {}).items()]
    for volume, leaf, rec, path in scan_files(root):
        more.append((rec['file'], {k: rec[k] for k in ('url', 'sha256', 'bytes', 'fetched', 'kind')}, path))
    return _join(shared, more, 'the sources’ files')


# ---- the cards

def card(scientific, root=ROOT):
    """(the bird's card as the site's data has it, where it is from)."""
    shared = read_json(os.path.join(root, 'tools', 'in', 'site-cards.json'))
    path = os.path.join(root, 'tools', 'in', 'cards', scientific + '.json')
    if scientific in shared['cards']:
        if os.path.exists(path):
            raise ListError('the cards: %s holds a card the shared list has already' % os.path.relpath(path, root))
        return shared['cards'][scientific], shared['from']
    if not os.path.exists(path):
        raise ListError('%s: no card in tools/in/site-cards.json and none in tools/in/cards/ (tools/batch_card.py writes it)' % scientific)
    doc = read_json(path)
    if doc.get('scientific') != scientific:
        raise ListError('%s: the file does not name its own bird' % os.path.relpath(path, root))
    return doc['card'], doc['from']


# ---- the figures, their makers, what a reader of pictures found

@_memo
def figure_specs(root=ROOT):
    shared = read_json(os.path.join(root, 'tools', 'in', 'figures.json'))['figures']
    more = [(name, read_json(path), path) for name, path in added(os.path.join(root, 'tools', 'in', 'figures'))]
    return _join(shared, more, 'the figures')


@_memo
def figures_made(root=ROOT):
    shared = read_json(os.path.join(root, 'figures', 'figures-made.json'))
    more = [(name, read_json(path), path) for name, path in added(os.path.join(root, 'figures', 'made'))]
    return _join(shared, more, 'the figures that were cut')


@_memo
def people_doc(root=ROOT):
    """tools/in/people.json whole, its `people` joined with the added persons."""
    doc = dict(read_json(os.path.join(root, 'tools', 'in', 'people.json')))
    more = [(name, read_json(path), path) for name, path in added(os.path.join(root, 'tools', 'in', 'people'))]
    doc['people'] = _join(doc['people'], more, 'the people')
    return doc


@_memo
def pictures_read(root=ROOT):
    """Every verdict of a reader of pictures: the shared list, then each bird's own file."""
    out = list(read_json(os.path.join(root, 'page', 'pictures-read.json'))['readings'])
    shared_figures = set(read_json(os.path.join(root, 'tools', 'in', 'figures.json'))['figures'])
    for name, path in added(os.path.join(root, 'page', 'pictures-read')):
        doc = read_json(path)
        if doc.get('bird') != name:
            raise ListError('%s: the file does not name its own bird' % os.path.relpath(path, root))
        for r in doc['readings']:
            if r['figure'] in shared_figures:
                raise ListError('the readings of pictures: %s holds a reading of “%s”, a figure of the shared list'
                                % (os.path.relpath(path, root), r['figure']))
            out.append(r)
    return out


def main():
    root = ROOT
    def line(what, shared, more, total):
        print('%-44s %4d in the shared list, %3d added, %4d read' % (what, shared, more, total))
    line('works (tools/works.json)', len(read_json(os.path.join(root, 'tools', 'works.json'))['works']),
         len(added(os.path.join(root, 'tools', 'in', 'works'))), len(works()))
    line('volumes (tools/books.json)', len(read_json(os.path.join(root, 'tools', 'books.json'))['books']), len(volume_files()), len(books()))
    shared_scans = sum(len(v.get('scans', {})) for v in read_json(os.path.join(root, 'tools', 'books.json'))['books'].values())
    line('page pictures (scans of tools/books.json)', shared_scans, len(scan_files()), sum(len(v.get('scans', {})) for v in books().values()))
    n = len(read_json(os.path.join(root, 'tools', 'sources.json'))['files'])
    line('files among the sources (tools/sources.json)', n, len(sources()) - n, len(sources()))
    n = len(read_json(os.path.join(root, 'tools', 'in', 'site-cards.json'))['cards'])
    more = added(os.path.join(root, 'tools', 'in', 'cards'))
    for name, _ in more:
        card(name)
    line('cards (tools/in/site-cards.json)', n, len(more), n + len(more))
    n = len(read_json(os.path.join(root, 'tools', 'in', 'figures.json'))['figures'])
    line('figures (tools/in/figures.json)', n, len(figure_specs()) - n, len(figure_specs()))
    n = len(read_json(os.path.join(root, 'figures', 'figures-made.json')))
    line('figures cut (figures/figures-made.json)', n, len(figures_made()) - n, len(figures_made()))
    n = len(read_json(os.path.join(root, 'tools', 'in', 'people.json'))['people'])
    line('people (tools/in/people.json)', n, len(people_doc()['people']) - n, len(people_doc()['people']))
    n = len(read_json(os.path.join(root, 'page', 'pictures-read.json'))['readings'])
    line('readings of pictures (page/pictures-read.json)', n, len(pictures_read()) - n, len(pictures_read()))


if __name__ == '__main__':
    try:
        main()
    except ListError as e:
        print('REFUSED: %s' % e)
        sys.exit(1)
