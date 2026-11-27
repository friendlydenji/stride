# Race + weekly-volume forecast — v0.9

User requested running/race datasets and an actual model improvement, beyond an error report. An offline ridge residual model now adjusts half-marathon and marathon race equivalence using a confirmed shorter race and current weekly running volume.

Source: VickersAJ & VertosickEA2016, DOI10.1186/s13102-016-0052-y, author-released Additional file2 (2303anonymous runners). Raw race times only. No author-adjusted times, precomputed forecasts, target race pace/time/splits, target fitness or difficulty enter predictors. Race pace is derived from the shorter race distance/time. The survey does not contain timestamped training pace histories or race dates.

Group1 fits coefficients/normalization; group2 selects prespecified basis/regularization and ratio range; group3 is runner-held-out test. All pairs from one runner stay in one group; each runner has equal total weight. Weekly mileage only applies to the longest race reported, so marathon-training mileage is not reused for HM targets. Eligible2470pairs/1706runners. FM test307runners/462pairs: VDOT MAE17.980→12.073min (-32.85%), RMSE24.621→17.916min, mean bias-15.581→-0.656min. HM test254runners/338pairs: MAE6.922→6.351min (-8.25%). Runner bootstrap error-reduction intervals are positive within this survey; this is not external-cohort or prospective validation.

Features: log(shorter-race distance/10km), log(shorter-race pace/5min/km), log((weeklykm+10)/50). HM adds distance×volume and pace×volume. The log(actual/VDOT time) correction is bounded0.85–1.60. Source input support: recent comparable benchmark5–16.09km HM,5–21.0975km FM; pace2.5–10min/km; weekly volume8.04672–160km. Outside the domain, or with missing/stale/easy-only inputs, retain VDOT and explain the fallback.5K/10K remain unchanged.

Complete28-day recorded running history with confirmed rest can supply weekly volume. Incomplete logs do not override the explicit current profile volume. API/future data is excluded. Existing validated personal conversion takes priority and is not multiplied by the population correction; no claim is made that this legacy personal conversion beats the new population model. Plan length never manufactures future fitness gains.

Marathon-pace training targets now use the same corrected marathon forecast. Easy/threshold/interval/repetition remain tied to benchmark VDOT. A comfortable average training pace never becomes an all-out result automatically. Forecasts are current cross-distance estimates, not promises of training adaptation or readiness.

Validation-derived empirical ranges covered75.8%HM/78.8%FM held-out outcomes. These are survey ranges, not guaranteed individual confidence intervals. Self-report error, unknown race order, terrain/weather, fitness differences and selection bias remain. Raw respondent data stays outside the deployed app; only fitted parameters, provenance and aggregate metrics ship.

The new module is dist/race-population.mjs. RACE-MODEL-VALIDATION.json records source URL/hash and complete metrics; original v0.8.1 sources are retained separately. Final tests/build/publication are in the delivery note. Source attribution and licensing: author publication CC BY4.0/data dedication as stated by publisher.

---

# Running performance, pace and forecast calculations — v0.8

## What is calculated

`dist/vdot.mjs` implements the Daniels–Gilbert running performance equations with velocity `v` in metres per minute, race distance in kilometres, and elapsed race time `t` in minutes:

```text
oxygenCost(v) = -4.60 + 0.182258*v + 0.000104*v²
sustainableFraction(t) = 0.8 + 0.1894393*exp(-0.012778*t)
                           + 0.2989558*exp(-0.1932605*t)
VDOT = oxygenCost(distanceKm*1000/t) / sustainableFraction(t)
```

Equivalent time at another distance is found by numerical bisection for the time giving the same VDOT. Example: a 20:00 5K gives approximately 49.806 VDOT and a 41:28 equivalent 10K. VDOT is a running performance index; it is not a measured laboratory VO2max and is not calculated from height or weight. Calculations accept 1.5 km to the marathon and flag stale evidence. Performance well outside the population underlying the equations is extrapolation.

## Pace zones and their provenance

The app implements an inspectable equation-based approximation, not a licensed copy of the V.O2 calculator, its table, or its adaptive plans. Easy pace uses the inverted oxygen-cost equation at 59–74% of VDOT; Threshold at 88%; Interval at 98%. Marathon is the equivalent marathon pace, and Repetition is the equivalent mile pace. Non-Easy bands add ±1.5% pace tolerance. These factors and bands are app design choices; they must not be presented as exact V.O2 outputs. The oxygen fractions are not heart-rate zones. In particular, Easy does not establish an individual's physiological Zone 2.

Official V.O2 guidance differentiates E/M/T/I/R by purpose and intensity, uses roughly mile pace for Repetition, and describes changing the ratio of intensities gradually. It does not make all runs a race-effort fitness test. Short repetitions, long intervals and warm-up/cool-down still require suitable prescription by the plan engine; a pace table is not a training plan.

## Inputs and honest cold start

`profile.plan.race = {distanceKm,timeMinutes,date}` is an explicitly entered recent race or time-trial result. A log may update the benchmark only when `benchmark:true`, the sport is a comparable road run, and elapsed time is available. User-file imports require `elapsedMinutes` or `benchmarkTimeMinutes`; moving time is never silently substituted. Trail, painful benchmark logs, API-derived Strava records, ordinary training runs and future-dated results do not establish road race fitness. Reimported evidence is deduplicated; at most one benchmark per date enters the model. An updated result replaces the current performance anchor, rather than pretending that choosing more weeks improves fitness automatically.

With only an easy pace, VDOT remains `null`. A provisional internal oxygen-cost anchor assumes Easy corresponds to 0.69 of performance oxygen cost; all resulting performance estimates are marked low-confidence scenarios. Easy itself is the entered pace with a broad 0.95–1.10 range. A recent race/time trial replaces that assumption. A benchmark older than 90 days is also marked provisional. Numerical estimates can be displayed without claiming validated current fitness.

## What learns from the user's history

Two separate mechanisms are exposed with sample counts, bounds and reasons:

1. **Pace feedback tolerance.** Logs carry `paceReview:{zone,targetMin,targetMax,actualPace,comparable:true}`, RPE, pain and assessment. At least four earlier dates per zone, within 84 days, are required. Comparable normal conditions and zero pain are required; trail and Strava API records are excluded. High effort / “too hard” feedback can slow the zone by up to 4%; repeated low effort at or faster than target can speed it up by at most 2%. This is a bounded feedback estimator, not a trained race-fitness model. Multiple logs on a date are one sample per zone. It never changes VDOT or race-equivalence forecasts.
2. **Personal distance conversion.** Confirmed benchmarks at different distances within 28 days produce `x=ln(targetDistance/sourceDistance)` and `y=ln(actualTime/equivalentTime)`. A one-coefficient ridge fit learns `y≈beta*x`, with `beta` bounded to ±0.08. Results with conversion errors above 25% are excluded as non-comparable. Before applying a correction, at least six historical pairs and three chronological checks are required. Every check fits only samples from strictly earlier dates. Mean absolute time error must beat unadjusted equivalence by at least 5%; otherwise the unadjusted model remains in use. Final forecast correction is also bounded to 0.85–1.20. Editing history rebuilds the fit and can disable it.

These gates are conservative implementation parameters, not clinical validation. Tests use synthetic data to verify arithmetic, chronology, duplicate handling and gates; they do not demonstrate improved accuracy for the real user. Normal workout completion never becomes proof of an all-out performance. Interval pace must be reviewed on work segments/laps rather than whole-run average pace.

## Forecast meaning

`forecastFor` returns the current equivalent finish time for 5K, 10K, HM or FM. It does not promise the runner can complete the goal distance today, and does not promise a particular result at the end of the selected plan. Distance-specific endurance preparation, weather, terrain, fatigue, pacing and fueling can change the result. The displayed ranges (±5% for 5K/10K, ±8% HM, ±12% FM, ±20% stale benchmark, ±25% easy-only scenario) are illustrative planning ranges, not statistical confidence intervals. A strength goal has no race finish time.

## Sources checked 26 November 2026

- [Daniels' Running Formula, fourth edition — author/publisher](https://us.humankinetics.com/products/daniels-running-formula-4th-edition): the VDOT system, training intensities and race-specific planning.
- [V.O2: Getting To Know Your Pacing Needs](https://support.vdoto2.com/2022/06/getting-to-know-your-pacing-needs/): official E/M/T/I/R purposes and repetition intensity. This source's percentages are **heart rate**, not the oxygen fractions used by this app.
- [Ask Dr. Jack Daniels — V.O2](https://news.vdoto2.com/2018/06/ask-dr-jack-daniels-crowdsourced-edition/): direct guidance on training foundations, appropriate supplemental training and cautious changes of performance assumptions.
- [Recommendations for marathon runners — research paper](https://d-nb.info/1245223712/34): equations 7–9 explicitly reproduce the Daniels–Gilbert oxygen-cost and sustainable-fraction formulas used here. Search-index text was accessible; the PDF fetch timed out in this session.

No affiliation with, endorsement by, or access to the proprietary V.O2 adaptive service is implied.
