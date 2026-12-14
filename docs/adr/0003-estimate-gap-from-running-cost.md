# Estimate grade-adjusted pace from running cost

## Status

Accepted.

## Context

A fixed pace correction per grade cannot represent the asymmetric uphill and downhill energy costs measured by Minetti et al. (2002).

## Decision

Use the published running cost at the measured grade divided by its value at zero grade. Integrate equivalent distance over running segments and clamp the input to the paper’s grade range.

## Consequences

Flat grade gives recorded running pace. Power-hike segments use their own terrain classification. GAP is an estimate based on treadmill measurements from 10 runners.

[Minetti et al. (2002)](https://iris.unibs.it/handle/11379/25415)
