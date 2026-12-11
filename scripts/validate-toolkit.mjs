import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { BOOTSTRAP_MANIFEST } from "./bootstrap-toolkit.mjs";
import {
  loadApproval, loadPlanChecks, loadReport, loadRiskContract, loadWorkstream, ownedFile,
  READINESS_TARGETS, requiredArtifacts, resolveRisk, verifyApproval, WORKSTREAM_ID,
} from "./toolkit-model.mjs";
import { inspectRawSources, validateRoot } from "./validate-wiki.mjs";

const STATES = new Set(["captured", "clarifying", "scoped", "designing", ...READINESS_TARGETS, "blocked"]);
const DECISION_FILE = /^DEC-\d{4}\.yml$/;
const EXAMPLE_FILES = ["PROJECT_BRIEF.md", "README.md", "raw/README.md", "wiki/index.md", "wiki/log.md", "wiki/overview.md"];
const EXAMPLE_DIRECTORIES = ["raw", "wiki", "workstreams"];
const SECRETS = [
  ["private-key marker", /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/],
  ["GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/],
  ["AWS access key ID", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ["Slack token", /\bxox[baprs]-(?:[A-Za-z0-9]+-)*[A-Za-z0-9]{12,}\b/],
];

function issue(code, source, message) {
  return { code, source, message };
}

function relative(root, file) {
  return path.relative(root, file).split(path.sep).join("/");
}

function modelIssue(error, source, fallback) {
  return issue(error.detail ? error.code : fallback, source, error.detail ?? error.message);
}

async function entries(directory) {
  try {
    return (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return [];
    throw error;
  }
}

async function* liveFiles(root, directory) {
  const info = await lstat(path.join(root, directory)).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!info?.isDirectory()) return;
  for (const entry of await entries(path.join(root, directory))) {
    const file = `${directory}/${entry.name}`;
    if (entry.isDirectory()) yield* liveFiles(root, file);
    if (entry.isFile() && (/\.(?:md|ya?ml|json|txt|csv|log|pem|key)$/i.test(file) ||
        /^\.env(?:\.|$)/.test(entry.name))) yield file;
  }
}

async function requiredShape(root, example, add) {
  const files = example ? EXAMPLE_FILES : BOOTSTRAP_MANIFEST
    .filter((name) => !name.startsWith("examples/")).concat("PROJECT_BRIEF.md");
  for (const file of files) {
    if (!(await ownedFile(root, file))) add("missing-required-file", file, "required regular file is missing");
  }
  for (const directory of EXAMPLE_DIRECTORIES) {
    const info = await lstat(path.join(root, directory)).catch((error) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (!info?.isDirectory()) add("missing-required-directory", directory, "required directory is missing");
  }
}

async function validateWorkstreams(root, raw, contract, add) {
  const rawPaths = new Map([...raw.sources.values()].map(({ file, text }) => [relative(root, file), text]));
  const streamRoot = path.join(root, "workstreams");
  const ids = new Map();
  const globalDecisions = new Map();
  const decisions = new Set();
  const workstreams = [];
  for (const directory of await entries(streamRoot)) {
    if (!WORKSTREAM_ID.test(directory.name)) {
      if (/^ws-/i.test(directory.name)) add("invalid-workstream-id", `workstreams/${directory.name}`, "expected WS-#### with a nonzero ID");
      continue;
    }
    const prefix = `workstreams/${directory.name}/`;
    const source = `${prefix}state.yml`;
    if (!directory.isDirectory() || !(await ownedFile(root, source))) {
      add("missing-workstream-state", source, "workstream directory must own a regular state.yml");
      continue;
    }
    let workstream;
    try {
      workstream = await loadWorkstream(path.join(root, source));
    } catch (error) {
      add(modelIssue(error, source, "invalid-workstream"));
      continue;
    }
    const { workstreamId, status, artifacts, evidence, specialistTriggers, blockers } = workstream;
    if (workstreamId !== directory.name) {
      add("workstream-path-id-mismatch", source, `workstream_id ${workstreamId} does not match ${directory.name}`);
    }
    if (ids.has(workstreamId)) {
      add("duplicate-workstream-id", source, `workstream_id ${workstreamId} is also used by ${ids.get(workstreamId)}`);
    } else {
      ids.set(workstreamId, source);
    }
    if (!STATES.has(status)) add("invalid-state", source, `unknown state: ${status}`);
    if ((status === "blocked") !== Boolean(blockers.length)) {
      add("inconsistent-blockers", source, "blocked status and a non-empty blockers list are required together");
    }
    for (const trigger of specialistTriggers) {
      if (contract && !contract.specialistTriggers.includes(trigger)) {
        add("unknown-specialist-trigger", source, `unknown specialist trigger: ${trigger}`);
      }
    }
    const owned = new Set();
    for (const artifact of artifacts) {
      if (workstreamId === directory.name && await ownedFile(root, artifact)) owned.add(artifact);
      else add("missing-artifact", source, `artifact is not an owned regular file: ${artifact}`);
    }
    for (const item of evidence) {
      if (!rawPaths.has(item)) add("unknown-evidence", source, `not a parsed raw source: ${item}`);
    }
    const context = { ...workstream, source, prefix, owned, current: new Map() };
    workstreams.push(context);
    await validateApprovals(root, context, rawPaths, globalDecisions, decisions, add);
  }
  return {
    workstreams, decisions,
    ids: new Set(workstreams.filter((stream) => stream.source === `workstreams/${stream.workstreamId}/state.yml`)
      .map((stream) => stream.workstreamId)),
  };
}

async function validateApprovals(root, workstream, rawPaths, globalDecisions, decisions, add) {
  const { source, prefix, owned, current } = workstream;
  const directory = `${prefix}approvals`;
  const approvals = new Map();
  const approvalPath = path.join(root, directory);
  const directoryInfo = await lstat(approvalPath).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (directoryInfo && !directoryInfo.isDirectory()) {
    add("invalid-approval-directory", directory, "approvals must be a regular directory, not a link");
  }
  for (const entry of directoryInfo?.isDirectory() ? await entries(approvalPath) : []) {
    const file = `${directory}/${entry.name}`;
    if (!entry.isFile() || !DECISION_FILE.test(entry.name)) {
      add("invalid-approval-file", file, "approvals must be regular files named DEC-####.yml");
      continue;
    }
    let approval;
    try {
      approval = await loadApproval(path.join(root, file), { verify: false });
    } catch (error) {
      add(modelIssue(error, file, "invalid-approval"));
      continue;
    }
    const { recordId, artifactPath, evidence, decision, approvedBy, approvedAt, artifactSha256, scopeSummary } = approval;
    if (globalDecisions.has(recordId)) {
      add("duplicate-approval-id", file, `${recordId} is already declared in ${globalDecisions.get(recordId)}`);
    } else {
      globalDecisions.set(recordId, file);
    }
    if (entry.name !== `${recordId}.yml` || approval.workstreamId !== workstream.workstreamId ||
        prefix !== `workstreams/${approval.workstreamId}/`) {
      add("approval-path-id-mismatch", file, "decision ID and workstream must match the record's location");
      continue;
    }
    if (!owned.has(artifactPath) && artifactPath !== source) {
      add("unowned-approval-artifact", file, `approval must bind an exact listed artifact or state.yml: ${artifactPath}`);
      continue;
    }
    for (const item of evidence) {
      if (!rawPaths.has(item)) add("unknown-evidence", file, `not a parsed raw source: ${item}`);
    }
    const witness = `Decision: ${[recordId, decision, approvedBy, approvedAt, artifactPath, artifactSha256, scopeSummary].join(" | ")}`;
    const attestations = new Set(evidence.flatMap((item) =>
      (rawPaths.get(item) ?? "").split(/\r?\n/).filter((line) => line.startsWith(`Decision: ${recordId} |`))));
    if (attestations.size !== 1 || !attestations.has(witness)) {
      add("unattributed-approval", file, "raw evidence must record the same human decision, date, path, hash, and scope");
      continue;
    }
    approvals.set(recordId, { ...approval, source: file });
    decisions.add(recordId);
  }
  for (const id of workstream.approvals) {
    if (!approvals.has(id)) add("unknown-approval", source, `${id} must reference a valid approval in this workstream`);
  }
  const predecessors = new Set();
  for (const approval of approvals.values()) {
    const { recordId, supersededBy, artifactPath, approvedAt } = approval;
    if (!workstream.approvals.includes(recordId)) {
      add("unlisted-approval", approval.source, `${recordId} must be listed in state.yml`);
    }
    if (!supersededBy) {
      if (current.has(artifactPath)) {
        add("conflicting-decisions", approval.source, `only one current decision is allowed for ${artifactPath}`);
      } else {
        current.set(artifactPath, approval);
      }
      continue;
    }
    const next = approvals.get(supersededBy);
    if (!next || next.artifactPath !== artifactPath || next.approvedAt < approvedAt || predecessors.has(supersededBy)) {
      add("invalid-approval-supersession", approval.source, "successor must be a unique, same-artifact decision on or after this date");
    }
    predecessors.add(supersededBy);
    const seen = new Set([recordId]);
    let successor = next;
    while (successor) {
      if (seen.has(successor.recordId)) {
        add("approval-supersession-cycle", approval.source, `supersession cycle for ${artifactPath}`);
        break;
      }
      seen.add(successor.recordId);
      successor = approvals.get(successor.supersededBy);
    }
  }
}

async function validateContent(root, records, raw, add) {
  const files = ["PROJECT_BRIEF.md"];
  for (const directory of EXAMPLE_DIRECTORIES) {
    for await (const file of liveFiles(root, directory)) files.push(file);
  }
  for (const file of files) {
    if (file === "PROJECT_BRIEF.md" && !(await ownedFile(root, file))) continue;
    const text = await readFile(path.join(root, file), "utf8");
    for (const [label, pattern] of SECRETS) {
      if (pattern.test(text)) add("known-secret", file, `possible ${label}; remove it and rotate any exposed credential`);
    }
    if (!file.endsWith(".md") || file.startsWith("raw/") || file.split("/").includes("templates")) continue;
    const content = text.replace(/<!--[\s\S]*?-->/g, "").replace(/^```[\s\S]*?^```[^\n]*|^~~~[\s\S]*?^~~~[^\n]*/gm, "")
      .replace(/<[^>]*>/g, "");
    for (const id of new Set(content.match(/\b(?:RAW|DEC|WS)-\d{4}\b/g) ?? [])) {
      if (id.startsWith("RAW-") && !raw.sources.has(id)) {
        add("unknown-raw-citation", file, `${id} does not reference a valid raw source in this root`);
      }
      if (id.startsWith("DEC-") && !records.decisions.has(id)) {
        add("unknown-decision-citation", file, `${id} does not reference a valid decision in this root`);
      } else if (id.startsWith("WS-") && !records.ids.has(id)) {
        add("unknown-workstream-citation", file, `${id} does not reference a valid workstream in this root`);
      }
    }
  }
}

async function validateReadiness(root, workstream, target, contract, add) {
  const { source, prefix, current, owned, status, blockers, revision } = workstream;
  const level = READINESS_TARGETS.indexOf(target);
  const atLeast = (stage) => level >= READINESS_TARGETS.indexOf(stage);
  if (status === "blocked" || blockers.length) add("unresolved-blocker", source, "resolve recorded blockers before advancing");
  if (READINESS_TARGETS.indexOf(status) > level) {
    add("target-before-state", source, `target ${target} is earlier than the current state ${status}`);
  }
  if (!workstream.evidence.length) add("missing-evidence", source, "readiness requires captured raw evidence");

  const fresh = new Map();
  for (const approval of current.values()) {
    if (approval.decision === "rejected") {
      add("current-rejection", approval.source, `current decision rejects ${approval.artifactPath}`);
    }
    if (!workstream.approvals.includes(approval.recordId)) continue;
    try {
      await verifyApproval(root, approval);
      if (approval.decision === "approved") fresh.set(approval.artifactPath, approval);
    } catch (error) {
      add(modelIssue(error, approval.source, "invalid-approval"));
    }
  }
  const design = fresh.get(`${prefix}design.md`);
  const plan = fresh.get(`${prefix}plan.md`);
  if (!design) add("unapproved-design", source, "a current approval of the exact design.md is required");
  if (atLeast("implementing") && !plan) {
    add("unapproved-plan", source, "a current approval of the exact plan.md is required");
  }
  for (const override of workstream.overrides) {
    if (fresh.get(source)?.recordId !== override) {
      add("unapproved-risk-override", source, `risk override ${override} lacks current approval of the exact state.yml`);
    }
  }

  const profile = resolveRisk(workstream, contract);
  const { independent_review: review, qa, specialist_review: specialist } = contract.integrationReports;
  const reportCodes = new Map([[review, "missing-review"], [qa, "missing-qa"], [specialist, "missing-specialist-review"]]);
  for (const name of requiredArtifacts(profile, contract, target)) {
    if (!owned.has(`${prefix}${name}`)) {
      add(reportCodes.get(name) ?? "missing-artifact", source, `${name} must be a listed, owned artifact for ${target} (${profile.id})`);
    }
  }

  let planChecks = [];
  if (atLeast("implementing") && plan) {
    try {
      planChecks = await loadPlanChecks(path.join(root, plan.artifactPath));
    } catch (error) {
      add(modelIssue(error, plan.artifactPath, "invalid-plan"));
    }
  }
  if (atLeast("verifying")) {
    if (!revision) add("missing-revision", source, "set revision to the exact candidate being verified");
    const [verificationName] = contract.stageArtifacts.get("verifying");
    const reports = [[verificationName, "pass", true]];
    if (atLeast("integrating")) reports.push([review, "clear", false], [qa, "pass", false], [specialist, "clear", false]);
    let devReporter;
    for (const [name, requiredOutcome, verification] of reports) {
      const file = `${prefix}${name}`;
      if (!owned.has(file)) continue;
      try {
        const report = await loadReport(path.join(root, file), verification);
        const reporter = report.reportedBy.toLowerCase().replace(/\s+/g, " ");
        if (verification) devReporter = reporter;
        if (!verification && reporter === devReporter) {
          add("non-independent-report", file, "review and QA reports must be independent of Dev verification");
        }
        if (report.outcome !== requiredOutcome || report.blockers.length) {
          add("unclear-outcome", file, `outcome must be ${requiredOutcome} with an explicitly empty blockers list`);
        }
        if (!plan || report.planApproval !== plan.recordId || report.planSha256 !== plan.artifactSha256 ||
            report.revision !== revision) {
          add("report-revision-mismatch", file, "report must bind the current approved plan and candidate revision");
        }
        if (verification && (report.checks.length !== planChecks.length ||
            planChecks.some((check) => !report.checks.includes(check)))) {
          add("missing-verification-check", file, "record passes for every check named in the current plan");
        }
      } catch (error) {
        add(modelIssue(error, file, "invalid-report"));
      }
    }
  }
}

export async function validateToolkit({ root, mode = "structural", target, workstreamId, scope }) {
  if (!["structural", "readiness"].includes(mode)) {
    return [issue("invalid-mode", ".", `unsupported validation mode: ${mode}`)];
  }
  if ((mode === "readiness" && !READINESS_TARGETS.includes(target)) ||
      (mode === "structural" && (target !== undefined || workstreamId !== undefined))) {
    return [issue("invalid-target", ".", `readiness requires an explicit target: ${READINESS_TARGETS.join(", ")}`)];
  }
  if (workstreamId !== undefined && !WORKSTREAM_ID.test(workstreamId)) {
    return [issue("invalid-workstream-id", ".", "workstream selection must match WS-####")];
  }
  if (scope !== undefined && !["toolkit", "example"].includes(scope)) {
    return [issue("invalid-scope", ".", "scope must be toolkit or example")];
  }
  const absoluteRoot = path.resolve(root);
  const example = scope === "example" || (scope === undefined && path.basename(absoluteRoot) === "end-to-end" &&
    path.basename(path.dirname(absoluteRoot)) === "examples");
  const issues = [];
  const add = (code, source, message) => {
    const problem = typeof code === "object" ? code : issue(code, source, message);
    for (const [, pattern] of SECRETS) {
      const redact = new RegExp(pattern.source, "g");
      problem.source = problem.source.replace(redact, "[redacted]");
      problem.message = problem.message.replace(redact, "[redacted]");
    }
    issues.push(problem);
  };
  await requiredShape(absoluteRoot, example, add);
  const raw = await inspectRawSources(absoluteRoot);
  for (const message of await validateRoot(absoluteRoot, { example, raw })) {
    const separator = message.indexOf(":");
    add("wiki-validation", separator === -1 ? "." : message.slice(0, separator),
      separator === -1 ? message : message.slice(separator + 1).trim());
  }
  let contract;
  try {
    contract = await loadRiskContract(example ? undefined : path.join(absoluteRoot, "schemas"));
  } catch (error) {
    add(modelIssue(error, "schemas", "invalid-risk-contract"));
  }
  const records = await validateWorkstreams(absoluteRoot, raw, contract, add);
  await validateContent(absoluteRoot, records, raw, add);
  if (mode === "readiness") {
    const selected = records.workstreams.filter((stream) => !workstreamId || stream.workstreamId === workstreamId);
    if (!selected.length) add("no-workstreams", "workstreams", `no valid workstream selected${workstreamId ? ` for ${workstreamId}` : ""}`);
    if (contract) {
      for (const stream of selected) await validateReadiness(absoluteRoot, stream, target, contract, add);
    }
  }
  return issues.sort((a, b) => a.source.localeCompare(b.source) || a.code.localeCompare(b.code) ||
    a.message.localeCompare(b.message));
}

async function main() {
  const flags = new Map([["--root", "root"], ["--mode", "mode"], ["--target", "target"],
    ["--workstream", "workstreamId"], ["--scope", "scope"]]);
  const args = Object.create(null);
  const input = process.argv.slice(2);
  for (let index = 0; index < input.length; index += 2) {
    const key = flags.get(input[index]);
    const value = input[index + 1];
    if (!key || !value || value.startsWith("--") || Object.hasOwn(args, key)) {
      console.error("usage: node scripts/validate-toolkit.mjs --root <path> [--mode structural|readiness] [--target <transition>] [--workstream WS-####] [--scope toolkit|example]");
      process.exitCode = 2;
      return;
    }
    args[key] = value;
  }
  if (!args.root) {
    console.error("--root is required");
    process.exitCode = 2;
    return;
  }
  const result = await validateToolkit(args);
  for (const problem of result) console.log(`${problem.source}: ${problem.code}: ${problem.message}`);
  process.exitCode = result.length ? 1 : 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) await main();
