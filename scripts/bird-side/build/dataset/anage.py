#!/usr/bin/env python3
"""anage.py: reads a pinned data set that a bird's page may rest on (AnAge), and holds it to its pin.

    python3 -I -B dataset/anage.py check --archive <file> [--legal <file>] [--download <file>]
                                              exit 1, naming everything in which the file is not the pinned one
    python3 -I -B dataset/anage.py row --archive <file> "<Genus species>"
                                              the row of that name with its cells, or why there is none

The data set is one archive, downloaded once. It is in no folder of the build: its place is given by an argument.
The pin (dataset/anage.pin.json) keeps the address of the file and of the page that offers it, the time of each
request, the bytes and the SHA-256 of the archive and of each member, the release's own name and date, the licence
with the page and the line that state it, and what the host asks as a credit. This tool

  refuses    an archive of other bytes, a member of other bytes, a member the pin does not name, a release note that
             names another build or another day, and a table that is not of the shape the pin names;
  finds      a bird's row: the row of class Aves whose Genus and Species together are the name, letter for letter.
             No row, no fact: a name of three words, a name under another genus and two rows for one name give none.
             The row's common name is not looked at.

`nearest` gives a lead for a name without a row (the species' row of a name of three words, the same species word
under another genus, the nearest spelling). A lead is for a list that a person reads; no tool of the build uses it.

The two pages of the host that state the licence and offer the file are held the same way when their places are
given (--legal, --download): bytes, SHA-256, and the pinned sentence at the pinned line.

Standard library only. No request. Nothing of the build's own code is loaded.
"""
import difflib
import hashlib
import html
import io
import json
import os
import re
import sys
import zipfile
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
PIN = os.path.join(HERE, 'anage.pin.json')

FOUND, NO_ROW, TWO_ROWS, THREE_WORDS, NOT_A_NAME = 'found', 'no row', 'two rows', 'three words', 'not a name of two words'


class Refused(Exception):
    """The file is not the pinned one, or a line does not stand in it."""


def read_pin(path=PIN):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def read_bytes(path):
    with open(path, 'rb') as f:
        return f.read()


# ---- the archive ----
def bytes_problems(data, pin):
    """What is wrong with the archive's bytes, as sentences; nothing when it is the pinned archive."""
    out = []
    want = pin['file']
    if len(data) != want['bytes']:
        out.append('the archive has %d bytes, the pinned one %d' % (len(data), want['bytes']))
    if sha256(data) != want['sha256']:
        out.append('the archive’s SHA-256 is %s, the pinned one’s %s' % (sha256(data), want['sha256']))
    return out


def members(data, pin):
    """{name: bytes} of the archive's members, each held to the pin. Refused when one differs or is not named."""
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            names = z.namelist()
            got = {n: z.read(n) for n in names}
    except (zipfile.BadZipFile, zlib.error, OSError, ValueError) as e:
        raise Refused('the archive cannot be read (%s: %s)' % (type(e).__name__, e))
    if sorted(names) != sorted(pin['members']):
        raise Refused('the archive holds %s, the pin names %s' % (', '.join(sorted(names)) or 'nothing', ', '.join(sorted(pin['members']))))
    for name, want in sorted(pin['members'].items()):
        if len(got[name]) != want['bytes'] or sha256(got[name]) != want['sha256']:
            raise Refused('the member %s is not the pinned one (%d bytes, SHA-256 %s)' % (name, len(got[name]), sha256(got[name])))
    return got


# ---- the release ----
def release_of(note):
    """What the release note inside the archive says of itself: its title, the build, the day, the number of entries."""
    text = note.decode('utf-8', 'replace')
    title = re.search(r'<title>\s*(.*?)\s*</title>', text, re.S | re.I)
    title = ' '.join(title.group(1).split()) if title else ''
    m = re.fullmatch(r'(AnAge Build (\d+)): Release Notes', title)
    date = re.search(r'Release date:\s*</strong>\s*([^<]*?)\s*<', text, re.I)
    entries = re.search(r'Number of entries:\s*</strong>\s*([^<]*?)\s*<', text, re.I)
    return {'title': title, 'name': m.group(1) if m else '', 'build': m.group(2) if m else '',
            'date': ' '.join(date.group(1).split()) if date else '', 'entries': ' '.join(entries.group(1).split()) if entries else '',
            'text': ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', text)).split())}


MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']


def day_of(date_as_given):
    """“July 3, 2023” as 2023-07-03; '' when the words are of another form."""
    m = re.fullmatch(r'([A-Z][a-z]+) (\d{1,2}), (\d{4})', date_as_given)
    if not m or m.group(1) not in MONTHS:
        return ''
    return '%s-%02d-%02d' % (m.group(3), MONTHS.index(m.group(1)) + 1, int(m.group(2)))


def release_problems(note, pin):
    said, want, out = release_of(note), pin['release'], []
    for key, mine in (('title', 'title_there'), ('name', 'name'), ('build', 'build'), ('date', 'date_as_given'), ('entries', 'entries_as_given')):
        if said[key] != want[mine]:
            out.append('the release note says “%s” where the pin has “%s” (%s)' % (said[key], want[mine], mine))
    if day_of(want['date_as_given']) != want['day']:
        out.append('the pin’s day %s is not the day of “%s”' % (want['day'], want['date_as_given']))
    if want['says_of_the_keys'] not in said['text']:
        out.append('the release note does not hold the pinned sentence on its keys')
    return out


# ---- the table ----
class Table:
    """The rows of the pinned table: header, rows (each a dict by column name), by_key, and the birds by their name."""

    def __init__(self, header, rows, pin):
        self.header, self.rows, self.pin = header, rows, pin
        key = pin['table']['key']
        self.by_key = {}
        for r in rows:
            self.by_key.setdefault(r[key], []).append(r)
        birds = pin['table']['birds']
        self.birds = [r for r in rows if r.get(birds['column']) == birds['value']]
        self.by_name = {}
        for r in self.birds:
            self.by_name.setdefault(name_of(r), []).append(r)

    def row(self, key):
        """The one row of that key, or None."""
        found = self.by_key.get(key, [])
        return found[0] if len(found) == 1 else None


def name_of(row):
    return '%s %s' % (row['Genus'], row['Species'])


def parse(member, pin):
    """The table as it stands in the member's bytes. A cell is kept letter for letter; nothing is trimmed."""
    shape = pin['table']
    try:
        text = member.decode(shape['encoding'])
    except UnicodeDecodeError as e:
        raise Refused('the table is not %s (%s)' % (shape['encoding'], e))
    lines = text.split(shape['line_end'])
    while lines and lines[-1] == '':
        lines.pop()
    header = lines[0].split(shape['separator']) if lines else []
    rows = []
    for n, line in enumerate(lines[1:], 2):
        cells = line.split(shape['separator'])
        if len(cells) != len(header):
            raise Refused('line %d of the table has %d cells, its first line %d' % (n, len(cells), len(header)))
        rows.append(dict(zip(header, cells)))
    return Table(header, rows, pin)


def shape_problems(table, pin, columns=()):
    """What the table is not, of what the pin says it is; `columns` are names that must be among its columns."""
    shape, out = pin['table'], []
    if len(table.header) != shape['columns'] or len(set(table.header)) != len(table.header):
        out.append('the table has %d columns (%d different names), the pin says %d' % (len(table.header), len(set(table.header)), shape['columns']))
    if not table.header or table.header[0] != shape['key']:
        out.append('the first column is not %s' % shape['key'])
    if len(table.rows) != shape['rows']:
        out.append('the table has %d rows, the pin says %d' % (len(table.rows), shape['rows']))
    twice = sorted(k for k, found in table.by_key.items() if len(found) > 1)
    if twice:
        out.append('%d keys stand in more than one row (the first: %s)' % (len(twice), twice[0]))
    if len(table.birds) != shape['birds']['rows']:
        out.append('the table has %d rows of %s %s, the pin says %d' % (len(table.birds), shape['birds']['column'], shape['birds']['value'], shape['birds']['rows']))
    for c in list(columns) + ['Genus', 'Species', shape['birds']['column']]:
        if c not in table.header:
            out.append('the table has no column “%s”' % c)
    return out


def load(path, pin=None, columns=()):
    """The pinned table, read where the archive lies. Refused, with every reason, when it is not the pinned file."""
    pin = pin or read_pin()
    data = read_bytes(path)
    bad = bytes_problems(data, pin)
    if bad:
        raise Refused('; '.join(bad))
    got = members(data, pin)
    bad = release_problems(got[pin['release']['read_in']], pin)
    if bad:
        raise Refused('; '.join(bad))
    table = parse(got[pin['table']['member']], pin)
    bad = shape_problems(table, pin, columns)
    if bad:
        raise Refused('; '.join(bad))
    return table


# ---- a bird's row ----
def row_for(table, name):
    """(row, why): the row of class Aves whose Genus and Species together are the name, letter for letter; else None
    and why not (NO_ROW, TWO_ROWS, THREE_WORDS, NOT_A_NAME). Nothing is guessed."""
    words = name.split(' ')
    if len(words) == 3 and all(words):
        return None, THREE_WORDS
    if len(words) != 2 or not all(words):
        return None, NOT_A_NAME
    found = table.by_name.get(name, [])
    if len(found) == 1:
        return found[0], FOUND
    return None, (TWO_ROWS if found else NO_ROW)


def stem(word):
    """A species word without its Latin ending, to see “caeruleus” and “caerulea” as one."""
    for end in ('ensis', 'ense', 'orum', 'arum', 'us', 'um', 'is', 'ii', 'ae', 'a', 'e', 'i'):
        if word.endswith(end) and len(word) - len(end) >= 3:
            return word[:-len(end)]
    return word


def nearest(table, name):
    """A lead for a name without a row, for a person to read: {'key', 'name', 'common', 'how'} or None. Never a match."""
    words = name.split(' ')

    def lead(row, how):
        return {'key': row[table.pin['table']['key']], 'name': name_of(row), 'common': row.get('Common name', ''), 'how': how}

    if len(words) == 3:
        found = table.by_name.get(' '.join(words[:2]), [])
        if len(found) == 1:
            return lead(found[0], 'the row of the first two words of the name')
        words = words[:2]
    if len(words) != 2:
        return None
    genus, species = words
    same_word = sorted((r for r in table.birds if r['Species'] == species and r['Genus'] != genus), key=name_of)
    if same_word:
        return lead(same_word[0], 'the same species word under another genus' + (' (the first of %d)' % len(same_word) if len(same_word) > 1 else ''))
    same_stem = sorted((r for r in table.birds if r['Genus'] == genus and stem(r['Species']) == stem(species)), key=name_of)
    if same_stem:
        return lead(same_stem[0], 'the same genus, the species word with another ending')
    other_stem = sorted((r for r in table.birds if stem(r['Species']) == stem(species) and len(stem(species)) >= 5), key=name_of)
    if other_stem:
        return lead(other_stem[0], 'another genus, the species word with another ending' + (' (the first of %d)' % len(other_stem) if len(other_stem) > 1 else ''))
    wanted, best = '%s %s' % (genus, species), None
    for r in table.birds:
        m = difflib.SequenceMatcher(None, wanted, name_of(r), autojunk=False)
        if m.real_quick_ratio() < 0.6 or m.quick_ratio() < 0.6:
            continue
        score = (round(m.ratio(), 3), name_of(r))
        if best is None or score[0] > best[0][0] or (score[0] == best[0][0] and score[1] < best[0][1]):
            best = (score, r)
    if best and best[0][0] >= 0.6:
        return lead(best[1], 'the nearest spelling (%.2f of the letters shared)' % best[0][0])
    return None


# ---- the two pages of the host ----
def text_of_line(page, n):
    """The text of line n (from 1) of a page of the host, without its tags, its spaces closed up."""
    lines = page.decode('utf-8', 'replace').split('\n')
    if not 1 <= n <= len(lines):
        return ''
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', '', lines[n - 1])).split())


def page_problems(page, want, sentences, what):
    out = []
    if len(page) != want['bytes'] or sha256(page) != want['sha256']:
        return ['%s is not the pinned page (%d bytes, SHA-256 %s)' % (what, len(page), sha256(page))]
    said = text_of_line(page, want['line'])
    for s in sentences:
        if s not in said:
            out.append('%s: line %d does not hold the pinned sentence that begins “%s”' % (what, want['line'], ' '.join(s.split()[:6])))
    return out


def terms_problems(pin, legal, download):
    """What the two pages given are not, of what the pin says of them: the licence's sentence, what the host asks as a
    credit, and the sentences with which the file is offered."""
    lic, asks = pin['licence']['stated_at'], pin['credit']['the_host_asks']
    out = page_problems(legal, lic, [lic['sentence']], 'the page that states the licence')
    if not out:
        if asks['url'] != lic['url']:
            out.append('the pin reads the host’s wish for a credit on another page than the licence')
        out += page_problems(legal, dict(lic, line=asks['line']), asks['sentences'], 'the page that states the licence')
        if lic['links_there'] not in legal.decode('utf-8', 'replace').split('\n')[lic['line'] - 1]:
            out.append('the licence’s line does not link %s' % lic['links_there'])
    out += page_problems(download, pin['offered_by'], pin['offered_by']['sentences'], 'the page that offers the file')
    return out


def copyright_problems(pin, legal):
    """What the page that states the licence does not say of what the pin keeps on the copyright: the host's own
    sentences that the data sheets are copyrighted, by whom, and that the licence says which rights are kept."""
    lic, held = pin['licence']['stated_at'], pin['licence'].get('copyright')
    if not held:
        return ['the pin does not keep the host’s sentences on its copyright']
    out = []
    if held.get('url') != lic['url']:
        out.append('the pin reads the host’s copyright on another page than the licence')
    out += page_problems(legal, dict(lic, line=held['line']), held['sentences'], 'the page that states the licence')
    if not held.get('holder') or not any(held['holder'] in s for s in held['sentences']):
        out.append('the holder the pin names is in none of the sentences it keeps')
    return out


# ---- the command ----
def main(argv):
    def value(flag):
        return argv[argv.index(flag) + 1] if flag in argv and argv.index(flag) + 1 < len(argv) else None

    archive = value('--archive')
    if not argv or argv[0] not in ('check', 'row') or not archive:
        sys.stderr.write(__doc__)
        return 2
    pin = read_pin()
    if argv[0] == 'check':
        bad = []
        try:
            table = load(archive, pin)
            print('the archive is the pinned one: %d bytes, %s, %d rows, %d of them birds' % (
                pin['file']['bytes'], pin['release']['name'], len(table.rows), len(table.birds)))
        except Refused as e:
            bad.append(str(e))
        legal, download = value('--legal'), value('--download')
        if legal and download:
            more = terms_problems(pin, read_bytes(legal), read_bytes(download)) + copyright_problems(pin, read_bytes(legal))
            bad += more
            if not more:
                print('the licence and what the host asks as a credit stand where the pin says (%s, read on %s)' % (pin['licence']['name'], pin['licence']['terms_read']))
        elif legal or download:
            bad.append('give both pages or neither (--legal, --download)')
        for b in bad:
            print('refused: %s' % b)
        return 1 if bad else 0
    try:
        table = load(archive, pin)
    except Refused as e:
        print('refused: %s' % e)
        return 1
    name = argv[-1]
    row, why = row_for(table, name)
    if row is None:
        print('%s: %s' % (name, why))
        return 1
    for column in table.header:
        print('%-34s %s' % (column, row[column]))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
