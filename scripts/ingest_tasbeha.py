"""Parse saved tasbeha.org hymn pages into raw JSON (texts only; recordings are ignored).

    python3 -I scripts/ingest_tasbeha.py <pages_dir> content/hymns/tasbeha-raw.json

Copies text exactly as the page shows it (NFC applied). Arabic is not kept (open question 6).
Source: tasbeha.org, St. Mark Coptic Orthodox Church, Jersey City; written permission with credit (DECISIONS D-42).
"""
import json
import os
import sys
import unicodedata
from html.parser import HTMLParser

VOID = {"br", "img", "input", "meta", "link", "hr", "source", "wbr"}


class HymnParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []  # list of (tag, classes, attrs)
        self.title_en = ""
        self.title_cop = ""
        self.crumbs = []
        self.lines = []
        self.cur = None
        self.para = -1
        self.provenance = ""

    def classes(self):
        out = set()
        for _, c, _ in self.stack:
            out |= c
        return out

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = set((a.get("class") or "").split())
        if "sync-para" in cls:
            self.para = int(a.get("data-para", self.para + 1))
        if "sync-line" in cls:
            self.cur = {"idx": int(a.get("data-idx", len(self.lines))), "para": self.para, "coptic": [], "translit": [], "english": ""}
            self.lines.append(self.cur)
        if tag not in VOID:
            self.stack.append((tag, cls, a))

    def handle_endtag(self, tag):
        while self.stack:
            t, _, _ = self.stack.pop()
            if t == tag:
                break

    def handle_data(self, data):
        text = data.strip()
        if not text:
            return
        c = self.classes()
        if "hp-about" in c and text.startswith("Added by"):
            self.provenance = text
        elif "hp-en" in c:
            self.title_en += text
        elif "hp-cop" in c:
            self.title_cop += text
        elif "ts-crumbs" in c and self.stack and self.stack[-1][0] == "a":
            self.crumbs.append(text)
        elif self.cur is not None and "sync-arabic" in c:
            return
        elif self.cur is not None and "sync-english" in c:
            self.cur["english"] = (self.cur["english"] + " " + text).strip()
        elif self.cur is not None and "sync-coptic" in c:
            self.cur["coptic"].append(text)
        elif self.cur is not None and "sync-translit" in c:
            self.cur["translit"].append(text)


def nfc(s):
    return unicodedata.normalize("NFC", s)


def parse(path):
    p = HymnParser()
    with open(path, encoding="utf-8") as f:
        p.feed(f.read())
    hid = os.path.basename(path).rsplit(".", 1)[0]
    lines = [
        {
            "idx": l["idx"], "para": l["para"],
            "coptic_words": [nfc(w) for w in l["coptic"]],
            "translit": nfc(" ".join(l["translit"])),
            "english": nfc(l["english"]),
        }
        for l in p.lines
        if l["coptic"] or l["english"]
    ]
    return {
        "id": f"tasbeha:{hid}",
        "url": f"https://tasbeha.org/hymn/{hid}",
        "title_en": nfc(p.title_en),
        "title_cop": nfc(p.title_cop),
        "categories": [nfc(c) for c in p.crumbs if c != "Hymn Library"],
        "provenance": p.provenance,
        "lines": lines,
    }


def main():
    src, out = sys.argv[1], sys.argv[2]
    hymns, empty = [], 0
    for name in sorted(os.listdir(src), key=lambda n: int(n.split(".")[0]) if n.split(".")[0].isdigit() else 0):
        if not name.endswith(".html"):
            continue
        h = parse(os.path.join(src, name))
        if not h["lines"]:
            empty += 1
            continue
        hymns.append(h)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"source_id": "src-tasbeha", "license": "Written permission with credit (D-42)", "hymns": hymns}, f, ensure_ascii=False)
    print(f"{len(hymns)} hymns with text, {empty} pages without text")


if __name__ == "__main__":
    main()
