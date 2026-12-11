# Agentic Delivery Toolkit Design

## Status

**Proposed** — awaiting human approval before an implementation plan is written.

## Intent and Why

This repository should become a host-neutral toolkit for turning rough ideas and
specifications into scoped, reviewed, testable software with a coordinated team
of agents.

The existing repository already provides a durable memory model: immutable raw
inputs, a canonical wiki, explicit citations, open questions, and decisions.
The missing layer is a repeatable delivery workflow that connects that memory
to product discovery, implementation, verification, and handoff.

The product is for developers and small teams who use coding agents but need
more reliable outcomes than a single prompt or an unstructured swarm. It is
intended to work with GitHub Copilot, Claude-based agents, and similar tools
without depending on one vendor's runtime APIs.

## Goals

- Convert rough inputs into an explicit problem, users, constraints, scope,
  acceptance criteria, and open decisions.
- Require human approval at product decisions and before implementation.
- Give Producer, Dev, QA, and specialist roles clear responsibilities and
  handoff contracts.
- Preserve evidence, decisions, plans, progress, and verified outcomes in
  versioned repository context.
- Scale process by risk: small work stays small; high-risk work receives more
  review and QA.
- Support both Copilot and Claude through shared Markdown contracts rather than
  tool- or model-specific instructions.
- Validate the toolkit's required structure and references with local commands
  and continuous integration.

## Non-Goals

- Building an agent scheduler, queue, control plane, or hosted service.
- Selecting or restricting specific models and MCP tools.
- Automatically merging, releasing, or deploying code.
- Replacing GitHub Issues, pull requests, branch protection, or project-native
  governance.
- Guaranteeing autonomous execution without human decisions.
- Creating a universal set of prompts for every domain or runtime.

## Anti-Goals

The toolkit is a failure if it:

- creates process documents without improving delivered behavior;
- lets agents silently decide unresolved product intent;
- duplicates product truth across incompatible documents;
- gives one agent unchecked planning, implementation, testing, and approval
  authority;
- requires a large ceremony for an obvious, low-risk change;
- depends on one agent host or machine-specific configuration;
- records sensitive data, secrets, production records, or private customer data.

## Users and Primary Outcomes

### Product owner or developer

Starts with a rough idea, notes, transcript, issue, or specification. The
workflow returns explicit product scope, unresolved questions, a design,
an approved implementation plan, and a verified change.

### Agent team

Receives bounded assignments with repository context, acceptance criteria,
file ownership, expected outputs, and escalation rules. Agents can resume work
without reconstructing decisions from chat history.

### Reviewer or maintainer

Can trace every consequential claim and decision to captured evidence, inspect
the intended scope, and verify what was tested before accepting a handoff.

## Constraints

- Keep durable project artifacts in portable Markdown and structured YAML
  where validation is useful.
- Preserve the existing three-layer memory contract:
  `raw/` for evidence, `wiki/` for canonical knowledge, and operational
  instructions for agent behavior.
- Use GitHub-Flavored Markdown relative links.
- Do not encode a developer's enabled tools, local paths, or model allowlist in
  shared agent contracts.
- Follow the target repository's branch, commit, pull request, security, and
  deployment policy.
- Any runtime adapter is optional and must sit behind the portable protocol.

## Approaches Considered

### 1. Portable workflow toolkit — selected

Implement shared artifacts, role contracts, templates, decision gates,
validation scripts, examples, and optional host adapters.

**Benefits:** lowest maintenance cost, works across agent hosts, keeps the
source of truth in Git, and can be adopted incrementally.

**Trade-offs:** does not directly schedule agents or enforce behavior in a
runtime. Teams invoke their chosen host around the shared protocol.

### 2. Harness-integrated orchestrator

Add executable automation for one specific agent host, including session
coordination and parallel task dispatch.

**Benefit:** stronger automation and operational visibility.

**Why not now:** coupling the core design to one host would reduce portability
and make changes in that host a product dependency before the workflow itself
has been proven.

### 3. Full multi-agent engine

Build a scheduler, event store, retries, concurrency controls, dashboards, and
runtime policy enforcement.

**Benefit:** can operate a persistent autonomous development service.

**Why not now:** this introduces the largest security, reliability, and
maintenance burden while most of the desired quality improvement comes from
better scope, memory, contracts, and verification.

## Proposed Product: Agentic Delivery Toolkit

The first release will turn the repository from a memory template into a
complete, portable delivery protocol.

### 1. Entry and scope layer

Add a project-intake contract that captures:

- the problem and intended users;
- why the work matters now;
- desired outcome and measurable success;
- constraints and non-goals;
- evidence and source material;
- unresolved product questions;
- explicit exclusions.

Add a short project brief for durable cross-session context and a risk profile
that determines whether review and dedicated QA are required.

### 2. Workflow and gate layer

Define these phases:

1. **Capture** — store source inputs without rewriting evidence.
2. **Clarify** — identify unknowns and ask one consequential product decision
   at a time.
3. **Scope** — define outcomes, boundaries, constraints, and acceptance
   criteria.
4. **Design** — compare approaches and obtain human approval.
5. **Plan** — split approved work into implementation tasks and verification.
6. **Implement** — let Dev make the smallest complete change.
7. **Verify** — run checks and independent QA when risk warrants it.
8. **Review** — inspect correctness, scope, security, and maintainability.
9. **Integrate** — hand off through the repository's normal merge process.
10. **Remember** — update canonical knowledge, decisions, progress, and
    reusable learnings.

These gates are mandatory:

- unresolved product intent is preserved, not guessed;
- implementation starts only after the design is approved;
- Dev cannot self-approve its own work;
- QA reports behavior and does not fix application code;
- no integration claim is complete until the named checks pass;
- a failed or incomplete gate records the blocker and next action.

Human approval is represented by a structured, attributable repository record.
The record identifies the approver, approved artifact, artifact revision, date,
approved scope summary, and decision. Agent-authored text alone does not satisfy
an approval gate.

v1 supports multiple concurrent workstreams. Each workstream has a stable ID
and owns its artifacts, assignments, state transitions, approvals, and next
action. Shared project truth remains in the brief and canonical wiki; only
active delivery state is workstream-specific.

### 3. Team layer

The default stable team is:

| Role | Owns | Must not own alone |
|---|---|---|
| Producer | Outcome, scope, risk, task boundaries, coordination, handoff | Implementation and final technical approval |
| Dev | Implementation, tests, local verification, implementation notes | Product-scope decisions and independent sign-off |
| QA | Behavioral verification, reproducible defects, fix confirmation | Application fixes used to make its tests pass |
| Specialist pool | Architecture, security, data, UX, performance, or domain review | Expanding scope without an explicit decision |

The specialist pool is invoked only when the work's risk calls for it.
Architecture and UX are not permanent agents in every task. This prevents a
small change from acquiring a large coordination tax.

Each assignment must contain:

- objective and completion condition;
- confirmed requirements;
- explicit exclusions;
- relevant evidence and canonical knowledge;
- allowed implementation boundary;
- expected artifacts;
- verification commands or manual scenarios;
- escalation triggers;
- one next action.

### 4. Durable-state layer

Extend the current wiki model with workflow-specific canonical artifacts:

- `PROJECT_BRIEF.md` — durable project goal, scope, stack, safety, and state;
- an active work plan — observable tasks, acceptance criteria, risks, and
  verification;
- a progress handoff — completed work, decisions, blockers, verification, and
  exact next action;
- role prompts — bounded instructions for Producer, Dev, QA, and reviewers;
- decision and question records — unresolved intent and approved decisions;
- the existing wiki — reusable domain and architecture knowledge.

The toolkit will define ownership and update rules so the same fact has one
canonical home. Chat and agent transcripts remain evidence, not durable state.

### 5. Validation layer

Add a validator for the workflow artifacts. It should check:

- required template sections and state fields;
- valid references between evidence, questions, decisions, briefs, plans, and
  handoffs;
- approved-gate indicators before implementation plans;
- unique IDs and kebab-case filenames;
- chronological progress entries;
- unresolved-question and blocker visibility;
- absence of known secret patterns;
- broken relative links and missing source citations.

Validation errors must fail with precise file and rule names. They must not be
silently downgraded to warnings when the required contract is violated.

### 6. Examples and adoption layer

Provide a complete worked example that begins with a rough product request and
shows:

- captured evidence;
- clarified scope;
- one open question and its approved resolution;
- a design with rejected alternatives;
- an implementation plan;
- role handoffs;
- QA and review outcomes;
- final canonical knowledge updates.

Include a minimal bootstrap command or script that copies the required
templates into another repository without copying this project's history.

## Proposed Repository Shape

```text
agent-team-memory-template/
├── AGENTS.md
├── PROJECT_BRIEF.md
├── agents/
│   ├── producer.md
│   ├── dev.md
│   ├── qa.md
│   └── reviewer.md
├── workflows/
│   ├── intake-to-scope.md
│   ├── design-to-plan.md
│   ├── implement-and-verify.md
│   └── handoff-and-memory.md
├── templates/
│   ├── project-brief.md
│   ├── work-plan.md
│   ├── progress-handoff.md
│   ├── review.md
│   └── qa-report.md
├── schemas/
│   ├── risk-profile.yml
│   └── assignment.yml
├── scripts/
│   ├── bootstrap-toolkit.mjs
│   └── validate-toolkit.mjs
├── raw/
├── wiki/
├── examples/
└── tests/
```

Exact filenames and schemas remain implementation details, but the separation
between evidence, canonical memory, role contracts, workflow contracts, and
validation must remain.

## Risk-Based Team Selection

| Impact | Uncertainty | Required support |
|---|---|---|
| Low | Low | Dev; Producer only for scope ambiguity |
| High | Low | Dev plus independent review |
| Low | High | Producer clarification; Dev spike; independent review optional |
| High | High | Producer, Dev, specialist reviewer, and independent QA |

Security, privacy, authentication, payment, migration, deployment, and
destructive-data work always require the relevant specialist review.

Impact and uncertainty use a documented rubric. Producer applies the rubric and
records the rationale. A different rating requires an explicit human-approved
override with the override reason.

Each risk level has a minimum artifact and gate set. Lower-risk work may omit
artifacts required only for higher-risk work, but it may not omit the minimum
set for its level. The exact rubric and minimum sets are fixed in the toolkit's
workflow contract, not selected ad hoc for each workstream.

## First Release Scope

The v1 implementation should include:

1. `AGENTS.md` with the complete operating contract and escalation rules.
2. Host-neutral Producer, Dev, QA, and reviewer contracts.
3. Intake, project brief, plan, handoff, review, and QA templates.
4. A concise workflow from intake through memory update.
5. A decision-aware risk profile and gate definitions.
6. Validation for required files, references, links, IDs, and gate state.
7. Bootstrap support for adopting the toolkit in another repository.
8. One end-to-end example.
9. Unit tests for validator and bootstrap behavior.
10. CI that runs the toolkit's tests and validation.

## Acceptance Criteria

- A new user can start from a rough request and find the next required action
  without reading agent chat history.
- Product intent cannot be represented as approved until a human approval
  marker is present.
- A plan cannot be considered implementation-ready without an approved design.
- Producer, Dev, QA, and reviewer assignments have non-overlapping ownership
  boundaries.
- The same toolkit can be copied into a project and used from either Copilot or
  Claude without changing its durable state format.
- The validator reports all required file, reference, schema, and gate failures
  deterministically.
- Structural validation accepts valid in-progress states, including captured
  requests with open questions and unapproved designs.
- A separate readiness mode fails implementation or integration when required
  approvals, artifacts, or checks for that workstream's risk level are absent.
- The end-to-end example demonstrates at least one question, one approved
  decision, one implementation handoff, one independent verification, and one
  memory update.
- Sensitive-data guidance is present at every external-input boundary.

## Major Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Too much process reduces adoption | Keep workflows proportional; validate outcomes rather than requiring every artifact for every change |
| Duplicate truth develops across brief, wiki, and plans | Define one canonical owner for each type of fact and use links elsewhere |
| Human gates become rubber stamps | Require explicit approval identifiers and summarize the approved scope and calls |
| Agents drift outside assigned boundaries | Put file/task boundaries, exclusions, and escalation triggers in each handoff |
| Markdown contracts diverge across host tools | Keep host adapters thin and test the shared state model independently |
| Validation becomes brittle | Validate semantic invariants and schema, not prose wording |

## Implementation Calls

- Use dependency-free Node.js for validation and bootstrap. Node.js is available
  across the supported agent hosts and provides sufficient filesystem, crypto,
  and test capabilities through its standard library.
- Use YAML for the small amount of structured risk or assignment metadata, but
  keep source documents readable as Markdown.
- Keep the runtime-independent toolkit as the core product. Do not add a host
  adapter in v1.
- Add GitHub Actions after the local validator and tests are stable.
- Treat the existing wiki validator as reusable infrastructure, not as a
  separate product.

## Approved Product Decisions

These decisions close ambiguities identified during design review:

1. Approval proof is a structured, attributable repository record.
2. v1 supports multiple concurrent workstreams with stable workstream IDs.
3. Producer classifies impact and uncertainty using a fixed rubric; any
   exception requires a recorded human-approved override.
4. Minimum artifacts and gates are defined by risk level.
5. Structural validation is distinct from implementation/integration
   readiness, so valid intermediate states do not fail normal CI.
6. All repository tooling uses Node.js 22 and the built-in `node:test` runner;
   no alternate scripting runtime is part of the toolkit.

## Future After v1

After the portable protocol is adopted and measured, a later release may add:

- optional Copilot and Claude adapters;
- assignment execution and status aggregation;
- pull-request and issue synchronization;
- dashboards for active work, risks, and blocked decisions;
- a scored evaluation suite for workflow quality;
- package distribution and template version migration.

These are deliberately deferred because they should be designed from observed
workflow friction, not assumed upfront.

## What Is Left to the Builder

The implementation plan must decide exact file schemas, validation messages,
bootstrap behavior, and task ordering. It must preserve the intent, gates,
boundaries, and v1 acceptance criteria above.
