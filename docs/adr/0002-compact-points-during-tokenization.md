# Compact points while tokenizing XML

## Status

Accepted.

## Context

Increasing the point cap alone retains a full XML tree on large recordings. A streaming rewrite would replace the current tag, attribute and entity validation path.

## Decision

Compact each completed GPX or TCX point to its analysis fields while tokenizing. Cap the source by bytes, points and retained XML complexity.

## Consequences

Memory still scales with the source text, point records and transient analysis arrays. The tree no longer holds child XML nodes for closed points. Recording analysis and the file review remain offline.
