import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import {
  ToolkitModelError,
  fingerprintFile,
  loadApproval,
  loadWorkstream,
  parseStructuredRecord,
  requiredArtifacts,
  resolveRisk,
} from "../scripts/toolkit-model.mjs";

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), "toolkit-model-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

async function write(root, relative, content) {
  const file = path.join(root, relative);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content, "utf8");
  return file;
}

test("parseStructuredRecord reads scalars and lists", () => {
  const record = parseStructuredRecord(
    "---\nname: toolkit\ncount: 2\nenabled: true\nnotes: null\n" +
      "tags:\n  - safe\n  - portable\nmeta:\n  owner: team\n  retries: 3\n---\n",
    "memory.yml",
  );
  assert.deepEqual(record.data, {
    name: "toolkit",
    count: 2,
    enabled: true,
    notes: null,
    tags: ["safe", "portable"],
    meta: { owner: "team", retries: 3 },
  });
});

test("parseStructuredRecord rejects duplicate keys", () => {
  assert.throws(
    () => parseStructuredRecord("---\nname: one\nname: two\n---\n", "dup.yml"),
    (error) => error instanceof ToolkitModelError && error.code === "duplicate-key",
  );
});

test("parseStructuredRecord rejects unsupported YAML tags", () => {
  assert.throws(
    () => parseStructuredRecord("---\nname: !unsafe value\n---\n", "tag.yml"),
    (error) => error instanceof ToolkitModelError && error.code === "unsupported-value",
  );
});

test("parseStructuredRecord rejects missing delimiters", () => {
  assert.throws(
    () => parseStructuredRecord("name: bad\n---\n", "bad.yml"),
    (error) => error instanceof ToolkitModelError && error.code === "missing-delimiter",
  );
});

test("loadWorkstream requires a stable id and owned files", async (t) => {
  const root = await fixture(t);
  const bad = await write(
    root,
    "workstreams/WS-0001/state.yml",
    "---\nworkstream_id: bad\nowner: producer\nstatus: clarifying\n" +
      "artifacts:\n  - workstreams/WS-0002/plan.md\n" +
      "evidence:\n  - raw/RAW-0001-source.md\napprovals:\n  - DEC-0001\n" +
      "impact: low\nuncertainty: low\nsecurity: false\nprivacy: false\noverrides:\n" +
      "next_action: Confirm scope\n---\n",
  );
  assert.rejects(() => loadWorkstream(bad), ToolkitModelError);

  const good = await write(
    root,
    "workstreams/WS-0001/state.yml",
    "---\nworkstream_id: WS-0001\nowner: producer\nstatus: clarifying\n" +
      "artifacts:\n  - workstreams/WS-0001/plan.md\n" +
      "evidence:\n  - raw/RAW-0001-source.md\napprovals:\n  - DEC-0001\n" +
      "impact: low\nuncertainty: low\nsecurity: false\nprivacy: false\noverrides:\n" +
      "next_action: Confirm scope\n---\n",
  );
  const workstream = await loadWorkstream(good);
  assert.equal(workstream.workstreamId, "WS-0001");
  assert.deepEqual(workstream.artifacts, ["workstreams/WS-0001/plan.md"]);
});

test("loadApproval requires attribution and a matching artifact fingerprint", async (t) => {
  const root = await fixture(t);
  const artifact = await write(root, "workstreams/WS-0001/design.md", "# Design\n");
  const approval = await write(
    root,
    "workstreams/WS-0001/approvals/DEC-0001.yml",
    "---\nrecord_id: DEC-0001\nworkstream_id: WS-0001\n" +
      "artifact_path: workstreams/WS-0001/design.md\nartifact_sha256: deadbeef\n" +
      "decision: approved\napproved_by: \napproved_at: 2026-12-03\n" +
      "scope_summary: Accept design\nevidence:\n  - raw/RAW-0001-source.md\n---\n",
  );
  await assert.rejects(() => loadApproval(approval), ToolkitModelError);

  const correctHash = await fingerprintFile(artifact);
  await writeFile(
    approval,
    "---\nrecord_id: DEC-0001\nworkstream_id: WS-0001\n" +
      "artifact_path: workstreams/WS-0001/design.md\nartifact_sha256: " +
      correctHash +
      "\ndecision: approved\napproved_by: Casey Reviewer\napproved_at: 2026-12-03\n" +
      "scope_summary: Accept design\nevidence:\n  - raw/RAW-0001-source.md\n---\n",
    "utf8",
  );
  const parsed = await loadApproval(approval);
  assert.equal(parsed.recordId, "DEC-0001");
  assert.equal(parsed.artifactSha256, correctHash);
});

test("fingerprintFile is stable and content-sensitive", async (t) => {
  const root = await fixture(t);
  const file = await write(root, "workstreams/WS-0001/plan.md", "abc");
  assert.equal(
    await fingerprintFile(file),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
  await writeFile(file, "abd", "utf8");
  assert.notEqual(
    await fingerprintFile(file),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
});

test("resolveRisk derives the fixed four-profile rubric", () => {
  assert.equal(resolveRisk({ impact: "low", uncertainty: "low" }).id, "low-low");
  assert.equal(resolveRisk({ impact: "high", uncertainty: "high" }).id, "high-high");
  assert.deepEqual(requiredArtifacts({ id: "high-high" }), [
    "intake.md",
    "project-brief.md",
    "design.md",
    "plan.md",
    "verification.md",
    "review.md",
    "qa-report.md",
    "handoff.md",
    "memory-update.md",
  ]);
});
