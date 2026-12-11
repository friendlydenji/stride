# Project instructions

## Project facts
Keep this section under 60 lines. Add a rule only after the same mistake happens twice.
- Stack: vanilla ES modules, no framework (`app/dist/*.mjs`, served as-is); Node >= 22; Capacitor 8 wrappers (android/ios); esbuild builds the worker; Python 3 scripts at the repo root reproduce the race-forecast model.
- Run / test / lint / typecheck commands (from `app/`):
  - Test: `npm test` (= `node --test test/*.test.mjs`).
  - Sync shell cache list after adding/removing a file in `dist/`: `npm run assets:sync` (rewrites `dist/sw.js` and `?v=` import suffixes).
  - Worker build: `node scripts/build-worker.mjs`, smoke: `node scripts/smoke-worker.mjs`.
  - Lint / typecheck: none configured.
  - Race model (repo root): `python3 train.py --out runs/<new-dir>`, `python3 evaluate.py ...`, `node verify-runtime.mjs`.
- Code conventions: pure, offline modules; no network calls when parsing user files; no coordinates stored; missing data stays missing (never invent values); import specifiers carry `?v=<package version>`.
- Do not:
  - Treat `app/dist/` as build output. It is the tracked source of the app.
  - Feed API-derived Strava records (`origin: 'strava'`) into any model or metric.
  - Reuse the race held-out group 3 to select new model variants.
- Done means (and how to verify it): `npm test` passes in `app/`, `npm run assets:sync` leaves no diff, new behavior has tests, docs updated in place.

## Docs policy
- Git history is the only version store. Never put versions in filenames (no *_v2, *_final).
- Allowed docs, nothing else:
  - AGENTS.md: instructions for agents. Short and accurate.
  - README.md: what it is, how to run/test. No changelog, no change notes, no rationale.
  - docs/architecture.md: how the system works NOW. Edit in place.
  - docs/rules.md: only if the project has domain rules (e.g. game rules, balance numbers). Current values, edit in place.
  - docs/adr/NNNN-short-title.md: ONE significant decision each (Context, Decision, Consequences, Status). Never edit an accepted ADR; add a new one that supersedes it.
- No other doc folders (no decisions/, notes/, changelog/).
- Dev notes do not belong in README: what changed -> commit message; why -> ADR.
- Before creating any new .md file, update an existing one. If none fits, ask.
- Plans, scratch notes, screenshots, reports go in `.tmp/`. Delete when done.
- Docs are short and specific. Every line must be useful.

## Repo hygiene
- Ensure `.tmp/` is in .gitignore.
- Never commit node_modules/, .tmp/, logs, build*/. (`app/dist/` is source here and is tracked.)
