# Activity analysis rules

Product thresholds below are design choices unless a standard or a published method is named. The detection fixtures represent four recordings from one runner. The app also reports agreement with the roles confirmed in the local journal.

| Area | Current rule |
|---|---|
| Import limits | 20 MiB, 60,000 track points, 1,000 activities, 2,000 TCX laps, and 200 saved device laps per activity. XML depth is at most 32 and retained-node budget is 150,000. |
| Track eligibility | At least 60 points. At least 80% must have time and either coordinates or cumulative distance. Both time and distance must advance. |
| Speed and cadence | Speed uses a trailing 10 s window. HR averages valid values within ±15 s. Cadence uses a seven-sample median and values above 130 steps/min at the file median indicate total cadence. The split table shows total steps/min. |
| Motion | Stop below 0.4 m/s, at cadence zero, at a recording break or across a gap greater than 10 s. Walking is below 1.7 m/s or below 68 steps/min per foot at less than 2.2 m/s. Report walking breaks of at least 15 s for road, treadmill and trail. |
| Session detection | Surge at 1.3× the median running speed for 45 s. Join gaps up to 20 s. Interval detection requires at least three similar reps (within 50% of mean duration) with mean at most 480 s. Tempo uses 15 min at ≥92% max HR, over at least half of running time. Long is at least 20 min and 85% of the long-run reference. |
| Elevation | Five-point median, samples every 10 m, and a 3 m dead band. Grade spans about 30 m. Ascent/flat/descent boundaries are ±3%. |
| Trail hike and climbing | A power hike occurs at grade ≥8% with speed below 1.8 m/s or cadence below 68 steps/min per foot. VAM requires a climb lasting at least 60 s. Km-effort is distance in km plus positive elevation in metres divided by 100. |
| Trail estimates | GAP uses the Minetti running cost ratio and clamps grade to ±45%, the paper’s measurement domain. Estimated flat-equivalent efficiency requires at least 300 s of running with usable grade and HR. Trail excludes cardiac drift, running index and road pace comparisons. |
| Heart-rate metrics | Profile max HR must be 120–230 bpm. Samples below 30 bpm or above 115% of max HR are ignored. Without profile max HR, the cleaning display uses 240 bpm as the upper plausibility bound. Show sensitivity at −5 and +5 bpm, within the supported max range. |
| Effort coverage and zones | Require 70% time coverage and cap each sample weight at 5 s. Edwards TRIMP uses five zone weights from 1 through 5, with lower bounds at 50%, 60%, 70%, 80% and 90% of max HR. |
| Efficiency and drift | Require 300 s running with HR for efficiency and 1,200 s for drift. Drop up to 480 s or 20% as warm-up. Require 600 s per half, at least ten one-minute speed samples and speed variation at most 15%. Routes above 12 m climb/km and interval sessions withhold drift. |
| Running index | 120 s blocks, at least 100 s per block, at most 8% speed variation and 5 bpm HR movement between thirds. Accept 70–100% of max HR, with at least 5 qualifying blocks. |
| Splits and storage | Splits are 1 km with a final partial split. Profiles retain up to 120 samples. Ordinary activities target at most 8 KiB of track analysis and 2 KiB of evaluation. |
| Morning recovery | RHR 25–220 bpm. HRV greater than 0 and at most 500 ms, with metric (RMSSD/SDNN) and device. Baselines need 14 earlier compatible days within 28. Retain five revisions. Context flags RHR ≥7 bpm over baseline or HRV below 80% of baseline. |
| Evaluation | Execution flags ratios below 0.90 and above 1.10. Easy/recovery flags more than 20% measured time in Z3–Z5. Moving pace by distance half uses a ±5% change for negative split or fade. |
| Comparable runs | Same sport class, context and role, duration within ±25%, zero pain, and similar terrain. Road gain density difference ≤12 m/km. Trail difference ≤25% with a 10 m/km floor. Require four comparable readings across 21 days. Compare the change with median absolute deviation. |
| Training progression | Compare recorded distance and longest run in adjacent 28-day windows. Report matching planned runs in the last 28 days, existing 42-day training-load slope and adjacent 7-day trail ascent. Report pain context instead when pain was recorded in the last seven days. |
| Vertical training load | Trail or hiking with at least 300 m ascent or descent, at least 40 min and RPE ≥5 meets the vertical-load rule. |
| Possible benchmark | Pain-free non-trail run, RPE ≥8, within ±3% of 5K, 10K, half marathon or marathon with valid elapsed time and VDOT. The user explicitly confirms benchmark status. |


## Trail and ultra plans

These thresholds are product design values.

| Goal | Entry minutes/week | Base preparation weeks | Weekly minutes cap | Long run cap | Weekly ascent cap | Deload / taper |
|---|---:|---:|---:|---:|---:|---|
| Trail 25 km | 180 | 12 | 540 | 210 min | 1,200 m | Every 4th week / 2 weeks |
| Trail 50 km | 240 | 16 | 660 | 270 min | 2,000 m | Every 4th week / 2 weeks |
| Trail 100 km | 300 | 20 | 780 | 300 min | 3,000 m | Every 3rd week / 3 weeks |
| Trail 100 mile | 360 | 24 | 900 | 330 min | 4,000 m | Every 3rd week / 3 weeks |

- Entry longest-run time is one third of weekly entry minutes. Foundation weeks use the larger of the weekly-time and longest-run gaps at 7% growth, rounded up and capped at 16. The minimum accepted duration is preparation plus foundation, within a 48-week trail limit.
- Each loading week grows the peak time and ascent budgets by up to 7% during foundation and 10% thereafter. Deloads use 80% of the preceding peak. The next loading week uses that peak as the reference. Two-week taper uses 75% and 55%. Three-week taper uses 80%, 65% and 50%.
- A measured zero starts at 30 minutes/week, a 20-minute long-session cap and 30 m/week for the respective zero fields. The ascent allocation applies to hill and long endurance days. It is a plan target.
- Back-to-back runs start at 50 km and require four running days plus next-day availability. They are scheduled on loading weeks after foundation. If the pair crosses a week boundary, the next week also has to be a loading week. The 50 km pair is capped at 240 + 150 min, with second-run caps of 180 min for 100 km and 210 min for 100 mile.
- The profile's per-run time cap and available days can reduce scheduled time. Trail session targets use duration, ascent and effort. Road pace and finish times are unavailable for trail goals.
