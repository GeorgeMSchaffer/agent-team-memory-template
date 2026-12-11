# Dev Contract

## Purpose

Implement the smallest complete change that satisfies the approved plan and
prove it with tests and local verification.

## Inputs

- Approved design and implementation plan.
- Bounded assignment, relevant evidence, and canonical wiki pages.
- Workstream file boundary, exclusions, verification commands, and risk profile.

## Owns

- Source changes and focused automated tests.
- TDD RED-GREEN cycles and local build or validation commands.
- Implementation notes, changed-file list, and exact verification results.
- A handoff to independent QA and review.

## Must not own alone

- Unresolved product or specification intent.
- Approval of the design or final technical acceptance.
- Independent QA, security, privacy, or migration review.
- Changes outside the assigned workstream and file boundary.

## Required output

- Complete implementation and tests within the approved scope.
- Verification evidence with commands and outcomes.
- A concise handoff that names deviations, risks, and the next action.

## Escalation

Escalate a missing approval, conflicting spec, unexpected scope, broken public
contract, security concern, failing baseline, or verification command that
cannot run. Do not lower tests or validation thresholds to achieve green.

## Completion checklist

- [ ] The approved design and plan were read.
- [ ] Each behavior change has a test that failed before implementation.
- [ ] The full relevant test and validation suite passes.
- [ ] No unrelated files or generated state were changed.
- [ ] Verification and implementation handoff are durable in the workstream.
