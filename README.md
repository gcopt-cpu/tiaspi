# Tiaspi

A local-first, offline web app for learning Bohairic Coptic as used in the Coptic Orthodox Church. Read BRIEF.md and CLAUDE.md first; decisions are in DECISIONS.md.

## Run it on your computer

Needs Node.js 22 or newer (https://nodejs.org) and Python 3 (only to re-import source data).

```
npm install
npm run build      # builds content, checks it, builds the app into out/
npm run serve      # open http://localhost:3000
```

On a phone on the same Wi-Fi, open `http://<your computer's address>:3000`. For "Add to Home Screen" and offline use on an iPhone, the app has to be served over HTTPS (for example a local tunnel or later a host); on the computer itself, localhost works offline.

`npm run dev` starts a development server with live reload.

## Reviewer preview

No content has been approved yet, so the app starts in reviewer preview (Settings) and marks every unreviewed item. `npm run build:learner` builds a learner-only app with no draft content at all.

## Reviewing content

1. Open `/review`, type your name, approve, reject or correct items.
2. Press Export decisions and send the file to Gabriel.
3. Put the file in `content/reviews/` and run `npm run build`.

## Checks

```
npm test           # Vitest: normalization, collation, validation, pronunciation, FSRS, lessons
npm run validate   # validate-content: every Coptic string sourced, valid, licensed; learner bundles approved-only
npm run e2e        # Playwright + axe on phone and laptop sizes, including a lesson in airplane mode
```

If Playwright cannot download its own Chromium, point it at a local one: `PW_CHROMIUM=/path/to/chrome npm run e2e`.

## Re-importing source data

```
CDO_XML=/path/to/Comprehensive_Coptic_Lexicon-v1.2-2020.xml SCRIPTORIUM_DIR=/path/to/CopticScriptorium/corpora npm run ingest
```

Sources: https://github.com/KELLIA/dictionary (xml/) and https://github.com/CopticScriptorium/corpora.

## Layout

- `content/` source data (each folder carries its licence), units, pronunciation rules, reviews
- `scripts/` ingest (Python), build-content and validate-content (TypeScript), service worker generator
- `src/lib/coptic` normalization, validation, collation, search keys
- `src/lib/pronounce` rules engine (no approved rules yet)
- `src/app` pages: path, lesson, dictionary, review, settings, about
- `dev/fonts` Phase 0 font test page, `research/` Phase 0 scripts

## Audio (Phase 3)

Real recordings only. See `content/audio/README.md`.

1. Add the speaker to `content/audio/speakers.json` (consent stays `pending` until the signed document is in `permissions/`).
2. `npm run studio`, open http://localhost:3000/studio/ with reviewer preview on, and record or cut takes. They are written to `content/audio/incoming/`.
3. `npm run audio` (needs ffmpeg) encodes them; `npm run build` includes them in reviewer preview.
4. Time sentences at `/studio/timing/`, review recordings and timings at `/review/`.

## Conversation

16 units from the Learn Coptic course on tasbeha.org (St. Mark Coptic Orthodox Church, Jersey City), all draft until reviewed (DECISIONS D-47 to D-50). Source data: `content/conversation/tasbeha-learn-raw.json` (re-import with `python3 -I scripts/ingest_tasbeha_learn.py <lesson html dir> <out>`); reply pairs: `content/conversation/replies.json`. Reviewers approve them in the Review page under "conversation" and "replies".

## Liturgy

When the reviewed edition is ready: fill `content/liturgy/template.tsv` and run `npm run liturgy:import -- edition.tsv "Edition title"`.
