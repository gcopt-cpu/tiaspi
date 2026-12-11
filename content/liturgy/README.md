# Liturgy track

Source: Gabriel's reviewed edition of the Divine Liturgy (BRIEF 3.7), once clergy have approved it. Until then the track has placeholder structure only and no Coptic text.

## Import format

Fill in `template.tsv` (tab separated, UTF-8, Coptic in Unicode, one line of the liturgy per row) and run

    npm run liturgy:import -- path/to/edition.tsv "Edition title"

Columns:

| column | meaning |
|---|---|
| `ref` | your reference for the line, unique (for example a page and line number) |
| `speaker` | `congregation`, `priest` or `deacon` |
| `section` | the part of the liturgy, in English, as your edition names it |
| `coptic` | the line in Coptic, exactly as in the edition |
| `english` | the meaning, as in the edition |
| `times_said` | how many times the congregation says this line in one liturgy |

The import checks every Coptic line (Unicode Coptic letters only, NFC), keeps congregation lines for the learner units, orders them by `times_said` (most said first, ties in edition order), and groups them into units of 6. Everything imported starts as `draft` and needs a reviewer.
