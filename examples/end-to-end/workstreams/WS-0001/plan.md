---
checks:
  - notification-preference.test
  - account-settings.test
  - full-suite
  - web-ios-behavior
---
# Plan: Notification Preferences

1. Add the persistence field with a safe opt-in default.
2. Add the read and update paths.
3. Add an accessible web control and iOS control.
4. Add tests for default, update, persistence, and read failure.
5. Run focused tests, the full suite, independent review, and QA.
6. Update canonical memory and write the final handoff.

## Verification

- Focused preference tests pass.
- Web and iOS behavior matches the approved interface.
- Existing notification behavior remains unchanged.

## Next action

Implement the approved design.
