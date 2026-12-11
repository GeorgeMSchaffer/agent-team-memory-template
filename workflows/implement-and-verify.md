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
5. **Producer: integrate** — move to `integrating` only when readiness confirms
   the required review and QA outcomes on the verified candidate.

## Required artifacts by risk level

- All profiles: implementation notes and `verification.md`.
- `high-low`: independent `review.md`.
- `low-high`: Producer clarification, a Dev spike as needed, and optional independent review.
- `high-high`: independent `review.md`, `qa-report.md`, and `specialist-review.md`.
- Any [specialist trigger](../schemas/risk-profile.yml) requires
  `specialist-review.md` regardless of profile.

Classify impact as high when failure would materially affect deployed behavior,
users, data, or cross-component contracts. Classify uncertainty as high when
behavior, approach, or verification remains materially unproven. Producer
records the rationale; a human must approve exceptions in a decision that
fingerprints the exact state record and states the override reason.

Record a full candidate Git revision in `state.yml`. Reports must cite the
current plan approval ID, plan SHA-256, and the same candidate revision.
Verification and QA must pass; review and specialist review must be clear.
Reports must have no unresolved blockers, and verification must show passes
for every check named in the approved plan. Record named owners: Dev cannot
also report the independent review, specialist review, or QA outcome.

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
node scripts\validate-toolkit.mjs --root . --mode readiness --target verifying
node scripts\validate-toolkit.mjs --root . --mode readiness --target integrating
```

See the [verification](../templates/verification.md), [QA](../templates/qa-report.md),
[review](../templates/review.md), and [specialist](../templates/specialist-review.md) templates.
