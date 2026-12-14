# Store activity recovery readings in check-ins

## Status

Accepted.

## Context

The activity form and the daily check-in can both capture a morning reading. A separate activity store could give readiness, baseline calculations and the response model different values for the same morning.

## Decision

The activity date selects the existing check-in. Save a partial record when needed. Keep a compact comparison snapshot on the activity for the receipt and maintain check-in revisions on edits.

## Consequences

The journal is validated and saved as a single candidate. Existing check-in validation and source-compatible baseline rules apply. Multiple activities on a date share the same morning reading.
