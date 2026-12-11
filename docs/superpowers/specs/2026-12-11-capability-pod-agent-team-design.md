# Capability Pod Agent Team Design

## Status

**Proposed** — awaiting human approval before implementation planning.

## Intent and Why

The current toolkit defines one generic Dev and one QA role. It can deliver
small changes, but it does not route specialized work cleanly or prevent broad
agents from carrying stale context between unrelated tasks.

v2 should organize delivery around independently testable capabilities. A
capability pod contains a Senior Dev/Tech Lead, only the implementation
specialists required by the approved spec, independent QA/SDET coverage, and
specialist reviewers selected by risk.

The desired outcome is focused expert work, parallel execution without duplicate
ownership, independent tests, and resumable handoffs that do not depend on one
agent conversation.

## Goals

- Route work by capability: frontend, backend, data, platform, and mobile.
- Start implementation and QA assignments from clean contexts.
- Use higher-reasoning models for product/technical planning and review.
- Keep model selection host-portable through tier and capability profiles.
- Pair each independently testable capability with independent test ownership.
- Return defects to the submitting developer through a new fix session.
- Use a Senior Dev as the technical coordinator and spec-readiness reviewer.
- Preserve evidence, contracts, approvals, defects, and memory in Git.

## Non-Goals

- Assigning a permanent QA agent to every developer identity.
- Creating every specialist role for every task.
- Automatically merging, releasing, or deploying work.
- Replacing repository-native issue, pull request, branch, or release policy.
- Hard-coding vendor model names into shared repository contracts.

## Anti-Goals

The design fails if it:

- turns QA into a product-code fixer;
- allows the Senior Dev to approve unresolved product intent alone;
- starts parallel work before interfaces and file ownership are clear;
- sends agents an entire repository or long chat history instead of focused
  context;
- creates multiple agents with overlapping write authority;
- requires a high-ceremony pod for a small, low-risk change;
- makes a host or model choice the source of truth.

## Constraints

- Build on the existing `raw/`, `wiki/`, and `workstreams/WS-####/` memory
  layers.
- Keep the current approval gate: an agent-authored statement is not human
  approval.
- Preserve specification neutrality. OpenSpec, Superpowers SDD, and other spec
  formats may provide the approved contract.
- Keep role prompts, assignments, and workflow artifacts in portable Markdown
  and restricted structured records.
- Runtime adapters may map abstract model tiers to host-specific models, but
  durable artifacts must not require one host.
- One assignment owns one explicit file or behavior boundary.
- QA may add or modify test code but may not change application code to make a
  test pass.
- Product, data-model, public-API, security, privacy, migration, payment,
  deployment, and destructive-data decisions continue to require the existing
  escalation and approval gates.

## Selected Approach: Capability Pods

The default team is one pod per independently testable capability.

### Stable roles

| Role | Purpose |
|---|---|
| Producer / Product Manager | Clarify outcomes, scope, acceptance criteria, decisions, exclusions, and risk |
| Senior Dev / Tech Lead | Assess spec readiness, define technical seams and tasks, coordinate dependencies, assign agents, review integration readiness |
| Frontend Dev | Implement web or UI-client behavior |
| Backend Dev | Implement services, APIs, authorization, validation, and business behavior |
| Data Dev | Implement schemas, migrations, queries, data transforms, and lineage-sensitive work |
| Platform/DevOps Dev | Implement CI, infrastructure, deployment, observability, and release tooling |
| Mobile Dev | Implement iOS or other mobile behavior when the adopted product requires it |
| Capability QA/SDET | Own test design and test implementation for one capability boundary |
| Independent Reviewer | Review the final scoped diff and report evidence-based findings |
| Specialists | Join for architecture, security, privacy, accessibility, migration, UX, performance, or domain risk |

The Senior Dev may also carry a specialist implementation role for low-risk
work, but role accountability remains explicit in the assignment.

### Ownership boundary

Producer owns product outcomes, scope, workstream state, human decision
coordination, approval records, risk classification, and product handoff. Senior
Dev owns technical spec readiness, capability decomposition, interface
contracts, implementation dependencies, technical assignments, contract
checkpoints, and integration coordination.

Neither role may substitute agent-authored text for a human product decision.
When the Senior Dev also implements a small change, that combined assignment is
recorded explicitly and independent QA/review boundaries remain intact.

### Specialist selection

The Senior Dev does not instantiate every role. They select the smallest pod
that covers the approved capability and its risk profile:

- UI-only, low risk: Frontend Dev + Frontend QA + Reviewer.
- API change: Backend Dev + API QA + Reviewer; add security or data review when
  warranted.
- Full-stack feature: Tech Lead + Frontend Dev + Backend Dev + paired capability
  QA roles + Reviewer.
- Data migration: Data Dev + Data QA + migration specialist + Reviewer.
- CI/deployment: Platform Dev + Platform QA + security specialist as required.
- Mobile integration: Mobile Dev + Mobile QA + relevant API owner.

The Senior Dev participates as coordinator for multi-agent pods. For a small,
low-risk single-capability pod, the Senior Dev may explicitly cover one
implementation specialty rather than create a separate coordination session.

## Alternatives Considered

### Permanent one-to-one developer/QA pairs

Rejected as the default. It creates many persistent relationships, sessions,
and handoffs even when one QA lane can cover a capability. It may also bind QA
to a developer's assumptions.

### One central Developer and one QA agent

Rejected for multi-capability work because it limits parallelism and asks one
agent to retain too many unrelated specialties. It remains the preferred
shape for small, low-risk changes.

### Free-form specialist swarm

Rejected because shared write ownership, missing interface contracts, and
unbounded coordination create avoidable conflict. Capability boundaries and
named write authority are mandatory.

## Assignment Context Pack

Every implementation or QA session starts clean and receives a compact durable
packet:

1. Objective and completion condition.
2. Exact approved spec section and revision or fingerprint.
3. Task acceptance criteria and exclusions.
4. Relevant API, data, and UI contracts.
5. Repository rules and exact allowed file boundaries.
6. Relevant evidence, decisions, and canonical wiki pages.
7. Dependency map and named upstream/downstream owners.
8. Exact verification commands or manual scenarios.
9. Expected artifacts and handoff location.
10. Escalation triggers and one exact next action.
11. Model tier and required capabilities for the selected host.

Agents start from this packet rather than chat history. Durable artifacts are
authoritative; chat is not a substitute for a missing handoff.

## Developer and QA Loop

```text
Approved spec
    |
    v
Producer + Senior Dev: scope, capability map, interface contracts
    |
    v
Clean developer session -> implementation -> durable handoff
    |
    v
Clean capability QA session -> test implementation + behavior evidence
    |                                  |
    | pass                             | defect
    v                                  v
Independent review                 Defect packet -> new developer fix session
    |                                  |
    |                                  v
    |                          Same capability QA verifies fix
    +----------------------<-----------+
    |
    v
Readiness + memory update
```

QA may create, edit, and run test code. It reports application defects without
fixing production code. The submitting developer receives a new fix session
with a defect packet, implements the correction, and hands it back to the same
capability QA lane for re-test. This preserves independence without discarding
test history.

## Capability-Gated QA Policy

Dedicated QA/SDET ownership is mandatory when any of these conditions applies:

- frontend behavior with user-facing interaction or E2E coverage;
- a public or cross-team API;
- security, privacy, authentication, payment, or authorization behavior;
- data migration, schema compatibility, or data-correctness risk;
- deployment, CI/CD, or destructive infrastructure behavior;
- high-impact or high-uncertainty work under the existing risk profile;
- the Producer, Senior Dev, Reviewer, or human approver explicitly requires it.

Low-risk internal work without those triggers may rely on developer tests plus
an independent review. That exception must be recorded in the risk rationale
and cannot bypass a mandatory trigger.

## Session and Model Policy

Store abstract requirements in role and assignment records:

| Work type | Default tier |
|---|---|
| Product framing, scope, architecture, and technical planning | High reasoning / long context |
| Senior Dev integration and final review | High reasoning |
| Specialized implementation | Balanced, with high reasoning available for complexity |
| Routine fixes and constrained test tasks | Efficient |
| Frontend E2E or browser QA | Capability-matched tier with browser/test tooling |
| Security, migration, or data-sensitive review | High reasoning with the required specialist capability |

Model vendor, model name, and context tier are resolved by an optional runtime
adapter. Assignments record the selected model and tier for traceability, but
durable workflow state remains portable.

Do not resume a stale developer session as a default. Start a clean session
when changing capability, starting a different task, or handling a fix from a
new defect packet. Retained QA context is allowed while it remains within the
same capability and preserves the verification history.

## Skill Routing

| Role | Primary skills |
|---|---|
| Producer | brainstorming, requirements and scope, spec-driven development, product research, planning |
| Senior Dev | system architecture, task breakdown, API/interface design, implementation patterns, code review, agent orchestration |
| Frontend Dev | React or target-frontend engineering, accessibility, TDD, debugging, performance, browser behavior |
| Backend Dev | API design, security fundamentals, database design, error handling, observability, TDD, debugging |
| Data Dev | data modeling, migration planning, query performance, data quality, testing |
| Platform Dev | CI/CD, release automation, observability, security, deployment preflight |
| QA/SDET | testing strategy, test-driven acceptance criteria, Playwright or platform-native testing, bug reproduction, accessibility/API testing |
| Reviewer | code review, architecture review, security review, performance review, verification-before-completion |

Skill routing is capability-based rather than a fixed global stack. A host may
select equivalent installed skills when exact names differ.

## Workflow Changes

The existing phases remain. Add these coordination gates:

1. **Readiness review** — Senior Dev confirms the spec is implementable,
   dependencies are named, and interfaces are approved.
2. **Capability map** — identify independently testable boundaries and owners.
3. **Assignment packet** — create clean-context implementation and QA packets.
4. **Parallel implementation** — developers work only within owned boundaries.
5. **Contract checkpoint** — resolve contract drift before integrating parallel
   outputs.
6. **Independent QA loop** — QA authors/runs tests; defects return to a fresh Dev
   fix session.
7. **Senior Dev integration review** — confirm review, QA, and contract evidence.
8. **Memory promotion** — retain reusable routing, architecture, and test
   learnings in the wiki.

## Durable Artifacts

Add to the existing toolkit:

- `agents/senior-dev.md`
- `agents/frontend-dev.md`
- `agents/backend-dev.md`
- `agents/data-dev.md`
- `agents/platform-dev.md`
- optional `agents/mobile-dev.md`
- capability QA contracts and a base SDET contract
- a model-tier policy and optional host adapter
- capability-map, assignment-packet, defect-packet, and integration-handoff
  templates
- a capability-pod workflow
- routing tests and a worked capability-pod example

The existing generic `dev.md` becomes the common implementation foundation.
Specialists extend it; they do not replace its TDD, scope, and escalation rules.

## Proposed Implementation Calls

- Add role overlays instead of duplicating the complete Dev contract.
- Separate implementation and QA assignments even when both are small.
- Apply the capability-gated QA policy; do not make every developer/QA pair
  permanent.
- Require the Senior Dev to coordinate, but not to become a bottleneck for
  every code edit.
- Record model tiers in runtime metadata, not in canonical product decisions.
- Preserve the toolkit's host neutrality and no-external-dependency runtime.

## Resolved Design Decisions

1. Capability pods are the default team shape.
2. QA activation is capability-gated using the mandatory triggers above.
3. Producer owns product/workstream authority; Senior Dev owns technical
   readiness and coordination.
4. A low-risk Senior Dev may explicitly cover one implementation specialty.

The remaining implementation questions can be decided by the builder unless
they change one of these boundaries:

- Whether a workstream may contain multiple capability directories.
- The exact schema for assignment packets and model-tier mappings.
- Which host adapters are included in v1.
- How much of role selection is encoded in validation versus documented as a
  Senior Dev decision.

## Approval

Approval of this design authorizes implementation planning only. It does not
approve later product-scope changes, model/vendor choices, CI publication, or
automatic merge/deployment behavior.
