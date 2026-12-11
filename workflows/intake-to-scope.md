# Workflow: Intake to Scope

## Entry condition

A rough request, issue, transcript, specification, or source document is available
but its outcome, boundaries, or acceptance criteria are not yet durable.

## Ordered handoffs

1. **Producer: capture** — copy the input into `raw/` as a `RAW-####` source.
   Set the workstream state to `captured`.
2. **Producer: clarify** — record one consequential product question at a time.
   Set the state to `clarifying` while any required intent is unresolved.
3. **Producer: scope** — write the project brief, exclusions, success criteria,
   and risk rationale. Set the state to `scoped`.
4. **Human: decide** — resolve the recorded question or explicitly defer it.
   Approval belongs in a structured record based on
   [the approval template](../templates/approval.yml).

## Required artifacts by risk level

Every risk profile requires the intake source and scoped project brief. A
high-impact or high-uncertainty profile also records specialist triggers and
the reason independent review may be required.

## Human decision points

- Ambiguous product intent.
- Acceptance criteria or explicit exclusions.
- Risk-profile override.
- Scope that changes security, privacy, data, deployment, or cost.

## Exit condition

The workstream is `scoped`, has no unowned blockers, links valid evidence, and
has an exact next action.

## Failure and blocked state

Set the state to `blocked` when a required decision, source, or owner is absent.
Preserve the open question and name the next responsible role. Do not invent a
resolution from silence or an existing implementation.

## Validation

```powershell
node scripts\validate-toolkit.mjs --root . --mode structural
```

See [the operating contract](../AGENTS.md) and
[the workstream template](../templates/workstream.md).
