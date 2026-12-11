# User-selected activity files in Stride v0.8

The import flow reads a file selected by the user in the browser. Parsing performs no network requests and does not contact Strava or another provider. Previewing a file does not save a training log. The user chooses the date and planned session and confirms effort, pain, and any race/time-trial evidence before saving. No raw track coordinates are returned in the normalized candidate or required for model input.

## Supported formats

- GPX: recorded `trk`/`trkseg`/`trkpt` tracks, optional elevation, timestamps and heart-rate extension. Each track becomes a candidate. Distances use the haversine formula; separate segments are not bridged across recording gaps. Elevation gain sums positive recorded elevation changes. Both values are estimates and can differ from a device or app's filtered values. GPS speed is not used to invent moving time. A route-only file is not treated as a completed workout.
- TCX: activities, lap `TotalTimeSeconds` and `DistanceMeters`, optional tracks/heart rate. Lap duration is labelled recorded duration, not verified moving time. Track timestamps, when present, preserve elapsed duration separately. Course-only files are rejected.
- CSV/TSV: a header followed by one activity per row. Comma, semicolon and tab separators, quoted fields and embedded line breaks are supported. Explicit distance headers such as `distance_km`, `Distance (m)` and `distance_miles` are accepted. Explicit duration headers such as `duration_minutes`, `elapsed_seconds` and `moving_minutes` are accepted. Unqualified `Duration`/`Time` can use `HH:MM:SS` or `MM:SS`; an unqualified numeric duration is rejected to avoid guessing seconds versus minutes. `date`, `name`, and `sport` are typical remaining columns.
- Strava `activities.csv`: recognized by `Activity ID` and `Activity Date`; numeric `Elapsed Time`/`Moving Time` are seconds. In the common archive layout with repeated `Distance` columns, the last detailed column is read as meters; the preview explicitly states this assumption. A single unitless `Distance` is ambiguous and must be renamed with the correct unit before import. This is intentionally narrower than guessing every Strava CSV variant or account locale.

Example generic CSV:

```csv
date,name,sport,distance_km,moving_minutes,elapsed_minutes,average_hr,elevation_gain_m
2026-11-26,Easy run,Run,5,35,37,142,25
```

FIT binary files and compressed ZIP/GZ archives are not parsed in this version. Unzip an archive and select its CSV/GPX/TCX file, or export TCX/GPX from the recording service. Unsupported files produce a clear error.

## Track analysis (GPX and TCX with timestamps)

When a track has timestamps and coordinates, `track-analysis.mjs` splits it into stopped, walking and running segments and guesses the session type. Nothing leaves the device and no coordinates are stored: the saved `importedActivity.analysis` holds only totals, walking breaks (with clock time), fast repetitions, a type, a confidence level and a one-line reason.

- **Walking** is recognised from cadence (below about 68 steps per minute per foot) or speed (slower than about 9:50/km). Cadence matters: a steady 8:00–8:30/km run must not count as walking. GPX `gpxtpx:cad` and TCX `RunCadence` are read when present; without cadence only speed is used.
- **Stopped** is a speed under 0.4 m/s, zero cadence, or a gap of more than 10 s between points.
- **Interval**: at least three runs of 45 s or more at 1.3 times the median running speed, of similar length. Needs no heart rate.
- **Tempo**: at least 15 minutes, and at least half of the running time, at 92% of max heart rate or higher. This needs **Max heart rate** in the profile; without it a tempo run is reported as easy with low confidence. The value is deliberately not inferred from past runs, because easy-only history would put it too low.
- **Long**: moving time reaches 85% of the plan's long-session reference.
- Otherwise **easy**.

With activity role "Detect automatically", the result decides the role (interval and tempo count as quality). A role the user confirmed always wins, and a self-reported RPE of 7 or more is not overruled by an "easy" guess. Saved moving time is not changed.

The thresholds were tuned on four recordings from one runner (`test/fixtures/run-profiles.json` keeps only speed, cadence and heart rate per 10 s, with no coordinates or timestamps). Treat them as a starting point: they have not been checked against other runners, treadmill files, trail runs, strollers or run/walk plans.

## Dates, missing data and limits

ISO dates and ISO timestamps are accepted. Timezone-aware timestamps are displayed in the app's existing `Asia/Ho_Chi_Minh` timezone, including correct date changes across midnight. Timezone-less timestamps retain their written date/time. English Strava dates such as `Nov 26, 2026, 6:00:00 AM` are supported. Ambiguous numeric dates, invalid calendar dates, malformed numeric values and inconsistent moving/elapsed times are rejected. Missing moving time, heart rate or date remains missing; the preview explains it rather than manufacturing a value.

The limits are 8 MB per file, 10,000 track points, 1,000 activities and 2,000 laps. XML declarations with DTD/entities, malformed XML, excessive nesting and unknown entities are rejected. Text is parsed as data and is never executed. UI rendering must escape activity names and filenames like any user input.

## Comparing a completed run

`compareActivity(activity, prescription, plannedSession)` returns actual and target duration/distance/pace, ratios, metrics, limitations and a review summary. A steady run can compare average pace against its target band. Trail or substantial recorded climbing prevents a flat-road pace judgment. Whole-run average pace does not assess tempo/interval quality because it mixes work, recovery and warm-up. Laps are compared only when an explicit expected segment list has the same count and compatible durations. Otherwise lap adherence remains unknown, and duration and user effort feedback remain available. Being above target is extra load, not automatically a better performance.

An import fingerprint can flag a repeated import before saving. It is a local duplicate aid, not a security signature or evidence of fitness. Existing logs are never overwritten by the parser.

Imported file provenance is `origin: 'user_file'`, separate from provider API records (`origin: 'strava'`). This records how the data arrived; it is not a representation that Strava has reviewed or approved the app's use. No API data is relabelled to bypass provider restrictions.

## Sources checked on 26 November 2026

- [Topografix GPX 1.1 schema](https://www.topografix.com/GPX/1/1/) defines metric GPX fields, tracks and separate track segments.
- [Garmin Training Center Database v2 schema](https://www8.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd) defines TCX lap and trackpoint fields; the browser text reader could not render this XML schema directly. [Strava's upload documentation](https://developers.strava.com/docs/uploads/) confirms use of Garmin TCX v2 and its lap totals.
- [Strava's user export guide](https://support.strava.com/en-us/articles/15401919-how-do-i-export-my-strava-data) describes original/TCX/GPX and user-requested account exports. User-selected export support does not require registering an API application in Stride.

Tests use synthetic files to verify units, namespaced XML, midnight conversion, segment gaps, missing moving time, duplicate detection, malformed input and honest interval/terrain comparisons. They do not establish that every vendor export variant is supported.
