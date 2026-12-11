import assert from "node:assert/strict";
import { access, cp, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";

import { fingerprintFile } from "../scripts/toolkit-model.mjs";
import { BOOTSTRAP_MANIFEST, bootstrapRepository } from "../scripts/bootstrap-toolkit.mjs";
import { validateToolkit } from "../scripts/validate-toolkit.mjs";

const fixtures = [];
async function fixture() {
  const root = await mkdtemp(path.resolve(".toolkit-test-validation-"));
  fixtures.push(root);
  return root;
}
after(() => Promise.all(fixtures.map((root) => rm(root, { recursive: true, force: true }))));

async function write(root, relative, content = "# placeholder\n") {
  const file = path.join(root, relative);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content, "utf8");
  return file;
}

async function toolkitRoot() {
  const root = await fixture();
  await Promise.all(BOOTSTRAP_MANIFEST.filter((name) => !name.startsWith("examples/"))
    .map((name) => write(root, name, name.startsWith("schemas/") ? "" : `# ${name}\n`)));
  await cp(new URL("../schemas/", import.meta.url), path.join(root, "schemas"), { recursive: true });
  await write(root, "PROJECT_BRIEF.md");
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
  await readinessState(root, { status: "clarifying" }, ["intake.md"]);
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
      "risk_rationale: Narrow proposal\nspecialist_triggers:\noverrides:\nblockers:\nrevision:\nnext_action: Capture request\n---\n",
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
      "uncertainty: low\nrisk_rationale: Narrow proposal\nspecialist_triggers:\noverrides:\nblockers:\nrevision:\n" +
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
      "risk_rationale: Narrow proposal\nspecialist_triggers:\noverrides:\nblockers:\nrevision:\nnext_action: Fix state\n---\n",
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
      "\noverrides:\n" +
      (state.overrides ?? []).map((id) => `  - ${id}\n`).join("") +
      "risk_rationale: Impact and uncertainty classified from the request\nspecialist_triggers:\n" +
      (state.triggers ?? []).map((trigger) => `  - ${trigger}\n`).join("") +
      "blockers:\n" + (state.blockers ?? []).map((blocker) => `  - ${blocker}\n`).join("") +
      `revision: ${state.revision ?? ""}\n` +
      "next_action: Continue\n---\n",
  );
  for (const name of artifactNames) {
    const header = name === "plan.md" ? "---\nchecks:\n  - unit-tests\n---\n" : "";
    await write(root, `workstreams/WS-0001/${name}`, `${header}# ${name}\n`);
  }
}

async function approval(root, id, artifactName, approvedBy = "Casey Reviewer") {
  const artifact = path.join(root, "workstreams/WS-0001", artifactName);
  const hash = await fingerprintFile(artifact);
  const evidencePath = `raw/RAW-0002-approval-evidence.md`;
  const evidenceFile = path.join(root, evidencePath);
  const previous = await readFile(evidenceFile, "utf8").catch((error) => {
    if (error.code === "ENOENT") return "---\nid: RAW-0002\ntitle: Approval evidence\ncaptured_on: 2026-12-11\n" +
      "original_source: Test user's recorded decision\nstatus: active\nsuperseded_by: null\n---\n";
    throw error;
  });
  const scope = "Accept the specified scope";
  await write(root, evidencePath, previous.split("\n").filter((line) => !line.startsWith(`Decision: ${id} |`)).join("\n") +
    `Decision: ${id} | approved | ${approvedBy} | 2026-12-11 | workstreams/WS-0001/${artifactName} | ${hash} | ${scope}\n`);
  await write(
    root,
    `workstreams/WS-0001/approvals/${id}.yml`,
    `---\nrecord_id: ${id}\nworkstream_id: WS-0001\n` +
      `artifact_path: workstreams/WS-0001/${artifactName}\nartifact_sha256: ${hash}\n` +
      `decision: approved\napproved_by: ${approvedBy}\napproved_at: 2026-12-11\n` +
      `scope_summary: ${scope}\nevidence:\n  - ${evidencePath}\n---\n`,
  );
}

const coreArtifacts = ["intake.md", "project-brief.md", "design.md", "plan.md"];
const exampleRoot = fileURLToPath(new URL("../examples/end-to-end/", import.meta.url));

async function exampleCopy() {
  const root = path.join(await fixture(), "examples", "end-to-end");
  await cp(exampleRoot, root, { recursive: true });
  return root;
}

test("readiness requires a target and does not approve an empty or blocked selection", async () => {
  const root = await toolkitRoot();
  assert.ok((await validateToolkit({ root, mode: "readiness" })).some(({ code }) => code === "invalid-target"));
  await readinessState(root, { status: "blocked", blockers: ["Owner must confirm scope"] }, coreArtifacts);
  const ready = () => validateToolkit({ root, mode: "readiness", target: "implementing" });
  assert.deepEqual(await validateToolkit({ root }), []);
  assert.ok((await ready()).some(({ code }) => code === "unresolved-blocker"));
  await rm(path.join(root, "workstreams", "WS-0001"), { recursive: true });
  assert.ok((await ready()).some(({ code }) => code === "no-workstreams"));
});

test("planning needs the exact design path; implementation also needs plan approval", async () => {
  const root = await toolkitRoot();
  await readinessState(root, { status: "planning", approvals: ["DEC-0001"] }, [...coreArtifacts, "nested/design.md"]);
  await approval(root, "DEC-0001", "nested/design.md");
  const ready = (target) => validateToolkit({ root, mode: "readiness", target });
  assert.ok((await ready("planning")).some(({ code }) => code === "unapproved-design"));
  await approval(root, "DEC-0001", "design.md");
  assert.deepEqual(await ready("planning"), []);
  assert.ok((await ready("implementing")).some(({ code }) => code === "unapproved-plan"));
});

test("readiness rejects mere report existence, a failed QA outcome, and mismatched revisions", async () => {
  const root = await exampleCopy();
  const ready = () => validateToolkit({ root, mode: "readiness", target: "complete" });
  const dir = "workstreams/WS-0001";
  const qa = await readFile(path.join(root, dir, "qa-report.md"), "utf8");
  await write(root, `${dir}/qa-report.md`, "# QA\n");
  assert.ok((await ready()).some(({ code, source }) => code === "missing-delimiter" && source.endsWith("qa-report.md")));
  await write(root, `${dir}/qa-report.md`, qa.replace("outcome: pass", "outcome: fail"));
  assert.ok((await ready()).some(({ code }) => code === "unclear-outcome"));
  await write(root, `${dir}/qa-report.md`, qa.replace(/revision: [0-9a-f]+/, `revision: ${"b".repeat(40)}`));
  assert.ok((await ready()).some(({ code }) => code === "report-revision-mismatch"));
});

test("readiness does not credit a blocked report, missing named checks, or Dev self-review", async () => {
  const root = await exampleCopy();
  const dir = "workstreams/WS-0001";
  for (const [name, change] of [
    ["verification.md", (text) => text.replace("  - full-suite\n", "")],
    ["qa-report.md", (text) => text.replace("blockers:\n", "blockers:\n  - Investigate a regression\n")],
    ["review.md", (text) => text.replace("Example Independent Reviewer", "example dev")],
  ]) {
    const file = `${dir}/${name}`;
    await write(root, file, change(await readFile(path.join(root, file), "utf8")));
  }
  const issues = await validateToolkit({ root, mode: "readiness", target: "complete" });
  assert.ok(issues.some(({ code }) => code === "missing-verification-check"));
  assert.ok(issues.some(({ code }) => code === "unclear-outcome"));
  assert.ok(issues.some(({ code }) => code === "non-independent-report"));
});

test("incomplete example remains structural but not implementation-ready", async () => {
  const incomplete = fileURLToPath(new URL("../examples/incomplete", import.meta.url));
  assert.deepEqual(await validateToolkit({ root: incomplete, scope: "example" }), []);
  assert.ok((await validateToolkit({ root: incomplete, scope: "example", mode: "readiness", target: "implementing" }))
    .some(({ code }) => code === "unapproved-design"));
});

test("approval history requires unique IDs and one current decision per exact artifact", async () => {
  const root = await exampleCopy();
  const dir = "workstreams/WS-0001";
  const file = (name) => path.join(root, dir, name);
  const state = await readFile(file("state.yml"), "utf8");
  const first = await readFile(file("approvals/DEC-0001.yml"), "utf8");
  const validate = (mode = "structural") => validateToolkit({
    root, mode, ...(mode === "readiness" ? { target: "complete" } : {}),
  });
  await write(root, `${dir}/approvals/DEC-0004.yml`, first);
  assert.ok((await validate()).some(({ code }) => code === "duplicate-approval-id"));
  await write(root, `${dir}/state.yml`, state.replace("  - DEC-0001", "  - DEC-0001\n  - DEC-0004"));
  const second = first.replace("record_id: DEC-0001", "record_id: DEC-0004").replace("decision: approved", "decision: rejected");
  const evidenceFile = path.join(root, "raw", "RAW-0002-notification-decisions.md");
  const evidence = await readFile(evidenceFile, "utf8");
  const witness = evidence.split(/\r?\n/).find((line) => line.startsWith("Decision: DEC-0001 |"));
  await writeFile(evidenceFile, `${evidence}\n${witness.replace("DEC-0001 | approved", "DEC-0004 | rejected")}\n`);
  await write(root, `${dir}/approvals/DEC-0004.yml`, second);
  assert.ok((await validate()).some(({ code }) => code === "conflicting-decisions"));
  await write(root, `${dir}/approvals/DEC-0004.yml`, second.replace("decision: rejected", "decision: approved"));
  await writeFile(evidenceFile, `${evidence}\n${witness.replace("DEC-0001", "DEC-0004")}\n`);
  const oldHash = "c".repeat(64);
  await write(root, `${dir}/approvals/DEC-0001.yml`, first.replace(/artifact_sha256: [0-9a-f]+/, `artifact_sha256: ${oldHash}`)
    .replace(/\r?\n---\r?\n$/, "\nsuperseded_by: DEC-0004\n---\n"));
  await writeFile(evidenceFile, (await readFile(evidenceFile, "utf8")).replace(witness, witness.replace(/[0-9a-f]{64}/, oldHash)));
  assert.deepEqual(await validate("readiness"), []);
  await write(root, `${dir}/approvals/DEC-0004.yml`, second);
  await writeFile(evidenceFile, (await readFile(evidenceFile, "utf8")).replace("DEC-0004 | approved", "DEC-0004 | rejected"));
  assert.ok((await validate("readiness")).some(({ code }) => code === "unapproved-design"));
});

test("approval evidence must attribute the exact decision, and approval references must resolve locally", async () => {
  const root = await exampleCopy();
  const dir = "workstreams/WS-0001";
  const file = path.join(root, dir, "approvals", "DEC-0001.yml");
  const original = await readFile(file, "utf8");
  await writeFile(file, original.replace(/raw\/RAW-\d{4}-[a-z-]+\.md/, "raw/RAW-0001-notification-request.md"));
  assert.ok((await validateToolkit({ root })).some(({ code }) => code === "unattributed-approval"));
  await rm(file);
  assert.ok((await validateToolkit({ root })).some(({ code }) => code === "unknown-approval"));
});

test("a low-high workstream can omit independent review, but each specialist trigger requires a clear specialist report", async () => {
  const root = await exampleCopy();
  const dir = "workstreams/WS-0001";
  const file = path.join(root, dir, "state.yml");
  const state = (await readFile(file, "utf8")).replace("impact: high", "impact: low")
    .replace(/^  - workstreams\/WS-0001\/(review|qa-report|specialist-review)\.md\r?\n/gm, "");
  const ready = () => validateToolkit({ root, mode: "readiness", target: "complete" });
  await writeFile(file, state.replace(/^  - privacy\r?\n/m, ""));
  assert.deepEqual(await ready(), []);
  for (const trigger of ["security", "privacy", "authentication", "payment", "migration", "deployment", "destructive-data"]) {
    await writeFile(file, state.replace("  - privacy", `  - ${trigger}`));
    assert.ok((await ready()).some(({ code }) => code === "missing-specialist-review"), trigger);
  }
});

test("structural integrity requires toolkit files, real records, and reports secret patterns without values", async () => {
  const root = await toolkitRoot();
  await rm(path.join(root, "agents", "producer.md"), { force: true });
  await write(root, "wiki/page.md", "# Canonical page\n\n## Sources\n- `DEC-4567`\n- `RAW-4567`\n");
  const privateKeyMarker = ["-----BEGIN ", "PRIVATE KEY-----"].join("");
  await write(root, "workstreams/WS-0001/intake.md", `# Intake\n${privateKeyMarker}\n`);
  const issues = await validateToolkit({ root });
  assert.ok(issues.some(({ code, source }) => code === "missing-required-file" && source === "agents/producer.md"));
  assert.ok(issues.some(({ code }) => code === "unknown-decision-citation"));
  assert.ok(issues.some(({ code }) => code === "unknown-raw-citation"));
  assert.ok(issues.some(({ code, message }) => code === "known-secret" && !message.includes(privateKeyMarker)));
});

test("worked example approvals survive a checkout with LF line endings", async () => {
  const root = await exampleCopy();
  for (const name of ["design.md", "plan.md", "open-question.md"]) {
    const file = path.join(root, "workstreams", "WS-0001", name);
    await writeFile(file, (await readFile(file, "utf8")).replaceAll("\r\n", "\n"));
  }
  assert.deepEqual(await validateToolkit({ root, mode: "readiness", target: "complete" }), []);
});

test("ValidateReadinessTests rejects a plan without approved design", async () => {
  const root = await toolkitRoot();
  await readinessState(root, { status: "planning" }, ["intake.md", "project-brief.md", "plan.md"]);
  const issues = await validateToolkit({ root, mode: "readiness", target: "planning" });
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
  const issues = await validateToolkit({ root, mode: "readiness", target: "planning" });
  assert.ok(issues.some((problem) => problem.code === "stale-approval"));
});

test("ValidateReadinessTests allows low risk without high-risk QA", async () => {
  const root = await toolkitRoot();
  const revision = "a".repeat(40);
  await readinessState(root, { status: "integrating", revision, approvals: ["DEC-0001", "DEC-0002"] }, [
    "intake.md",
    "project-brief.md",
    "design.md",
    "plan.md",
    "verification.md",
  ]);
  await approval(root, "DEC-0001", "design.md");
  await approval(root, "DEC-0002", "plan.md");
  const planSha = await fingerprintFile(path.join(root, "workstreams", "WS-0001", "plan.md"));
  await write(root, "workstreams/WS-0001/verification.md",
    `---\nplan_approval: DEC-0002\nplan_sha256: ${planSha}\nrevision: ${revision}\n` +
    "reported_by: Casey Dev\noutcome: pass\nblockers:\nchecks:\n  - unit-tests\n---\n# Verification\n");
  assert.deepEqual(await validateToolkit({ root, mode: "readiness", target: "integrating" }), []);
});

test("ValidateReadinessTests rejects an unapproved risk override", async () => {
  const root = await toolkitRoot();
  await readinessState(root, { status: "captured", overrides: ["DEC-0099"] });
  const issues = await validateToolkit({ root, mode: "readiness", target: "implementing" });
  assert.ok(issues.some((problem) => problem.code === "unapproved-risk-override"));
});

test("ValidateReadinessTests requires specialist review for security scope", async () => {
  const root = await toolkitRoot();
  await readinessState(
    root,
    { status: "integrating", triggers: ["security"], approvals: ["DEC-0001", "DEC-0002"] },
    ["intake.md", "project-brief.md", "design.md", "plan.md", "verification.md", "review.md", "qa-report.md"],
  );
  await approval(root, "DEC-0001", "design.md");
  await approval(root, "DEC-0002", "plan.md");
  const issues = await validateToolkit({ root, mode: "readiness", target: "integrating" });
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
      "risk_rationale: Narrow proposal\nspecialist_triggers:\noverrides:\nblockers:\nrevision:\n---\n",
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
  assert.deepEqual(await validateToolkit({ root: path.resolve(fileURLToPath(root)), mode: "readiness", target: "complete" }), []);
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

test("ValidateRepositoryTests bootstrap output passes structural validation", async (t) => {
  const source = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
  const destination = await fixture();
  t.after(() => rm(destination, { recursive: true, force: true }));

  await bootstrapRepository({ source, destination });
  assert.deepEqual(await validateToolkit({ root: destination, mode: "structural" }), []);
  await access(path.join(destination, ".gitattributes"));
  assert.match(await readFile(path.join(destination, "PROJECT_BRIEF.md"), "utf8"), /<project name>/);
  assert.doesNotMatch(await readFile(path.join(destination, "wiki", "log.md"), "utf8"), /2026-12-02/);

  const template = await readFile(path.join(destination, "templates", "workstream.md"), "utf8");
  await write(destination, "workstreams/WS-0001/state.yml", template.split("```")[1]
    .replace(/^yaml\r?\n/, "").replaceAll("0000", "0001")
    .replace("Replace with the evidence behind the risk classification", "One known UI change")
    .replace("Replace with one exact next action", "Confirm the empty-state copy"));
  await write(destination, "workstreams/WS-0001/intake.md", "# Intake\n\nSee RAW-0001.\n");
  await write(destination, "raw/RAW-0001-source.md",
    "---\nid: RAW-0001\ntitle: Empty-state copy\ncaptured_on: 2026-12-11\n" +
    "original_source: Test intake note\nstatus: active\nsuperseded_by: null\n---\n# Request\n");
  assert.deepEqual(await validateToolkit({ root: destination }), []);
});

test("ValidateRepositoryTests root and worked example pass required modes", async () => {
  const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
  const example = path.join(root, "examples", "end-to-end");

  assert.deepEqual(await validateToolkit({ root, mode: "structural" }), []);
  assert.deepEqual(await validateToolkit({ root: example, mode: "readiness", target: "complete" }), []);
});
