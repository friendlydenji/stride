# v0.8.1 — completed activities are official training records

## Request

The user reported that adding an activity seemed to analyze it only. They want it recorded as a completed training activity and included in ongoing assessment.

## Verified problems

The import form defaulted a submission without SubmitEvent.submitter to preview, and preview was its first submit button. Updating comparison also reset feedback fields. After unplanned activity imports, the selected-day hero and default day detail could continue showing a planned rest session even though the completed record existed. This made saving unclear and understated recorded training.

## Resolution

The primary action adds a completed activity; ordinary submission saves and preview is explicit. Preview preserves entered feedback. A save receipt confirms the date, actual metrics and inclusion in calendar/history/load, with links to the official record. Calendar presentation prefers completed activities on a day while keeping planned sessions separately visible. Completed-session durations use actual recorded minutes rather than the original planned minutes; the original snapshot remains available for comparison. Existing measured-feedback requirements, duplicate protection, provenance and original-target snapshots remain.

User-file records were already eligible for actual load, activity-role reconciliation and numeric response-model learning. The fix makes the save path explicit and verifies that those records reach each downstream calculation. Weekly eligibility also includes additional official records and considers their pain/high-effort signals, counting distinct activity dates. It does not turn every run into a race benchmark or fabricate model predictions without enough history.

## Restore and delivery

The v0.8 checkout and its delivery ZIP remain untouched. A separate v0.8 source restore archive is included with this delivery. The same Site identity and existing audience are retained. Test/build/publication results are recorded in the final delivery note.

A time-aware actual-load guard now includes earlier unexpected hard activities on the same day when both timestamps establish order. Later/unknown-time/self/API records are not used for that same-day guard. The saved receipt can show the resulting later-today adjustments.

Final validation: all 18 test files pass, including explicit-preview preservation, default save without submitter, manual/file receipts, official calendar/history after reload, outside-plan dates, duplicate protection, recorded80/planned40 separation, numeric load/response rows, extra-record weekly review, and time-aware same-day recovery. CUA still reports `Managed execution requires a usable CODEX_CLI_PATH`; browser visual verification remains unavailable. Native prepare/sync and Worker checks run as part of final packaging; no native compile/sign/device test.
