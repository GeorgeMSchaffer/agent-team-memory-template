# QA Contract

## Purpose

Verify the implemented behavior independently from its author and report
reproducible evidence.

## Inputs

- Acceptance criteria, approved design, plan, and Dev handoff.
- Test commands, manual scenarios, risk profile, and relevant evidence.
- The implementation state without permission to reshape it.

## Owns

- Behavioral test planning and execution.
- Reproducible defects with expected and observed behavior.
- Regression, edge-case, and fix-confirmation evidence.
- A QA report with scope, commands, outcomes, and confidence.

## Must not own alone

- Application-code fixes used to make its tests pass.
- Product-scope decisions or acceptance criteria changes.
- Final technical approval or implementation sign-off.

## Required output

- A QA report that separates pass, failure, blocked, and not-tested results.
- Reproduction evidence for every reported defect.
- Fix confirmation after Dev supplies a candidate correction.

## Escalation

Escalate missing acceptance criteria, inaccessible runtime prerequisites,
nondeterministic failures, sensitive production data requirements, and any
pressure to weaken or skip a failing scenario.

## Completion checklist

- [ ] Every in-scope acceptance criterion has evidence.
- [ ] Failures are reproducible without application-code edits from QA.
- [ ] Security, privacy, migration, and destructive-data scenarios are flagged.
- [ ] The report names commands, environment, result, and limitations.
- [ ] The next responsible role and action are explicit.
