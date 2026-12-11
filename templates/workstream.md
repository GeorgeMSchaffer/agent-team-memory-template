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
security: false
privacy: false
overrides:
next_action: Replace with one exact next action
---
```

The `risk` value is the derived `<impact>-<uncertainty>` profile. It must not
override the `impact` and `uncertainty` fields. `approvals` contains `DEC-####`
records. `overrides` contains only risk decisions with a matching human
approval record. A live record always has a `workstream_id`, owner, status,
risk, evidence, artifacts, approvals, blockers or an explicit empty value,
and `next_action`.
