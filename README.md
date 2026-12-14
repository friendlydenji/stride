# Stride 0.12.0

Stride is a local-first training planner for road running, trail and ultra running, and strength training. Choose English or Tiếng Việt in the header. The app stores your training history on this device. Use the profile page to export a JSON backup.

## Get started

1. Open **Profile & imports** and choose a goal and your available training days.
2. For trail and ultra plans, enter recent weekly running time, your longest recent run and weekly ascent. The plan shows the required preparation time and weekly ascent targets.
3. Log a session from the calendar or import a GPX, TCX or CSV. Check the activity details before saving.

For a local web preview, run `python3 -m http.server 8000 --directory app/dist` from the repository root and open [http://localhost:8000](http://localhost:8000).

The [architecture](docs/architecture.md) and [activity rules](docs/rules.md) describe how the app works. The root Python scripts reproduce the survey model, compare candidates and check the JavaScript implementation.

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

The actual browser JavaScript predictor was run against every held-out pair by `verify-runtime.mjs`. `runtime-results.json` matches Python's MAE for both distances for VDOT, volume and the missing-mileage correction.

## Application behavior

A recent confirmed race in the supported distance and pace range is required for a population correction. With missing weekly mileage, the app uses a distance-specific constant fitted in group 1. For volume below 8.05 km/week, the estimate cannot be faster than the lower boundary of the volume model. For 10K in 50:00, the forecast at 5 km/week equals the boundary estimate. Above 160 km/week, it uses the upper boundary. Boundary estimates have illustrative ranges. HM estimates above 80 km/week note sparse survey coverage. At 100 km/week or higher, the app shows the point estimate without an interval. Logged volume is the median of at least eight complete weeks among the last twelve; otherwise the app uses the profile’s typical mileage. Leave that input blank if unknown.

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

`evaluate.py` reads locked parameters, uses group 2 to calibrate intervals and scores group 3 without fitting. Each run requires a new output directory. `model-final.json` is the selected fitted model plus validation-derived intervals. Do not use group 3 repeatedly to select new variants. A future revision needs a new external or prospective test set.

## Candidate experiments

Repeated five-fold cross-validation uses groups 1+2 only, with 20 deterministic runner-ID assignments and ridge alpha 10. Values are mean ± sample SD of run-level MAE in minutes. The paired differences use the same folds.

| Comparison | Candidate | Reference | Paired difference |
|---|---:|---:|---:|
| FM volume only vs linear | 12.473 ± 0.031 | 12.449 ± 0.052 | +0.024 ± 0.044 |
| HM linear vs interaction | 6.173 ± 0.025 | 6.058 ± 0.029 | +0.115 ± 0.019 |
| FM two benchmarks vs one, same 335 runners | 10.461 ± 0.116 | 10.577 ± 0.085 | −0.116 ± 0.068 |
| HM two benchmarks vs one, same 190 runners | 5.336 ± 0.061 | 5.307 ± 0.053 | +0.029 ± 0.046 |

The FM volume-only gap is smaller than its variation across splits. The SD describes sensitivity to splitting and is not a confidence interval. The candidate models still need independent or prospective validation.

Personal validation accepts forecasts saved 1–14 days before a race, takes the closest to seven days per race, and requires three distinct outcomes and more than 5% MAE improvement. Old snapshots with suffixes remain readable. Comparisons group by model version, while new snapshots store the applied mileage variant separately. The experimental `compare_pooling.py` takes matched forecasts and actuals as described in the research runbook. No longitudinal validation cohort is bundled.

The survey data license and attribution are in [DATA-LICENSE.md](DATA-LICENSE.md).

## Remaining limits

This improves current cross-distance race estimates within this survey. It does not prove prediction accuracy for the user's next race or learning of future training response. Weather, course, race order, self-report error, selection bias and fitness changes remain unmeasured. An additional small web dataset with `sp4week`, `km4week` and marathon outcomes was located, but its source copies have inconsistent field definitions and no verified primary collection documentation; it was not mixed into fitting or used to claim independent validation. No change is made to strength progression or HRV readiness logic by this race-prediction revision.
