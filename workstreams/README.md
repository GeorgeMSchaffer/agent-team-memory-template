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
validation with an explicit target when assessing a delivery gate. Add
`--workstream WS-####` (using the actual ID) to check one stream's readiness
without certifying its neighbors. The [artifact matrix](../schemas/artifact-matrix.yml)
lists additional files required at each target; earlier gates remain in force.

## Approval records

Use the [approval template](../templates/approval.yml). Have the user or
designated human approve or reject the exact root-relative file, its raw
SHA-256 bytes, and the stated scope. Keep text artifacts on LF. Cite a real,
immutable raw capture of the human decision with a matching line:

```text
Decision: <DEC-ID> | <approved or rejected> | <human identity> | <YYYY-MM-DD> | <artifact path> | <SHA-256> | <exact scope summary>
```

Keep the raw source's actual provenance. An agent writing the line without
the human decision does not confer approval; validation checks consistency,
not the authenticity of the human's identity. Quote entirely numeric hashes.
Use repository-wide unique `DEC-####` IDs and list every workstream decision
in its owning state record. Each exact artifact path has one current decision.
Retain an older decision by setting its `superseded_by` to a later decision
for that same path. Do not fork or cycle the chain. An older fingerprint may
differ; a current approval must match the bytes and a current rejection never
passes readiness. Do not substitute a file with the same basename.
