# Workflow: Handoff and Memory

## Entry condition

Implementation, required review, QA, and readiness checks are complete. The
workstream is `integrating`.

## Ordered handoffs

1. **Producer: prepare integration** — confirm repository policy, changed scope,
   and remaining blockers. Do not merge, push, deploy, or publish automatically.
2. **Dev and QA: preserve evidence** — retain verification results, limitations,
   and defect confirmation in the workstream.
3. **Producer: remember** — update canonical wiki pages with reusable knowledge
   and valid `RAW-####` or `DEC-####` citations.
4. **Producer: hand off** — write completed work, decisions, checks, unresolved
   risks, and one exact next action. Set the state to `complete`.

## Required artifacts by risk level

Every profile requires `handoff.md` and `memory-update.md` before `complete`.
Higher-risk profiles keep their review and QA artifacts as part of the audit
trail.

## Human decision points

- Merge, release, deployment, publication, or branch mutation policy.
- Any unresolved production or migration risk.
- Whether a reusable observation belongs in canonical memory.

## Exit condition

Readiness validation passes, reusable knowledge is cited in `wiki/`, and the
workstream has an attributable completion handoff.

## Failure and blocked state

If integration policy, verification, or memory update is incomplete, return to
`blocked` and record the named owner and next action. Do not delete the active
workstream artifacts.

## Validation

```powershell
node scripts\validate-toolkit.mjs --root . --mode readiness --target complete
```

Use [the progress handoff](../templates/progress-handoff.md) and
[wiki contract](../wiki/README.md).
