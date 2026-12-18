# Read AeT, AnT and ADS from activity analysis

## Status

Accepted.

## Context

*Training for the Uphill Athlete* defines aerobic threshold (AeT) by heart-rate drift in a steady 40–60 minute run, anaerobic threshold (AnT) by the average heart rate of a 30–60 minute hardest-sustainable test, and aerobic deficiency (ADS) by an AeT more than 10% below AnT. Uphill Athlete states the 10% gap in two ways: AnT ÷ AeT, and (AnT − AeT) ÷ AnT. Tests are often done as ordinary training runs, so asking for a separate test mode would leave most data unused.

## Decision

Derive the readings from imported recordings, using only what the track proves. Drift gives AeT as a lower bound, an exact value or a ceiling, and the Progress card never turns a bound into a point value. A run with walking breaks is not a drift test or an AnT test. Use (AnT − AeT) ÷ AnT because the AnT test page and the current 10 Percent Test article give the line as 90% of AnT. AnT heart rate is the whole-test average, as the AnT test page states. Thresholds that the sources do not give (40–70 minutes, 92% of max, 42 and 120 day windows) are product design values listed in `docs/rules.md`.

## Consequences

Readings are sparse for runners who run-walk, and the app says why instead of estimating. The ÷ AeT formula is stricter by about one heart-rate beat per 10 at typical values. Heat, hydration and sensor quality are not measured and can move drift. Stored activities need a re-import to gain readings.
