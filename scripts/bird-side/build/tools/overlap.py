#!/usr/bin/env python3
"""overlap.py: how close a line of a page stands to the words of the Wikipedia revision it cites.

    measure(line, sentences) -> {'run': n, 'run_words': '…', 'run_in': id, 'share': 0.0–1.0, 'in_order': 0.0–1.0, 'close': bool}

The measure is of shared runs of words. Both texts are cut into words (letters and digits, lower case; a number
with its commas and points is one word; marks and quotes are dropped). Then, against every sentence of the
revision, one by one:

    run     the longest row of words that the line and one sentence have in common, in the same order, unbroken
    share   the part of the line's words that lie inside rows of SHARE_RUN words or more shared with one sentence
            (the best sentence counts)
    in_order the part of the line's words that stand in one sentence in the same order, with other words between
            them or not (the longest common subsequence; the best sentence counts)

A line is CLOSE to Wikipedia when run >= RUN_LIMIT, or share >= SHARE_LIMIT, or the line has IN_ORDER_FROM words
or more and in_order >= IN_ORDER_LIMIT. A close line is written again, or it is shown as Wikipedia's own words:
in a block marked "Wikipedia, CC BY-SA 4.0" with a link to the revision.

Why these numbers. Short facts cannot avoid short shared rows: a place's name ("the Western Ghats"), a span
("42 to 46 days"), a plain phrase ("at dawn and dusk") are three or four words. Five words in a row is where
the lines of the first three pages began to be Wikipedia's phrasing and not only its fact (RULES-SECTIONS.md
shows three lines on each side). The share catches a line pieced together from several shorter rows. The third
measure catches what the two cannot: a line that walks through its sentence word by word and swaps a few words
on the way, so that no row is long ("It regularly comes back to the same roost for months" was such a first
wording: 7 of its 10 words stand in its sentence in the same order, and no shared row is longer than 3; the
sentence is the second of "Behaviour" in the Sri Lanka Frogmouth's article). Small words are shared
by any two sentences, so the limit is high and holds only for lines of eight words or more; on the three pages
the two lines at 0.70 and over were written again and the next stood at 0.67.
"""
import html.parser
import re

RUN_LIMIT = 5        # a shared row of this many words, or more, makes a line close
SHARE_RUN = 3        # rows of at least this many words count towards the share
SHARE_LIMIT = 0.6    # this part of the line's words inside such rows, or more, makes a line close
IN_ORDER_FROM = 8    # lines of at least this many words are held to the third measure
IN_ORDER_LIMIT = 0.7 # this part of the line's words in one sentence, in the sentence's order, or more, makes a line close

A_SENTENCE_FROM = 5  # a sentence of an article with this many words or more is looked for whole on its bird's page


def words(text):
    text = text.lower().replace('’', "'").replace('‑', '-')
    return re.findall(r"\d[\d,.]*\d|\d|[a-zà-ÿāēīōū]+(?:'[a-z]+)?", text)


def _runs(a, b):
    """Every maximal common row of words between a and b: (start in a, length)."""
    out = []
    prev = [0] * (len(b) + 1)
    for i in range(1, len(a) + 1):
        cur = [0] * (len(b) + 1)
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                cur[j] = prev[j - 1] + 1
        for j in range(1, len(b) + 1):
            # a row ends here when it cannot be made longer
            if cur[j] and (i == len(a) or j == len(b) or a[i] != b[j]):
                out.append((i - cur[j], cur[j]))
        prev = cur
    return out


def _in_order(a, b):
    """How many words of a stand in b in the same order (the longest common subsequence)."""
    prev = [0] * (len(b) + 1)
    for x in a:
        cur = [0]
        for j, y in enumerate(b, 1):
            cur.append(prev[j - 1] + 1 if x == y else max(prev[j], cur[j - 1]))
        prev = cur
    return prev[-1]


def measure(line, sentences):
    """`sentences`: {id: text}. The measure of the line against all of them."""
    a = words(line)
    best = {'run': 0, 'run_words': '', 'run_in': '', 'share': 0.0, 'in_order': 0.0}
    if not a:
        return dict(best, close=False, words=0)
    for sid, text in sentences.items():
        b = words(text)
        runs = _runs(a, b)
        if not runs:
            continue
        start, n = max(runs, key=lambda r: r[1])
        if n > best['run']:
            best.update(run=n, run_words=' '.join(a[start:start + n]), run_in=sid)
        covered = set()
        for s, k in runs:
            if k >= SHARE_RUN:
                covered.update(range(s, s + k))
        share = len(covered) / len(a)
        if share > best['share']:
            best['share'] = share
        best['in_order'] = max(best['in_order'], _in_order(a, b) / len(a))
    best['share'] = round(best['share'], 2)
    best['in_order'] = round(best['in_order'], 2)
    best['close'] = best['run'] >= RUN_LIMIT or best['share'] >= SHARE_LIMIT or (len(a) >= IN_ORDER_FROM and best['in_order'] >= IN_ORDER_LIMIT)
    best['words'] = len(a)
    return best


def sentences_from(sentences, at_least=A_SENTENCE_FROM):
    """The places of the sentences of an article (wikipedia_read.read: 'sentences') that have this many words or more, in
    the article's order: the ones the checker looks for whole on the bird's page. The pin says how many there are."""
    return [sid for sid, s in sentences.items() if len(words(s['text'])) >= at_least]


class _Plain(html.parser.HTMLParser):
    """The text of a piece of HTML as a parser reads it: what stands between the tags, entities read. A tag ends where
    the markup ends it, not at the first “>” (an attribute may hold one: <abbr title="a > b">). What a <sup>, a <style>
    or a <script> holds is left out, to the end tag that closes it."""
    LEFT_OUT = ('sup', 'style', 'script')

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.text, self.left_out, self.depth = [], None, 0

    def handle_starttag(self, tag, attrs):
        if self.left_out is None and tag in self.LEFT_OUT:
            self.left_out, self.depth = tag, 1
        elif tag == self.left_out:
            self.depth += 1

    def handle_startendtag(self, tag, attrs):          # <sup/>: it holds nothing
        pass

    def handle_endtag(self, tag):
        if tag == self.left_out:
            self.depth -= 1
            if not self.depth:
                self.left_out = None

    def handle_data(self, data):
        if self.left_out is None:
            self.text.append(data)


def one_space(text):
    return re.sub(r'\s+', ' ', text.replace('\u00a0', ' ')).strip()


def plain(markup):
    """The words of a piece of HTML, as a reader of the bytes finds them without the reader of articles
    (wikipedia_read.py): notes of references and what is hidden taken out, tags dropped, entities read, spaces made
    one. The markup is read by a parser, not by a pattern."""
    p = _Plain()
    p.feed(markup)
    p.close()
    return one_space(''.join(p.text))


def stands_plain(sentence, plain_words):
    """Does a sentence, as the reader of articles gives it, stand in the plain words of the pinned bytes (plain)? It does
    not where that reader took something out of its middle: a pronunciation, a sound to listen to, a raised figure. Such
    a sentence is not offered to a writer, the generator refuses a line that rests on it, and the checker holds both."""
    return one_space(sentence) in plain_words

