# Agent Operating Contract

## Mission

Use this repository as a portable, host-neutral toolkit for turning rough
requests into approved, reviewed, testable delivery work. Keep durable product
and engineering knowledge in Git instead of reconstructing it from agent chat.

## Discover project state

Before acting:

1. Read this file.
2. Read `PROJECT_BRIEF.md`.
3. Read the active workstream state under `workstreams/WS-####/state.yml`.
4. Read the relevant canonical wiki pages and cited raw evidence.
5. Read the task's spec, plan, and handoff. Select the relevant sections instead
   of loading unrelated context.
6. Inspect the actual working tree and current test state before changing files.

Do not overwrite unknown user work. Ask before a destructive or product-level
decision. Do not infer approval from silence, an agent-authored statement, a
tool default, or existing incomplete implementation.

## Memory layers

Keep each kind of knowledge in one canonical location:

- `raw/`: immutable source evidence with `RAW-####` IDs and provenance.
- `wiki/`: reusable canonical knowledge, decisions, concepts, components,
  incidents, and unresolved questions with citations.
- `workstreams/WS-####/`: active delivery state, plans, approvals, verification,
  QA, review, and handoffs.
- `PROJECT_BRIEF.md`: stable project-wide outcome, scope, stack, boundaries, and
  current delivery state.
- Specs and plans: the approved contract and implementation argument for a
  bounded change. OpenSpec, Superpowers SDD, or another spec format may represent
  the contract; do not duplicate competing sources of truth.

Chat transcripts and agent messages are evidence, not canonical memory. Promote
reusable outcomes into the correct durable artifact before completion.

Raw sources are immutable after ingestion. Create a new raw source for a
substantive correction and update only supersession metadata on the old source.
Every live wiki claim must cite a real `RAW-####` source or `DEC-####` decision.

## Delivery workflow

Use these phases:

1. Capture.
2. Clarify.
3. Scope.
4. Design.
5. Plan.
6. Implement.
7. Verify.
8. Review.
9. Integrate.
10. Remember.

Assign one stable `WS-####` ID to each workstream. One directory owns one
workstream's artifacts. Never place another workstream's files in that
directory without an explicit ownership decision.

## Bounded roles

- **Producer** owns outcomes, scope, risk, decisions, coordination, and handoff.
  Producer does not implement application code or approve technical work alone.
- **Dev** owns implementation, tests, local verification, and implementation notes.
  Dev does not decide unresolved product intent or self-approve the change.
- **QA** owns behavioral scenarios, reproducible defects, and fix confirmation.
  QA does not fix application code to make checks pass.
- **Reviewer** evaluates the requested scope for correctness, security,
  maintainability, and evidence. Reviewer does not expand scope or implement
  the correction under review.
- Specialists join only when impact, uncertainty, security, privacy, migration,
  UX, performance, or domain risk requires them.

## Required gates

1. Unresolved product intent remains recorded and blocked; it is not guessed.
2. Implementation starts only after a current, attributable approval record
   matches the approved design.
3. Dev does not independently approve product or technical scope.
4. QA reports behavior independently and does not modify application code.
5. Implementation or integration is not complete until readiness validation
   confirms the artifacts and named checks required by its risk profile.

An approval is valid only when a structured `DEC-####` record identifies the
human approver, decision, artifact path, artifact SHA-256 fingerprint, date,
scope summary, and evidence. Re-editing the approved artifact invalidates the
approval.

## Handoff contract

Every assignment and handoff must state:

- objective and completion condition;
- confirmed requirements and exclusions;
- evidence, canonical knowledge, and specification links;
- allowed implementation boundary;
- expected artifacts;
- verification commands or scenarios;
- escalation triggers;
- one exact next action.

On a blocked or failed gate, set the workstream to `blocked`, name the blocker,
record evidence, and state the next action. Do not represent partial work as
complete.

## Runtime and commands

The toolkit uses Node.js 22 or newer and no external runtime dependencies.

```powershell
npm test
npm run validate:wiki
node scripts\validate-toolkit.mjs --root . --mode structural
node scripts\validate-toolkit.mjs --root . --mode readiness --target implementing --workstream WS-0001
node scripts\validate-toolkit.mjs --root . --mode readiness --target integrating --workstream WS-0001
```

Use `--mode structural` during active clarification and planning. Use
`--mode readiness` before implementation or integration.

## Safety and escalation

Escalate instead of guessing when:

- product requirements conflict or remain ambiguous;
- a decision changes the data model, public API, security, privacy, payment,
  migration, deployment, or destructive-data behavior;
- evidence conflicts or a citation cannot be verified;
- a change would exceed the assigned file, scope, or workstream boundary;
- required tests, review, QA, or approval evidence are missing.

Never store secrets, credentials, private keys, personal data, production
customer data, or private third-party content in raw evidence, wiki pages,
workstreams, examples, logs, or tests.

## Architecture

This repository is currently a portable toolkit, not an application. Durable
artifacts are Markdown and small structured records. Executable support uses
dependency-free Node.js. Adopted projects remain responsible for their own
product stack, branch policy, deployment policy, and host runtime.

## Completion checklist

- [ ] The correct evidence, spec, plan, and workstream context were loaded.
- [ ] Scope, exclusions, and the exact completion condition are recorded.
- [ ] Product decisions have attributable approvals or remain visibly blocked.
- [ ] Tests and structural validation pass for in-progress changes.
- [ ] Readiness validation passes before implementation or integration claims.
- [ ] Reusable outcomes are written to `wiki/` with valid sources.
- [ ] The handoff records completed work, blockers, checks, and one next action.
