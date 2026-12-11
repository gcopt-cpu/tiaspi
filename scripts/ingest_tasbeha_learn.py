"""Parse tasbeha.org Learn Coptic lesson pages (downloaded HTML) into JSON.

Run with: python3 -I scripts/ingest_tasbeha_learn.py <dir with lesson html> <out.json>
Untrusted input: only text is extracted; nothing is executed.
Every Coptic string comes from the page; nothing is written from memory.
"""
import html, json, os, re, sys, unicodedata
from html.parser import HTMLParser

nfc = lambda s: unicodedata.normalize("NFC", s)

def text(s):
    s = re.sub(r"<[^>]+>", "", s)
    return nfc(re.sub(r"\s+", " ", html.unescape(s)).strip())

def spans(li, cls):
    m = re.search(r'<span class="%s[^"]*"[^>]*>(.*?)</span>' % re.escape(cls), li, re.S)
    return text(m.group(1)) if m else ""

def section(s, sid):
    m = re.search(r'<section[^>]*aria-labelledby="%s"[^>]*>(.*?)</section>' % sid, s, re.S)
    return m.group(1) if m else ""

def items(block, ul):
    m = re.search(r'<ul class="%s">(.*?)</ul>' % ul, block, re.S)
    if not m:
        return []
    out = []
    for li in re.findall(r"<li>(.*?)</li>", m.group(1), re.S):
        out.append({"read": spans(li, "cc-read"), "cop": spans(li, "cc-cop"),
                    "en": spans(li, "cc-en"), "note": spans(li, "cc-note")})
    return out

def parse(path):
    s = open(path, encoding="utf8").read()
    m = re.search(r'data-lesson="([0-9]+-[0-9]+)"', s)
    if not m:
        return None
    lid = m.group(1)
    if 'class="cc-goal-line"' not in s:
        return None  # the course index page, not a lesson
    h1 = re.search(r"<h1[^>]*>(.*?)</h1>", s, re.S).group(1)
    sub = re.search(r"<small>(.*?)</small>", h1, re.S)
    title = text(re.sub(r"<small>.*?</small>|<span class=\"cc-num\">.*?</span>", "", h1, flags=re.S))
    goal = re.search(r'class="cc-goal-line"[^>]*>(.*?)</p>', s, re.S)
    letters = []
    lm = re.search(r'<ul class="cc-cards">(.*?)</ul>', s, re.S)
    if lm:
        for li in re.findall(r"<li>(.*?)</li>", lm.group(1), re.S):
            letters.append({"shape": spans(li, "cc-shape"), "name": spans(li, "cc-lname"),
                            "sound": spans(li, "cc-sound"), "when": spans(li, "cc-when")})
    learn = [text(p) for p in re.findall(r"<p>(.*?)</p>", section(s, "cc-h-learn"), re.S)]
    tables = []
    for tw in re.findall(r'<table class="cc-table">(.*?)</table>', s, re.S):
        cap = re.search(r"<caption>(.*?)</caption>", tw, re.S)
        cols = [text(c) for c in re.findall(r"<th scope=\"col\">(.*?)</th>", tw, re.S)]
        rows = []
        for tr in re.findall(r"<tr>(.*?)</tr>", re.search(r"<tbody>(.*?)</tbody>", tw, re.S).group(1), re.S):
            rh = re.search(r'<th scope="row">(.*?)</th>', tr, re.S)
            cells = [{"read": spans(td, "cc-read"), "cop": spans(td, "cc-cop")} for td in re.findall(r"<td>(.*?)</td>", tr, re.S)]
            rows.append({"label": text(rh.group(1)) if rh else "", "cells": cells})
        tables.append({"caption": text(cap.group(1)) if cap else "", "cols": cols, "rows": rows})
    church = [text(a) for a in re.findall(r'<aside class="cc-church">(.*?)</aside>', s, re.S)]
    return {
        "lesson": lid,
        "url": "https://tasbeha.org/learn-coptic/" + lid,
        "title": title, "subtitle": text(sub.group(1)) if sub else "",
        "goal": text(goal.group(1)) if goal else "",
        "letters": letters, "learn": learn,
        "words": items(section(s, "cc-h-words"), "cc-words"),
        "phrases": items(section(s, "cc-h-phrases"), "cc-phrases"),
        "tables": tables, "church": church,
    }

def main(src, out):
    lessons = []
    for f in sorted(os.listdir(src)):
        if f.endswith(".html"):
            r = parse(os.path.join(src, f))
            if r:
                lessons.append(r)
    units = {}
    idx = os.path.join(src, "1.html")
    if os.path.exists(idx):
        for uid, name in re.findall(r'<h2 id="u-u([0-9]+)">(.*?)</h2>', open(idx, encoding="utf8").read(), re.S):
            units[uid] = text(name)
    lessons.sort(key=lambda l: tuple(int(x) for x in l["lesson"].split("-")))
    json.dump({"source_id": "src-tasbeha", "base": "https://tasbeha.org/learn-coptic/",
               "units": units, "lessons": lessons}, open(out, "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print(len(lessons), "lessons;", sum(len(l["words"]) for l in lessons), "words;",
          sum(len(l["phrases"]) for l in lessons), "phrases;", sum(len(l["letters"]) for l in lessons), "letters")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
