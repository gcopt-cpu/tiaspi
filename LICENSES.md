# LICENSES.md

Every dataset, font, image, audio file and library that may ship. "Ships?" is the current answer; anything unclear does not ship (CLAUDE.md rule 6). Date checked: 2026-12-11 for all rows.

## Data

| Item | Source URL | Licence | Attribution text | Ships? |
|---|---|---|---|---|
| Comprehensive Coptic Lexicon v1.2 (CDO data) | https://doi.org/10.17169/refubium-27566 ; https://github.com/KELLIA/dictionary | CC BY-SA 4.0 | Coptic Dictionary Online, ed. by the Koptische/Coptic Electronic Language and Literature International Alliance (KELLIA), https://coptic-dictionary.org (accessed yyyy-mm-dd). Comprehensive Coptic Lexicon: Including Loanwords from Ancient Greek v1.2, Burns, Feder, John, Kupreyev (BBAW / DDGLC), 2020. Feder, Kupreyev, Manning, Schroeder and Zeldes (2018), "A Linked Coptic Dictionary Online." | Yes. Derived data files stay CC BY-SA 4.0 and are kept separate from app code. |
| Coptic Scriptorium Bohairic corpora (all 10 listed in SOURCES.md) | https://github.com/CopticScriptorium/corpora | CC BY 4.0 (declared in every TEI header) | Coptic SCRIPTORIUM, https://copticscriptorium.org. Annotation: Nina Speranskaja, Nicholas Wagner, Amir Zeldes. Digital text source: Hany Takla, Marcion Project (biblical texts and Life of Shenoute). | Yes (D-13). Credit Hany N. Takla and the Marcion Project on screen. |
| UD Coptic Bohairic | https://github.com/UniversalDependencies/UD_Coptic-Bohairic | CC BY 4.0 | UD Coptic Bohairic treebank, Universal Dependencies; Nina Speransky, Amir Zeldes, Nicholas Wagner; Coptic Scriptorium. | Yes (D-13), same Takla credit. |
| World English Bible (English in Scriptorium NT) | via Scriptorium `text_en` | Public domain | World English Bible | Yes |
| St. Shenouda Society Concise Bohairic-English Dictionary, lessons, NT editions | stshenouda.org | Written permission by email from Hany Takla, filed at permissions/2026-12-10-ssacs-takla-email.png: "You may use these texts as long as you cite the glorious society." Gabriel confirms this covers all Society material (D-12) | St. Shenouda the Archimandrite Coptic Society; Hany N. Takla | **Yes**, with Society citation on every screen that uses it. |
| copticchurch.net alphabet table | https://copticchurch.net/coptic_language | None stated (all rights reserved by default) | | **No.** Reviewer reference only. |
| SUS Diocese deacon lessons | https://deacons.suscopts.org/ (old URL redirects) | "© 2026 Ancient Faith", all rights reserved | | **No.** Teaching order as reference only. |
| Unicode Character Database (letter names, case pairs) | https://www.unicode.org/ucd/ | Unicode License v3 | Unicode Character Database, Unicode, Inc. | Yes. Draft letter names only (D-19). |
| Gabriel's reviewed Divine Liturgy edition | urn:tiaspi:liturgy-edition (local file, imported with npm run liturgy:import) | Owned by the project | Edition title and approving clergy, when supplied | Not yet: edition not supplied; needs clergy approval (BRIEF 3.7) |
| tasbeha.org hymn texts, lessons and translations | https://tasbeha.org | Written permission by email from St. Mark Coptic Orthodox Church, Jersey City (the site's sponsor), filed at permissions/2026-12-10-st-mark-jersey-city-email.png: "You may use these sites as long as you credit the church." | St. Mark Coptic Orthodox Church, Jersey City, NJ (tasbeha.org) | **Yes** (D-42), with church credit on every screen that uses it. Each item still needs its own source record and review. |
| Crum, A Coptic Dictionary | coptot.manuscriptroom.com | Not copied; links only | | Links only |

## Fonts

| Font | Source URL | Licence | Notes | Ships? |
|---|---|---|---|---|
| Noto Sans Coptic 2.004 | npm @fontsource/noto-sans-coptic 5.3.1 | OFL 1.1 | Full Coptic block, U+03E2 to U+03EF, U+0300, U+0305, U+FE24 to U+FE26. Regular only. No Greek. | Yes |
| New Athena Unicode 5.008 | https://www.apagreekkeys.org/NAUdownload.html (NAU5_008woff.zip) | OFL 1.1, reserved font name "New Athena Unicode" | Phase 0 tested v5.005 from a GitHub mirror (github.com/SteelWagstaff/new-athena-unicode) because the official host is blocked here. 5.005 lacks U+FE24 to U+FE26; 5.008 release notes say it adds four combining characters for Coptic. Ship only the official 5.008 files. | Yes, after official 5.008 download and re-test |
| FreeSerif (GNU FreeFont 20211204) | Ubuntu package fonts-freefont-ttf | GPL v3+ with font exception | Missing 42 Old Coptic / Nubian code points (none used in Bohairic). | Fallback only |
| Gentium Plus 6.101 | npm @fontsource/gentium-plus | OFL 1.1 | Latin + Greek | Candidate |
| Literata 3.103 | npm @fontsource/literata | OFL 1.1 | Latin + Greek | Candidate |
| Alegreya 2.009 | npm @fontsource/alegreya | OFL 1.1 | Latin + Greek | Candidate |
| Source Sans 3 | npm @fontsource/source-sans-3 | OFL 1.1 | UI labels on the font test page | Candidate |
| Antinoou 1.006 | https://www.evertype.com/fonts/coptic/ | Proprietary freeware. Licence text embedded in the font: "Conversion or alteration ... into other formats ... strictly prohibited", "may not be made available through any other medium ... without permission", bundling requires contacting the copyright holders. Licence URL: http://www.evertype.com/fonts/coptic/antinoou-licence.html | **No.** Needs written webfont permission from Michael Everson / IACS. |

## Libraries

| Package | Licence |
|---|---|
| @stmarkus/coptic-font-unicode-converter 2.0.0 | ISC (declared in package.json; no LICENSE file in repo) |
| ts-fsrs 5.4.2 (D-21) | MIT |
| dexie-react-hooks 4.4.0 | Apache 2.0 |
| Next.js 16.5.1, React 19.3 | MIT |
| dexie 4.4.7 | Apache 2.0 |
| @serwist/next 9.6.0 | MIT (not used, D-20) |
| Playwright | Apache 2.0 |

## Audio and images

| Item | Licence | Ships? |
|---|---|---|
| Archive recordings, speaker spk-archive-1 in content/audio/speakers.json | Consent and licence from rights holders pending (D-14) | Not yet. The build keeps every clip of a speaker without signed consent out of learner bundles. |
| tasbeha.org recordings | None stated; many different cantors and churches. The church's email says "these sites"; recordings are by individual cantors whose consent is a separate question | **No.** On hold: rule 7 bans audio from hymn sites unless Gabriel changes it, and each performer's consent is needed (D-40, D-41). |
| ffmpeg (used locally by npm run audio to encode Opus and AAC; not shipped) | LGPL/GPL, system package | Tool only |

No images yet.
