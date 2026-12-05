#!/usr/bin/env python3
"""Holds the records to the files they were read from.

    scripts/plates/check-fetched.py <folder>

<folder> is wherever the fetched files are kept: every file under it is looked at, and a file is
known by its SHA-256, not by its name. The files themselves are not in the repository. What is in
it is scripts/plates/fetched.tsv, one row for every file that was fetched: its address, the time
of the request, its size and its SHA-256.

For every row this script finds the file with that size and hash. For every plate's record it then
looks up each thing the record says it read ("read" in records.json): the words have to be in the
text of the page the entry names, which is the plate's own file page unless the entry gives the
address of another fetched page under "in". The same goes for the words of the hand review
(decisions.json): the years of death under "artists" and the reason of a plate under "held".

It reads those three files and the folder, asks no server for anything, and writes nothing. It ends
with an error when a file is missing or a quoted word is not on its page.

The text of a page is what a reader sees and the words of its tooltips (the "title" of a link:
Wikimedia Commons puts a person's life dates there). Words are compared with every space taken out,
because a page breaks its lines where it likes.
"""
import hashlib
import html
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
COLUMNS = ['card_id', 'what', 'address', 'log_time_utc', 'bytes', 'sha256']


def page_words(raw):
    """The words of a page: its text without the markup, then the words of its tooltips."""
    page = raw.decode('utf-8', 'replace')
    page = re.sub(r'(?is)<(script|style)\b.*?</\1\s*>', ' ', page)
    tooltips = re.findall(r'(?is)\stitle="([^"]*)"', page)
    return html.unescape(re.sub(r'(?s)<[^>]*>', ' ', page) + ' ' + ' '.join(tooltips))


def squash(words):
    """Words without spaces and without the marks that say which way text runs."""
    return re.sub(r'[\s\u200b\u200e\u200f\u2060\ufeff]+', '', words)


def rows(path=HERE / 'fetched.tsv'):
    lines = path.read_text().split('\n')
    if lines[0].split('\t') != COLUMNS:
        sys.exit(f'{path.name}: the first line is not {COLUMNS}')
    return [dict(zip(COLUMNS, line.split('\t'))) for line in lines[1:] if line]


def quotes(records, decisions):
    """Every (who says it, address of the page, words) the records and the hand review quote."""
    for key, record in records.items():
        page = record['fetched']['page']['address']
        for name, entries in (record.get('read') or {}).items():
            for entry in entries:
                yield f'{key} read.{name}', entry.get('in', page), entry['words']
    for field, entry in decisions.get('artists', {}).items():
        if isinstance(entry, dict):
            for person in entry.get('read', []):
                if 'in' in person:
                    yield f'decisions.json artists {field!r}', person['in'], person['words']
    for key, entry in decisions.get('held', {}).items():
        if isinstance(entry, dict) and 'words' in entry:
            yield f'decisions.json held {key}', records[key]['fetched']['page']['address'], entry['words']


def main():
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_dir():
        sys.exit(__doc__.split('\n\n')[1].strip() + '   (the folder that holds the fetched files)')
    table = rows()
    records = json.loads((HERE / 'records.json').read_text())['plates']
    decisions = json.loads((HERE / 'decisions.json').read_text())

    # A file is hashed only if a row has its size.
    sizes = {int(row['bytes']) for row in table}
    found = {}
    for path in Path(sys.argv[1]).rglob('*'):
        if path.is_file() and not path.is_symlink() and path.stat().st_size in sizes:
            found.setdefault(hashlib.sha256(path.read_bytes()).hexdigest(), path)

    problems = []
    by_address = {}
    for row in table:
        path = found.get(row['sha256'])
        if path is None:
            problems.append(f"{row['address']}: no file of {row['bytes']} bytes with SHA-256 {row['sha256']}")
        elif row['what'] != 'rendition':
            by_address[row['address']] = path

    words_of, checked = {}, 0
    for who, address, words in quotes(records, decisions):
        if address not in by_address:
            if not any(row['address'] == address and row['what'] != 'rendition' for row in table):
                problems.append(f'{who}: {address} is not a page of fetched.tsv')
            continue
        if address not in words_of:
            words_of[address] = squash(page_words(by_address[address].read_bytes()))
        checked += 1
        if squash(words) not in words_of[address]:
            problems.append(f'{who}: the page does not say {words!r} ({address})')

    if problems:
        sys.exit('\n'.join(problems) + f'\n{len(problems)} problem(s).')
    print(f'{len(table)} files are there with the size and SHA-256 of their rows; '
          f'{checked} quoted passages are on the pages they name.')


if __name__ == '__main__':
    main()
