# Architecture

Stride is a local-first training planner (running, strength, isometrics). Everything runs in the browser or a Capacitor shell; the journal lives in localStorage (`stride-training-v2`). No data leaves the device when parsing files or running models.

## Layout
- `app/dist/*.mjs`: the app itself (tracked source, served as-is). `app.mjs` renders views and handles events; other modules are pure logic or markup helpers.
- `app/worker`, `app/server`: static hosting plus optional, unconfigured-by-default Strava OAuth routes (API data stays separate from user data, see `app/STRAVA.md`).
- `app/native`, `app/android`, `app/ios`: Capacitor wrappers around the same `dist`.
- Repo root `*.py`: reproduce and test the race-forecast model on a public survey dataset (README).

## Plan and adaptation
`program.mjs` / `engine.mjs` build the multi-week plan and daily decisions; `progression.mjs` handles exercise progressions; `calendar-*` handles flexible days. `response-model.mjs` (per-user ridge regression) predicts next-day response and only changes dose after beating a baseline. `activity-role.mjs` classifies easy / long / quality from the user's own labels.

## Race fitness
`vdot.mjs` (Daniels–Gilbert) sets pace zones from a confirmed race or time trial; `race-population.mjs` and `race-snapshots.mjs` add the survey-fitted correction and personal validation. Easy training does not set VDOT.

## Activity import and analysis
```
file (GPX / TCX / CSV)  ->  activity-import.mjs  ->  candidate {distance, time, hr, laps, analysis}
                                   |
                                   +-> track-analysis.mjs: samples -> run/walk/stop, session kind
                                         +-> effort-metrics.mjs: zones, TRIMP, efficiency, drift, running index
user review (RPE, pain, role)  ->  saved log { load = minutes x RPE, importedActivity.analysis }
```
Only compact totals are stored; coordinates never are. `import-view.mjs` renders the preview and the saved effort card.

## Training load
`training-load.mjs` smooths daily session-RPE load (manual and file-imported logs) into fitness, fatigue, form and weekly change; `load-view.mjs` renders the Progress card. Informational only: no model, plan or forecast reads it.

## Offline and tests
`dist/sw.js` precaches the shell; `npm run assets:sync` regenerates its file list and `?v=` suffixes. `npm test` in `app/` runs the unit and UI tests (UI tests drive `app.mjs` with stubbed DOM globals).
