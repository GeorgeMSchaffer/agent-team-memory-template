# Agentic Delivery Toolkit Handoff

## Objective and completion condition

Resume the portable agentic development toolkit on branch
`feat/llm-wiki-template`.

The implementation is present and locally verified, but integration is **not
complete**. Completion requires both remaining final-review blockers to be
fixed, a fresh final review to return clean, and all local validation commands
to pass again.

## Current repository state

- Current branch: `feat/llm-wiki-template`
- Local implementation commit: `94168239c08b3fd25f616fe1cb99d02731889abf`
- Remote branch before push: `7920986`
- Working tree before this handoff: clean
- No commit, merge, pull request, or deployment was created by this handoff.

Commit `9416823` contains the full Node.js 22 toolkit implementation, including
the original wiki template, role contracts, workflows, templates, schemas,
validators, bootstrap support, examples, tests, and CI.

## Confirmed requirements

- The toolkit is host-neutral and supports Copilot, Claude, or another coding
  agent without prescribing a model or MCP allowlist.
- Durable artifacts use portable Markdown and restricted structured records.
- Multiple stable workstreams, attributable approvals, exact SHA-256 artifact
  fingerprints, risk-based review/QA, and structural/readiness validation are
  supported.
- Executable tooling uses dependency-free Node.js 22 or newer.
- Bootstrap is non-destructive and does not copy Git history or active state.
- A complete and an incomplete worked example demonstrate the workflow.

## Explicit exclusions

- Do not add a hosted scheduler, autonomous merge/deploy service, or
  host-specific control plane as part of the v1 toolkit.
- Do not alter the separately approved capability-pod design and plan in
  `docs/superpowers/specs/2026-12-11-*` or
  `docs/superpowers/plans/2026-12-11-*`.
- Do not overwrite `CLAUDE.md` or `ideas.md`; preserve their established
  ownership and content.
- Do not infer product intent from existing behavior, agent text, templates, or
  tool defaults.

## Evidence and canonical knowledge

Read these before changing code:

- [Operating contract](AGENTS.md)
- [Project brief](PROJECT_BRIEF.md)
- [Approved v1 design](docs/superpowers/specs/2026-12-03-agentic-delivery-toolkit-design.md)
- [Approved v1 plan](docs/superpowers/plans/2026-12-03-agentic-delivery-toolkit-implementation.md)
- [Workstream contract](workstreams/README.md)
- [Intake workflow](workflows/intake-to-scope.md)
- [Design-to-plan workflow](workflows/design-to-plan.md)
- [Implementation workflow](workflows/implement-and-verify.md)
- [Handoff workflow](workflows/handoff-and-memory.md)
- [Complete example](examples/end-to-end/README.md)
- [Incomplete example](examples/incomplete/README.md)

## Allowed implementation boundary

The next implementation may modify only files needed to address the two
blockers below and their focused tests/docs. Do not broaden scope into the
approved capability-pod plan. Preserve the Node.js 22 runtime and current
portable artifact format.

## Completed work

- Added Producer, Dev, QA, and Reviewer contracts with explicit ownership
  boundaries.
- Added intake, design, implementation, verification, handoff, and memory
  workflows.
- Added workstream, approval, plan, verification, review, QA, specialist, and
  handoff templates.
- Added structural and readiness validators with exact-path approvals,
  attributable evidence, risk profiles, artifact matrices, report outcomes,
  blocker handling, and secret-pattern checks.
- Added safe bootstrap support, a complete example, and an incomplete example.
- Migrated executable validation and bootstrap support from Python to
  dependency-free Node.js.
- Added CI configuration and adoption documentation.
- Resolved all ten findings from the first whole-branch review through one
  focused fix wave.

## Verification

The following commands passed on the current implementation:

```powershell
npm test
npm run validate:wiki
npm run validate:toolkit
npm run validate:example:structural
npm run validate:example:readiness
```

`npm test` reports **62 passed, 0 failed**.

The incomplete example intentionally passes structural validation and fails
implementation readiness:

```powershell
node scripts\validate-toolkit.mjs --root examples\incomplete --scope example --mode structural
node scripts\validate-toolkit.mjs --root examples\incomplete --scope example --mode readiness --target implementing
```

## Blockers

Final scoped review found two unresolved issues. Do not mark the repository
integration-ready until both are fixed and reviewed.

1. **Dangling override reference in structural mode**
   - Location: `scripts/validate-toolkit.mjs`
   - Structural validation resolves `approvals` but does not resolve every
     `overrides` DEC ID. A dangling override can survive structural CI and is
     rejected only during readiness.
   - Required result: structural validation must reject an override that does
     not name a parsed approval in the same workstream.

2. **Symlinked wiki content can bypass validation**
   - Location: `scripts/validate-wiki.mjs`
   - Symlinked Markdown files are omitted by recursive traversal while links to
     those files can still resolve. Their citations, source sections, and
     secret-sensitive content can escape validation.
   - Required result: reject unsafe Markdown symlinks or validate only links
     whose resolved path remains inside the root and whose content is included
     in the relevant scan. Add a focused regression test.

## Expected artifacts for the resume task

- Focused tests that fail before and pass after each blocker fix.
- Surgical changes to the validators and any directly required documentation.
- A new final-review result that explicitly addresses both blockers.
- A fresh run of all commands listed under Verification.
- Updated completion status in `PROJECT_BRIEF.md` only after the final review
  is clean.

## Escalation triggers

Stop and ask for a human decision if:

- the security treatment of symlinks requires product policy beyond rejecting
  or safely validating them;
- either fix would change the portable approval or workstream data model;
- a change would include the capability-pod plan;
- a check, review, or required approval remains missing after the two fixes.

## Exact next action

**Next owner: Dev.** Add a focused test for dangling `overrides` references,
implement structural rejection, add a focused symlink-evasion test, implement
the selected safe behavior, run the full verification set, and request one new
whole-branch final review of the net branch.
