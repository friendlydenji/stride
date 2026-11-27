# Race + weekly-volume forecast — v0.9

User requested running/race datasets and an actual model improvement, beyond an error report. An offline ridge residual model now adjusts half-marathon and marathon race equivalence using a confirmed shorter race and current weekly running volume.

Source: VickersAJ & VertosickEA2016, DOI10.1186/s13102-016-0052-y, author-released Additional file2 (2303anonymous runners). Raw race times only. No author-adjusted times, precomputed forecasts, target race pace/time/splits, target fitness or difficulty enter predictors. Race pace is derived from the shorter race distance/time. The survey does not contain timestamped training pace histories or race dates.

Group1 fits coefficients/normalization; group2 selects prespecified basis/regularization and ratio range; group3 is runner-held-out test. All pairs from one runner stay in one group; each runner has equal total weight. Weekly mileage only applies to the longest race reported, so marathon-training mileage is not reused for HM targets. Eligible2470pairs/1706runners. FM test307runners/462pairs: VDOT MAE17.980→12.073min (-32.85%), RMSE24.621→17.916min, mean bias-15.581→-0.656min. HM test254runners/338pairs: MAE6.922→6.351min (-8.25%). Runner bootstrap error-reduction intervals are positive within this survey; this is not external-cohort or prospective validation.

Features: log(shorter-race distance/10km), log(shorter-race pace/5min/km), log((weeklykm+10)/50). HM adds distance×volume and pace×volume. The log(actual/VDOT time) correction is bounded0.85–1.60. Source input support: recent comparable benchmark5–16.09km HM,5–21.0975km FM; pace2.5–10min/km; weekly volume8.04672–160km. Outside the domain, or with missing/stale/easy-only inputs, retain VDOT and explain the fallback.5K/10K remain unchanged.

Complete28-day recorded running history with confirmed rest can supply weekly volume. Incomplete logs do not override the explicit current profile volume. API/future data is excluded. Existing validated personal conversion takes priority and is not multiplied by the population correction; no claim is made that this legacy personal conversion beats the new population model. Plan length never manufactures future fitness gains.

Marathon-pace training targets now use the same corrected marathon forecast. Easy/threshold/interval/repetition remain tied to benchmark VDOT. A comfortable average training pace never becomes an all-out result automatically. Forecasts are current cross-distance estimates, not promises of training adaptation or readiness.

Validation-derived empirical ranges covered75.8%HM/78.8%FM held-out outcomes. These are survey ranges, not guaranteed individual confidence intervals. Self-report error, unknown race order, terrain/weather, fitness differences and selection bias remain. Raw respondent data stays outside the deployed app; only fitted parameters, provenance and aggregate metrics ship.

The new module is dist/race-population.mjs. RACE-MODEL-VALIDATION.json records source URL/hash and complete metrics; original v0.8.1 sources are retained separately. Final tests/build/publication are in the delivery note. Source attribution and licensing: author publication CC BY4.0/data dedication as stated by publisher.
