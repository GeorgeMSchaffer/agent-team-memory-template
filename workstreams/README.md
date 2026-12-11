# Workstreams

Use one directory per active delivery effort:

```text
workstreams/
└── WS-0001/
    ├── state.yml
    ├── intake.md
    ├── project-brief.md
    ├── design.md
    ├── plan.md
    ├── approvals/
    ├── review.md
    ├── qa-report.md
    ├── verification.md
    ├── handoff.md
    └── memory-update.md
```

IDs use `WS-####`, are stable, and never move between directories. `state.yml`
owns the workstream's status, evidence, artifacts, approvals, risk, blockers,
and next action. Artifacts cannot claim ownership by another workstream.

Keep open and completed workstream evidence. Do not use the live workstream
directory as the canonical home for reusable domain knowledge; promote that
knowledge into `wiki/` and cite it from `memory-update.md`.

To start a workstream, copy `templates/workstream.md`, replace all placeholders,
create the owned directory, and run structural validation. Use readiness
validation only when assessing an implementation or integration gate.
