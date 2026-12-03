# Agentic Delivery Toolkit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the repository's LLM wiki template into a tested, host-neutral agentic delivery toolkit with explicit scope gates, bounded team roles, risk-scaled artifacts, multiple concurrent workstreams, and deterministic validation.

**Architecture:** The core stays as portable Markdown and small YAML-like structured records. Python validators enforce structural integrity and delivery readiness, a bootstrap script copies the toolkit into another repository, and a worked example demonstrates the complete lifecycle from rough input through memory update.

**Tech Stack:** Python 3 standard library, `unittest`, Markdown/YAML-compatible frontmatter, GitHub Actions, and GitHub-Flavored Markdown.

**Spec:** `docs/superpowers/specs/2026-12-03-agentic-delivery-toolkit-design.md`

## Global Constraints

- Keep durable artifacts portable across Copilot, Claude, and similar hosts.
- Store evidence in `raw/`, canonical knowledge in `wiki/`, and active delivery state in separate workstreams.
- Require a structured, attributable approval record; agent-authored text alone is not approval.
- Support multiple concurrent workstreams with stable `WS-####` identifiers.
- Apply impact and uncertainty through a fixed rubric; overrides require a recorded human approval.
- Define minimum artifacts and gates by risk level.
- Keep normal structural CI valid for in-progress states; enforce implementation and integration through a separate readiness mode.
- Do not add an agent scheduler, host-specific orchestrator, automatic merge, or model/tool allowlist in v1.
- Do not rewrite or delete unknown user work.
- Use Windows-compatible paths and commands when validating in this repository.

## Review Focus

- **Untrusted frontmatter and YAML-like values:** unsupported tags, duplicate keys, missing delimiters, and malformed values must fail without executing or silently coercing input.
  - Covered by Task 1 tests for `parse_structured_record`.
- **Approval spoofing:** an agent-editable marker, mismatched artifact hash, or stale approval must not satisfy readiness.
  - Covered by Task 3 tests for `validate_readiness`.
- **Concurrent workstream collision:** duplicate IDs, overlapping artifact ownership, or references to another stream must be reported deterministically.
  - Covered by Tasks 2 and 3 validator tests.
- **Risk shortcuts:** low risk may omit high-risk-only artifacts, but cannot omit its own minimum set; unapproved overrides cannot reduce gates.
  - Covered by Task 3 rubric and readiness tests.
- **Bootstrap data loss:** adoption must not overwrite an existing project file or copy repository history and generated state.
  - Covered by Task 4 bootstrap tests using temporary directories.

---

## File Map

```text
scripts/
├── toolkit_model.py       # Restricted structured-record parser and domain models
├── validate_toolkit.py    # Structural and readiness validation
└── bootstrap_toolkit.py   # Safe adoption into another repository

agents/
├── producer.md
├── dev.md
├── qa.md
└── reviewer.md

workflows/
├── intake-to-scope.md
├── design-to-plan.md
├── implement-and-verify.md
└── handoff-and-memory.md

templates/
├── project-brief.md
├── workstream.md
├── approval.yml
├── work-plan.md
├── progress-handoff.md
├── review.md
└── qa-report.md

schemas/
├── risk-profile.yml
└── artifact-matrix.yml

workstreams/
└── README.md

examples/
└── end-to-end/

tests/
├── test_toolkit_model.py
├── test_validate_toolkit.py
└── test_bootstrap_toolkit.py
```

`AGENTS.md`, `PROJECT_BRIEF.md`, `README.md`, `.github/workflows/toolkit-validation.yml`, and the existing wiki contract are updated or created where noted below.

---

### Task 1: Define safe structured records and domain state

**Files:**
- Create: `scripts/toolkit_model.py`
- Test: `tests/test_toolkit_model.py`

**Interfaces:**
- Consumes: UTF-8 text and a source path.
- Produces: `parse_structured_record(text: str, source: str) -> StructuredRecord`.
- Produces: `load_workstream(path: Path) -> Workstream`.
- Produces: `load_approval(path: Path) -> Approval`.
- Produces: `fingerprint_file(path: Path) -> str`.

- [ ] **Step 1: Write failing parser tests**

```python
def test_parse_structured_record_reads_scalars_and_lists()
def test_parse_structured_record_rejects_duplicate_keys()
def test_parse_structured_record_rejects_unsupported_yaml_tags()
def test_parse_structured_record_rejects_missing_header_or_footer()
```

Assertions must pin one successful record and exact error categories:
`missing-delimiter`, `duplicate-key`, and `unsupported-value`.

- [ ] **Step 2: Write failing model tests**

```python
def test_load_workstream_requires_stable_id_and_owned_files()
def test_load_approval_requires_attribution_and_artifact_fingerprint()
def test_fingerprint_file_is_stable_and_content_sensitive()
```

The test records must include `WS-0001`, `DEC-0001`, and SHA-256 values.

- [ ] **Step 3: Run focused tests to verify failure**

Run:
`python -m unittest tests.test_toolkit_model -v`

Expected: FAIL because `scripts.toolkit_model` does not exist.

- [ ] **Step 4: Implement the restricted record parser and models**

Implement a non-executing subset parser that accepts only:

- scalar strings, integers, booleans, and `null`;
- string list values written as indented `- value` entries;
- one-level mapping values;
- a leading `---` delimiter and closing `---`.

Reject anchors, aliases, tags, multiline scalars, duplicate keys, malformed
indentation, unknown model fields, and extra content before the opening
delimiter. Represent typed errors as `ToolkitModelError` with a stable code,
source, and message.

- [ ] **Step 5: Run model tests to verify pass**

Run:
`python -m unittest tests.test_toolkit_model -v`

Expected: all Task 1 tests PASS.

---

### Task 2: Implement structural validation

**Files:**
- Create: `scripts/validate_toolkit.py`
- Modify: `scripts/validate_wiki.py`
- Create: `tests/test_validate_toolkit.py`
- Test: `tests/test_validate_toolkit.py`

**Interfaces:**
- Consumes: `scripts.toolkit_model.load_workstream`,
  `scripts.validate_wiki.validate_root`.
- Produces: `validate_toolkit(root: Path, mode: Literal["structural", "readiness"]) -> list[ValidationIssue]`.
- Produces: CLI `python scripts\validate_toolkit.py --root <path> --mode structural`.

- [ ] **Step 1: Write failing structural tests**

```python
def test_structural_mode_accepts_valid_in_progress_workstream()
def test_structural_mode_reports_duplicate_workstream_ids()
def test_structural_mode_reports_unresolved_and_broken_references()
def test_structural_mode_runs_existing_wiki_validation()
def test_structural_errors_are_sorted_by_path_rule_and_message()
```

Create fixtures directly in `tempfile.TemporaryDirectory()` to avoid depending
on the repository example.

- [ ] **Step 2: Run structural tests to verify failure**

Run:
`python -m unittest tests.test_validate_toolkit.ValidateStructuralTests -v`

Expected: FAIL because `scripts.validate_toolkit` does not exist.

- [ ] **Step 3: Implement structural validation**

Validate:

- required root files and directories;
- all `workstreams/WS-####/state.yml` files;
- unique and filename-matching workstream IDs;
- state enum values: `captured`, `clarifying`, `scoped`, `designing`,
  `planning`, `implementing`, `verifying`, `reviewing`, `integrating`,
  `complete`, `blocked`;
- required scalar fields and owned-artifact paths;
- Markdown links, raw citations, and wiki sources through the existing
  `validate_wiki` API;
- references to known `WS-####`, `RAW-####`, and `DEC-####` records;
- stable sorting by relative path, rule code, then message.

- [ ] **Step 4: Integrate the existing wiki validator without duplicate traversal**

Refactor `scripts/validate_wiki.py` only enough to keep
`validate_root(root)` stable and make toolkit validation call it once.
Do not change its public behavior or existing tests.

- [ ] **Step 5: Run structural and existing wiki tests**

Run:
`python -m unittest tests.test_validate_toolkit.ValidateStructuralTests tests.test_validate_wiki -v`

Expected: PASS with the existing wiki behavior unchanged.

---

### Task 3: Implement risk and readiness gates

**Files:**
- Create: `schemas/risk-profile.yml`
- Create: `schemas/artifact-matrix.yml`
- Modify: `scripts/toolkit_model.py`
- Modify: `scripts/validate_toolkit.py`
- Modify: `tests/test_toolkit_model.py`
- Modify: `tests/test_validate_toolkit.py`

**Interfaces:**
- Consumes: `Workstream.impact`, `Workstream.uncertainty`,
  `Workstream.overrides`, and parsed approvals.
- Produces: `resolve_risk(workstream: Workstream) -> RiskProfile`.
- Produces: `required_artifacts(profile: RiskProfile) -> tuple[str, ...]`.
- Produces: readiness issues with stable codes including
  `missing-artifact`, `unapproved-design`, `stale-approval`,
  `missing-review`, `missing-qa`, and `unapproved-risk-override`.

- [ ] **Step 1: Write the risk rubric in the schema**

Use exactly four profiles: `low-low`, `high-low`, `low-high`, and `high-high`.
Each profile defines:

- required artifacts;
- independent-review requirement;
- QA requirement;
- allowed state transition targets;
- mandatory security/privacy escalation flags.

- [ ] **Step 2: Write failing readiness tests**

```python
def test_readiness_rejects_plan_without_approved_design()
def test_readiness_rejects_stale_approval_after_artifact_changes()
def test_readiness_allows_low_risk_without_high_risk_only_qa_artifacts()
def test_readiness_rejects_unapproved_risk_override()
def test_readiness_requires_specialist_review_for_security_scope()
def test_structural_mode_does_not_apply_readiness_failures()
```

- [ ] **Step 3: Run readiness tests to verify failure**

Run:
`python -m unittest tests.test_validate_toolkit.ValidateReadinessTests -v`

Expected: FAIL because readiness rules are not implemented.

- [ ] **Step 4: Implement risk resolution and approval verification**

Require approval records to include:

- `record_id`;
- `workstream_id`;
- `artifact_path`;
- `artifact_sha256`;
- `decision` (`approved` or `rejected`);
- `approved_by`;
- `approved_at`;
- `scope_summary`;
- `evidence`.

For readiness, reject a record when the artifact fingerprint differs, the
approver is empty or starts with an agent-only placeholder, the record belongs
to another workstream, or an override lacks an approval referencing the state
record's revision.

- [ ] **Step 5: Implement readiness state gates**

Enforce:

- `planning` and later require approved design;
- `implementing` and later require an approved plan;
- `verifying` and later require all risk-required implementation checks;
- `integrating` requires required review and QA records;
- `complete` requires the final handoff and canonical memory update.

- [ ] **Step 6: Run all validator tests**

Run:
`python -m unittest tests.test_toolkit_model tests.test_validate_toolkit -v`

Expected: all model, structural, and readiness tests PASS.

---

### Task 4: Build non-destructive bootstrap support

**Files:**
- Create: `scripts/bootstrap_toolkit.py`
- Create: `tests/test_bootstrap_toolkit.py`
- Test: `tests/test_bootstrap_toolkit.py`

**Interfaces:**
- Consumes: this repository's manifest of portable toolkit files.
- Produces: `bootstrap_repository(source: Path, destination: Path, force: bool = False) -> BootstrapResult`.
- Produces: CLI `python scripts\bootstrap_toolkit.py --destination <path>`.

- [ ] **Step 1: Write failing bootstrap tests**

```python
def test_bootstrap_copies_only_manifest_files()
def test_bootstrap_preserves_existing_destination_files()
def test_bootstrap_fails_when_manifest_source_is_missing()
def test_bootstrap_dry_run_reports_without_writing()
def test_bootstrap_does_not_copy_git_history_or_workstream_state()
```

- [ ] **Step 2: Run bootstrap tests to verify failure**

Run:
`python -m unittest tests.test_bootstrap_toolkit -v`

Expected: FAIL because `scripts.bootstrap_toolkit` does not exist.

- [ ] **Step 3: Implement a manifest-driven, copy-only bootstrap**

The manifest must list `AGENTS.md`, templates, agents, workflows, schemas,
validator code, workstream README, and relevant tests. Exclude `.git`,
`docs/superpowers`, `workstreams/WS-*`, and generated reports.

Default behavior is `no-overwrite`. `--force` is intentionally unsupported in
v1. A `--dry-run` result must report `create`, `skip-existing`, and
`missing-source` actions without changing the destination.

- [ ] **Step 4: Run bootstrap tests**

Run:
`python -m unittest tests.test_bootstrap_toolkit -v`

Expected: PASS.

---

### Task 5: Create the operating contract and bounded roles

**Files:**
- Create: `AGENTS.md`
- Create: `agents/producer.md`
- Create: `agents/dev.md`
- Create: `agents/qa.md`
- Create: `agents/reviewer.md`
- Modify: `README.md`

- [ ] **Step 1: Write contract-focused tests**

Add `ValidateContentTests` cases to
`tests/test_validate_toolkit.py` that verify:

```python
def test_agents_contract_names_roles_gates_and_escalation()
def test_role_contracts_define_owns_hands_off_and_must_not_own()
def test_docs_do_not_contain_model_or_tool_allowlists()
```

- [ ] **Step 2: Run the content tests to verify failure**

Run:
`python -m unittest tests.test_validate_toolkit.ValidateContentTests -v`

Expected: FAIL because the operating-contract files do not exist.

- [ ] **Step 3: Write `AGENTS.md`**

Document repository discovery, evidence capture, explicit product decisions,
the complete phase sequence, the five hard gates, multi-workstream ownership,
handoff requirements, sensitive-data rules, and validator commands.

- [ ] **Step 4: Write role contracts**

Each role file must contain exactly these operational sections:

- Purpose;
- Inputs;
- Owns;
- Must not own alone;
- Required output;
- Escalation;
- Completion checklist.

Producer clarifies and coordinates but does not implement. Dev implements and
verifies but does not approve product intent. QA reports behavior and does not
fix application code. Reviewer evaluates only the requested scope and reports
confidence, severity, and evidence.

- [ ] **Step 5: Update the root README**

Explain the product, quick start, supported workflow, structural versus
readiness validation, bootstrap command, and links to the roles, schemas,
templates, and example.

- [ ] **Step 6: Run content and validator tests**

Run:
`python -m unittest tests.test_validate_toolkit.ValidateContentTests -v`

Expected: PASS.

---

### Task 6: Create workflow, template, and risk contracts

**Files:**
- Create: `workflows/intake-to-scope.md`
- Create: `workflows/design-to-plan.md`
- Create: `workflows/implement-and-verify.md`
- Create: `workflows/handoff-and-memory.md`
- Create: `templates/project-brief.md`
- Create: `templates/workstream.md`
- Create: `templates/approval.yml`
- Create: `templates/work-plan.md`
- Create: `templates/progress-handoff.md`
- Create: `templates/review.md`
- Create: `templates/qa-report.md`
- Create: `workstreams/README.md`
- Create: `PROJECT_BRIEF.md`

- [ ] **Step 1: Extend validator tests for templates and workflow links**

Add tests that:

- enumerate required template sections;
- resolve every relative link in workflow documents;
- validate each state transition named by a workflow;
- reject a template missing its approval or next-action field.

- [ ] **Step 2: Run template tests to verify failure**

Run:
`python -m unittest tests.test_validate_toolkit.ValidateTemplateTests -v`

Expected: FAIL because workflow and template files do not exist.

- [ ] **Step 3: Write the four workflow contracts**

Each workflow must state:

- entry condition;
- ordered handoffs;
- required artifacts by risk level;
- human decision points;
- exit condition;
- failure and blocked-state behavior;
- exact validator command.

- [ ] **Step 4: Write the templates**

Use placeholders that the parser and structural validator can distinguish from
live values. Each live workstream template must contain stable ID, owner,
status, risk, evidence, artifacts, approvals, blockers, and next action.

`templates/approval.yml` must use only the fields defined by Task 3 and must
state that the user or designated human owns `approved_by`.

- [ ] **Step 5: Create the template project's brief and workstream catalog**

`PROJECT_BRIEF.md` describes the toolkit as a reusable repository and records
its current v1 scope, stack, checks, and next action. `workstreams/README.md`
explains stable IDs, one-directory-per-workstream ownership, lifecycle, and
how the catalog is generated or maintained.

- [ ] **Step 6: Run template tests**

Run:
`python -m unittest tests.test_validate_toolkit.ValidateTemplateTests -v`

Expected: PASS.

---

### Task 7: Add a complete worked example

**Files:**
- Create: `examples/end-to-end/raw/RAW-0001-notification-request.md`
- Create: `examples/end-to-end/workstreams/WS-0001/state.yml`
- Create: `examples/end-to-end/workstreams/WS-0001/project-brief.md`
- Create: `examples/end-to-end/workstreams/WS-0001/design.md`
- Create: `examples/end-to-end/workstreams/WS-0001/plan.md`
- Create: `examples/end-to-end/workstreams/WS-0001/approvals/*.yml`
- Create: `examples/end-to-end/workstreams/WS-0001/review.md`
- Create: `examples/end-to-end/workstreams/WS-0001/qa-report.md`
- Create: `examples/end-to-end/workstreams/WS-0001/handoff.md`
- Create: `examples/end-to-end/wiki/**`
- Create: `examples/end-to-end/README.md`
- Test: `tests/test_validate_toolkit.py`

**Interfaces:**
- Consumes: all contracts, schemas, role prompts, templates, and validator
  modes completed by Tasks 1-6.
- Produces: one valid complete workstream and one valid incomplete workstream
  fixture, or equivalent snapshots described in the example README.

- [ ] **Step 1: Write failing example tests**

```python
def test_end_to_end_example_passes_structural_validation()
def test_end_to_end_example_passes_readiness_validation()
def test_end_to_end_example_shows_open_question_approval_and_memory_update()
```

- [ ] **Step 2: Run example tests to verify failure**

Run:
`python -m unittest tests.test_validate_toolkit.ValidateExampleTests -v`

Expected: FAIL because the example is absent.

- [ ] **Step 3: Build the example lifecycle**

Use a small fictional feature: a notification-preference component for an
existing application. The scenario must contain:

- a rough intake with ambiguity;
- one open question;
- a structured human resolution;
- approved scope and design;
- a short implementation plan;
- Dev, reviewer, and QA handoffs;
- a final memory update;
- no sensitive or production data.

- [ ] **Step 4: Run both validator modes against the example**

Run:
`python scripts\validate_toolkit.py --root examples\end-to-end --mode structural`

Expected: exit code 0.

Run:
`python scripts\validate_toolkit.py --root examples\end-to-end --mode readiness`

Expected: exit code 0.

- [ ] **Step 5: Run example tests**

Run:
`python -m unittest tests.test_validate_toolkit.ValidateExampleTests -v`

Expected: PASS.

---

### Task 8: Add CI, full validation, and adoption documentation

**Files:**
- Create: `.github/workflows/toolkit-validation.yml`
- Modify: `README.md`
- Modify: `tests/test_validate_toolkit.py`

- [ ] **Step 1: Add a failing repository-shape test**

```python
def test_repository_and_example_pass_both_required_modes()
def test_bootstrap_output_is_valid_after_copy()
```

The test must bootstrap a temporary repository, run structural validation, and
assert that an incomplete example is structurally valid without falsely
claiming readiness.

- [ ] **Step 2: Run the repository-shape tests to verify failure**

Run:
`python -m unittest tests.test_validate_toolkit.ValidateRepositoryTests -v`

Expected: FAIL until CI and complete adoption fixtures are present.

- [ ] **Step 3: Add CI**

Create one workflow with:

- Python `3.12`;
- `python -m unittest discover -s tests -p "test_*.py" -v`;
- existing wiki validation;
- toolkit structural validation;
- example readiness validation;
- no publishing, deployment, or privileged token use.

- [ ] **Step 4: Finish adoption documentation**

Add a quick-start that supports:

1. create a destination repository;
2. run the bootstrap dry run;
3. run bootstrap;
4. replace placeholders in `PROJECT_BRIEF.md`;
5. create `WS-0001`;
6. run structural validation while clarifying;
7. run readiness validation before implementation and integration.

- [ ] **Step 5: Run the complete local suite**

Run:
`python -m unittest discover -s tests -p "test_*.py" -v`

Expected: all tests PASS.

Run:
`python scripts\validate_wiki.py --root .`

Expected: exit code 0 and no output.

Run:
`python scripts\validate_toolkit.py --root . --mode structural`

Expected: exit code 0 and no errors.

Run:
`python scripts\validate_toolkit.py --root examples\end-to-end --mode readiness`

Expected: exit code 0 and no errors.

---

## Plan Self-Review

- **Spec coverage:** Evidence, scope, gates, roles, durable state, validation,
  examples, bootstrap, risk, security escalation, portability, multiple
  workstreams, and deferred host adapters each map to a task.
- **Step clarity:** Tests, implementation interfaces, and verification commands
  are named for every code-bearing task.
- **Type consistency:** `StructuredRecord`, `Workstream`, `Approval`,
  `ValidationIssue`, `RiskProfile`, and `BootstrapResult` are introduced in the
  task that produces them and consumed by later tasks.
- **Risk review:** Malformed untrusted records, approval spoofing, concurrency,
  process shortcuts, and bootstrap overwrite behavior have explicit tests.
- **Proportion:** Documentation tasks are grouped with the contracts they
  validate; runtime orchestration is deliberately absent.
