# Stride v0.10

The calendar opens on the current week for existing profiles. The selected day's sessions appear above the week list. The month grid uses short activity labels and shows the full list below the selected date. Workout details retain running steps and strength progression. The import screen presents the planned/actual comparison before saving. Completed activities and the next impacted workouts remain visible in the receipt.

Browser and native saves share a journal revision. A native failure no longer silently replaces a newer browser copy on restart. Invalid or unsupported saved data remains available through recovery export. Timers are keyed by date and session. The progress chart scales all seven bars using the same daily totals.

In Training plan → Why this estimate?, save the current prediction for a future race. Later, log the elapsed result as a confirmed benchmark on the race date. The app matches a result by date and distance. It keeps the recorded inputs and predictions after profile edits. Personal conversion must beat the matching VDOT or race-volume baseline by more than 5% over at least six comparable saved seven-day forecasts for that goal. The thresholds are v0.10 design choices. Existing historical diagnostics stay visible, and the v0.9 population coefficients continue to serve as the baseline.

Adjustments now includes a paired comparison of prediction errors with and without HRV for each outcome. It uses the same validation dates with compatible HRV and does not alter the load selection thresholds.

Source and build assets use `package.json` as the release version. Run `npm run assets:sync` after updating it or adding a public module. The mobile prepare script resolves the versioned web entry and substitutes the native entry.
