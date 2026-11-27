# v0.8 — goals, imported activities and traceable running paces

## User request

The user found Strava API app creation required a subscription and changed the requested approach: all app UI in English; import user-exported Strava/other-app activities for workout review; choose duration and 5K/10K/HM/FM/strength goals; optional dedicated strength with lower-body support otherwise; estimate finish times from current ability; use a VDOT/O2 formula for traceable workout pace and learn from actual feedback.

## Decisions and implementation

- Keep the existing Site and audience. Preserve v0.7 sources and histories; create a new source checkout and restore ZIP.
- English built-in UI, exercise descriptions, model reports, validation errors, accessibility labels, date/number formatting and API messages. Historical user text remains untouched.
- New goal-plan-v3 baseline: 4–32 weeks and six goals, with recovery/taper and distinct quality emphasis. Flexible available days and start/long-run choices remain. Strength support is lower/hip/core only. Readiness reasons are visible for short or insufficient-base race plans. Growth rates, readiness gates and volume caps are app design parameters.
- Local GPX/TCX/CSV preview and explicit save; no OAuth or network dependency. Retain file source/fingerprint, original workout/prescription snapshot, actual metrics and review. Keep elapsed/timer/moving durations distinct. Unsupported FIT/ZIP is explained. Prevent duplicate load and escape imported text.
- Compare planned/actual duration and distance. Steady road pace may be reviewed; structured tempo/interval/marathon work requires matching laps and suitable terrain. No whole-run average pass for quality sessions.
- Daniels–Gilbert equations estimate VDOT and equivalent race times. Training zones are transparent approximations, not proprietary V.O2 output. Easy-only scenarios are provisional. Current equivalence is not a promised end-of-plan performance.
- Explicit confirmed road race/time-trial logs provide fitness evidence. Chronological personal distance-conversion calibration must improve baseline error before use. Comparable steady-run pace/RPE feedback mildly adapts its zone after four earlier dates, without converting training into race evidence. Existing HRV/RHR/effort learning remains.
- Imported origin/source/target snapshots remain after manual edits. Legacy v0.7 program snapshots remain valid without rewriting numeric plans. Every calendar/ICS boundary follows the actual plan length.

## Validation and limitations

All 16 test files passed, including import UI, required feedback, duplicate handling, escaping, source preservation, backup restore, all goal types, legacy compatibility, pace arithmetic, chronology and structured comparisons. Native build preparation/sync and Worker packaging are separate checks. Browser/device visual validation and live-provider validation are reported in the delivery note. No clinical/performance efficacy is claimed from synthetic tests. Optional Strava API is not connected; webhook lifecycle and native OAuth remain incomplete.

## Sources

See VDOT.md and IMPORTS.md for formula/file sources. Goal-template context was checked against B.A.A. marathon planning and NHS Couch to 5K; the app's factors and readiness gates are not copied as validated prescriptions. The two original Excel references and v0.7 originals are unchanged.

Final preview attempt: the local page returned HTTP 200; CUA reported `Managed execution requires a usable CODEX_CLI_PATH`, so browser visual verification could not be completed. DOM simulation workflow tests passed. Native source assets and Worker are rebuilt from the final source for packaging; native compile/sign/device testing remains outstanding.
