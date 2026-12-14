# Stride v0.12.0

Goal-based running, calisthenics and isometric training with an English and Vietnamese UI, local activity imports and transparent pace estimates.

Choose **English** or **Tiếng Việt** in the header. Stride remembers the language on this device and uses the selected locale for displayed dates and numbers.

## Plan setup

Choose general hybrid fitness, 5K, 10K, half marathon, marathon or strength priority; 4–32 weeks; a start date; available days; running frequency; preferred long-run day; and full strength or lower-body support only. The plan starts from current weekly volume and experience. Every week is generated up front, with build/recovery phases and a race taper where applicable. Increasing frequency divides the weekly volume budget. Short or low-base race plans display foundation requirements; choosing a race does not guarantee readiness.

Full strength uses separate full-body sessions with exercise progressions. Support-only mode uses lower-body, hip and core movements. A strength goal may have zero runs. Any calendar day can be edited, and multiple completed activities retain separate records.

### Trail and ultra

Choose Trail 25 km, 50 km, 100 km or 100 mile. Enter recent weekly running minutes, longest-run minutes and weekly ascent. The app shows the minimum plan duration for that starting point. Trail plans run up to 48 weeks and display time, ascent and effort. A back-to-back run requires four running days per week and availability the day after the long run. Trail goals do not have road-equivalent finish-time forecasts.

## Race + volume forecast

HM/FM now support a model fitted to actual recreational race results plus weekly running volume. Held-out runner average error improved18.0→12.1min FM and6.9→6.4min HM in that survey. Recent in-domain confirmed shorter race evidence is required; unsupported inputs retain VDOT. Complete28-day actual history can supply volume; partial history does not override the profile. The dataset has no event dates or complete training pace logs, so this validates cross-distance equivalence rather than future training outcomes. See VDOT.md and RACE-MODEL-VALIDATION.json.

## Pace and race forecasts

Add a recent road race or time trial to obtain a Daniels–Gilbert VDOT performance estimate. Training workouts show pace ranges, time blocks and estimated distance. Easy-only inputs generate a clearly provisional scenario, not a validated VDOT or physiological Zone 2 measurement. Forecasts describe current equivalent race performance, not promised fitness at the end of the plan. See [VDOT.md](VDOT.md) for formulas, units, assumptions, illustrative ranges, personal calibration and sources.

Confirmed benchmark history can calibrate distance conversion only after chronological checks beat unadjusted equivalence. Comparable steady-run pace/RPE feedback can adjust pace tolerance within bounds. The existing personal Ridge model learns effort and next-day recovery responses from actual history, HRV and resting heart rate. Missing measurements remain missing; pain/recovery restrictions take priority. No external agent API is called.

## Completed activity records

Use **Add completed activity** after choosing a file and entering actual effort/pain. This saves an official calendar/history record, includes its measured load in assessment, and confirms what changed. Comparison preview is optional and preserves feedback. Unplanned completed activities appear prominently even on a planned rest day.

## Activity imports

Upload GPX, TCX or CSV exported by Strava, a watch or another app. Preview the measurements, choose the date and planned run, then supply actual RPE/pain and confirm before saving. Imported activities keep source provenance, a duplicate fingerprint, their original workout target and comparison. Review duration, distance, steady pace or matching quality-work laps. Whole-run averages never verify intervals, tempo or marathon-pace segments. Trail/hilly pace is not scored against road pace.

FIT binary and compressed ZIP/GZ archives are not supported directly. Export/unzip to GPX, TCX or CSV first. Files are parsed locally and are not uploaded. This route does not use Strava OAuth/API or require a Developer App. Optional API linking remains unconfigured and display-only; it does not feed the training models. See [IMPORTS.md](IMPORTS.md) and [STRAVA.md](STRAVA.md).

## Run and build

Requires Node 22 or newer. Dependencies are pinned in package-lock.json.

```sh
npm ci
npm test
npm run build:web
npm run mobile:sync
```

The web source is in dist/. build:web embeds public assets in a Worker at dist/server/index.js; server/ contains the optional Strava routes. The existing .openai/hosting.json project identity is preserved. Native assets are bundled in native/www and copied into the Android/iOS projects by Capacitor sync. See [MOBILE.md](MOBILE.md) for platform requirements.

## Storage and migration

Web history is saved in localStorage; native uses Capacitor Preferences. There is no account-based cross-device training sync. Export JSON backups and .ics calendars from the UI. Existing v0.7 histories and original baseline objects are retained; a configurable goal plan is created when the user explicitly saves the new profile form. User-entered historical notes/names are not translated.

## Verification and limits

The 33 test files cover legacy restoration, variable plans, progression, model chronology, VDOT arithmetic/calibration, activity formats/units, interval comparison, duplicates, import UI and escaping, required feedback, source preservation, backup roundtrips and offline routing. OAuth tests use a fake provider. Real-user prediction accuracy, native device behavior and live Strava access have not been validated. No native APK/IPA has been compiled or signed. Browser visual verification depends on the available preview tooling.

[CHANGELOG-v0.8.md](CHANGELOG-v0.8.md) records the request, implementation decisions and delivery scope. Earlier changelogs retain historical context.
