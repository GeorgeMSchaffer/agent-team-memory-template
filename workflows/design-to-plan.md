# Workflow: Design to Plan

## Entry condition

The workstream is `scoped`. Confirmed requirements, exclusions, evidence, and
risk classification are durable.

## Ordered handoffs

1. **Producer: design handoff** — state the problem, alternatives, tradeoffs,
   and approval request. Set the state to `designing`.
2. **Human: approve design** — create an attributable `DEC-####` approval for
   the exact fingerprint of `design.md`.
3. **Producer and Dev: plan** — split the approved design into tasks, acceptance
   criteria, verification, ownership, and dependencies. Set the state to
   `planning`.
4. **Human: approve plan** — approve the exact fingerprint of `plan.md`
   separately before implementation. Reapprove it after any edit.

## Required artifacts by risk level

- All profiles: design and plan.
- `high-low` and `high-high`: plan for independent review. It is optional
  for `low-low` and `low-high`.
- `high-high`: QA and relevant specialist planning.
- Record any [specialist triggers](../schemas/risk-profile.yml) in state.

## Human decision points

- Chosen architecture or design alternative.
- Public API, schema, security, privacy, migration, or deployment behavior.
- Risk override and reduced artifact requests.
- Plan approval before the state advances to `implementing`.

## Exit condition

The plan is `planning` with current approval records, explicit task boundaries,
test commands, and one next action.

## Failure and blocked state

If evidence conflicts, the design lacks approval, or a required decision is
missing, remain blocked. Editing an approved design requires a new approval.

## Validation

```powershell
node scripts\validate-toolkit.mjs --root . --mode readiness --target planning
node scripts\validate-toolkit.mjs --root . --mode readiness --target implementing
```

Use [the plan template](../templates/work-plan.md) and
[approval template](../templates/approval.yml).
