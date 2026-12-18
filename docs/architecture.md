# Architecture

Stride is a local-first training planner (running, strength, isometrics). Everything runs in the browser or a Capacitor shell; the journal lives in localStorage (`stride-training-v2`). No data leaves the device when parsing files or running models.

## Layout
- `app/dist/*.mjs`: the app itself (tracked source, served as-is). `app.mjs` renders views and handles events; other modules are pure logic or markup helpers.
- `app/worker`, `app/server`: static hosting and optional Strava OAuth routes. Strava API activities are display-only and stay outside the models.
- `app/native`, `app/android`, `app/ios`: Capacitor wrappers around the same `dist`.
- Repo root `*.py`: reproduce and test the race-forecast model on a public survey dataset (README).

## Plan and adaptation
`program.mjs` / `engine.mjs` build the multi-week plan and daily decisions; `progression.mjs` handles exercise progressions; `calendar-*` handles flexible days. `response-model.mjs` (per-user ridge regression) predicts next-day response and only changes dose after beating a baseline. `activity-role.mjs` classifies easy / long / quality from the user's own labels.

Trail baselines carry version `goal-plan-v4`. `foundation.mjs` calculates entry requirements and weekly time/ascent budgets from the recorded profile. `calendar-plan.mjs` maps those budgets onto available days. The existing road and legacy baseline formats are still accepted. Trail sessions use duration, ascent and effort in `engine.mjs`.

## Race fitness
`vdot.mjs` (Daniels–Gilbert) sets pace zones from a confirmed race or time trial; `race-population.mjs` and `race-snapshots.mjs` add the survey-fitted correction and personal validation. Easy training does not set VDOT.

## Activity import and analysis

```text
GPX / TCX → compact point records → time and position or cumulative distance
           → track, effort and terrain → kilometre splits and downsampled profile
CSV        → reported totals and track-analysis status
Review     → workout match, context, role, effort, pain and morning recovery
Save       → validate one candidate journal → activity log plus same-date check-in
```

- `activity-import.mjs` tokenizes local files and keeps coordinates in the pending review. GPS-derived distance does not bridge recorded segments. Track samples may use cumulative distance when coordinates are absent. Device laps and calculated kilometre splits are separate.
- `track-analysis.mjs` classifies motion and recognizes easy, long, tempo and interval patterns. `effort-metrics.mjs` derives zones, TRIMP, efficiency, drift and running index. `trail-analysis.mjs` estimates grade, gain/loss, ascent and descent, power hiking, vertical speed and GAP. `splits.mjs` retains a compact distance, elevation, speed and HR profile.
- `recovery-context.mjs` merges morning RHR and HRV into the activity-date check-in. The activity holds a snapshot of measurements and same-source baseline comparisons. Check-in revisions preserve changed entries.
- `anaerobic-test.mjs` finds the 30-minute AnT test inside a track (called from `track-analysis.mjs`); `aerobic-profile.mjs` turns stored drift and AnT results into AeT, AnT and the ADS check across activities (`aerobic-view.mjs` draws the Progress card). They read stored analysis only, so activities saved before they existed have no readings until re-imported. They do not feed the response model or forecasts.
- `advice.mjs` is the local advice engine: ordered, explainable rules over those readings and recent runs (`advice-view.mjs` draws the Today card, `advice-state.mjs` validates the stored decisions). It only proposes; a plan changes when the user accepts, through the same `dayEdits` the day editor writes. It does not feed the response model, forecasts or VDOT.
- `activity-evaluation.mjs` records rule-based observations and missing inputs. `activity-trends.mjs` compares eligible sessions with prior runs and recent training. These outputs do not feed the response model or forecasts. A separate explicit benchmark confirmation can still affect VDOT.
- Journal backups include the stored profile but no coordinates. A profile can still hint at a route. Backup validation accepts old logs with none of the new fields.
- Run `node scripts/check-recordings.mjs test/fixtures` from `app/` for the detection confusion matrix. For other directories, supply a `labels.json` array with `file`, `role`, optional zero-based `activity`, `context`, `hrMax` and `longMinutes`. The bundled profiles represent four recordings from one runner. The model report shows local agreement when detected kind and a user-confirmed role are both available.

## Training load
`training-load.mjs` smooths daily session-RPE load (manual and file-imported logs) into fitness, fatigue, form and weekly change; `load-view.mjs` renders the Progress card. Informational only: no model, plan or forecast reads it.

## Application shell

Today, Coach, Progress and Plan share the same destinations on desktop and mobile. Profile opens from the account button. Today includes calendar week and month views, and Plan provides week-by-week targets. The Today summary and weekly list share the active day without repeating its session. Coach opens on model status and actions, with interpretation and validation details expandable.

The stylesheet uses the paper, accent and status tokens for the journal theme. It also defines the shared type scale, focus ring and touch targets. Be Vietnam Pro 5.3.1 is served from `app/dist/fonts/` with Latin and Vietnamese WOFF2 subsets and the OFL license. The service worker precaches those font files. Key numeric fields use a monospaced system face for aligned digits.

## Language

`i18n.mjs` selects English or Vietnamese at the UI boundary. `vi.mjs` contains Vietnamese display messages. Dates and numbers use the same selected locale. The preference is stored separately from the training journal, and workout data, notes, backups and model inputs retain their underlying values.

## Offline and tests
`dist/sw.js` precaches the shell; `npm run assets:sync` regenerates its file list and `?v=` suffixes. `npm test` in `app/` runs the unit and UI tests (UI tests drive `app.mjs` with stubbed DOM globals).
