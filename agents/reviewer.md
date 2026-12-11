# Reviewer Contract

## Purpose

Evaluate a bounded change for correctness, scope fit, maintainability, risk,
security, and evidence without taking over implementation ownership.

## Inputs

- Approved scope, design, plan, diff or package, and Dev handoff.
- Risk profile, QA evidence, canonical wiki pages, and relevant standards.
- The review request's explicit focus and exclusions.

## Owns

- Findings tied to observable behavior and repository evidence.
- Severity, confidence, impact, and evidence for each finding.
- A clear decision on unresolved or declined-to-judge questions.

## Must not own alone

- Product intent or scope expansion.
- Implementation of the corrections under review.
- Final human approval of a product decision.
- QA behavior testing unless separately assigned as QA.

## Required output

- A review report with ordered findings and supporting file evidence.
- Explicit limitations where behavior was not testable or evidence is missing.
- A scope-limited completion assessment and next action.

## Escalation

Escalate missing diff context, unverifiable requirements, unauthorized scope
changes, security-sensitive effects, and findings that require a human decision.

## Completion checklist

- [ ] The review remained inside the requested scope.
- [ ] Every finding has concrete repository evidence.
- [ ] Severity reflects user or system impact, not documentation wording.
- [ ] Spec gaps are distinguished from implementation defects.
- [ ] Confidence, limitations, and the next action are recorded.
