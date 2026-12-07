# Reproduce the Stride v0.9 population baseline with the v0.10 tools

From this directory, run:

```sh
python3 train.py --out runs/my-survey-fit
python3 evaluate.py --input runs/my-survey-fit --out runs/my-survey-test
python3 evaluate.py --out runs/my-locked-baseline-test
```

Each output directory must be new. Train verifies both the author workbook and its extracted CSV before fitting. Evaluate reads pairs and locked coefficients only. Calibration for the interval uses validation group 2 and the metrics use test group 3. The run manifest records input SHA-256 values, package versions, filters and runner split. Historical run manifests remain in `runs/`. Duplicate artifacts were removed. The root reference report also includes Riegel and the locked constant; the existing VDOT and race-plus-volume scores reproduced. Dataset provenance and attribution are in `README.md` and `dataset-provenance.json`.

## Prospective evidence

Stride saves date stamped snapshots in the local journal export under `raceSnapshots`. International-standard race distances are used for baseline targets. The matching manual or user-file benchmark must supply elapsed time. The app ignores Strava API records in its model inputs. Personal validation accepts forecasts saved 1–14 days before the race and uses one forecast per race, closest to seven days. For an external cohort, use a separately consented extract keyed by anonymous runner and date. Freeze provenance, race targets, training cutoff and candidate versions before opening the holdout; group by runner and preserve chronological order. Treat profiles whose training histories are incomplete as an explicit fallback group.

The survey still supports held-out cross-distance estimates, with MAE 6.35 min for HM and 12.07 min for FM, while the validation of a longitudinal population model depends on an eligible independent cohort. The Runtastic study, [Retrospective Analysis of Training and Its Response in Marathon Finishers](https://pmc.ncbi.nlm.nih.gov/articles/PMC8191845/), describes dated sensor based training data from app users. The [large Strava cohort](https://pubmed.ncbi.nlm.nih.gov/39616560/) was provided under a limited research license and is not publicly available. No new external cohort was used to train or validate a release candidate.


For the offline pooling experiment, pass a JSON array to `python3 compare_pooling.py matched.json`. Each row needs `runnerId`, `goal`, `baselineMethod`, `createdDate`, `raceDate`, `baselineMinutes`, `actualMinutes` and `comparable`. Include `resultAvailableDate` if the result was logged after race day. The experiment uses only outcomes available strictly before the forecast cutoff. Use consented data and verify availability before scoring.
