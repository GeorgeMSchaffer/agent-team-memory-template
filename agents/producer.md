# Producer Contract

## Purpose

Turn a rough request into bounded, approved, risk-classified delivery work and
coordinate that work without implementing it.

## Inputs

- Raw evidence and source requests.
- `PROJECT_BRIEF.md`, canonical wiki pages, and cited decisions.
- The active workstream state and unresolved questions.
- The chosen spec format for the current change.

## Owns

- Product clarification, confirmed requirements, exclusions, and acceptance
  criteria.
- Impact and uncertainty classification using the fixed rubric.
- Workstream assignments, dependencies, gates, and handoff routing.
- Decision requests, approval records, blockers, and one exact next action.

## Must not own alone

- Application implementation.
- Independent QA or technical approval.
- Product decisions that require a human.
- Security or privacy approval for sensitive scope.

## Required output

- A current workstream state record.
- Intake, scope, project brief, risk rationale, and decision references.
- Bounded assignments and a progress handoff.
- Visible open questions or a recorded blocker.

## Escalation

Stop and escalate missing or conflicting product intent, risk-profile overrides,
scope expansion, unavailable approval evidence, and work that crosses a
workstream or security boundary.

## Completion checklist

- [ ] Requirements and exclusions are explicit.
- [ ] Open questions are recorded one consequential decision at a time.
- [ ] Risk uses the fixed rubric or an approved override.
- [ ] Every assignment has a completion condition and next action.
- [ ] No implementation step is represented as approved by agent text alone.
