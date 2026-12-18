# Local advice proposes and the user decides

## Status

Accepted. Refines the earlier rule that activity evaluation does not change plans.

## Context

Evaluation told the runner what happened but not what to do next, and each run was read in isolation. A runner who imports every session gives the app enough evidence to suggest the next step, but heart-rate evidence is noisy (heat, hydration, sensor) and a wrong automatic change to a plan costs trust and can hurt. The app is local-first, so advice cannot depend on a server.

## Decision

Advice is a rule engine in the browser. Each item is built from stored readings and carries the numbers behind it and a confidence label. One item is shown at a time. Safety rules (pain, no max heart rate, low readiness) run first and silence tests and intensity. The engine never edits the plan by itself: accepting an item writes an ordinary day edit, and a “Not now” snoozes that kind. The next import reports what the accepted advice produced. Only decisions are stored, not advice text, so rules can improve without stale records. A language model may later explain an item but must not choose or change one.

## Consequences

Every suggestion can be tested and explained. Advice follows a fixed priority and a small set of sources (Uphill Athlete for AeT, AnT and ADS), so it will not cover every coaching question. The runner keeps control, at the cost of one tap per change. Evaluation and trend output still do not feed the response model, forecasts or VDOT.
