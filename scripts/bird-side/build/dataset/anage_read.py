#!/usr/bin/env python3
"""anage_read.py: the patterns of the rule (anage_rule.py) as a reader is given them, and the readers' verdicts.

    python3 -I -B dataset/anage_read.py hand --archive <file> --out <folder> [--seed <number>]
    python3 -I -B dataset/anage_read.py take <pattern> yes|no --reason "<the reader's reason>" --round <number> [--seed <number>]
    python3 -I -B dataset/anage_read.py show
    python3 -I -B dataset/anage_read.py fresh

A line that rests on AnAge is written by nobody: it is a pattern, filled with a cell's own number. So a second reader
reads the patterns, not the lines: each pattern once, in a fresh context.

`hand` writes one sheet for each pattern into the folder (<pattern>.txt). A sheet holds the pattern, the name of its
column, and ten lines the rule makes by that pattern from birds' rows of the pinned file, each with the cells it is
made of; nothing else. The ten are drawn by a seed. The command prints the seed, and with --seed it draws the same ten
again. Where a pattern has a place for a second unit in brackets, five of the ten are drawn among the lines that have
one and five among those that have none, as far as the file has them; a pattern with fewer than ten different lines
gives them all, and a pattern by which no row of the file gives a line says so on its sheet.

`take` writes one reader's answer into dataset/anage-patterns-read.json: “yes” is the verdict “true”, “no” the verdict
“false”; with it the reason, the round, the seed of the sheet where it is given, and the SHA-256 of the pattern's
words as they stand today. A verdict counts on those words alone: when a pattern's words change, its verdict is no
verdict (anage_record.read_true), and the record of its lines says “not read yet”.

`show` prints each pattern with what its reading counts for today. `fresh` writes the file again from the rule: every
pattern with its present words and their SHA-256; a verdict stays where it was given on those words, and a pattern
whose words have changed is “not read yet” again.

--file names another file of readings than dataset/anage-patterns-read.json (a test's own).

Standard library only. No request. Nothing of the build's own code is loaded.
"""
import json
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import anage  # noqa: E402
import anage_record  # noqa: E402
import anage_rule  # noqa: E402

LINES_ON_A_SHEET = 10
NOT_READ, TRUE, FALSE = 'not read yet', 'true', 'false'
VERDICT_OF = {'yes': TRUE, 'no': FALSE}
ABOUT = ('The patterns by which a line is made from the cells of a row of AnAge (dataset/anage_rule.py). They are this site’s own wording of what a '
         'column holds, and no line is written in any other way. Each pattern is read once by a second reader in a fresh context, who is given the '
         'pattern, the name of its column and ten lines drawn by a seed, each with the cells it is made of (dataset/anage_read.py hand), and who '
         'answers yes or no with a reason (dataset/anage_read.py take). The test holds every pattern of the rule to the SHA-256 kept here, and every '
         'line of the record to its pattern and its cells. A verdict counts on the words it was given on and on no others (read_sha256): a pattern '
         'whose words have changed since has not been read. While a pattern has no verdict “true” on its present words, the record of a line made '
         'by it says “not read yet”, and the checker of the pages lets no page show such a line.')
SHEET = 'The pattern\n\n    %s\n\nThe column%s\n\n    %s\n\n%s\n'
SHEET_LINES = '%s made by the pattern, each with the cells it is made of\n\n%s'
SHEET_NO_LINE = 'No line: the pinned file has no bird’s row of which the rule makes a line by this pattern.'
NUMBER_WORDS = ('No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten')


def columns_of(pattern):
    """The columns a pattern's figures are read from: the fact's, and for a maturity of one sex that sex's alone."""
    fid = pattern.split('-')[0]
    columns = anage_rule.fact(fid)[3]
    if pattern == 'maturity-female':
        return columns[:1]
    if pattern == 'maturity-male':
        return columns[1:]
    return columns


def cells_of(made, row):
    """The cells a line is made of, as a sheet shows them: every column of the fact (an empty one too: it shapes a
    maturity's words), then those that shape the line or let it stand."""
    fid = made['fact']
    shaping = (anage_rule.ORIGIN, anage_rule.SAMPLE, anage_rule.QUALITY) if fid == 'life' else (anage_rule.QUALITY,)
    return [(c, row[c]) for c in anage_rule.fact(fid)[3] + shaping]


def pools(table):
    """{pattern: the different lines the rule makes by it of the birds' rows, each as (line, its cells in words)}, sorted.
    A line that several rows give stands once, with the cells of one of them (the first in the order of the letters)."""
    out = {name: {} for name in anage_rule.PATTERNS}
    for row in table.birds:
        for _, made in anage_rule.lines(row):
            if made['line'] is not None:
                out[made['pattern']].setdefault(made['line'], set()).add(anage_rule.cells_words(cells_of(made, row)))
    return {name: sorted((line, min(cells)) for line, cells in lines.items()) for name, lines in out.items()}


def drawn(pattern, pool, seed, most=LINES_ON_A_SHEET):
    """Up to `most` lines of a pattern's pool, drawn by the seed. A pattern with a place for a second unit gets half of
    them among the lines with brackets and half among those without, as far as there are such."""
    rng = random.Random('%s %s' % (seed, pattern))
    if '{also}' not in anage_rule.PATTERNS[pattern]:
        return rng.sample(pool, min(most, len(pool)))
    groups = [[l for l in pool if '(' in l[0]], [l for l in pool if '(' not in l[0]]]
    out = []
    for group in groups:
        out += rng.sample(group, min(most // 2, len(group)))
    rest = [l for l in pool if l not in out]
    out += rng.sample(rest, min(most - len(out), len(rest)))
    return out


def sheet(pattern, lines):
    """The words of one sheet: the pattern, its column, the drawn lines with their cells. Nothing else."""
    columns = columns_of(pattern)
    body = '\n'.join('%3d. %s\n     %s' % (n, line, cells) for n, (line, cells) in enumerate(lines, 1))
    count = '%s line%s' % (NUMBER_WORDS[len(lines)], '' if len(lines) == 1 else 's')
    return SHEET % (anage_rule.PATTERNS[pattern], '' if len(columns) == 1 else 's', ', '.join(columns),
                    SHEET_LINES % (count, body) if lines else SHEET_NO_LINE)


def sheets(table, seed):
    """{pattern: its sheet's words} for every pattern of the rule, drawn by the seed."""
    return {name: sheet(name, drawn(name, pool, seed)) for name, pool in pools(table).items()}


def read_file(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def write_file(path, kept):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(kept, f, ensure_ascii=False, indent=1)
        f.write('\n')


def fresh(kept):
    """The file's content made again from the rule: each pattern with its present words; a verdict stays where it was
    given on those words."""
    was = {p.get('pattern'): p for p in kept.get('patterns', [])}
    out = {'about': ABOUT, 'read': kept.get('read', ''), 'patterns': []}
    for name, text in anage_rule.PATTERNS.items():
        old, sha = was.get(name, {}), anage_record.words_sha256(name)
        stays = old.get('verdict') in (TRUE, FALSE) and old.get('read_sha256') == sha
        out['patterns'].append({'pattern': name, 'line': text, 'sha256': sha, 'verdict': old['verdict'] if stays else NOT_READ,
                                'plain': old.get('plain', '') if stays else '', 'round': old.get('round', '') if stays else '',
                                'note': old.get('note', '') if stays else '', 'read_sha256': sha if stays else '',
                                'seed': old.get('seed', '') if stays else ''})
    return out


def take(kept, pattern, answer, reason, round_, seed=''):
    """The file's content with one reader's answer taken in, on the pattern's present words."""
    out = fresh(kept)
    for p in out['patterns']:
        if p['pattern'] == pattern:
            p.update(verdict=VERDICT_OF[answer], round=str(round_), note=' '.join(reason.split()), read_sha256=p['sha256'], seed=str(seed))
    return out


def counts_as(pattern, kept):
    """What a pattern's reading counts for today: “true”, “false” or “not read yet”."""
    p = {x['pattern']: x for x in kept.get('patterns', [])}.get(pattern, {})
    if p.get('verdict') in (TRUE, FALSE) and p.get('read_sha256') == anage_record.words_sha256(pattern):
        return p['verdict']
    return NOT_READ


def main(argv):
    def value(flag):
        return argv[argv.index(flag) + 1] if flag in argv and argv.index(flag) + 1 < len(argv) else None

    flags = [i for i, a in enumerate(argv) if a in ('--archive', '--out', '--seed', '--reason', '--round', '--file')]
    words = [a for i, a in enumerate(argv) if i not in flags and i - 1 not in flags]
    path = value('--file') or anage_record.READINGS
    if not words or words[0] not in ('hand', 'take', 'show', 'fresh'):
        sys.stderr.write(__doc__)
        return 2
    if words[0] == 'hand':
        archive, out, seed = value('--archive'), value('--out'), value('--seed')
        if not (archive and out) or len(words) != 1 or (seed is not None and not seed.isdigit()):
            sys.stderr.write(__doc__)
            return 2
        try:
            table = anage.load(archive, anage.read_pin(), anage_rule.COLUMNS + anage_rule.QUALIFYING)
        except anage.Refused as e:
            print('refused: %s' % e)
            return 1
        seed = seed if seed is not None else str(random.SystemRandom().randrange(10 ** 9))
        os.makedirs(out, exist_ok=True)
        for name, pool in pools(table).items():
            lines = drawn(name, pool, seed)
            with open(os.path.join(out, '%s.txt' % name), 'w', encoding='utf-8') as f:
                f.write(sheet(name, lines))
            print('%-22s %2d lines on its sheet, of %d different lines in the file' % (name, len(lines), len(pool)))
        print('seed %s: %d sheets in %s' % (seed, len(anage_rule.PATTERNS), out))
        return 0
    if words[0] == 'take':
        reason, round_, seed = value('--reason'), value('--round'), value('--seed') or ''
        if len(words) != 3 or words[2] not in VERDICT_OF or not (reason and reason.strip()) or not round_:
            sys.stderr.write(__doc__)
            return 2
        if words[1] not in anage_rule.PATTERNS:
            print('refused: the rule has no pattern “%s”; its patterns are: %s' % (words[1], ', '.join(anage_rule.PATTERNS)))
            return 1
        write_file(path, take(read_file(path), words[1], words[2], reason, round_, seed))
        print('the pattern “%s”: %s (round %s), on the words it has today' % (words[1], VERDICT_OF[words[2]], round_))
        return 0
    if len(words) != 1:
        sys.stderr.write(__doc__)
        return 2
    kept = read_file(path)
    if words[0] == 'fresh':
        write_file(path, fresh(kept))
        kept = read_file(path)
    said = [counts_as(name, kept) for name in anage_rule.PATTERNS]
    for name, word in zip(anage_rule.PATTERNS, said):
        print('%-22s %s' % (name, word))
    print('%d patterns: %d true, %d false, %d not read yet' % (len(said), said.count(TRUE), said.count(FALSE), said.count(NOT_READ)))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
