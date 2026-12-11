# Audio

Real voices only (BRIEF 5.3, rule 7). No scraped audio, no text to speech.

- `speakers.json`: every speaker, with consent status and licence. Clips from a speaker whose consent is not `signed` never reach learners.
- `incoming/`: takes saved by the recording studio (`/studio`), one `.wav` plus a `.json` sidecar each. The local server writes them here when it runs with `npm run studio`; otherwise the studio downloads them and you move them here.
- `files/`: processed clips (`npm run audio`): silence trimmed, loudness normalised to -16 LUFS, encoded as Opus (`.opus`) with an AAC fallback (`.m4a`).
- `timings/`: word start times made with the follow-along timing tool (`/studio/timing`), one file per clip.
- `clips.json`: the clip list, written by `npm run audio`. Every new clip starts as `draft`.

`npm run content` copies only the clips that may be shown into `public/audio/`: in a learner build, approved clips from speakers with signed consent.
