# Workstream State Template

Copy this structured record into `workstreams/WS-####/state.yml`. Replace every
placeholder before using the file as live state.

```yaml
---
workstream_id: WS-0000
owner: producer
status: captured
artifacts:
  - workstreams/WS-0000/intake.md
evidence:
  - raw/RAW-0000-source.md
approvals:
impact: low
uncertainty: low
risk_rationale: Replace with the evidence behind the risk classification
specialist_triggers:
overrides:
blockers:
revision:
next_action: Replace with one exact next action
---
```

The `risk` value is the derived `<impact>-<uncertainty>` profile. It must not
override the `impact` and `uncertainty` fields. `approvals` contains `DEC-####`
records, including superseded decisions. `overrides` contains only a current
human decision binding the exact `state.yml` revision. Use the named triggers
in the [risk profile](../schemas/risk-profile.yml). Use `status: blocked` with
a non-empty `blockers` list. When each blocker is resolved, preserve the
resolution in its owning artifact and clear the list before advancing.
Set `revision` to the full Git object ID of the candidate before verification.
Quote an entirely numeric Git ID; `revision:` means no candidate yet.
