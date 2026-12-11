import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  loadApproval,
  loadWorkstream,
  requiredArtifacts,
  resolveRisk,
  ToolkitModelError,
} from "./toolkit-model.mjs";
import { validateRoot } from "./validate-wiki.mjs";

const REQUIRED_FILES = [
  "AGENTS.md",
  "PROJECT_BRIEF.md",
  "README.md",
  "package.json",
  "raw/README.md",
  "wiki/README.md",
  "wiki/index.md",
  "wiki/log.md",
  "wiki/overview.md",
];
const REQUIRED_DIRECTORIES = ["agents", "raw", "schemas", "templates", "wiki", "workflows", "workstreams"];
const VALID_STATES = new Set([
  "captured",
  "clarifying",
  "scoped",
  "designing",
  "planning",
  "implementing",
  "verifying",
  "reviewing",
  "integrating",
  "complete",
  "blocked",
]);
const STATE_ORDER = [
  "captured",
  "clarifying",
  "scoped",
  "designing",
  "planning",
  "implementing",
  "verifying",
  "reviewing",
  "integrating",
  "complete",
];

function issue(code, source, message) {
  return { code, source, message };
}

function relative(root, file) {
  return path.relative(root, file).split(path.sep).join("/");
}

async function exists(file, kind = "file") {
  try {
    const info = await stat(file);
    return kind === "directory" ? info.isDirectory() : info.isFile();
  } catch {
    return false;
  }
}

async function filesUnder(directory) {
  const output = [];
  async function visit(current) {
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch (error) {
      if (error.code === "ENOENT") return;
      throw error;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const child = path.join(current, entry.name);
      if (entry.isDirectory()) await visit(child);
      else output.push(child);
    }
  }
  await visit(directory);
  return output;
}

async function requiredShape(root, issues) {
  const isWorkedExample =
    path.basename(root) === "end-to-end" && path.basename(path.dirname(root)) === "examples";
  const requiredFiles = isWorkedExample
    ? [
        "PROJECT_BRIEF.md",
        "README.md",
        "raw/README.md",
        "wiki/index.md",
        "wiki/log.md",
        "wiki/overview.md",
      ]
    : REQUIRED_FILES;
  const requiredDirectories = isWorkedExample
    ? ["raw", "wiki", "workstreams"]
    : REQUIRED_DIRECTORIES;
  for (const file of requiredFiles) {
    if (!(await exists(path.join(root, file)))) {
      issues.push(issue("missing-required-file", file, "required file is missing"));
    }
  }
  for (const directory of requiredDirectories) {
    if (!(await exists(path.join(root, directory), "directory"))) {
      issues.push(issue("missing-required-directory", directory, "required directory is missing"));
    }
  }
}

async function knownRecordIds(root) {
  const rawIds = new Set();
  const workstreamIds = new Set();
  const decisionIds = new Set();
  for (const file of (await filesUnder(root)).filter((item) => item.endsWith(".md"))) {
    const text = await readFile(file, "utf8");
    for (const match of text.matchAll(/\bRAW-\d{4}\b/g)) rawIds.add(match[0]);
    for (const match of text.matchAll(/\bDEC-\d{4}\b/g)) decisionIds.add(match[0]);
  }
  for (const file of (await filesUnder(path.join(root, "workstreams"))).filter((item) =>
    item.endsWith("state.yml"),
  )) {
    const text = await readFile(file, "utf8");
    const match = /^workstream_id:\s+(WS-\d{4})$/m.exec(text);
    if (match) workstreamIds.add(match[1]);
  }
  for (const file of (await filesUnder(path.join(root, "workstreams"))).filter(
    (item) => path.basename(item) === "approvals" || item.endsWith(".yml"),
  )) {
    if (!(await exists(file))) continue;
    const text = await readFile(file, "utf8");
    const match = /^record_id:\s+(DEC-\d{4})$/m.exec(text);
    if (match) decisionIds.add(match[1]);
  }
  return { rawIds, workstreamIds, decisionIds };
}

async function validateWorkstreams(root, issues) {
  const stateFiles = (await filesUnder(path.join(root, "workstreams"))).filter(
    (file) => path.basename(file) === "state.yml",
  );
  const records = [];
  const ids = new Map();
  const known = await knownRecordIds(root);

  for (const file of stateFiles) {
    const source = relative(root, file);
    let workstream;
    try {
      workstream = await loadWorkstream(file);
    } catch (error) {
      const code = error instanceof ToolkitModelError ? error.code : "invalid-workstream";
      issues.push(issue(code, source, error.detail ?? error.message));
      continue;
    }
    records.push(workstream);
    const expectedId = path.basename(path.dirname(file));
    if (workstream.workstreamId !== expectedId) {
      issues.push(
        issue(
          "workstream-path-id-mismatch",
          source,
          `workstream_id ${workstream.workstreamId} does not match directory ${expectedId}`,
        ),
      );
    }
    if (ids.has(workstream.workstreamId)) {
      issues.push(
        issue(
          "duplicate-workstream-id",
          source,
          `workstream_id ${workstream.workstreamId} is also used by ${ids.get(workstream.workstreamId)}`,
        ),
      );
    } else {
      ids.set(workstream.workstreamId, source);
    }
    if (!VALID_STATES.has(workstream.status)) {
      issues.push(issue("invalid-state", source, `unknown state: ${workstream.status}`));
    }
    for (const artifact of workstream.artifacts) {
      if (!(await exists(path.join(root, artifact)))) {
        issues.push(issue("missing-artifact", source, `artifact does not exist: ${artifact}`));
      }
    }
    for (const evidence of workstream.evidence) {
      const idsInPath = evidence.match(/\bRAW-\d{4}\b/g) ?? [];
      if (!(await exists(path.join(root, evidence))) || idsInPath.some((id) => !known.rawIds.has(id))) {
        issues.push(issue("unknown-evidence", source, `evidence is unknown: ${evidence}`));
      }
    }
    for (const approval of workstream.approvals) {
      if (!known.decisionIds.has(approval)) {
        issues.push(issue("unknown-approval", source, `approval is unknown: ${approval}`));
      }
    }
  }
  for (const [id] of ids) {
    if (!/^WS-\d{4}$/.test(id)) {
      issues.push(issue("invalid-workstream-id", "workstreams", `invalid ID: ${id}`));
    }
  }
  return records;
}

async function validateReadiness(root, workstreams, issues) {
  for (const workstream of workstreams) {
    const workstreamDirectory = path.join(root, "workstreams", workstream.workstreamId);
    const approvals = new Map();
    const approvalDirectory = path.join(workstreamDirectory, "approvals");
    for (const file of (await filesUnder(approvalDirectory)).filter((item) => item.endsWith(".yml"))) {
      try {
        const approval = await loadApproval(file);
        approvals.set(approval.recordId, approval);
        if (!/^[A-Za-z]/.test(approval.approvedBy) || /^(agent|copilot|claude|system)\b/i.test(approval.approvedBy)) {
          issues.push(
            issue(
              "invalid-approver",
              relative(root, file),
              "approved_by must identify the responsible human",
            ),
          );
        }
        if (approval.workstreamId !== workstream.workstreamId) {
          issues.push(
            issue(
              "approval-workstream-mismatch",
              relative(root, file),
              `approval belongs to ${approval.workstreamId}`,
            ),
          );
        }
      } catch (error) {
        const source = relative(root, file);
        const code =
          error instanceof ToolkitModelError &&
          error.code === "invalid-field" &&
          error.detail.includes("artifact_sha256")
            ? "stale-approval"
            : error.code ?? "invalid-approval";
        issues.push(issue(code, source, error.detail ?? error.message));
      }
    }

    const stateIndex = STATE_ORDER.indexOf(workstream.status);
    const approvedArtifact = (name) =>
      [...approvals.values()].some(
        (approval) =>
          approval.decision === "approved" &&
          approval.workstreamId === workstream.workstreamId &&
          path.basename(approval.artifactPath) === name,
      );
    if (stateIndex >= STATE_ORDER.indexOf("planning") && !approvedArtifact("design.md")) {
      issues.push(
        issue("unapproved-design", workstream.source.replaceAll("\\", "/"), "design approval is required"),
      );
    }
    if (stateIndex >= STATE_ORDER.indexOf("implementing") && !approvedArtifact("plan.md")) {
      issues.push(
        issue("unapproved-plan", workstream.source.replaceAll("\\", "/"), "plan approval is required"),
      );
    }
    if (stateIndex >= STATE_ORDER.indexOf("verifying")) {
      if (!(await exists(path.join(workstreamDirectory, "verification.md")))) {
        issues.push(
          issue(
            "missing-artifact",
            workstream.source.replaceAll("\\", "/"),
            "verification.md is required before verification",
          ),
        );
      }
    }
    const profile = resolveRisk(workstream);
    if (stateIndex >= STATE_ORDER.indexOf("integrating")) {
      if (profile.independentReview && !(await exists(path.join(workstreamDirectory, "review.md")))) {
        issues.push(issue("missing-review", workstream.source, "independent review is required"));
      }
      if (profile.qa && !(await exists(path.join(workstreamDirectory, "qa-report.md")))) {
        issues.push(issue("missing-qa", workstream.source, "independent QA is required"));
      }
      if (
        (workstream.security || workstream.privacy || profile.specialistReview) &&
        !(await exists(path.join(workstreamDirectory, "specialist-review.md")))
      ) {
        issues.push(
          issue(
            "missing-specialist-review",
            workstream.source,
            "security/privacy scope requires specialist review",
          ),
        );
      }
    }
    if (stateIndex >= STATE_ORDER.indexOf("complete")) {
      for (const artifact of ["handoff.md", "memory-update.md"]) {
        if (!(await exists(path.join(workstreamDirectory, artifact)))) {
          issues.push(issue("missing-artifact", workstream.source, `${artifact} is required before completion`));
        }
      }
    }
    for (const override of workstream.overrides) {
      const record = approvals.get(override);
      const stateApproval =
        record &&
        record.decision === "approved" &&
        path.basename(record.artifactPath) === "state.yml";
      if (!stateApproval) {
        issues.push(
          issue(
            "unapproved-risk-override",
            workstream.source,
            `risk override ${override} lacks approval of the state record`,
          ),
        );
      }
    }
    for (const required of requiredArtifacts(profile)) {
      if (
        STATE_ORDER.indexOf(required === "handoff.md" || required === "memory-update.md" ? "complete" : "verifying") <=
          stateIndex &&
        !required.endsWith("verification.md") &&
        required !== "handoff.md" &&
        required !== "memory-update.md" &&
        !["review.md", "qa-report.md"].includes(required) &&
        !(await exists(path.join(workstreamDirectory, required)))
      ) {
        issues.push(
          issue("missing-artifact", workstream.source, `${required} is required for ${profile.id}`),
        );
      }
    }
  }
}

function sortIssues(issues) {
  return issues.sort((a, b) =>
    `${a.source}|${a.code}|${a.message}`.localeCompare(`${b.source}|${b.code}|${b.message}`),
  );
}

export async function validateToolkit({ root, mode = "structural" }) {
  if (!["structural", "readiness"].includes(mode)) {
    return [issue("invalid-mode", ".", `unsupported validation mode: ${mode}`)];
  }
  const absoluteRoot = path.resolve(root);
  const issues = [];
  await requiredShape(absoluteRoot, issues);
  for (const message of await validateRoot(absoluteRoot)) {
    const separator = message.indexOf(":");
    issues.push(
      issue(
        "wiki-validation",
        separator === -1 ? "." : message.slice(0, separator),
        separator === -1 ? message : message.slice(separator + 1).trim(),
      ),
    );
  }
  const workstreams = await validateWorkstreams(absoluteRoot, issues);
  if (mode === "readiness") {
    await validateReadiness(absoluteRoot, workstreams, issues);
  }
  return sortIssues(issues);
}

async function main() {
  const rootIndex = process.argv.indexOf("--root");
  const modeIndex = process.argv.indexOf("--mode");
  if (rootIndex === -1 || !process.argv[rootIndex + 1]) {
    console.error("usage: node scripts/validate-toolkit.mjs --root <path> --mode structural|readiness");
    process.exitCode = 2;
    return;
  }
  const result = await validateToolkit({
    root: process.argv[rootIndex + 1],
    mode: modeIndex === -1 ? "structural" : process.argv[modeIndex + 1],
  });
  for (const problem of result) {
    console.log(`${problem.source}: ${problem.code}: ${problem.message}`);
  }
  process.exitCode = result.length ? 1 : 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) await main();
