# Workflow: Implement and Verify

## Entry condition

The workstream is `planning`, its design and plan are approved, and the
assignment has a bounded file and behavior scope.

## Ordered handoffs

1. **Dev: implement** — move to `implementing`, write each test first, then make
   the smallest complete code change.
2. **Dev: verify** — move to `verifying` and record focused and full checks.
3. **Reviewer: review** — move to `reviewing` and report evidence-based findings.
4. **QA: verify behavior** — test acceptance criteria independently. QA never
   fixes application code to make a check pass.
5. **Producer: integrate** — move to `integrating` only after the risk-required
   review and QA records exist.

## Required artifacts by risk level

- All profiles: implementation notes and `verification.md`.
- `high-low` and `low-high`: independent `review.md`.
- `high-high`: independent `review.md` and `qa-report.md`.
- Security, privacy, authentication, payment, migration, or destructive-data
  work: `specialist-review.md`.

## Human decision points

- Any deviation from the approved plan.
- New dependency, data model, API, deployment, or security behavior.
- A failed check that would require lower acceptance thresholds.

## Exit condition

All risk-required implementation checks pass, QA and review results are
durable, and the workstream is `integrating`.

## Failure and blocked state

Record a failing or incomplete gate without weakening it. Set the state to
`blocked`, record the exact failure and evidence, and hand one correction
request to the responsible role.

## Validation

```powershell
node scripts\validate-toolkit.mjs --root . --mode readiness
```

See the [QA template](../templates/qa-report.md) and
[review template](../templates/review.md).
