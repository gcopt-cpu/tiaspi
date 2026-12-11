#!/usr/bin/env python3
"""Ingest the Comprehensive Coptic Lexicon (Coptic Dictionary Online data, CC BY-SA 4.0).

Usage: python3 -I scripts/ingest_cdo.py <path/to/Comprehensive_Coptic_Lexicon-v1.2-2020.xml> content/lexicon/cdo-bohairic.json

Keeps only entries that have at least one Bohairic (B) form. Every Coptic string is copied
from the XML; nothing is generated. Output stays CC BY-SA 4.0 (see content/lexicon/LICENSE.md).
"""
import json, sys, unicodedata, datetime
import xml.etree.ElementTree as ET

T = '{http://www.tei-c.org/ns/1.0}'
XML_LANG = '{http://www.w3.org/XML/1998/namespace}lang'
XML_ID = '{http://www.w3.org/XML/1998/namespace}id'


def text(el):
    return ''.join(el.itertext()).strip() if el is not None else ''


def forms_of(entry):
    out = []
    for f in entry.findall(f'{T}form'):
        geo = [u.text for u in f.findall(f'{T}usg') if u.get('type') == 'geo']
        for o in f.iter(f'{T}orth'):
            t = unicodedata.normalize('NFC', (o.text or '').strip())
            if not t:
                continue
            gram = f.find(f'{T}gramGrp')
            out.append({
                'form_id': f.get(XML_ID),
                'text': t,
                'dialects': geo,
                'is_lemma': f.get('type') == 'lemma',
                'grammar': ' '.join(text(g) for g in gram) if gram is not None else '',
            })
    return out


def main(src, dst):
    root = ET.parse(src).getroot()
    entries = []
    skipped_deprecated = 0
    for e in root.iter(f'{T}entry'):
        if '#deprecated' in (e.get('change') or ''):
            skipped_deprecated += 1
            continue
        forms = forms_of(e)
        b_forms = [f for f in forms if 'B' in f['dialects']]
        if not b_forms:
            continue
        gram = e.find(f'{T}gramGrp')
        senses = []
        bibl_all = []
        for s in e.findall(f'{T}sense'):
            gl = {}
            for q in s.iter(f'{T}quote'):
                lang = q.get(XML_LANG)
                if lang in ('en', 'de', 'fr') and text(q):
                    gl.setdefault(lang, text(q))
            bibl = [text(b) for b in s.iter(f'{T}bibl') if text(b)]
            bibl_all += bibl
            greek_eq = [text(r) for r in s.findall(f'{T}ref') if r.get('type') == 'Greek']
            senses.append({'sense_id': s.get(XML_ID), 'gloss': gl, 'bibl': bibl, 'greek_equivalent': greek_eq})
        crum = sorted({part.strip() for b in bibl_all for part in b.split(';') if part.strip().startswith('CD ')})
        tla = e.get(XML_ID)
        entries.append({
            'id': f'cdo:{tla}',
            'tla_id': tla,
            'lemma': next((f['text'] for f in b_forms if f['is_lemma']), b_forms[0]['text']),
            'pos': text(gram.find(f'{T}pos')) if gram is not None else '',
            'gender': text(gram.find(f'{T}gen')) if gram is not None else '',
            'greek_origin': any(b.strip() == 'DDGLC' or b.startswith('DDGLC') for b in bibl_all),
            'entry_type': e.get('type') or '',
            'forms': b_forms,
            'other_dialect_form_count': len(forms) - len(b_forms),
            'senses': senses,
            'crum': crum,
            'url': f'https://coptic-dictionary.org/entry/{tla}',
            'source_id': 'src-cdo',
            'review_status': 'draft',
        })
    out = {
        'source_id': 'src-cdo',
        'license': 'CC BY-SA 4.0',
        'generated': datetime.date.today().isoformat(),
        'input': src.split('/')[-1],
        'skipped_deprecated': skipped_deprecated,
        'entries': entries,
    }
    with open(dst, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, indent=0, separators=(',', ':'))
    print(f'{len(entries)} Bohairic entries written to {dst} ({skipped_deprecated} deprecated skipped)')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
