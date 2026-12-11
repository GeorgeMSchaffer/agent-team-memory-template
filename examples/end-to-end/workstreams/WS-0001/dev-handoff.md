# Producer to Dev: Notification Preferences

## Objective and completion

Deliver the opt-in preference on web and iOS. The setting is off for existing
and new users until they opt in, survives reload, and retains its prior value
when saving fails. The control announces its label and current state.

## Confirmed requirements and exclusions

Follow the [design](design.md) (`DEC-0001`) and [plan](plan.md) (`DEC-0002`).
The opt-in decision is `DEC-0003`; see the [captured request](../../raw/RAW-0001-notification-request.md)
and [canonical consent decision](../../wiki/decisions/product-update-consent.md).
Do not change delivery schedules, marketing content, other notification
settings, account identity, or consent policy.

## Owned work and outputs

Change only the notification-preference persistence and read/update paths,
the web and iOS account-settings controls, and their targeted tests. Record
the candidate revision and write [verification results](verification.md).
QA and reviewers own independent sign-off; Dev must not self-approve.

## Verification and escalation

Run `notification-preference.test`, `account-settings.test`, and the full
suite; exercise default, reload, failed save, and accessibility on web and iOS.
Stop if a data migration, API expansion, privacy change, or unresolved product
decision falls outside the approved plan.

## Next action

Write the failing existing-user opt-in default test before changing persistence.
