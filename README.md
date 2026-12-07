# Stride v0.10.1 — training planner and race forecasts

## User request and resulting implementation

Find more real running/race datasets, compare predictions with outcomes, and improve the application rather than stopping at an error report. The original v0.8.1 checkout and restore archive are preserved. Work is in the separate `app/` checkout.

The deployed predictor now has a fitted population correction on top of VDOT race equivalence. It uses shorter-race distance and pace plus current weekly running volume. Half-marathon and marathon have separate models. Marathon training pace uses the same corrected estimate. Easy/threshold/interval/repetition retain benchmark VDOT. No gains are invented from the selected plan duration. Existing validated personal conversion takes priority; it is not multiplied by the population correction.

## Author-provided dataset

Andrew J. Vickers and Emily A. Vertosick (2016), *An empirical study of race times in recreational endurance runners*, DOI [10.1186/s13102-016-0052-y](https://doi.org/10.1186/s13102-016-0052-y). [Full publication](https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509/). [Publisher Additional file 2](https://media.springernature.com/full/springer-static/esm/art%3A10.1186%2Fs13102-016-0052-y/MediaObjects/13102_2016_52_MOESM2_ESM.xlsx).

The source workbook is `data/races-source.xlsx`, SHA256 `efee4d95613f10280082ebe4b44bbfce327594c0d7552b10995e51c39088ff22`. It contains 2,303 anonymous runner records and a variable dictionary. Article CC BY 4.0; the publisher states the CC0 dedication applies to the accompanying data unless otherwise stated. Original workbook retained unmodified. `data/source.csv` is a numeric extraction of its data sheet. Distances/times produce **race pace**, not daily training pace. Typical weekly mileage is reported for training toward the longest race.

This survey has no race dates or detailed daily training pace histories. Consequently this is held-out **cross-distance equivalence** validation, not prospective next-race validation. Race results and mileage are self-reported. It does not validate HRV-driven adaptation or injury decisions.

## Leakage controls and model selection

Use raw race times only, never adjusted times or author forecasts. Select ordinary difficulty levels 2/3/4 for comparable source/target courses. Weekly volume: 5 miles/week to 160 km/week. Exclude HM targets from runners with a reported marathon because their mileage describes marathon training. Eligible: 1,706 runners / 2,470 shorter-race-to-target pairs. All pairs from one runner stay together; each runner has total weight one per target.

Author group 1 fits coefficients and standardization; group 2 selects constant/linear/interaction bases and ridge penalties 1/10/100 by MAE and calibrates residual-ratio ranges. Group 3 is held out from both fitting and selection. Selected HM interaction model uses alpha 100; FM linear uses alpha 1. Target is log(actual time / VDOT equivalent). Predictors are log(source distance/10 km), log(source pace/5 min/km), log((weekly km+10)/50); HM adds distance-volume and pace-volume interactions. Correction is bounded 0.85–1.60. No target time, target splits, target fitness or target difficulty is a predictor; difficulty is used only for filtering. Group assignments are inherited from the author data; this is a single-source split, not external-cohort validation.

## Held-out outcomes

| Target | Test runners / pairs | VDOT MAE, min | Improved MAE, min | Reduction | RMSE before / after, min | Bias before / after, min |
|---|---:|---:|---:|---:|---:|---:|
| Half marathon | 254 / 338 | 6.922 | 6.351 | 8.25% | 9.735 / 9.083 | -2.523 / -1.274 |
| Marathon | 307 / 462 | 17.980 | 12.073 | 32.85% | 24.621 / 17.916 | -15.581 / -0.656 |

MAE means average absolute finish-time error; bias below zero means predictions were too fast. Each runner contributes equally. The cohorts are disjoint, giving 561 distinct held-out runners. Paired runner bootstrap (5,000 resamples, seed 20261127) 95% intervals for absolute-error reduction: HM 0.240–0.891 min; FM 4.564–7.237 min. Validation-derived nominal 80% ranges cover 75.8% HM / 78.8% FM test outcomes, so they are labeled empirical ranges rather than guaranteed individual confidence intervals. Full values: `test-results.json`; all 800 held-out predictions: `heldout-predictions.csv`.

The actual browser JavaScript predictor was run against every held-out pair by `verify-runtime.mjs`. `runtime-results.json` matches Python's MAE for both distances, with zero domain fallbacks.

## Application behavior

Stride is a local-first running and strength planner with a calendar, activity journal, and HM/FM race-equivalence estimates. The application is in `app/`; the root Python scripts train and evaluate the population model.

A recent confirmed race in the supported distance and pace range is required for a population correction. With missing weekly mileage, the app uses a distance-specific constant fitted in group 1. For volume below 8.05 km/week, it starts at the low-volume boundary and allows only a slower adjustment toward the constant. Above 160 km/week, it uses the upper boundary. Boundary estimates have illustrative ranges. HM estimates above 80 km/week note sparse survey coverage. Logged volume is the median of at least eight complete weeks among the last twelve; otherwise the app uses the profile's typical mileage.

| Model | HM MAE | HM MAPE | FM MAE | FM MAPE |
|---|---:|---:|---:|---:|
| VDOT | 6.92 min | 5.78% | 17.98 min | 7.52% |
| Riegel (1.07) | 6.55 min | 5.48% | 15.74 min | 6.58% |
| Constant correction | 6.62 min | 5.56% | 12.69 min | 5.47% |
| Race + volume | 6.35 min | 5.30% | 12.07 min | 5.19% |

MAPE averages the absolute error as a percentage of the actual finish time. All four rows use the same runner-weighted survey pairs in group 3. The [original paper](https://doi.org/10.1186/s13102-016-0052-y) used Riegel with exponent 1.07 and selected the longest shorter race. Here all compared models use the same per-pair shorter race, so the table is not a reproduction of the paper’s original metrics.

## Reproduce

Tested with Python 3, numpy 2.2.6, pandas 2.3.3, scipy 1.15.3, scikit-learn 1.7.2 and Node 24. The supplied CSV avoids an Excel reader dependency. From this folder:

```sh
python3 train.py --out runs/my-survey-fit
python3 evaluate.py --input runs/my-survey-fit --out runs/my-survey-test
python3 compare_candidates.py
node verify-runtime.mjs
cd app
node --test test/*.test.mjs
node scripts/prepare-mobile.mjs
node node_modules/@capacitor/cli/bin/capacitor sync
node scripts/build-worker.mjs
node scripts/smoke-worker.mjs
```

`evaluate.py` reads locked parameters, uses group 2 to calibrate intervals and scores group 3 without fitting. Each run requires a new output directory. See [the research runbook](RUN-RESEARCH-v0.10.md). `model-final.json` is the selected fitted model plus validation-derived intervals. Do not use group 3 repeatedly to select new variants. A future revision needs a new external or prospective test set.

The research ZIP contains data, scripts and results. Runtime verification additionally needs the sibling `app/` from the delivered app-source ZIP. `patch_vdot.py` / `finalize-app.py` are implementation history helpers and are not required for reproduction; do not rerun them on an already updated checkout.

## Candidate experiments

Five-fold cross-validation grouped by runner on groups 1+2, with ridge alpha fixed at 10, gave FM MAE 12.47 min for volume only vs 12.43 min for the linear model. HM linear scored 6.17 min vs 6.08 min with interactions. About 7.7% of eligible HM and 28.8% of eligible FM runners in these development groups reported over 80 km/week.

On the same runners with two shorter results, adding a two-distance Riegel exponent changed FM MAE from 10.59 to 10.48 min (335 runners) and HM from 5.64 to 5.71 min (190). The survey has no race dates, so these are cross-distance comparisons. Simplified, two-race and personal pooling candidates need independent or prospective validation before replacing production models. `compare_pooling.py` accepts a consented JSON array of matched forecasts and actuals with `runnerId`, `raceDate`, `createdDate`, `goal`, `baselineMethod`, `baselineMinutes`, `actualMinutes` and `comparable` fields. Run it on data with verified result availability. No such matched longitudinal data is included.

The survey data license and attribution are in [DATA-LICENSE.md](DATA-LICENSE.md).

## Remaining limits

This improves current cross-distance race estimates within this survey. It does not prove prediction accuracy for the user's next race or learning of future training response. Weather, course, race order, self-report error, selection bias and fitness changes remain unmeasured. An additional small web dataset with `sp4week`, `km4week` and marathon outcomes was located, but its source copies have inconsistent field definitions and no verified primary collection documentation; it was not mixed into fitting or used to claim independent validation. No change is made to strength progression or HRV readiness logic by this race-prediction revision.
