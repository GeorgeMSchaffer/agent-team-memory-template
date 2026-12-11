# Design: Notification Preferences

## Decision

Store a boolean `productUpdates` preference with an opt-in default. Web and iOS
read and update the same setting through the product's existing account service.

## Alternatives

- Opt-out was rejected because the approved human decision prioritizes explicit
  user consent.
- Channel-specific preferences were rejected as outside the request.

## Interfaces

- Read: return `productUpdates`.
- Update: accept one boolean.
- Error: preserve the previous value and report the failure.

## Evidence

- `RAW-0001`
- `DEC-0003`
