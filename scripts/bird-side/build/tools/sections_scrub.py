#!/usr/bin/env python3
"""sections_scrub.py: the working notes of the specs without rows of Wikipedia's words. It checks, unless told to write.

A spec holds, beside the statements of its page, notes for the people who keep it: why the page is laid out so (why),
what was weighed and not shown (candidates), what the writer was unsure of (doubts), why a sentence that speaks of a
status is not shown (status_read). A writer quotes the article there. No file of the build but the pinned article may
hold a sentence of Wikipedia's (ruled 5 Dec 2026), so every row of five words or more that a sentence of the bird's
pinned article has too is cut in these notes to its first three words and a mark, as in a reader's note
(tools/sections_readings.py: cut_short). The statements of the page are not touched: they are measured by the generator.

    python3 -I -B tools/sections_scrub.py ["<Scientific name>" …]           says what would change (all specs, or the birds named),
                                                                         and ends with 1 when something would; writes nothing
    python3 -I -B tools/sections_scrub.py --write ["<Scientific name>" …]   writes the specs again where a note changes
    python3 -I -B tools/sections_scrub.py --help                            this text

`--check` may be written and is the same as no flag. Any other word that begins with a dash, and a name that no spec of
the build has, is refused with this text and 2: nothing is read as a bird's name that is none.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'page'))
sys.path.insert(0, HERE)
import sections  # noqa: E402
import sections_readings  # noqa: E402

NOTES = ('why', 'candidates', 'doubts', 'status_read')


def scrubbed(node, rows, count):
    if isinstance(node, str):
        out = sections_readings.cut_short(node, rows)
        count[0] += out != node
        return out
    if isinstance(node, list):
        return [scrubbed(v, rows, count) for v in node]
    if isinstance(node, dict):
        return {k: (v if k in ('on', 'id') else scrubbed(v, rows, count)) for k, v in node.items()}
    return node


def main(check, only=()):
    changed = 0
    for f in sorted(os.listdir(sections.SPECS)):
        if not f.endswith('.json') or (only and f[:-5] not in only):
            continue
        path = os.path.join(sections.SPECS, f)
        with open(path, encoding='utf-8') as fh:
            spec = json.load(fh)
        rows = sections_readings.rows_of(f[:-5])
        count = [0]
        for key in NOTES:
            if key in spec:
                spec[key] = scrubbed(spec[key], rows, count)
        if count[0]:
            changed += count[0]
            print('%-40s %d notes with a row of Wikipedia’s words%s' % (f, count[0], '' if check else ': cut short'))
            if not check:
                with open(path, 'w', encoding='utf-8') as fh:
                    json.dump(spec, fh, indent=1, ensure_ascii=False)
                    fh.write('\n')
    print('%d notes %s' % (changed, 'would change' if check else 'changed'))
    return 1 if check and changed else 0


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
    return main('--write' not in flags, names)


if __name__ == '__main__':
    raise SystemExit(run(sys.argv[1:]))
