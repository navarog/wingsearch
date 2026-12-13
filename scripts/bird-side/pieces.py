"""pieces.py: a handed-over page of a bird, cut into the pieces the repository keeps, and put together again.

A hand-over gives one file for each bird: the whole page, with its fonts, its style sheets, its pictures and the
map base inside it. The site cannot serve that file (a megabyte a bird, most of it the same for every bird), and
the repository cannot keep it 747 times. So take-in.py cuts each page into pieces, every byte of the page into
exactly one of them:

  the fonts and the style sheets   files of the build (scripts/bird-side/build/page), named in the page's skeleton
  the skeleton                     scripts/bird-side/record/pages/<slug>.html: the page with a name in the place
                                   of each font, each style sheet, the part and its boxes; the one rule that the
                                   build gives a page whose title has a long word stays in it as it is written
  the part and its boxes           src/assets/data/bird-side/<slug>.json, the file the site's page is given
  the pictures                     src/assets/bird-side/<figure>.webp, files the site serves
  the map base                     src/assets/bird-side/map-base.svg, one file for every bird

rebuild() puts them together, and the outcome must be the handed-over page byte for byte: take-in.py refuses a
page it cannot cut and rebuild, and check.py holds every page of the repository to the SHA-256 of the page that
was taken in. Nothing here decides what a page says.

Standard library only. No request.
"""
import base64
import csv
import hashlib
import io
import html
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))

# Where things lie in the repository, from its top.
HOME = 'scripts/bird-side'
BUILD = HOME + '/build'
MAP = HOME + '/map'
RECORD = HOME + '/record'
MANIFEST = HOME + '/taken-in.json'
APP_DATA = 'src/assets/data/bird-side'
APP_FILES = 'src/assets/bird-side'
INDEX = APP_DATA + '/index.json'
MAP_BASE = APP_FILES + '/map-base.svg'
PART_CSS = APP_FILES + '/part.css'
LABELS = BUILD + '/page/sections/labels-approved.txt'
# A line that rests on a row of an open data set (build/dataset/) brings fixed words of its own onto a page: the
# small title of its box, the line on the references, the words of its links. The module approves them in a list of
# its own, which the build's checker reads beside the pages' list. A build without the module has no such list.
DATASET_WORDS = BUILD + '/dataset/anage-words-approved.txt'
# A place in a line of that list: the line is a pattern, which the build fills with a figure, a unit or what the pin
# gives, and stands on no page as it is.
A_PLACE = re.compile(r'\{[a-z0-9_]+\}')

# The folders take-in.py owns whole: a file in one of them that it did not write is taken out again.
OWNED = (BUILD, MAP, RECORD, APP_DATA, APP_FILES)
# ... and the single files beside them.
OWNED_FILES = (HOME + '/borders.json', HOME + '/RULES-SECTIONS.md', MANIFEST)

# The fonts of a page are the site's own files, already served, but for the few signs no font of the site holds
# (a sign for female and for male, a fraction, three Greek letters with their breathings): the build made a small
# font for those from open fonts (build/tools/fonts/README.md says from which, and how), and the site serves them
# from its own font folder, with the licence texts the two open fonts came with.
SITE_FONTS = 'src/assets/fonts'
SERVED_FONT = re.compile(r'bird-side-signs-[a-z0-9-]+\.otf')
SERVED_LICENCES = ('Cantarell-OFL.txt', 'SourceCodePro-OFL.txt')
FONTS_FROM = BUILD + '/page/fonts'
LICENCES_FROM = BUILD + '/tools/fonts'


def served_font(rel):
    """Whether a file of the site's font folder is one this tool writes there."""
    folder, _, name = rel.rpartition('/')
    return folder == SITE_FONTS and (SERVED_FONT.fullmatch(name) is not None or name in SERVED_LICENCES)


BASE_FROM, BASE_TO = '<!--base-->', '<!--/base-->'
# The map of a part: one drawing, with the base in it. A page whose article names no land that the map has shows a
# note in the map's place, in its Range, and has no map: no drawing, no base, and no list for the map beside it.
A_MAP = re.compile(r'<svg id="map-[a-z0-9-]+" class="rangemap"')
PART_PLACE, BOXES_PLACE = '{{part}}', '{{boxes}}'
PICTURE_IN = re.compile(r'<img src="data:image/webp;base64,([A-Za-z0-9+/=]+)" (width="\d+" height="\d+" data-figure="([^"]+)")')
PICTURE_OUT = re.compile(r'<img (width="\d+" height="\d+" data-figure="([^"]+)")')
FONT_FOLDERS = ('build/page/fonts', 'build/page/sections/fonts')
# What the element of the site that holds the part is called: every rule of the part's style sheet begins with it.
HOST = 'app-bird-side'
# A handed-over page lays its parts out by the width of the window, in em (so that a reader's larger text moves the
# break points). Its sheet takes 88px of the window from 760px up (2 x 44px of padding). The site's sheet takes 116px
# there (2 x 24px of margin and 2 x 34px of padding, until the sheet is at its widest), so at one width of the
# window the part is 28px narrower on the site. Every break point from the phone's (47.5em) up is therefore moved by
# those 28px: the part on the site in a window V wide is laid out as the handed-over page in a window V - 28px wide,
# where it is exactly as wide. Up to 760px both sheets take 32px, and the break points below the phone's stay.
PHONE_EM = 47.5
SHEET_TAKES_MORE = 28


# After its style sheets a page's style may hold one rule more: the rule that the build's generator gives a page whose
# title has a long word, so that the title fits a narrow screen (build/page/sections.py: TITLE_RULE, with `%s` in the
# place of its one number, and title_rule, which says which page gets it and with which number). It is a rule for the
# title in the handed-over page's own frame (`.head h1`), which the site does not draw: so it stays in the skeleton,
# where rebuild() finds it, and no file the site serves has it. Which rule that is, is read from the repository's copy
# of the generator: cut() takes nothing for the rule that is not that line with one number in it, so a hand-over whose
# generator has another line for it is refused until this tool takes that line on purpose. And no line is taken for
# the generator's that is not of this shape: the size of the frame's title under a width of the window. A rule that
# reached the part would be lost on the site, which is given the part and the build's style sheets and nothing else of
# a page's style.
GENERATOR = BUILD + '/page/sections.py'
TITLE_RULE_LINE = re.compile(r"^TITLE_RULE = '([^'\\\n]*)'[ \t]*(?:#.*)?$", re.M)
A_RULE_FOR_THE_FRAMES_TITLE = re.compile(r'@media \(max-width:[0-9]+(?:\.[0-9]+)?em\)\{\.head h1\{font-size:%srem\}\}')
PLACE = '%s'


def generators_title_rule(generator=None):
    """The rule for a long word in a title as a generator has it, `%s` in the place of its number: read from the text
    of a generator, which is the repository's copy of the build's (build/page/sections.py) where none is given. None
    where the generator has no such line, has it twice, or has one that is not the size of the frame's title under a
    width of the window: no rule is then taken for the build's."""
    if generator is None:
        path = os.path.join(REPO, *GENERATOR.split('/'))
        if not os.path.isfile(path):
            return None
        with open(path, encoding='utf-8') as f:
            generator = f.read()
    found = TITLE_RULE_LINE.findall(generator)
    return found[0] if len(found) == 1 and A_RULE_FOR_THE_FRAMES_TITLE.fullmatch(found[0]) else None


def is_title_rule(text, form):
    """Whether a piece of a page's style is the build's rule for a long word in the title, once and whole: the
    generator's line to the letter, and in the place of its `%s` one number written as the generator writes it, which
    is a count of sixteenths of a rem, by `%g` (2.5, 2.375, 2: not 2.50, not .5, not 2,5)."""
    if not form or form.count(PLACE) != 1:
        return False
    before, after = form.split(PLACE)
    if not (text.startswith(before) and text.endswith(after) and len(text) > len(before) + len(after)):
        return False
    number = text[len(before):len(text) - len(after)]
    if not re.fullmatch(r'[0-9]+(?:\.[0-9]+)?', number):
        return False
    value = float(number)
    return value > 0 and (value * 16).is_integer() and '%g' % value == number


class Refused(Exception):
    """A page, a style sheet or a record that is not of the shape this tool knows. Nothing is written."""


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def tsv_rows(text):
    return list(csv.DictReader(io.StringIO(text, newline=''), delimiter='\t', quoting=csv.QUOTE_NONE))


def base_block(base_svg):
    """The part of the base that a page draws: from one mark to the other, the marks included."""
    if base_svg.count(BASE_FROM) != 1 or base_svg.count(BASE_TO) != 1:
        raise Refused('the map base does not have its two marks once each')
    return base_svg[base_svg.index(BASE_FROM):base_svg.index(BASE_TO) + len(BASE_TO)]


def has_map(part):
    """Whether a part draws a map. A part without one holds neither the base nor the place the base is cut out of."""
    return A_MAP.search(part) is not None


def cut(page, fonts, sheets, figures, block):
    """A handed-over page in pieces.

    fonts {name: bytes}, sheets {name: text} and figures {name: bytes} are the build's files; block is the base's.
    Gives (skeleton, part, boxes, the names of the style sheets in the page's order, the names of the pictures).
    """
    if '{{' in page:
        raise Refused('the page holds “{{”, which the skeleton keeps for its own names')
    if page.count('<body>\n') != 1:
        raise Refused('the page does not have one <body>')
    head, body = page.split('<body>\n')
    for name, data in fonts.items():
        head = head.replace(base64.b64encode(data).decode('ascii'), '{{font:%s}}' % name)
    if 'base64,' in re.sub(r'base64,\{\{font:[^}]+\}\}', '', head):
        raise Refused('the page carries a font that is no file of the build’s font folders')
    used = []
    for name in sorted(sheets, key=lambda n: -len(sheets[n])):
        if sheets[name] and sheets[name] in head:
            head = head.replace(sheets[name], '{{css:%s}}' % name)
    styles = re.findall(r'<style>(.*?)</style>', head, re.S)
    # ... the style sheets, one after the other, and after them nothing, or the build's one rule for a long word in the
    # title: that rule once, whole, as the repository's copy of the generator has it. It is kept where it stands, in
    # the skeleton.
    own = re.fullmatch(r'((?:\{\{css:[^}]+\}\})+)(.*)', styles[1], re.S) if len(styles) == 2 else None
    if not own or (own.group(2) and not is_title_rule(own.group(2), generators_title_rule())):
        raise Refused('the page’s style is not the build’s style sheets, one after the other')
    used = re.findall(r'\{\{css:([^}]+)\}\}', own.group(1))

    a = body.find('<main class="bird sx"')
    between = '</main>\n</article>\n'
    end = '\n</body>\n</html>\n'
    if a < 0 or body.count(between) != 1 or not body.endswith(end):
        raise Refused('the page is not: the frame, <main class="bird sx">, </article>, the boxes, </body>')
    b = body.index(between)
    frame, part, boxes = body[:a], body[a:b + len('</main>')], body[b + len(between):-len(end)]
    if boxes and not (boxes.startswith('<div popover ') and boxes.endswith('</div>')):
        raise Refused('what follows the part is not a row of boxes')
    if '<main' in frame or '<div popover' in frame or 'data-fact' in frame:
        raise Refused('the frame of the page holds a statement or a box')

    pictures = []

    def out(m):
        name = m.group(3)
        if name not in figures or base64.b64decode(m.group(1)) != figures[name]:
            raise Refused('the picture %s inside the page is not the build’s file of that name' % name)
        pictures.append(name)
        return '<img ' + m.group(2)
    part, boxes = PICTURE_IN.sub(out, part), PICTURE_IN.sub(out, boxes)
    if 'base64,' in part or 'base64,' in boxes or 'src=' in part or 'src=' in boxes:
        raise Refused('the part holds a file that is no picture of the build’s')
    if block in boxes or part.count(block) != (1 if has_map(part) else 0):
        raise Refused('the map base does not stand in the part once, byte for byte' if has_map(part) else
                      'the part draws no map, and the map base stands in it')
    if BASE_FROM in part.replace(block, '') or BASE_TO in part.replace(block, ''):
        raise Refused('the part holds the marks of the map base where the base does not stand')
    part = part.replace(block, BASE_FROM + BASE_TO)
    skeleton = head + '<body>\n' + frame + PART_PLACE + '\n</article>\n' + BOXES_PLACE + end
    return skeleton, part, boxes, used, pictures


def rebuild(skeleton, part, boxes, fonts, sheets, figures, block):
    """The handed-over page, from its pieces."""
    def back(m):
        return '<img src="data:image/webp;base64,%s" %s' % (base64.b64encode(figures[m.group(2)]).decode('ascii'), m.group(1))
    if part.count(BASE_FROM + BASE_TO) != (1 if has_map(part) else 0) or part.count(BASE_FROM) != part.count(BASE_FROM + BASE_TO):
        raise Refused('the part does not have the place of the map base once' if has_map(part) else
                      'the part draws no map, and has the place of the map base')
    part = PICTURE_OUT.sub(back, part).replace(BASE_FROM + BASE_TO, block)
    boxes = PICTURE_OUT.sub(back, boxes)
    page = re.sub(r'\{\{font:([^}]+)\}\}', lambda m: base64.b64encode(fonts[m.group(1)]).decode('ascii'), skeleton)
    page = re.sub(r'\{\{css:([^}]+)\}\}', lambda m: sheets[m.group(1)], page)
    if page.count(PART_PLACE) != 1 or page.count(BOXES_PLACE) != 1:
        raise Refused('the skeleton does not have the places of the part and of the boxes once each')
    return page.replace(PART_PLACE, part).replace(BOXES_PLACE, boxes)


# ---- the part's style sheet for the site ----

def _blocks(css):
    """[(what stands before a block, what stands in it)] of a style sheet, comments taken out."""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out, i, n = [], 0, len(css)
    while i < n:
        j = i
        while j < n and css[j] != '{':
            if css[j] in '"\'':
                j = css.index(css[j], j + 1)
            j += 1
        if j >= n:
            if css[i:].strip():
                raise Refused('a style sheet ends outside a rule: %r' % css[i:].strip()[:60])
            break
        depth, k = 1, j + 1
        while depth:
            if k >= n:
                raise Refused('a style sheet has a block that is not closed')
            if css[k] in '"\'':
                k = css.index(css[k], k + 1)
            elif css[k] == '{':
                depth += 1
            elif css[k] == '}':
                depth -= 1
            k += 1
        out.append((' '.join(css[i:j].split()), css[j + 1:k - 1]))
        i = k
    return out


def _selectors(text):
    out, depth, at = [], 0, 0
    for i, ch in enumerate(text):
        if ch in '([':
            depth += 1
        elif ch in ')]':
            depth -= 1
        elif ch == ',' and not depth:
            out.append(text[at:i])
            at = i + 1
    return [' '.join(s.split()) for s in out + [text[at:]]]


def _for_the_sites_column(media):
    """A rule for a width of the window, moved to where the part is as wide on the site (SHEET_TAKES_MORE)."""
    left = re.sub(r'\((?:min|max)-width:\s*[\d.]+em\)', '', media[len('@media'):])
    if re.sub(r'\band\b|,|\s', '', left):
        raise Refused('a style sheet asks for something other than a width of the window in em: %s' % media[:80])

    def moved(m):
        if float(m.group(2)) < PHONE_EM:
            return m.group(0)
        return '(%s-width: calc(%sem + %dpx))' % (m.group(1), m.group(2), SHEET_TAKES_MORE)
    return re.sub(r'\((min|max)-width:\s*([\d.]+)em\)', moved, media)


def _scoped(css, prefix):
    made = []
    for before, inside in _blocks(css):
        if before.startswith('@'):
            if 'prefers-color-scheme' in before:
                continue              # the site has one theme, a light one: the dark rules are not served
            if not before.startswith(('@media', '@container', '@supports')):
                raise Refused('a style sheet has a rule this tool does not know: %s' % before[:60])
            if before.startswith('@media'):
                before = _for_the_sites_column(before)
            made.append('%s{%s}' % (before, _scoped(inside, prefix)))
            continue
        mine = []
        for s in _selectors(before):
            if s == 'html' or s.startswith('html '):
                continue              # the site's own element: its text size is the reader's there too
            if s in (':root', 'body'):
                mine.append(prefix)
            elif s.startswith((':root ', 'body ')):
                mine.append(prefix + s[s.index(' '):])
            else:
                mine.append(prefix + ' ' + s)
        if mine:
            made.append('%s{%s}' % (','.join(mine), ' '.join(inside.split()).replace('; ', ';').rstrip(';')))
    return ''.join(made)


def sheet_class(name):
    """The class the part carries on a page that has one of the style sheets only some pages have."""
    return 'sheet-' + re.sub(r'[^a-z0-9]+', '-', name.lower().rsplit('.', 1)[0]).strip('-')


def order_of(used_by_page):
    """One order of the style sheets that every page keeps."""
    order = []
    for used in used_by_page:
        at = 0
        for name in used:
            if name in order:
                if order.index(name) < at:
                    raise Refused('the pages do not keep their style sheets in one order')
                at = order.index(name) + 1
            else:
                order.insert(at, name)
                at += 1
    for used in used_by_page:
        if [n for n in order if n in used] != list(used):
            raise Refused('the pages do not keep their style sheets in one order')
    return order


def site_css(sheets, used_by_page):
    """The style sheets of the pages as one sheet for the site.

    Every rule is kept to the element that holds the part (HOST). A sheet that every page has is kept to
    `HOST:not(.no-sheet)`, a sheet that only some pages have to `HOST.<its class>`: both weigh the same, so that
    where two rules meet the later one still wins, as on the handed-over page. The rules of the dark theme are
    left out, and so is what a sheet says of the document itself (html).
    """
    order = order_of(used_by_page)
    always = [n for n in order if all(n in used for used in used_by_page)]
    made = ['/* Made by scripts/bird-side/take-in.py from the style sheets of the handed-over pages (%s). Never changed by hand. */\n'
            % ', '.join(order)]
    for name in order:
        prefix = '%s:not(.no-sheet)' % HOST if name in always else '%s.%s' % (HOST, sheet_class(name))
        made.append(_scoped(sheets[name], prefix) + '\n')
    return ''.join(made)


# ---- the files the site is given ----

LABEL_TEXT = re.compile(r'<[a-z0-9]+\b[^<>]*\sdata-label(?:="")?[^<>]*>([^<]*)<')
NAME_TEXT = re.compile(r'\saria-label="([^"]*)"')


def approved_words(text_of):
    """The site's fixed words, as the lists of the build approve them, in the lists' order and each once: the lines of
    the pages' own list, then the lines of the data set's list that can stand on a page as they are (a line of that
    list with a place in it is a pattern, and is left out). `text_of(rel)` gives the text of a file of the repository,
    or None where there is no such file: a build without the data set's module has the pages' list alone."""
    lines = []
    for rel, whole in ((LABELS, True), (DATASET_WORDS, False)):
        text = text_of(rel)
        if text is None:
            if rel == LABELS:
                raise Refused('the list of the pages’ fixed words is missing (%s)' % rel)
            continue
        for line in text.split('\n'):
            if line and line not in lines and (whole or not A_PLACE.search(line)):
                lines.append(line)
    return lines


def fixed_words(approved, part, boxes):
    """The site's own words that a part draws: the lines of the approved list that stand in it as the text of
    an element marked `data-label` or as the name of a control or a region, in the list's order. They are what
    the site hands to its translation. Every other text so marked is a title or a name of the bird's own page,
    which is English in every language, like its statements."""
    markup = part + boxes
    drawn = {html.unescape(t) for t in LABEL_TEXT.findall(markup)} | {html.unescape(t) for t in NAME_TEXT.findall(markup)}
    return [line for line in approved if line and line in drawn]


def app_json(name, slug, used, always, part, boxes, approved):
    doc = {'bird': name, 'slug': slug, 'sheets': [sheet_class(n) for n in used if n not in always],
           'labels': fixed_words(approved, part, boxes), 'part': part, 'boxes': boxes}
    return json.dumps(doc, ensure_ascii=False, indent=1) + '\n'


class Repo:
    """The files of the repository as a check reads them: from the disk, or changed in memory for a test."""

    def __init__(self, root=REPO, changed=None):
        self.root, self.changed = root, dict(changed or {})

    def path(self, rel):
        return os.path.join(self.root, *rel.split('/'))

    def has(self, rel):
        if rel in self.changed:
            return self.changed[rel] is not None
        return os.path.isfile(self.path(rel))

    def bytes(self, rel):
        if rel in self.changed:
            if self.changed[rel] is None:
                raise FileNotFoundError(rel)
            data = self.changed[rel]
            return data.encode('utf-8') if isinstance(data, str) else data
        with open(self.path(rel), 'rb') as f:
            return f.read()

    def text(self, rel):
        return self.bytes(rel).decode('utf-8')

    def json(self, rel):
        return json.loads(self.text(rel))

    def files(self, folder):
        """Every file under a folder, from the repository's top, the changed ones counted."""
        out = set()
        top = self.path(folder)
        for where, _, names in os.walk(top):
            for n in names:
                out.add((os.path.relpath(os.path.join(where, n), self.root)).replace(os.sep, '/'))
        out |= {rel for rel, data in self.changed.items() if data is not None and rel.startswith(folder + '/')}
        out -= {rel for rel, data in self.changed.items() if data is None}
        return sorted(out)

    def with_(self, changed):
        return Repo(self.root, dict(self.changed, **changed))

    def approved_words(self):
        """The fixed words the build's lists approve (approved_words), read from the repository."""
        return approved_words(lambda rel: self.text(rel) if self.has(rel) else None)

    # the pieces of a page
    def fonts(self):
        out = {}
        for folder in FONT_FOLDERS:
            for rel in self.files(HOME + '/' + folder):
                if rel.endswith(('.otf', '.woff2', '.woff', '.ttf')):
                    out[os.path.basename(rel)] = self.bytes(rel)
        return out

    def sheets(self):
        return {os.path.basename(rel): self.text(rel) for rel in self.files(BUILD + '/page') if rel.endswith('.css') and rel.count('/') == BUILD.count('/') + 2}

    def page(self, slug):
        """The handed-over page of a bird, put together from what the repository holds."""
        doc = self.json('%s/%s.json' % (APP_DATA, slug))
        figures = {m: self.bytes('%s/%s.webp' % (APP_FILES, m)) for m in set(n for _, n in PICTURE_OUT.findall(doc['part'] + doc['boxes']))}
        return rebuild(self.text('%s/pages/%s.html' % (RECORD, slug)), doc['part'], doc['boxes'],
                       self.fonts(), self.sheets(), figures, base_block(self.text(MAP_BASE)))
