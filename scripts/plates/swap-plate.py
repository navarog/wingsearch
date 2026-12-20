#!/usr/bin/env python3
"""Changes a card between its two plates: the better picture, and the plate the card had, which is kept.

    scripts/plates/swap-plate.py <card id>            # the kept plate comes into the pack, and the pack's plate is kept
    scripts/plates/swap-plate.py <card id> --check    # write nothing: say which plate is where, and hold every file to its sum
    scripts/plates/swap-plate.py <card id> --lay <folder> --why "<one sentence>" --when <YYYY-MM-DD>
                                                      # lay a record and its files as the kept side of a card that has none

Where a better picture takes the place of the plate a card has, the plate the card had is kept
whole, so that it can come back: its record under "replaced" in scripts/plates/records.json, byte
for byte the line it was under "plates", with its rows of scripts/plates/fetched.tsv, the lines of
scripts/plates/decisions.json that went with it, and the size and SHA-256 of its picture, of its
larger picture and of each mask; and those files in scripts/plates/replaced/ (<id>.webp,
large/<id>.webp, masks/<id>.<name>.png), which no build copies.

Run on such a card, this script exchanges the two: the card's line under "plates" with the kept
line, the card's rows of the fetch table with the kept rows, the hand review's lines, and the
pictures and masks of the pack with the kept files. Every file is held to its size and SHA-256
before anything is written, and so is every row: the card's own rows on either side are the
rendition and the page that the record of that side names ("fetched"), each by its address and
SHA-256, and no other row of the card. A larger picture or a mask that the plate coming in does
not pin leaves the pack with the plate it belongs to (the import refuses a larger picture that no
record pins). Then it runs scripts/plates/import-plates.py and scripts/plates/plate-boxes.mjs, which
write the credits, the boxes and the frames. Run once it puts the plate the card had back; run
again it puts the better picture back, and the tree is byte for byte what it was. A swap and its
undo are this one path: a new plate goes in by being laid as the kept side (--lay) and exchanged.

Before it writes, the script makes the exchange a second time on its own result, in memory, and
goes on only where that gives the files as they are now: a swap that could not be undone to the
same bytes is not made. The boxes are made by node: where node is not found, the script says so
and writes nothing. Where the import or the boxes fail, or cannot be started, or the script is
stopped from the keyboard while it writes, every file is put back as it was found, and the script
says so. A signal that ends the script at once is not caught: what it had written by then stays.

What does not follow by itself is what the tests and the guides count: a typed list of cards, a
number in a sentence. The commit that swaps a card writes a table of those places,
scripts/plates/replaced/<id>.follows.tsv, a row a place: the file, what the place counts, and how
it reads with the better picture ("better") and with the plate the card had ("had"). After the
exchange this script follows each row that it can follow for certain (the words stand in the file
once, as the row has them; or the number that the row's pattern finds is moved by the row's
difference) and lists every row it could not, with its file, its line where the place is found,
and the words to put there. The folder's README.md has the table's form.

It reads the three files beside it, the kept files and the pack's files of the one card, asks no
server for anything, and runs nothing but the import and the boxes.

    --root <folder>   another tree than this repository, laid out the same way (the tests use it)
"""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]

RECORDS = 'scripts/plates/records.json'
TABLE = 'scripts/plates/fetched.tsv'
DECISIONS = 'scripts/plates/decisions.json'
KEPT = 'scripts/plates/replaced'
PACK = 'src/assets/cards/birds-plates'
MASKS = 'scripts/plates/style/masks'
ASSETS = 'src/assets'
BOXES = 'src/assets/data/plate-boxes.json'
FRAMES = 'src/app/page-plate/plate-frames.json'
# What the import and the boxes write: put back as they were found where either fails.
WRITTEN = ['src/assets/data/plates.json', f'{PACK}/share-alike.txt', 'src/assets/data/extra-assets.json',
           'src/ai-pack/pictures.json', BOXES, FRAMES]

# Which of a card's two plates the kept side holds, in the two words the record uses.
HAD, BETTER = 'the plate the card had', 'the better picture'
OTHER = {HAD: BETTER, BETTER: HAD}
# The fields of a kept entry, in the order they are written, a field a line.
FIELDS = ['holds', 'why', 'when', 'record', 'rows', 'decisions', 'files']
# The sections of decisions.json whose lines go with a record, each line by the card's id.
SECTIONS = ['credit', 'species', 'also', 'regrade']
FOLLOWS_HEAD = ['file', 'kind', 'what', 'better', 'had']


class Stop(Exception):
    """Something is not as the records pin it: nothing was written."""


def sha(data):
    return hashlib.sha256(data).hexdigest()


def pin(data):
    return {'bytes': len(data), 'sha256': sha(data)}


def read(path):
    return path.read_text(encoding='utf-8')


def write(path, text):
    path.write_bytes(text.encode('utf-8'))


# ---- the records' file, as text: a plate a line, and a kept entry a field a line ----

def plate_line(lines, key):
    at = [i for i, line in enumerate(lines) if line.startswith(f' "{key}": ')]
    if len(at) != 1:
        raise Stop(f'{RECORDS}: card {key} has {len(at)} lines under "plates", and one is asked for')
    return at[0]


def body(line, prefix=''):
    return line[len(prefix):-1] if line.endswith(',') else line[len(prefix):]


def replaced_section(lines):
    """The lines of "replaced": the line that opens it and the line that closes it, or None."""
    opens = [i for i, line in enumerate(lines) if line == ' "replaced": {']
    if len(opens) != 1:
        return None
    return opens[0], next(i for i in range(opens[0] + 1, len(lines)) if lines[i] in (' }', ' },'))


def kept_block(lines, key):
    """The lines of the card's kept entry, first and last, or None where it has none."""
    section = replaced_section(lines)
    if section is None:
        return None
    starts = [i for i in range(section[0] + 1, section[1]) if lines[i] == f'  "{key}": {{']
    if not starts:
        return None
    return starts[0], next(i for i in range(starts[0] + 1, section[1] + 1) if lines[i] in ('  }', '  },'))


def others_put_back(lines, key):
    """The other cards under "replaced" whose plate the card had is in the pack now, by their kept entries' own word."""
    section = replaced_section(lines)
    if section is None:
        return []
    found = []
    for i in range(section[0] + 1, section[1] - 1):
        card = re.fullmatch(r'  "(\d+)": \{', lines[i])
        if card and card.group(1) != key and lines[i + 1] == f'   "holds": {json.dumps(BETTER)},':
            found.append(card.group(1))
    return sorted(found, key=int)


def read_block(lines, key, block):
    """The kept entry: each field's value, and the record as the text of its line."""
    inside = lines[block[0] + 1:block[1]]
    if len(inside) != len(FIELDS) or not all(line.startswith(f'   "{name}": ') for line, name in zip(inside, FIELDS)):
        raise Stop(f'{RECORDS}: the kept entry of card {key} does not have its fields a line each, in the order {", ".join(FIELDS)}')
    entry = {}
    for line, name in zip(inside, FIELDS):
        text = body(line, f'   "{name}": ')
        entry[name] = text if name == 'record' else json.loads(text)
    if entry['holds'] not in OTHER:
        raise Stop(f'{RECORDS}: the kept entry of card {key} says "holds": {entry["holds"]!r}, and that is "{HAD}" or "{BETTER}"')
    return entry


def block_lines(key, entry, comma):
    out = [f'  "{key}": {{']
    for name in FIELDS:
        text = entry[name] if name == 'record' else json.dumps(entry[name], ensure_ascii=False)
        out.append(f'   "{name}": {text}' + ('' if name == FIELDS[-1] else ','))
    return out + ['  }' + comma]


# ---- what a record pins of its files ----

def files_of(key, record):
    """The files a record pins, by their names in the kept folder, each with the size and SHA-256 the record has for it."""
    picture = (record.get('edit') or {}).get('picture') or record['picture']
    named = {f'{key}.webp': {'bytes': picture['bytes'], 'sha256': picture['sha256']}}
    if record.get('large'):
        named[f'large/{key}.webp'] = {'bytes': record['large']['bytes'], 'sha256': record['large']['sha256']}
    for mask in ((record.get('edit') or {}).get('masks') or {}).values():
        named[f"masks/{mask['file']}"] = {'sha256': mask['sha256']}
    return named


def place(root, side, name):
    """Where a file stands: in the pack (the pictures' folder, the masks' folder) or in the kept folder."""
    if side == KEPT:
        return root / KEPT / name
    return root / MASKS / name[len('masks/'):] if name.startswith('masks/') else root / PACK / name


def card_files(root, key, side):
    """The card's files on one side, by their names in the kept folder, each read whole."""
    found = {}
    for sub, pattern in (('', rf'{key}\.webp'), ('large/', rf'{key}\.webp'), ('masks/', rf'{key}\.[\w-]+\.png')):
        folder = place(root, side, sub + 'x').parent
        if folder.is_dir():
            found.update({sub + path.name: path.read_bytes() for path in sorted(folder.iterdir())
                          if path.is_file() and re.fullmatch(pattern, path.name)})
    return found


def held_to(where, key, record, files):
    """What is wrong with the files of one side against what its record pins."""
    wanted, found = files_of(key, record), []
    for name, pinned in wanted.items():
        if name not in files:
            found.append(f'{where}: {name} is not there, and the record pins it')
        elif sha(files[name]) != pinned['sha256'] or pinned.get('bytes', len(files[name])) != len(files[name]):
            found.append(f'{where}: {name} is not the file the record pins. It has {len(files[name])} bytes and the SHA-256 {sha(files[name])}; '
                         f'the record pins {pinned.get("bytes", "no size,")} bytes and the SHA-256 {pinned["sha256"]}')
    for name in files:
        if name not in wanted:
            what = 'a larger picture' if name.startswith('large/') else 'a mask' if name.startswith('masks/') else 'a picture'
            found.append(f'{where}: {name} is {what} of card {key} that the record on that side does not pin')
    return found


# ---- the fetch table ----

def rows_held_to(where, key, record, rows):
    """What is wrong with one side's rows of the fetch table against what its record names ("fetched"). The card's own
    rows are its rendition and its page (a leaf of a book has its book's record in the page's place, a row without a
    card that the plates of the book share), each by its address and SHA-256, and no other row of the card."""
    own = [row.split('\t') for row in rows if row.split('\t')[0] == key]
    found, named = [], []
    for what in ('rendition', 'page'):
        if what == 'page' and (record.get('source') or {}).get('name') == 'Internet Archive':
            continue
        pinned = (record.get('fetched') or {}).get(what) or {}
        named.append((what, pinned.get('address'), pinned.get('sha256')))
        if sum(1 for row in own if len(row) == 6 and (row[1], row[2], row[5]) == named[-1]) != 1:
            found.append(f'{where}: no row of card {key} is the {what} that its record names ("fetched.{what}"), '
                         f'by its address and SHA-256 ({pinned.get("address")}, {pinned.get("sha256")})')
    for row in own:
        if len(row) != 6 or (row[1], row[2], row[5]) not in named:
            found.append(f'{where}: a row of card {key} is none that its record names ({" ".join(row[1:3])}, SHA-256 {row[5] if len(row) > 5 else "none"})')
    return found


def quoted_pages(plates, decisions):
    """The addresses of the pages that a record or the hand review quotes, and of the books' records the plates rest on.
    A row without a card stands in the fetch table only while one of these names it (test/plates.test.mjs, "The fetch table")."""
    entries = []
    for plate in plates.values():
        for quotes in (plate.get('read') or {}).values():
            entries += quotes if isinstance(quotes, list) else [quotes]
        for note in plate.get('notes') or []:
            if isinstance(note, dict):
                entries += note.get('quotes') or []
                entries += [note[field] for field in ('list', 'leaf', 'index') if note.get(field)]
    for field, entry in (decisions.get('artists') or {}).items():
        if field != 'about' and isinstance(entry, dict):
            entries += entry.get('read') or []
    pages = {entry.get('in') for entry in entries if isinstance(entry, dict)}
    pages |= {((plate.get('fetched') or {}).get('page') or {}).get('address') for plate in plates.values()
              if (plate.get('source') or {}).get('name') == 'Internet Archive'}
    return pages - {None}


def exchange_rows(key, table, kept_rows, plates_after, decisions_after):
    """The card's rows of the table give way to the kept rows. A row of the card comes in at the place of the row of
    the same kind that leaves. A row without a card (a person's page, say) leaves with the record that alone quotes it,
    and comes in after the row the kept entry names ("after") or after the card's last row. Returns the table's new
    lines and the rows that left, as the kept entry holds them."""
    cells = [line.split('\t') for line in table]
    coming = [row if isinstance(row, str) else row['row'] for row in kept_rows]
    anchors = {row['row']: row.get('after') for row in kept_rows if isinstance(row, dict)}
    for row in coming:
        if row.split('\t')[0] not in (key, '-'):
            raise Stop(f'{TABLE}: a kept row of card {key} is a row of another card ({row.split(chr(9))[0]})')
    quoted = quoted_pages(plates_after, decisions_after)
    stays = {row.split('\t')[2] for row in coming}
    leaving = [i for i, row in enumerate(cells) if i > 0 and len(row) > 2
               and (row[0] == key or (row[0] == '-' and row[2] not in quoted and row[2] not in stays))]
    places, unpaired = {}, []
    for row in coming:
        card, what, address = row.split('\t')[:3]
        if card == '-' and any(len(other) > 2 and other[2] == address for i, other in enumerate(cells) if i not in leaving):
            continue    # the page is in the table already: another record quotes it too
        pair = next((i for i in leaving if cells[i][0] == key and cells[i][1] == what and i not in places), None) if card == key else None
        if pair is None:
            unpaired.append(row)
        else:
            places[pair] = row
    left = [table[i] if i in places else {'row': table[i], 'after': cells[i - 1][2] if len(cells[i - 1]) > 2 else None} for i in leaving]
    out = [places.get(i, line) for i, line in enumerate(table) if i in places or i not in leaving]
    for row in unpaired:
        after = anchors.get(row)
        if after is None:
            mine = [n for n, line in enumerate(out) if line.split('\t')[0] == key]
            at = (mine[-1] if mine else max(n for n, line in enumerate(out) if line)) + 1
        else:
            above = [n for n, line in enumerate(out) if line.split('\t')[2:3] == [after]]
            if len(above) != 1:
                raise Stop(f'{TABLE}: the row that a kept row of card {key} stood after is not in the table ({after})')
            at = above[0] + 1
        out.insert(at, row)
    return out, left


# ---- the hand review's lines ----

def section_span(lines, section):
    """Where a section of decisions.json opens and closes; the lines between hold its entries, an entry a line."""
    opens = [i for i, line in enumerate(lines) if line == f'  "{section}": {{']
    if len(opens) != 1:
        return None
    return opens[0], next(i for i in range(opens[0] + 1, len(lines)) if lines[i] in ('  }', '  },'))


def exchange_decisions(key, lines, kept):
    """The lines of the hand review that go with the card's record give way to the kept ones. Returns the new lines and
    the lines that left: by section, the line as it stands and the key of the entry above it."""
    lines, left = list(lines), {}
    prefix = f'    "{key}": '
    for section in kept:
        if section not in SECTIONS:
            raise Stop(f'{DECISIONS}: the kept entry of card {key} has a line under "{section}", and the lines that go with a record '
                       f'are those under {", ".join(SECTIONS)}')
    for section in SECTIONS:
        span = section_span(lines, section)
        coming = kept.get(section)
        if span is None:
            if coming is not None:
                raise Stop(f'{DECISIONS}: no section "{section}" with an entry a line, and the kept entry of card {key} has a line for it')
            continue
        at = [i for i in range(span[0] + 1, span[1]) if lines[i].startswith(prefix)]
        if len(at) > 1:
            raise Stop(f'{DECISIONS}: card {key} has {len(at)} lines under "{section}"')
        if at:
            i = at[0]
            above = re.match(r'    "([^"]+)": ', lines[i - 1]) if i - 1 > span[0] else None
            left[section] = {'line': body(lines[i]), 'after': above.group(1) if above else None}
            last = i == span[1] - 1
            if coming is not None:
                lines[i] = coming['line'] + ('' if last else ',')
            else:
                del lines[i]
                if last and i - 1 > span[0]:
                    lines[i - 1] = body(lines[i - 1])
        elif coming is not None:
            if coming.get('after') is None:
                i = span[0] + 1
            else:
                above = [n for n in range(span[0] + 1, span[1]) if lines[n].startswith(f'    "{coming["after"]}": ')]
                if len(above) != 1:
                    raise Stop(f'{DECISIONS}: the entry that a kept line of card {key} stood after under "{section}" is not there ({coming["after"]})')
                i = above[0] + 1
            last = i == span[1]
            if last and i - 1 > span[0]:
                lines[i - 1] = body(lines[i - 1]) + ','
            lines.insert(i, coming['line'] + ('' if last else ','))
    return lines, left


# ---- the exchange itself: texts and files in, texts and files out, nothing written ----

def exchange(key, texts, pack, kept):
    """One exchange, in memory. `texts` are the three files as text, `pack` and `kept` the card's files on either side,
    by their names in the kept folder. Returns the texts and the files of both sides as they stand after it, and which
    plate is then in the pack."""
    lines = texts[RECORDS].split('\n')
    at, block = plate_line(lines, key), kept_block(lines, key)
    if block is None:
        raise Stop(f'{RECORDS}: card {key} has no kept plate under "replaced": there is nothing to exchange its plate with')
    entry = read_block(lines, key, block)
    prefix = f' "{key}": '
    going_text, coming_text = body(lines[at], prefix), entry['record']
    going, coming = json.loads(going_text), json.loads(coming_text)
    for whose, record in (("the pack's", going), ('the kept', coming)):
        if not isinstance(record, dict) or not isinstance(record.get('picture'), dict) or 'bird' not in record:
            raise Stop(f'{RECORDS}: {whose} record of card {key} is no record of a plate')
    if coming['bird'] != going['bird']:
        raise Stop(f'{RECORDS}: the kept record of card {key} is of {coming["bird"]}, and the card is {going["bird"]}')

    problems = held_to('the pack', key, going, pack) + held_to(KEPT, key, coming, kept)
    problems += rows_held_to(f'{RECORDS}: "rows" of the kept entry', key, coming, [row if isinstance(row, str) else row['row'] for row in entry['rows']])
    problems += rows_held_to(TABLE, key, going, [row for row in texts[TABLE].split('\n') if row.strip()])
    if set(entry['files']) != set(files_of(key, coming)):
        problems.append(f'{RECORDS}: "files" of the kept entry of card {key} names other files than the kept record pins')
    problems += [f'{KEPT}: {name} is not the file that "files" of the kept entry pins. It has {len(kept[name])} bytes and the SHA-256 {sha(kept[name])}'
                 for name, pinned in entry['files'].items() if name in kept and pinned != pin(kept[name])]
    decisions = json.loads(texts[DECISIONS])
    if key in (decisions.get('held') or {}):
        problems.append(f'{DECISIONS}: card {key} is held back ("held"), and a plate that is held back has no picture in the pack to exchange: '
                        f'take that line out first')
    if any(isinstance(row, dict) and str(row.get('card')) == key for row in (decisions.get('scenes') or {}).get('plates') or []):
        problems.append(f'{DECISIONS}: card {key} has a row under "scenes" (a leaf of a book whose painted scene was left out), '
                        f'and this script does not carry such a row')
    if problems:
        raise Stop('\n'.join(problems))

    everything = json.loads(texts[RECORDS])['plates']
    everything[key] = coming
    decision_lines, left_decisions = exchange_decisions(key, texts[DECISIONS].split('\n'), entry['decisions'])
    table, left_rows = exchange_rows(key, texts[TABLE].split('\n'), entry['rows'], everything, json.loads('\n'.join(decision_lines)))

    kept_after = {'holds': OTHER[entry['holds']], 'why': entry['why'], 'when': entry['when'], 'record': going_text, 'rows': left_rows,
                  'decisions': left_decisions, 'files': {name: pin(pack[name]) for name in files_of(key, going)}}
    lines[at] = prefix + coming_text + (',' if lines[at].endswith(',') else '')
    lines[block[0]:block[1] + 1] = block_lines(key, kept_after, ',' if lines[block[1]].endswith(',') else '')
    after = {RECORDS: '\n'.join(lines), TABLE: '\n'.join(table), DECISIONS: '\n'.join(decision_lines)}
    return after, dict(kept), dict(pack), entry['holds']


# ---- laying a record as the kept side ----

def lay(key, texts, folder, why, when):
    """A record and its files, laid as the kept side of a card that has none. Returns the records' text and the files."""
    lines = texts[RECORDS].split('\n')
    at = plate_line(lines, key)
    if kept_block(lines, key) is not None:
        raise Stop(f'{RECORDS}: card {key} has a kept plate under "replaced" already, and a card keeps one plate')
    section = replaced_section(lines)
    if section is None:
        raise Stop(f'{RECORDS} has no key "replaced"')
    for name in ('record.json', 'rows.tsv'):
        if not (folder / name).exists():
            raise Stop(f'{folder / name} is not there (the record, and its rows of the fetch table, a row a line)')
    record = json.loads(read(folder / 'record.json'))
    if not isinstance(record, dict) or record.get('bird') != json.loads(body(lines[at], f' "{key}": ')).get('bird'):
        raise Stop(f'{folder / "record.json"} is no record of card {key}\'s bird')
    rows = [line for line in read(folder / 'rows.tsv').split('\n') if line.strip()]
    for row in rows:
        if len(row.split('\t')) != 6 or row.split('\t')[0] not in (key, '-'):
            raise Stop(f'{folder / "rows.tsv"}: a row is not six cells of card {key}, or of no card ("-")')
    problems = rows_held_to(str(folder / 'rows.tsv'), key, record, rows)
    if problems:
        raise Stop('\n'.join(problems))
    files = {}
    for name in files_of(key, record):
        if not (folder / name).is_file():
            raise Stop(f'{folder / name} is not there, and the record pins it')
        files[name] = (folder / name).read_bytes()
    problems = held_to(str(folder), key, record, files)
    if problems:
        raise Stop('\n'.join(problems))
    decisions = json.loads(read(folder / 'decisions.json')) if (folder / 'decisions.json').exists() else {}
    entry = {'holds': BETTER, 'why': why, 'when': when, 'record': json.dumps(record, ensure_ascii=False), 'rows': rows,
             'decisions': decisions, 'files': {name: pin(data) for name, data in files.items()}}
    cards = [(i, int(match.group(1))) for i in range(section[0] + 1, section[1])
             for match in [re.fullmatch(r'  "(\d+)": \{', lines[i])] if match]
    later = next((i for i, card in cards if card > int(key)), None)
    if later is None:
        lines[section[1] - 1] += ','
        lines[section[1]:section[1]] = block_lines(key, entry, '')
    else:
        lines[later:later] = block_lines(key, entry, ',')
    return '\n'.join(lines), files


# ---- what follows: the typed places and counted sentences that go with one plate or the other ----

NUMBER = re.compile(r'\d{1,3}(?:,\d{3})+|\d+')


def follows_rows(root, key):
    """The rows of the card's table of what follows, or None where it has no table."""
    path = root / KEPT / f'{key}.follows.tsv'
    if not path.exists():
        return None
    head, *lines = read(path).rstrip('\n').split('\n')
    if head.split('\t') != FOLLOWS_HEAD:
        raise Stop(f'{path}: its first line is not {", ".join(FOLLOWS_HEAD)}')
    rows = []
    for line in lines:
        cells = line.split('\t')
        if len(cells) != 5 or cells[1] not in ('words', 'number'):
            raise Stop(f'{path}: a row is not a file, a kind (words or number) and three cells, each written as a JSON string')
        try:
            rows.append({'file': cells[0], 'kind': cells[1], 'what': json.loads(cells[2]), BETTER: json.loads(cells[3]), HAD: json.loads(cells[4])})
            if cells[1] == 'number':
                re.compile(rows[-1][BETTER])
                int(rows[-1][HAD])
        except (ValueError, re.error) as error:
            raise Stop(f'{path}: a row cannot be read ({error}): {line[:120]}')
    return rows


def line_of(text, at):
    return text.count('\n', 0, at) + 1


def follow(rows, in_the_pack, text_of):
    """Follows each row towards the plate that is in the pack now. `text_of(file)` gives a file's text, or None. Returns
    the new texts by file, a line for every row (followed, as it should be already, or left to follow), and how many
    are left."""
    texts, said, owed = {}, [], 0
    for row in rows:
        file = row['file']
        text = texts[file] if file in texts else text_of(file)
        if text is None:
            said.append(f'  LEFT TO FOLLOW   {file}: the file is not in this tree ({row["what"]})')
            owed += 1
        elif row['kind'] == 'words':
            source, target = row[OTHER[in_the_pack]], row[in_the_pack]
            if text.count(source) == 1 and source != target:
                at = text.index(source)
                texts[file] = text[:at] + target + text[at + len(source):]
                said.append(f'  followed         {file}:{line_of(text, at)}  {row["what"]}')
            elif source not in text and target in text:
                said.append(f'  as it should be  {file}:{line_of(text, text.index(target))}  {row["what"]}')
            else:
                where = f':{line_of(text, text.index(source))}' if source in text else ''
                said.append(f'  LEFT TO FOLLOW   {file}{where}  {row["what"]}: the words do not stand in the file once as the table has them '
                            f'(another change moved them since). To put there: {json.dumps(target, ensure_ascii=False)} '
                            f'where the table has {json.dumps(source, ensure_ascii=False)}')
                owed += 1
        else:
            found = list(re.finditer(row[BETTER], text))
            by = int(row[HAD]) * (1 if in_the_pack == HAD else -1)
            if len(found) != 1 or found[0].re.groups != 1 or not NUMBER.fullmatch(found[0].group(1) or ''):
                said.append(f'  LEFT TO FOLLOW   {file}  {row["what"]}: the pattern {json.dumps(row[BETTER], ensure_ascii=False)} finds the number '
                            f'{len(found)} times, and once is asked for. The number moves by {by:+d}')
                owed += 1
                continue
            was = found[0].group(1)
            now = int(was.replace(',', '')) + by
            new = f'{now:,}' if ',' in was else str(now)
            texts[file] = text[:found[0].start(1)] + new + text[found[0].end(1):]
            said.append(f'  followed         {file}:{line_of(text, found[0].start(1))}  {row["what"]}: {was} -> {new}')
    return texts, said, owed


# ---- the command ----

def write_side(root, key, side, files):
    """One side's files of the card as they are to stand; what the card has there beyond them is taken away."""
    for name in card_files(root, key, side):
        if name not in files:
            place(root, side, name).unlink()
    for name, data in files.items():
        path = place(root, side, name)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


def import_and_boxes(root):
    """Runs the import and the boxes on the tree. Returns what went wrong, or None, and the import's own count."""
    here = root.resolve() == REPO
    command = [sys.executable, '-B', str(HERE / 'import-plates.py')]
    if not here:
        command += ['--records', str(root / RECORDS), '--decisions', str(root / DECISIONS), '--out', str(root / ASSETS)]
    run = subprocess.run(command, capture_output=True, text=True)
    if run.returncode != 0:
        return f'scripts/plates/import-plates.py does not take the tree so:\n{run.stdout}{run.stderr}'.rstrip(), ''
    counts = run.stderr.rstrip()
    command = [shutil.which('node') or 'node', str(HERE / 'plate-boxes.mjs')]
    if not here:
        command += ['--pictures', str(root / PACK), '--boxes', str(root / BOXES), '--frames', str(root / FRAMES)]
    run = subprocess.run(command, capture_output=True, text=True)
    if run.returncode != 0:
        return f'scripts/plates/plate-boxes.mjs failed:\n{run.stdout}{run.stderr}'.rstrip(), counts
    return None, counts


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('card', help="the card's id")
    parser.add_argument('--check', action='store_true', help='write nothing; say which plate is where, and hold every file to its sum')
    parser.add_argument('--lay', type=Path, metavar='FOLDER',
                        help='lay the record of this folder (record.json, rows.tsv, <id>.webp, large/<id>.webp, masks/) as the kept side')
    parser.add_argument('--why', help='with --lay: one sentence that says why the plate the card has gives way')
    parser.add_argument('--when', help='with --lay: the day, as YYYY-MM-DD')
    parser.add_argument('--root', type=Path, default=REPO, help='another tree than this repository, laid out the same way')
    args = parser.parse_args()
    root, key = args.root, args.card
    if not re.fullmatch(r'[1-9]\d*', key):
        sys.exit(f'{key} is no card id')

    try:
        texts = {name: read(root / name) for name in (RECORDS, TABLE, DECISIONS)}
        pack, kept = card_files(root, key, PACK), card_files(root, key, KEPT)
        if args.lay:
            if not (args.why or '').strip() or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', args.when or ''):
                raise Stop('--lay needs --why "<one sentence>" and --when <YYYY-MM-DD>')
            if kept:
                raise Stop(f'{KEPT} holds files of card {key} already: {", ".join(kept)}')
            records, files = lay(key, texts, args.lay, args.why.strip(), args.when)
            write_side(root, key, KEPT, files)
            write(root / RECORDS, records)
            print(f'swap-plate: the record of {args.lay} is laid as the kept side of card {key}, with {len(files)} file(s) in {KEPT}. '
                  f'Nothing of the pack changed; scripts/plates/swap-plate.py {key} brings it in.')
            return
        after, pack_after, kept_after, in_the_pack = exchange(key, texts, pack, kept)
        # The exchange is made again on its own result: it has to give the files as they are now.
        back, pack_back, kept_back, _ = exchange(key, after, pack_after, kept_after)
        differs = [name for name in texts if back[name] != texts[name]] + ["the pack's files"] * (pack_back != pack) + ['the kept files'] * (kept_back != kept)
        if differs:
            raise Stop(f'the exchange of card {key} could not be undone to the same bytes ({", ".join(differs)}): it is not made')
        rows = follows_rows(root, key)
    except Stop as stop:
        sys.exit(f'{stop}\nswap-plate: nothing was written; the tree is as it was found.')

    if args.check:
        print(f'swap-plate: card {key} has {OTHER[in_the_pack]} in the pack, and {in_the_pack} is kept under "replaced" and in {KEPT}. '
              f'Every file and every row of the card is the one its record pins, and an exchange gives these bytes back when it is run again. Nothing was written.')
        return

    # The boxes are made by node. Where it is not found, nothing is begun.
    if shutil.which('node') is None:
        sys.exit('swap-plate: node is not found on the PATH, and scripts/plates/plate-boxes.mjs, which writes the boxes and the frames, '
                 'is run by it.\nswap-plate: nothing was written; the tree is as it was found.')

    # What is written from here on is put back as it was found if the import or the boxes fail or cannot be started,
    # or if the script is stopped from the keyboard on the way. A signal that ends it at once is not caught.
    found = {name: (root / name).read_bytes() if (root / name).exists() else None for name in (*texts, *WRITTEN)}

    def put_back():
        write_side(root, key, PACK, pack)
        write_side(root, key, KEPT, kept)
        for name, data in found.items():
            if data is not None:
                (root / name).write_bytes(data)

    try:
        for name, text in after.items():
            write(root / name, text)
        write_side(root, key, PACK, pack_after)
        write_side(root, key, KEPT, kept_after)
        problem, counts = import_and_boxes(root)
    except BaseException as error:
        put_back()
        sys.exit(f'swap-plate: the exchange of card {key} was stopped on the way ({type(error).__name__}: {error}).\n'
                 f'swap-plate: every file was put back; the tree is as it was found.')
    if problem:
        put_back()
        sys.exit(f'{problem}\nswap-plate: every file was put back; the tree is as it was found.')

    print(f'swap-plate: card {key} has {in_the_pack} in the pack now, and {OTHER[in_the_pack]} is kept under "replaced" and in {KEPT}.')
    print(counts)
    if rows is None:
        print(f'{KEPT}/{key}.follows.tsv is not there: no typed place and no counted sentence is listed for this card. '
              f'Run the data tests (npm run test:data) and follow what they name.')
        return
    texts_after, said, owed = follow(rows, in_the_pack, lambda file: read(root / file) if (root / file).is_file() else None)
    for file, text in texts_after.items():
        write(root / file, text)
    print(f'The typed places and counted sentences that go with {in_the_pack} ({KEPT}/{key}.follows.tsv, {len(rows)} rows):')
    print('\n'.join(said))
    print(f'swap-plate: {len(rows) - owed} place(s) are as they should be, {owed} left to follow by hand. Then: npm run test:data.')
    others = others_put_back(read(root / RECORDS).split('\n'), key)
    if others:
        print(f'swap-plate: the plate the card had is in the pack for card(s) {", ".join(others)} as well. A card\'s table is written for '
              f'that card going back alone: a number that two cards move is right, and a sentence that two cards reword is given '
              f'above in the words for this card alone. Count such a sentence for the cards together where a data test names it.')


if __name__ == '__main__':
    main()
