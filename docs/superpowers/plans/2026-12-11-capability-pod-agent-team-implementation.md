# Capability Pod Agent Team Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the portable agentic toolkit with capability-based development and QA roles, clean-context assignment routing, Senior Dev coordination, and host-neutral model-tier selection.

**Architecture:** Keep the existing `raw/`, `wiki/`, and `workstreams/` sources of truth. Add a dependency-free Node.js routing model, role overlays, compact assignment/defect contracts, and one capability-pod workflow. Runtime adapters may map abstract model tiers to available models without writing vendor choices into durable product state.

**Tech Stack:** Node.js 22, ES modules, the built-in `node:test` runner, portable Markdown, and JSON-compatible structured records.

**Spec:** `docs/superpowers/specs/2026-12-11-capability-pod-agent-team-design.md`

## Prerequisite

Complete the existing v1 toolkit implementation plan first. This plan modifies
the same role contracts, validators, readiness policy, example, and bootstrap
manifest. Do not implement the two plans concurrently in the same files.

## Global Constraints

- Keep capability selection, QA activation, model tiers, and workflow state
  host-neutral.
- Do not hard-code vendor model names into shared role or workflow artifacts.
- Start implementation and fix sessions from a compact durable assignment
  packet, not chat history.
- QA may write or edit test code but must not fix application code.
- Return defects to the submitting developer in a new clean fix session.
- Retain QA within the same capability only when it preserves independent
  verification history.
- Apply capability-gated QA exactly: frontend interaction/E2E, public API,
  security/privacy/auth/payment, data migration/correctness, deployment/CI,
  and high-impact/high-uncertainty work require independent QA.
- Producer retains product/workstream authority; Senior Dev owns technical
  readiness, dependencies, assignments, and integration coordination.
- Use the existing Node.js runtime and no external runtime dependencies.
- Do not merge, push, publish, deploy, or commit without explicit human request.

## Review Focus

- A multi-capability spec must not produce parallel tasks with overlapping file
  ownership. Pin this in capability-map tests.
- QA exceptions must not suppress frontend, public API, security/privacy,
  migration/data, deployment, or high-risk triggers. Pin every trigger in
  routing tests.
- Clean-session packets must not depend on unavailable chat context. Pin all
  required context fields and reject missing specification or handoff data.
- A fix assignment must route back to the submitting developer and the same QA
  capability. Pin role and capability continuity in defect-routing tests.
- Host adapters must not become canonical state. Pin that durable records store
  abstract tiers and optional resolved metadata only.

---

## File Map

```text
agents/
├── senior-dev.md
├── frontend-dev.md
├── backend-dev.md
├── data-dev.md
├── platform-dev.md
├── mobile-dev.md
└── qa-sdet.md

schemas/
├── agent-routing.json
└── model-tiers.json

scripts/
└── routing-model.mjs

templates/
├── capability-map.md
├── assignment-packet.md
├── defect-packet.md
└── integration-handoff.md

workflows/
└── capability-pod.md

tests/
├── routing-model.test.mjs
└── capability-pod.test.mjs

examples/end-to-end/
├── workstreams/WS-0001/capability-map.md
├── workstreams/WS-0001/assignments/*.md
└── workstreams/WS-0001/defects/*.md
```

Modify `AGENTS.md`, `PROJECT_BRIEF.md`, `README.md`, the bootstrap manifest,
`scripts/validate-toolkit.mjs`, the existing workflow contracts, and the
end-to-end example where the plan names them.

---

### Task 1: Define capability routing and QA activation

**Files:**
- Create: `schemas/agent-routing.json`
- Create: `schemas/model-tiers.json`
- Create: `scripts/routing-model.mjs`
- Create: `tests/routing-model.test.mjs`

**Interfaces:**
- Consumes: `RoutingRequest` containing `capabilityType`, `impact`,
  `uncertainty`, `riskTriggers`, and `complexity`.
- Produces:
  `selectCapabilityPod(request) -> { roles, qaRequired, qaReason, modelTier }`.
- Produces:
  `selectModelTier({ role, complexity, requiresLongContext }) -> ModelTier`.
- Canonical JSON fields:
  `frontend`, `backend`, `data`, `platform`, `mobile`, `security`, `privacy`,
  `public-api`, `data-migration`, `deployment`, `high-impact`,
  `high-uncertainty`, `e2e`.

- [ ] **Step 1: Write failing routing tests**

```javascript
test("frontend UI selects frontend developer and capability QA", () => {});
test("public API triggers independent QA for a low-low workstream", () => {});
test("every mandatory capability trigger forces QA", () => {});
test("low-risk internal backend refactor may omit dedicated QA", () => {});
test("high complexity planning selects the high-reasoning tier", () => {});
test("developer implementation selects a capability-matched balanced tier", () => {});
```

Assertions must pin exact role IDs, QA reason IDs, and abstract tier IDs:
`high-reasoning`, `balanced`, and `efficient`.

- [ ] **Step 2: Run the routing tests to verify failure**

Run: `node --test tests/routing-model.test.mjs`

Expected: FAIL because `scripts/routing-model.mjs` does not exist.

- [ ] **Step 3: Write the routing JSON catalogs**

Define five implementation roles, Senior Dev, base QA/SDET, and model tiers in
machine-readable JSON. Use capability and tier IDs only; do not name a vendor,
model product, or installed tool.

- [ ] **Step 4: Implement `selectCapabilityPod` and `selectModelTier`**

Load the JSON catalogs synchronously once, validate referenced IDs, and return
new arrays so callers cannot mutate the catalog.

- [ ] **Step 5: Run the routing tests**

Run: `node --test tests/routing-model.test.mjs`

Expected: all Task 1 tests PASS.

---

### Task 2: Add specialized role overlays

**Files:**
- Create: `agents/senior-dev.md`
- Create: `agents/frontend-dev.md`
- Create: `agents/backend-dev.md`
- Create: `agents/data-dev.md`
- Create: `agents/platform-dev.md`
- Create: `agents/mobile-dev.md`
- Create: `agents/qa-sdet.md`
- Modify: `agents/dev.md`
- Modify: `agents/qa.md`
- Modify: `tests/validate-toolkit.test.mjs`

**Interfaces:**
- Consumes: the common Dev/QA boundaries already defined in `agents/dev.md` and
  `agents/qa.md`.
- Produces: role documents with the existing exact headings: `Purpose`,
  `Inputs`, `Owns`, `Must not own alone`, `Required output`, `Escalation`, and
  `Completion checklist`.
- Produces role IDs matching `schemas/agent-routing.json`.

- [ ] **Step 1: Write failing role-routing tests**

```javascript
test("every routing role has a bounded contract", async () => {});
test("senior dev owns technical readiness but not product approval", async () => {});
test("specialist developers inherit the base Dev TDD and scope rules", async () => {});
test("QA SDET owns test implementation but not product-code fixes", async () => {});
test("role documents contain no vendor model allowlist", async () => {});
```

- [ ] **Step 2: Run the role tests to verify failure**

Run:
`node --test --test-name-pattern=CapabilityRoleTests tests/validate-toolkit.test.mjs`

Expected: FAIL because the specialist role documents do not exist.

- [ ] **Step 3: Write Senior Dev and specialist overlays**

Each overlay references the base Dev contract, names its implementation
specialty, skill focus, permitted technical decisions, file-boundary rule, and
escalation triggers. Senior Dev may cover one low-risk implementation specialty
only when that dual assignment is explicit.

- [ ] **Step 4: Write the capability QA/SDET contract**

Define unit, component, contract, integration, data, and E2E responsibilities.
Require the QA lane to preserve test history and submit a defect packet rather
than changing application code.

- [ ] **Step 5: Run the role tests**

Expected: all CapabilityRoleTests PASS.

---

### Task 3: Add capability maps and clean-context packets

**Files:**
- Create: `templates/capability-map.md`
- Create: `templates/assignment-packet.md`
- Create: `templates/defect-packet.md`
- Create: `templates/integration-handoff.md`
- Modify: `templates/workstream.md`
- Modify: `scripts/validate-toolkit.mjs`
- Modify: `tests/validate-toolkit.test.mjs`

**Interfaces:**
- Consumes: `selectCapabilityPod(request)` from Task 1.
- Produces assignment packets with all 11 context-pack fields from the spec.
- Produces defect packets with the original developer role, capability ID,
  expected behavior, observed behavior, evidence, reproduction, and same QA
  lane.

- [ ] **Step 1: Write failing packet tests**

```javascript
test("capability map rejects overlapping file ownership", async () => {});
test("assignment packet requires every clean-context field", async () => {});
test("assignment packet resolves an abstract model tier", async () => {});
test("defect packet preserves developer and QA capability continuity", async () => {});
test("integration handoff records every capability result", async () => {});
```

- [ ] **Step 2: Run packet tests to verify failure**

Run:
`node --test --test-name-pattern=CapabilityPacketTests tests/validate-toolkit.test.mjs`

Expected: FAIL because templates and routing validation do not exist.

- [ ] **Step 3: Add the templates**

Use explicit placeholders, stable capability IDs, file globs or exact paths,
interface references, required skills, model tier, and one exact next action.

- [ ] **Step 4: Add packet validation**

Reject missing clean-context fields, duplicate write ownership, missing
approved-spec references, missing QA lanes when routing requires them, and
defect packets that change the implementation role or capability QA lane.

- [ ] **Step 5: Run packet tests**

Expected: all CapabilityPacketTests PASS.

---

### Task 4: Add the capability-pod workflow

**Files:**
- Create: `workflows/capability-pod.md`
- Modify: `workflows/design-to-plan.md`
- Modify: `workflows/implement-and-verify.md`
- Modify: `workflows/handoff-and-memory.md`
- Modify: `AGENTS.md`
- Modify: `PROJECT_BRIEF.md`
- Modify: `README.md`
- Modify: `tests/validate-toolkit.test.mjs`

**Interfaces:**
- Consumes: role contracts from Task 2 and packets from Task 3.
- Produces: the ordered capability lifecycle from approved spec through memory
  update and a deterministic handoff state.

- [ ] **Step 1: Write failing workflow tests**

```javascript
test("capability workflow starts with Senior Dev readiness review", async () => {});
test("workflow routes defects through a fresh developer fix session", async () => {});
test("workflow preserves QA test history for fix confirmation", async () => {});
test("workflow blocks contract integration until all owners report", async () => {});
test("workflow remains host and specification-format neutral", async () => {});
```

- [ ] **Step 2: Run workflow tests**

Run:
`node --test --test-name-pattern=CapabilityWorkflowTests tests/validate-toolkit.test.mjs`

Expected: FAIL because the capability-pod workflow does not exist.

- [ ] **Step 3: Write the workflow**

Document Producer scope, Senior Dev readiness review, capability mapping,
assignment packets, parallel developer sessions, contract checkpoint,
QA/SDET test implementation, defect loop, independent review, integration
handoff, and memory promotion.

- [ ] **Step 4: Integrate the existing workflows**

Keep the 10-phase lifecycle. Add references to capability mapping and packet
contracts at the plan, implement, verify, handoff, and memory phases.

- [ ] **Step 5: Run workflow and wiki validation**

Run:
`node --test --test-name-pattern=CapabilityWorkflowTests tests/validate-toolkit.test.mjs`

Run: `npm run validate:wiki`

Expected: both commands PASS.

---

### Task 5: Add model-tier metadata and optional adapter boundary

**Files:**
- Modify: `templates/assignment-packet.md`
- Create: `templates/runtime-adapter.md`
- Modify: `scripts/routing-model.mjs`
- Modify: `scripts/validate-toolkit.mjs`
- Modify: `tests/routing-model.test.mjs`
- Modify: `tests/validate-toolkit.test.mjs`

**Interfaces:**
- Consumes: abstract tiers from `schemas/model-tiers.json`.
- Produces: optional runtime metadata fields `requested_tier`,
  `resolved_model`, `resolved_context_tier`, and `resolution_source`.
- Does not modify canonical product decisions or the approved spec.

- [ ] **Step 1: Write failing model-resolution tests**

```javascript
test("planning records high-reasoning and long-context requirements", () => {});
test("implementation records balanced unless complexity requires more", () => {});
test("runtime resolution is optional in durable state", () => {});
test("durable routing rejects a vendor model allowlist", () => {});
```

- [ ] **Step 2: Run the model tests**

Run: `node --test tests/routing-model.test.mjs`

Expected: FAIL on the new resolution behavior.

- [ ] **Step 3: Implement optional adapter metadata**

The assignment always records abstract requirements. Host resolution fields may
be absent; when present they are descriptive and do not override routing policy.

- [ ] **Step 4: Run the model and validator tests**

Run:
`node --test tests/routing-model.test.mjs tests/validate-toolkit.test.mjs`

Expected: PASS.

---

### Task 6: Prove the end-to-end pod and finish adoption

**Files:**
- Modify: `scripts/bootstrap-toolkit.mjs`
- Modify: `examples/end-to-end/workstreams/WS-0001/capability-map.md`
- Create: `examples/end-to-end/workstreams/WS-0001/assignments/frontend-dev.md`
- Create: `examples/end-to-end/workstreams/WS-0001/assignments/frontend-qa.md`
- Create: `examples/end-to-end/workstreams/WS-0001/defects/UI-0001.md`
- Create: `examples/end-to-end/workstreams/WS-0001/assignments/frontend-dev-fix.md`
- Modify: `examples/end-to-end/workstreams/WS-0001/qa-report.md`
- Modify: `examples/end-to-end/workstreams/WS-0001/handoff.md`
- Modify: `tests/validate-toolkit.test.mjs`
- Modify: `tests/bootstrap-toolkit.test.mjs`
- Modify: `README.md`

**Interfaces:**
- Consumes: completed role, packet, routing, and workflow artifacts.
- Produces: a complete example showing one frontend capability, a QA-owned test
  suite, one defect, a fresh developer fix session, same-QA confirmation, review,
  and memory update.

- [ ] **Step 1: Write failing end-to-end pod tests**

```javascript
test("example routes frontend work to a capability QA lane", async () => {});
test("defect packet starts a fresh submitting-developer fix session", async () => {});
test("same QA capability confirms the fix", async () => {});
test("bootstrap includes all capability-pod artifacts", async () => {});
test("structural validation accepts packets and readiness rejects gaps", async () => {});
```

- [ ] **Step 2: Run pod example tests**

Run:
`node --test --test-name-pattern=CapabilityPodExampleTests tests/validate-toolkit.test.mjs`

Expected: FAIL because the pod artifacts and example are incomplete.

- [ ] **Step 3: Build the example**

Use the notification-preference example. Show one initial developer handoff,
one reproducible accessibility/E2E defect from capability QA, one new frontend
developer fix session, and confirmation by the same frontend QA lane.

- [ ] **Step 4: Extend bootstrap and documentation**

Add the capability roles, routing schemas, workflow, templates, and tests to the
manifest. Update the README to explain when capability pods are selected,
capability-gated QA, clean-session packets, and abstract model tiers.

- [ ] **Step 5: Run full verification**

Run:

```powershell
npm test
npm run validate:wiki
node scripts\validate-toolkit.mjs --root . --mode structural
node scripts\validate-toolkit.mjs --root examples\end-to-end --mode readiness
```

Expected: every command exits 0.

- [ ] **Step 6: Perform the whole-branch review**

Review the final changes against the spec's role boundaries, QA activation,
clean-context, model-tier, and host-neutrality requirements. Fix only
Critical or Important findings, with a failing test for each correction.

## Plan Self-Review

- Spec coverage: capability roles, skill routing, clean contexts, QA/SDET
  separation, defect loop, Senior Dev coordination, model tiers, memory,
  workflow, bootstrap, and end-to-end evidence each map to a task.
- Interface consistency: Task 1 owns routing IDs; Tasks 2-4 consume them;
  Tasks 3 and 5 own packet and runtime metadata; Task 6 instantiates all
  interfaces in the example.
- Dependencies: Task 1 is the shared foundation, Task 2 and Task 3 may run in
  parallel after it, Task 4 consumes both, Task 5 extends routing, and Task 6
  verifies adoption.
- Proportion: each task has one independently reviewable contract and its own
  RED-GREEN test cycle.
- Primary risk: duplicated truth between JSON routing and Markdown role docs.
  Mitigation: validator tests enumerate role IDs from the JSON catalog and
  require one bounded contract per role.
