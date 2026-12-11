import assert from "node:assert/strict";
import { access, mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { fingerprintFile } from "../scripts/toolkit-model.mjs";
import { validateToolkit } from "../scripts/validate-toolkit.mjs";

async function write(root, relative, content = "# placeholder\n") {
  const file = path.join(root, relative);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content, "utf8");
  return file;
}

async function toolkitRoot() {
  const root = await mkdtemp(path.join(tmpdir(), "validate-toolkit-"));
  for (const relative of [
    "AGENTS.md",
    "PROJECT_BRIEF.md",
    "README.md",
    "package.json",
    "agents/README.md",
    "raw/README.md",
    "raw/templates/source.md",
    "schemas/README.md",
    "templates/README.md",
    "wiki/README.md",
    "wiki/index.md",
    "wiki/log.md",
    "wiki/overview.md",
    "wiki/templates/component.md",
    "wiki/templates/concept.md",
    "wiki/templates/decision.md",
    "wiki/templates/incident.md",
    "wiki/templates/open-question.md",
    "workflows/README.md",
  ]) {
    await write(root, relative, `# ${relative}\n`);
  }
  await write(
    root,
    "raw/RAW-0001-request.md",
    "---\nid: RAW-0001\ntitle: Request\ncaptured_on: 2026-12-11\n" +
      "original_source: user\nstatus: active\nsuperseded_by: null\n---\n# Request\n",
  );
  await write(
    root,
    "wiki/page.md",
    "# Canonical page\n\nSee RAW-0001.\n\n## Sources\n- RAW-0001\n",
  );
  await write(
    root,
    "workstreams/WS-0001/state.yml",
    "---\nworkstream_id: WS-0001\nowner: producer\nstatus: clarifying\n" +
      "artifacts:\n  - workstreams/WS-0001/intake.md\n" +
      "evidence:\n  - raw/RAW-0001-request.md\napprovals:\nimpact: low\nuncertainty: low\n" +
      "security: false\nprivacy: false\noverrides:\nnext_action: Clarify scope\n---\n",
  );
  await write(root, "workstreams/WS-0001/intake.md", "# Intake\n");
  return root;
}

test("ValidateStructuralTests accepts a valid in-progress workstream", async () => {
  const root = await toolkitRoot();
  assert.deepEqual(await validateToolkit({ root, mode: "structural" }), []);
});

test("ValidateStructuralTests reports duplicate workstream IDs", async () => {
  const root = await toolkitRoot();
  await write(
    root,
    "workstreams/WS-0002/state.yml",
    "---\nworkstream_id: WS-0001\nowner: producer\nstatus: captured\n" +
      "artifacts:\nevidence:\napprovals:\nimpact: low\nuncertainty: low\n" +
      "security: false\nprivacy: false\noverrides:\nnext_action: Capture request\n---\n",
  );
  const issues = await validateToolkit({ root, mode: "structural" });
  assert.ok(issues.some((issue) => issue.code === "duplicate-workstream-id"));
  assert.ok(issues.some((issue) => issue.code === "workstream-path-id-mismatch"));
});

test("ValidateStructuralTests reports unresolved and broken references", async () => {
  const root = await toolkitRoot();
  await write(
    root,
    "workstreams/WS-0001/state.yml",
    "---\nworkstream_id: WS-0001\nowner: producer\nstatus: clarifying\n" +
      "artifacts:\n  - workstreams/WS-0001/missing.md\n" +
      "evidence:\n  - raw/RAW-9999-missing.md\napprovals:\n  - DEC-9999\nimpact: low\n" +
      "uncertainty: low\nsecurity: false\nprivacy: false\noverrides:\n" +
      "next_action: Resolve references\n---\n",
  );
  const issues = await validateToolkit({ root, mode: "structural" });
  assert.ok(issues.some((issue) => issue.code === "missing-artifact"));
  assert.ok(issues.some((issue) => issue.code === "unknown-evidence"));
  assert.ok(issues.some((issue) => issue.code === "unknown-approval"));
});

test("ValidateStructuralTests runs existing wiki validation", async () => {
  const root = await toolkitRoot();
  await write(root, "wiki/broken.md", "# Broken\n\n[missing](gone.md)\n");
  const issues = await validateToolkit({ root, mode: "structural" });
  assert.ok(issues.some((issue) => issue.code === "wiki-validation"));
});

test("ValidateStructuralTests sorts errors by path, rule, and message", async () => {
  const root = await toolkitRoot();
  await write(
    root,
    "workstreams/WS-0001/state.yml",
    "---\nworkstream_id: WS-0009\nowner: producer\nstatus: unknown\n" +
      "artifacts:\n  - outside/plan.md\nevidence:\napprovals:\nimpact: low\nuncertainty: low\n" +
      "security: false\nprivacy: false\noverrides:\nnext_action: Fix state\n---\n",
  );
  const issues = await validateToolkit({ root, mode: "structural" });
  const keys = issues.map(({ source, code, message }) => `${source}|${code}|${message}`);
  assert.deepEqual(keys, [...keys].sort());
});

async function readinessState(root, state, artifactNames = []) {
  await write(
    root,
    "workstreams/WS-0001/state.yml",
    "---\nworkstream_id: WS-0001\nowner: producer\nstatus: " +
      state.status +
      "\nartifacts:\n" +
      artifactNames.map((name) => `  - workstreams/WS-0001/${name}\n`).join("") +
      "evidence:\n  - raw/RAW-0001-request.md\napprovals:\n" +
      (state.approvals ?? []).map((id) => `  - ${id}\n`).join("") +
      "impact: " +
      (state.impact ?? "low") +
      "\nuncertainty: " +
      (state.uncertainty ?? "low") +
      "\nsecurity: " +
      (state.security ?? "false") +
      "\nprivacy: " +
      (state.privacy ?? "false") +
      "\noverrides:\n" +
      (state.overrides ?? []).map((id) => `  - ${id}\n`).join("") +
      "next_action: Continue\n---\n",
  );
  for (const name of artifactNames) {
    await write(root, `workstreams/WS-0001/${name}`, `# ${name}\n`);
  }
}

async function approval(root, id, artifactName, approvedBy = "Casey Reviewer") {
  const artifact = path.join(root, "workstreams/WS-0001", artifactName);
  const hash = await fingerprintFile(artifact);
  await write(
    root,
    `workstreams/WS-0001/approvals/${id}.yml`,
    `---\nrecord_id: ${id}\nworkstream_id: WS-0001\n` +
      `artifact_path: workstreams/WS-0001/${artifactName}\nartifact_sha256: ${hash}\n` +
      `decision: approved\napproved_by: ${approvedBy}\napproved_at: 2026-12-11\n` +
      "scope_summary: Approved\nevidence:\n  - raw/RAW-0001-request.md\n---\n",
  );
}

test("ValidateReadinessTests rejects a plan without approved design", async () => {
  const root = await toolkitRoot();
  await readinessState(root, { status: "planning" }, ["intake.md", "project-brief.md", "plan.md"]);
  const issues = await validateToolkit({ root, mode: "readiness" });
  assert.ok(issues.some((problem) => problem.code === "unapproved-design"));
});

test("ValidateReadinessTests rejects stale approval after artifact changes", async () => {
  const root = await toolkitRoot();
  await readinessState(root, { status: "planning", approvals: ["DEC-0001"] }, [
    "intake.md",
    "project-brief.md",
    "design.md",
    "plan.md",
  ]);
  await approval(root, "DEC-0001", "design.md");
  await write(root, "workstreams/WS-0001/design.md", "# Changed after approval\n");
  const issues = await validateToolkit({ root, mode: "readiness" });
  assert.ok(issues.some((problem) => problem.code === "stale-approval"));
});

test("ValidateReadinessTests allows low risk without high-risk QA", async () => {
  const root = await toolkitRoot();
  await readinessState(root, { status: "integrating", approvals: ["DEC-0001", "DEC-0002"] }, [
    "intake.md",
    "project-brief.md",
    "design.md",
    "plan.md",
    "verification.md",
  ]);
  await approval(root, "DEC-0001", "design.md");
  await approval(root, "DEC-0002", "plan.md");
  const issues = await validateToolkit({ root, mode: "readiness" });
  assert.ok(!issues.some((problem) => problem.code === "missing-qa"));
});

test("ValidateReadinessTests rejects an unapproved risk override", async () => {
  const root = await toolkitRoot();
  await readinessState(root, { status: "captured", overrides: ["DEC-0099"] });
  const issues = await validateToolkit({ root, mode: "readiness" });
  assert.ok(issues.some((problem) => problem.code === "unapproved-risk-override"));
});

test("ValidateReadinessTests requires specialist review for security scope", async () => {
  const root = await toolkitRoot();
  await readinessState(
    root,
    { status: "integrating", security: "true", approvals: ["DEC-0001", "DEC-0002"] },
    ["intake.md", "project-brief.md", "design.md", "plan.md", "verification.md", "review.md", "qa-report.md"],
  );
  await approval(root, "DEC-0001", "design.md");
  await approval(root, "DEC-0002", "plan.md");
  const issues = await validateToolkit({ root, mode: "readiness" });
  assert.ok(issues.some((problem) => problem.code === "missing-specialist-review"));
});

test("ValidateReadinessTests keeps readiness failures out of structural mode", async () => {
  const root = await toolkitRoot();
  await readinessState(root, { status: "planning" }, ["plan.md"]);
  const issues = await validateToolkit({ root, mode: "structural" });
  assert.ok(!issues.some((problem) => ["unapproved-design", "missing-artifact"].includes(problem.code)));
});

test("ValidateContentTests AGENTS names roles, gates, and escalation", async () => {
  const content = await readFile(new URL("../AGENTS.md", import.meta.url), "utf8");
  for (const term of ["Producer", "Dev", "QA", "Reviewer", "approval", "escalation"]) {
    assert.ok(content.includes(term), `AGENTS.md must mention ${term}`);
  }
  for (const command of ["npm test", "npm run validate:wiki", "validate-toolkit.mjs"]) {
    assert.ok(content.includes(command), `AGENTS.md must mention ${command}`);
  }
});

test("ValidateContentTests role contracts define bounded ownership", async () => {
  const expectedHeadings = [
    "## Purpose",
    "## Inputs",
    "## Owns",
    "## Must not own alone",
    "## Required output",
    "## Escalation",
    "## Completion checklist",
  ];
  for (const role of ["producer", "dev", "qa", "reviewer"]) {
    const content = await readFile(new URL(`../agents/${role}.md`, import.meta.url), "utf8");
    for (const heading of expectedHeadings) {
      assert.ok(content.includes(heading), `${role}.md must contain ${heading}`);
    }
  }
});

test("ValidateContentTests docs avoid host model or tool allowlists", async () => {
  const files = [
    "AGENTS.md",
    "agents/producer.md",
    "agents/dev.md",
    "agents/qa.md",
    "agents/reviewer.md",
  ];
  for (const file of files) {
    const content = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(content, /model allowlist|tool allowlist|allowed models|allowed tools/i);
  }
});

const WORKFLOW_FILES = [
  "workflows/intake-to-scope.md",
  "workflows/design-to-plan.md",
  "workflows/implement-and-verify.md",
  "workflows/handoff-and-memory.md",
];

test("ValidateTemplateTests required templates have stable workflow fields", async () => {
  const required = [
    ["templates/workstream.md", ["workstream_id", "owner", "status", "risk", "approvals", "next_action"]],
    ["templates/approval.yml", ["record_id", "artifact_sha256", "approved_by", "scope_summary"]],
    ["templates/progress-handoff.md", ["## Completed", "## Decisions", "## Verification", "## Next action"]],
    ["templates/review.md", ["## Findings", "## Confidence", "## Evidence"]],
    ["templates/qa-report.md", ["## Scope", "## Results", "## Defects", "## Next action"]],
  ];
  for (const [file, fields] of required) {
    const content = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
    for (const field of fields) assert.ok(content.includes(field), `${file} must contain ${field}`);
  }
});

test("ValidateTemplateTests workflow links resolve and name state transitions", async () => {
  for (const file of WORKFLOW_FILES) {
    const url = new URL(`../${file}`, import.meta.url);
    const content = await readFile(url, "utf8");
    for (const match of content.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      if (/^[a-z]+:/i.test(match[1]) || match[1].startsWith("#")) continue;
      const target = new URL(match[1], url);
      await access(target);
    }
    assert.match(content, /captured|clarifying|scoped|designing|planning|implementing|verifying|reviewing|integrating|complete|blocked/);
    assert.ok(content.includes("validate-toolkit.mjs"));
  }
});

test("ValidateTemplateTests state template rejects missing approval or next action", async () => {
  const root = await toolkitRoot();
  await write(
    root,
    "workstreams/WS-0001/state.yml",
    "---\nworkstream_id: WS-0001\nowner: producer\nstatus: captured\nartifacts:\n" +
      "evidence:\n  - raw/RAW-0001-request.md\nimpact: low\nuncertainty: low\n" +
      "security: false\nprivacy: false\noverrides:\n---\n",
  );
  const issues = await validateToolkit({ root, mode: "structural" });
  assert.ok(issues.some((problem) => problem.code === "missing-field"));
});

test("ValidateExampleTests end-to-end example passes structural validation", async () => {
  const root = new URL("../examples/end-to-end", import.meta.url);
  assert.deepEqual(await validateToolkit({ root: path.resolve(fileURLToPath(root)), mode: "structural" }), []);
});

test("ValidateExampleTests end-to-end example passes readiness validation", async () => {
  const root = new URL("../examples/end-to-end", import.meta.url);
  assert.deepEqual(await validateToolkit({ root: path.resolve(fileURLToPath(root)), mode: "readiness" }), []);
});

test("ValidateExampleTests example demonstrates decision and memory update", async () => {
  const root = new URL("../examples/end-to-end/", import.meta.url);
  const question = await readFile(new URL("workstreams/WS-0001/open-question.md", root), "utf8");
  const approvals = await readFile(
    new URL("workstreams/WS-0001/approvals/DEC-0003.yml", root),
    "utf8",
  );
  const memory = await readFile(new URL("workstreams/WS-0001/memory-update.md", root), "utf8");
  assert.match(question, /unresolved|question/i);
  assert.match(approvals, /approved_by/);
  assert.match(memory, /wiki\//);
});
