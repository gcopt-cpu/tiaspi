#!/usr/bin/env python3
"""Build content/letters.json from the Unicode Character Database (Python's unicodedata).

Usage: python3 -I scripts/build_letters.py content/letters.json

The Bohairic alphabet is taken as the 25 letter pairs U+2C80..U+2CB1 (Coptic block) followed by
the 7 pairs U+03E2..U+03EF (Greek and Coptic block), per BRIEF.md 4.1 (order to be confirmed by the
reviewer, DECISIONS.md D-04). Draft letter names are the Unicode character names (DECISIONS.md D-19).
Sound values are not in any open dataset and stay TODO-SOURCE until the pronunciation reviewer supplies them.
"""
import json, sys, unicodedata, datetime

def pairs(lo, hi):
    for cap in range(lo, hi, 2):
        small = cap + 1
        yield chr(cap), chr(small)

letters = []
for block, lo, hi in (('coptic', 0x2C80, 0x2CB2), ('greek-and-coptic', 0x3E2, 0x3F0)):
    for cap, small in pairs(lo, hi):
        name = unicodedata.name(small)
        assert unicodedata.name(cap).replace('CAPITAL', 'SMALL') == name, name
        short = name.replace('COPTIC SMALL LETTER ', '')
        letters.append({
            'id': f'letter:{ord(small):04X}',
            'order': len(letters) + 1,
            'small': small,
            'capital': cap,
            'codepoint_small': f'U+{ord(small):04X}',
            'codepoint_capital': f'U+{ord(cap):04X}',
            'block': block,
            'origin': 'greek' if block == 'coptic' else 'demotic',
            'unicode_name': name,
            'name_draft': short.capitalize(),
            'name_source_id': 'src-unicode-ucd',
            'sound': {'greco_bohairic': 'TODO-SOURCE', 'source_id': None},
            'source_id': 'src-unicode-ucd',
            'review_status': 'draft',
        })
out = {'source_id': 'src-unicode-ucd', 'unicode_version': unicodedata.unidata_version,
       'generated': datetime.date.today().isoformat(), 'letters': letters}
json.dump(out, open(sys.argv[1], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(letters), 'letters, Unicode', unicodedata.unidata_version, ':', ' '.join(l['name_draft'] for l in letters))
