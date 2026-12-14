#!/usr/bin/env python3
"""sections_scrub.py: the working notes of the specs without rows of Wikipedia's words, and without a sentence about how
the work was organised. It checks, unless told to write.

A spec holds, beside the statements of its page, notes for the people who keep it: why the page is laid out so (why),
what was weighed and not shown (candidates), what the writer was unsure of (doubts), why a sentence that speaks of a
status is not shown (status_read). A writer quotes the article there. No file of the build but the pinned article may
hold a sentence of Wikipedia's (ruled 5 Dec 2026), so every row of five words or more that a sentence of the bird's
pinned article has too is cut in these notes to its first three words and a mark, as in a reader's note
(tools/sections_readings.py: cut_short). The statements of the page are not touched: they are measured by the generator.

The second rule. A spec goes where nothing about how the work on the pages was organised may stand, and the hand-over's
check (tools/sections_handover.py, with NOT_ON_A_PAGE=tools/not-on-a-page.txt) names every place that holds a word of
its list. So in the same four kinds of notes every sentence that holds a pattern of tools/not-on-a-page.txt, or of
tools/not-in-a-note.txt beside it (more such words, for the notes alone: the hand-over's check does not read that file),
is cut out, whole, and what is left of the note stays, its sentences joined by one space. Both files are read as the
hand-over's check reads its list: a pattern a line, without regard to capitals, a line that begins with # is none. A
note is cut into sentences as a paragraph of an article is (tools/wikipedia_read.py: sentences_of). An entry of a list
of notes that is left without a sentence goes: a doubt, a candidate with all its words. A candidate is the line that
was weighed (its `say`) with the reason it is not shown (its `why`): a candidate whose `say` is left without a sentence
goes whole, its reason with it, for a reason that stands beside no line says nothing; a candidate whose reason alone is
left without a sentence stays, its line as it was. One entry never goes and is
never left without words: the reason of a "status_read", which the generator reads (a page is not made without it).
Where every sentence of such a reason holds a pattern, nothing of it is cut, the tool says so, and it ends with 1 even
when told to write: the reason is written again by hand. For each cut the tool prints the spec, the kind of note, the
place of the entry as it stands in the spec before anything is cut (“/doubts/4”, “/candidates/2/why”: counted from 0),
which sentence of how many, the patterns it holds and the SHA-256 of the sentence as it was cut. It does not print the
sentence. The statements, the titles, the keys and every other field of the spec keep their bytes, and so does every
page: no page shows a note.

The order: the first rule first, on the note as it stands; the second on what the first left. A pattern that stands
only inside a row of Wikipedia's words goes with the row, and its sentence stays; a spec that the first rule went over
before is cut by the second exactly as a spec that neither went over. Whether a note is out of date no tool can know,
and this one does not try: it knows the words of its two lists and nothing more.

    python3 -I -B tools/sections_scrub.py ["<Scientific name>" …]           says what would change (all specs, or the birds named),
                                                                         and ends with 1 when something would; writes nothing
    python3 -I -B tools/sections_scrub.py --write ["<Scientific name>" …]   writes the specs again where a note changes
    python3 -I -B tools/sections_scrub.py --help                            this text

`--check` may be written and is the same as no flag. Any other word that begins with a dash, and a name that no spec of
the build has, is refused with this text and 2: nothing is read as a bird's name that is none.
"""
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'page'))
sys.path.insert(0, HERE)
import sections  # noqa: E402
import sections_readings  # noqa: E402
import wikipedia_read  # noqa: E402

NOTES = ('why', 'candidates', 'doubts', 'status_read')
NOT_ON_A_PAGE = os.path.join(HERE, 'not-on-a-page.txt')       # the hand-over's list of words about how the work was organised
NOT_IN_A_NOTE = os.path.join(HERE, 'not-in-a-note.txt')       # more such words, for the notes of a spec alone
NOT_READ = ('on', 'id')                                       # the fields of a note that name a sentence or a line, and are no words of the writer
NEEDS_ITS_WORDS = ('status_read',)                            # the kind of note whose words the generator reads: none of its entries goes or is left empty
SECOND = []                                                   # the patterns of the second rule: none until the command line reads the two lists (the checker asks main() for the first rule alone)


def patterns(*files):
    """The patterns of the lists of words, each as tools/sections_handover.py reads the file NOT_ON_A_PAGE names: a pattern a
    line, a line that begins with # is none; read without regard to capitals."""
    out = []
    for path in files:
        with open(path, encoding='utf-8') as f:
            out += [(l.strip(), re.compile(l.strip(), re.I)) for l in f if l.strip() and not l.startswith('#')]
    return out


def without_the_words(note, words):
    """(A note without its sentences that hold a pattern, the sentences cut: which of how many, the sentence, the patterns
    it holds). A note that holds none keeps its bytes."""
    sentences = wikipedia_read.sentences_of(note)
    cut = [(n, len(sentences), s, [p for p, rx in words if rx.search(s)]) for n, s in enumerate(sentences, 1)]
    cut = [c for c in cut if c[3]]
    if not cut:
        return note, []
    gone = {c[0] for c in cut}
    return ' '.join(s for n, s in enumerate(sentences, 1) if n not in gone), cut


def has_words(node):
    if isinstance(node, str):
        return bool(node.strip())
    if isinstance(node, list):
        return any(has_words(v) for v in node)
    if isinstance(node, dict):
        return any(has_words(v) for k, v in node.items() if k not in NOT_READ)
    return False


def scrubbed(node, rows, count, words=(), place='', said=None, keep=False):
    """A note, or the notes under a key, as the two rules leave them. `count` counts the notes that change, and those that
    the first rule changes; `said` takes a line for each sentence the second rule cuts; `keep` is true where an entry may
    not go or be left without words."""
    if isinstance(node, str):
        out = sections_readings.cut_short(node, rows)
        count[1] += out != node
        if words:
            left, cut = without_the_words(out, words)
            if cut and keep and not left.strip():
                said.append(('left', place, 'every sentence holds a word of the lists (%s), and the generator makes no page without a reason here: nothing is cut. '
                             'Write the reason again by hand' % ', '.join(sorted({p for c in cut for p in c[3]}))))
            elif cut:
                said.extend(('cut', place, 'sentence %d of %d holds %s: SHA-256 of what is cut %s' % (
                    n, of, ', '.join(held), hashlib.sha256(text.encode('utf-8')).hexdigest())) for n, of, text, held in cut)
                out = left
        count[0] += out != node
        return out
    if isinstance(node, list):
        out = []
        for i, v in enumerate(node):
            new = scrubbed(v, rows, count, words, '%s/%d' % (place, i), said, keep)
            if words and has_words(v) and not has_words(new):
                said.append(('gone', '%s/%d' % (place, i), 'no sentence is left: the entry goes'))
                continue
            if words and place == '/candidates' and isinstance(v, dict) and has_words(v.get('say')) and not has_words(new.get('say')):
                said.append(('gone', '%s/%d' % (place, i), 'no sentence is left of the line it would say: the candidate goes, its reason with it'))
                continue
            out.append(new)
        return out
    if isinstance(node, dict):
        return {k: (v if k in NOT_READ else scrubbed(v, rows, count, words, '%s/%s' % (place, k), said, keep)) for k, v in node.items()}
    return node


def main(check, only=()):
    """The first rule alone, as the checker asks for it; the second after it when the command line has read the two lists."""
    changed = left = 0
    words = tuple(SECOND)
    for f in sorted(os.listdir(sections.SPECS)):
        if not f.endswith('.json') or (only and f[:-5] not in only):
            continue
        path = os.path.join(sections.SPECS, f)
        with open(path, encoding='utf-8') as fh:
            spec = json.load(fh)
        rows = sections_readings.rows_of(f[:-5])
        count, said = [0, 0], []
        for key in NOTES:
            if key in spec:
                spec[key] = scrubbed(spec[key], rows, count, words, '/' + key, said, key in NEEDS_ITS_WORDS)
        if count[1]:
            print('%-40s %d notes with a row of Wikipedia’s words%s' % (f, count[1], '' if check else ': cut short'))
        for what, place, line in said:
            print('%-40s %s %s: %s%s' % (f, place.split('/')[1], place, line, ': cut' if what == 'cut' and not check else ''))
        left += sum(what == 'left' for what, _, _ in said)
        if count[0]:
            changed += count[0]
            if not check:
                with open(path, 'w', encoding='utf-8') as fh:
                    json.dump(spec, fh, indent=1, ensure_ascii=False)
                    fh.write('\n')
    print('%d notes %s' % (changed, 'would change' if check else 'changed'))
    if left:
        print('%d of the reasons of a status_read hold a word of the lists in every sentence and are not cut: such a reason is written again by hand' % left)
    return 1 if (check and changed) or left else 0


def run(args):
    """The command line: (the exit code, what to say on the way out)."""
    if '--help' in args or '-h' in args:
        print(__doc__.strip())
        return 0
    flags = [a for a in args if a.startswith('-')]
    names = [a for a in args if not a.startswith('-')]
    unknown = [a for a in flags if a not in ('--check', '--write')]
    if unknown or ('--check' in flags and '--write' in flags):
        sys.stderr.write('%s\n\n%s\n' % ('no such flag: ' + ', '.join(unknown) if unknown else '--check and --write: one of the two', __doc__.strip()))
        return 2
    no_spec = [n for n in names if not os.path.isfile(os.path.join(sections.SPECS, n + '.json'))]
    if no_spec:
        sys.stderr.write('no spec in the build of that name: %s (a bird is named as its spec is: "Genus species")\n\n%s\n' % (', '.join(no_spec), __doc__.strip()))
        return 2
    SECOND[:] = patterns(NOT_ON_A_PAGE, NOT_IN_A_NOTE)
    return main('--write' not in flags, names)


if __name__ == '__main__':
    raise SystemExit(run(sys.argv[1:]))
