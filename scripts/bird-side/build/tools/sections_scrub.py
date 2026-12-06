#!/usr/bin/env python3
"""sections_scrub.py [--check]: the working notes of the specs without rows of Wikipedia's words.

A spec holds, beside the statements of its page, notes for the people who keep it: why the page is laid out so (why),
what was weighed and not shown (candidates), what the writer was unsure of (doubts), why a sentence that speaks of a
status is not shown (status_read). A writer quotes the article there. No file of the build but the pinned article may
hold a sentence of Wikipedia's (ruled 5 Dec 2026), so every row of five words or more that a sentence of the bird's
pinned article has too is cut in these notes to its first three words and a mark, as in a reader's note
(tools/sections_readings.py: cut_short). The statements of the page are not touched: they are measured by the generator.

    python3 -I tools/sections_scrub.py [name…]          writes the specs again where a note changes (all, or the birds named)
    python3 -I tools/sections_scrub.py --check [name…]  says what would change, and exits 1 when something would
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


if __name__ == '__main__':
    raise SystemExit(main('--check' in sys.argv, [a for a in sys.argv[1:] if a != '--check']))
