#!/usr/bin/env python3
"""Ingest Coptic Scriptorium Bohairic corpora (CC BY 4.0).

Usage: python3 -I scripts/ingest_scriptorium.py <path/to/CopticScriptorium/corpora> content/corpus

Writes:
  frequency-bohairic.json  lemma frequencies from the CoNLL-U files (content words and all words)
  sentences-bohairic.json  short candidate sentences from the TEI files, in their diplomatic
                           form (jinkim and overlines kept where the corpus keeps them)
Every Coptic string is copied from the corpus files; nothing is generated.
"""
import json, sys, os, glob, collections, unicodedata, datetime
import xml.etree.ElementTree as ET

T = '{http://www.tei-c.org/ns/1.0}'
CONTENT = {'NOUN', 'VERB', 'ADJ', 'ADV', 'PROPN'}
MAX_SENTENCES = 4000
ALLOWED_OTHER = set(' .,:;\u00b7\u0300\u0304\u0305\ufe24\ufe25\ufe26')


def clean_coptic(t):
    """True if every character is a Coptic letter, an allowed mark or punctuation."""
    letter = lambda ch: 0x2C80 <= ord(ch) <= 0x2CFF or 0x3E2 <= ord(ch) <= 0x3EF
    marks = set('\u0300\u0304\u0305\ufe24\ufe25\ufe26')
    for i, ch in enumerate(t):
        if ch in marks:
            if i == 0 or not (letter(t[i - 1]) or t[i - 1] in marks):
                return False  # mark with no base letter
        elif not (letter(ch) or ch in ALLOWED_OTHER):
            return False
    return True


def corpus_meta(tei_root):
    lic = tei_root.find(f'.//{T}licence')
    source = ''
    for rs in tei_root.iter(f'{T}respStmt'):
        if (rs.findtext(f'{T}resp') or '').strip() == 'source':
            source = ''.join(rs.find(f'{T}name').itertext())
    # names may carry escaped HTML links; keep visible text only
    import re
    source = re.sub(r'<[^>]*>', '', source).replace('  ', ' ').strip(' ,')
    return (lic.text.strip() if lic is not None else ''), source


def main(root, outdir):
    os.makedirs(outdir, exist_ok=True)
    corpora = sorted(d for d in os.listdir(root) if d.startswith('bohairic') and os.path.isdir(os.path.join(root, d)))
    freq = collections.Counter(); freq_all = collections.Counter(); upos = {}; corp_of = collections.defaultdict(set)
    for c in corpora:
        if c == 'bohairic-treebank':
            continue  # same texts as bohairic.mark / 1corinthians etc.; avoid double counting
        for p in glob.glob(os.path.join(root, c, '*_CONLLU', '*.conllu')):
            for line in open(p, encoding='utf-8'):
                col = line.rstrip('\n').split('\t')
                if len(col) == 10 and col[0].isdigit():
                    lemma = unicodedata.normalize('NFC', col[2])
                    if col[3] == 'PUNCT' or not lemma or lemma == '_':
                        continue
                    freq_all[lemma] += 1
                    if col[3] in CONTENT:
                        freq[lemma] += 1
                        upos.setdefault(lemma, collections.Counter())[col[3]] += 1
                        corp_of[lemma].add(c)
    total = sum(freq_all.values())
    items = [{'lemma': l, 'count': n, 'per_10k': round(n * 10000 / total, 2), 'upos': upos[l].most_common(1)[0][0],
              'corpora': sorted(corp_of[l])} for l, n in freq.most_common()]
    json.dump({'source_id': 'src-scriptorium', 'license': 'CC BY 4.0', 'generated': datetime.date.today().isoformat(),
               'total_tokens': total, 'note': 'Lemma frequencies of content words (NOUN, VERB, ADJ, ADV, PROPN) across Bohairic corpora, treebank excluded to avoid double counting.',
               'items': items}, open(os.path.join(outdir, 'frequency-bohairic.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))

    sentences = []
    rejected = 0
    for c in corpora:
        if c == 'bohairic-treebank':
            continue
        for p in sorted(glob.glob(os.path.join(root, c, '*_TEI', '*.xml'))):
            try:
                r = ET.parse(p).getroot()
            except ET.ParseError as err:
                print(f'skipped malformed TEI {p}: {err}', file=sys.stderr)
                continue
            lic, src = corpus_meta(r)
            doc = os.path.basename(p)[:-4]
            for para in r.iter(f'{T}p'):
                for i, s in enumerate(para.iter(f'{T}s')):
                    groups, lemmas = [], []
                    for phr in s.iter(f'{T}phr'):
                        groups.append(''.join((w.text or '').strip() for w in phr.iter(f'{T}w')))
                        lemmas.append([w.get('lemma') for w in phr.iter(f'{T}w')])
                    txt = unicodedata.normalize('NFC', ' '.join(' '.join(g.split()) for g in groups if g).strip())
                    if not clean_coptic(txt):
                        rejected += 1  # upstream artifacts such as escaped quotes or digits
                        continue
                    en = s.get('style') or ''
                    if not txt or en in ('', '...') or not (2 <= len(groups) <= 10):
                        continue
                    sentences.append({'id': f'scr:{c}:{doc}:p{para.get("n")}s{i}', 'corpus': c, 'doc': doc,
                                      'text': txt, 'translation_en': en, 'bound_groups': len(groups),
                                      'groups': [g for g in txt.split(' ') if any(0x2C80 <= ord(c) <= 0x2CFF or 0x3E2 <= ord(c) <= 0x3EF for c in g)],
                                      'lemmas': sorted({unicodedata.normalize('NFC', l) for ls in lemmas for l in ls if l and any(0x2C80 <= ord(c) <= 0x2CFF or 0x3E2 <= ord(c) <= 0x3EF for c in l)}),
                                      'has_jinkim': '̀' in txt, 'has_overline': any(m in txt for m in '̅︤︥︦'),
                                      'license': lic, 'text_source': src, 'source_id': 'src-scriptorium', 'review_status': 'draft'})
    # Prefer short sentences, keep a spread across corpora
    sentences.sort(key=lambda x: (x['bound_groups'], x['id']))
    sentences = sentences[:MAX_SENTENCES]
    json.dump({'source_id': 'src-scriptorium', 'license': 'CC BY 4.0', 'generated': datetime.date.today().isoformat(),
               'sentences': sentences}, open(os.path.join(outdir, 'sentences-bohairic.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))
    print(f'rejected {rejected} sentences with characters outside Coptic letters, marks and punctuation')
    print(f'{len(items)} lemmas, {total} tokens, {len(sentences)} sentences; corpora: {", ".join(corpora)}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
