import { createHash } from "node:crypto";
import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";

const KEY = /^([A-Za-z_][A-Za-z0-9_]*):(?: (.*))?$/;
export const WORKSTREAM_ID = /^WS-(?!0000)\d{4}$/;
const DECISION_ID = /^DEC-(?!0000)\d{4}$/;
const SHA256 = /^(?!0{64}$)[0-9a-f]{64}$/;
export const REVISION = /^(?!0+$)(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const RAW_PATH = /^raw\/(?:[a-z0-9-]+\/)*RAW-\d{4}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const PROFILE_NAMES = ["low_low", "high_low", "low_high", "high_high"];
export const READINESS_TARGETS = ["planning", "implementing", "verifying", "reviewing", "integrating", "complete"];

export class ToolkitModelError extends Error {
  constructor(code, source, message) {
    super(`${code}: ${source}: ${message}`);
    this.name = "ToolkitModelError";
    this.code = code;
    this.source = source;
    this.detail = message;
  }
}

function fail(code, source, message) {
  throw new ToolkitModelError(code, source, message);
}

function parseScalar(raw, source) {
  const value = raw.trim();
  if (value.startsWith('"')) {
    try {
      const decoded = JSON.parse(value);
      if (typeof decoded === "string" && !/[\u0000-\u001f\u007f]/.test(decoded)) return decoded;
    } catch {
      // Report the same parse error for all invalid quoted values.
    }
    fail("unsupported-value", source, "invalid double-quoted string");
  }
  if (/^[|>!&*[\]{}']/.test(value) || value.includes("<<")) {
    fail("unsupported-value", source, "unsupported flow value, tag, anchor, alias, or scalar");
  }
  if (value === "null") return null;
  if (value === "true") return true;
  if (value === "false") return false;
  if (/^[+-]?\d+$/.test(value)) {
    const number = Number(value);
    if (!Number.isSafeInteger(number)) fail("unsupported-value", source, "integer is outside the safe range");
    return number;
  }
  return value;
}

function validateKey(key, source) {
  if (key === "prototype" || Object.hasOwn(Object.prototype, key)) {
    fail("unsupported-value", source, `reserved key: ${key}`);
  }
}

export function parseStructuredRecord(text, source) {
  if (!/^---\r?\n/.test(text)) {
    fail("missing-delimiter", source, "record must start with ---");
  }
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  if (lines.length < 2 || lines.at(-1) !== "---") {
    fail("missing-delimiter", source, "record missing closing ---");
  }

  const body = lines.slice(1, -1);
  const data = Object.create(null);
  let index = 0;
  while (index < body.length) {
    const line = body[index++];
    if (!line.trim()) continue;
    if (line.startsWith(" ")) {
      fail("unsupported-value", source, `malformed indentation on line ${index + 1}`);
    }
    const match = KEY.exec(line);
    if (!match) fail("unsupported-value", source, `invalid field syntax on line ${index + 1}`);
    const [, key, inline] = match;
    validateKey(key, source);
    if (Object.hasOwn(data, key)) fail("duplicate-key", source, `duplicate key: ${key}`);
    if (inline !== undefined && inline !== "") {
      data[key] = parseScalar(inline, source);
      continue;
    }

    const children = [];
    while (index < body.length && body[index].startsWith("  ")) {
      children.push(body[index++]);
    }
    if (children.length === 0) {
      data[key] = "";
      continue;
    }
    if (children.some((child) => child.startsWith("    "))) {
      fail("unsupported-value", source, "nested indentation deeper than one level");
    }
    if (children.every((child) => child.startsWith("  - "))) {
      const values = children.map((child) => parseScalar(child.slice(4), source));
      if (values.some((item) => typeof item !== "string")) {
        fail("unsupported-value", source, "lists only support string values");
      }
      data[key] = values;
      continue;
    }
    if (children.some((child) => child.startsWith("  - "))) {
      fail("unsupported-value", source, "cannot mix list and mapping entries");
    }

    const mapped = Object.create(null);
    for (const child of children) {
      const mappedMatch = KEY.exec(child.slice(2));
      if (!mappedMatch) {
        fail("unsupported-value", source, `invalid mapping entry in ${key}`);
      }
      const [, childKey, childValue] = mappedMatch;
      validateKey(childKey, source);
      if (Object.hasOwn(mapped, childKey)) {
        fail("duplicate-key", source, `duplicate key: ${key}.${childKey}`);
      }
      if (childValue === undefined || childValue === "") {
        fail("unsupported-value", source, "nested collections are unsupported");
      }
      mapped[childKey] = parseScalar(childValue, source);
    }
    data[key] = mapped;
  }

  return { source, data };
}

function expectKeys(data, required, source, optional = []) {
  const unknown = Object.keys(data).filter((key) => !required.includes(key) && !optional.includes(key)).sort();
  if (unknown.length) fail("unknown-field", source, `unknown fields: ${unknown.join(", ")}`);
  const missing = required.filter((key) => !Object.hasOwn(data, key)).sort();
  if (missing.length) fail("missing-field", source, `missing fields: ${missing.join(", ")}`);
}

function expectNonEmptyString(data, key, source) {
  const value = data[key];
  if (typeof value !== "string" || !value.trim()) {
    fail("invalid-field", source, `${key} must be a non-empty string`);
  }
  return value.trim();
}

function expectStringList(data, key, source) {
  const value = data[key];
  if (value === "") return [];
  if (
    !Array.isArray(value) ||
    value.some((item) => typeof item !== "string" || !item.trim() || item !== item.trim())
  ) {
    fail("invalid-field", source, `${key} must be a list of non-empty strings`);
  }
  if (new Set(value).size !== value.length) fail("duplicate-list-entry", source, `${key} must not contain duplicates`);
  return value;
}

function expectBoolean(data, key, source) {
  const value = data[key];
  if (typeof value !== "boolean") {
    fail("invalid-field", source, `${key} must be a boolean`);
  }
  return value;
}

function expectEnum(data, key, allowed, source) {
  const value = expectNonEmptyString(data, key, source);
  if (!allowed.includes(value)) {
    fail("invalid-field", source, `${key} must be one of: ${allowed.join(", ")}`);
  }
  return value;
}

export function isPortablePath(value) {
  return typeof value === "string" && value.split("/").every((segment) =>
    /^[a-z0-9._-]+$/i.test(segment) &&
    !segment.endsWith(".") &&
    !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(segment));
}

export async function ownedFile(root, relativePath) {
  if (!isPortablePath(relativePath)) return false;
  let directory = root;
  const parts = relativePath.split("/");
  try {
    for (const [index, part] of parts.entries()) {
      // Require exact casing even on case-insensitive file systems.
      if (!(await readdir(directory)).includes(part)) return false;
      directory = path.join(directory, part);
      const info = await lstat(directory);
      if (info.isSymbolicLink() || !(index === parts.length - 1 ? info.isFile() : info.isDirectory())) return false;
    }
    return true;
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return false;
    throw error;
  }
}

function isOwnedPath(value, id) {
  return isPortablePath(value) && value.startsWith(`workstreams/${id}/`) &&
    !value.slice(`workstreams/${id}/`.length).toLowerCase().startsWith("approvals/");
}

function meaningful(data, key, source) {
  const value = expectNonEmptyString(data, key, source);
  if (!/[\p{L}\d]/u.test(value) || /[<>]/.test(value) ||
      /^(?:replace\b|todo\b|tbd\b|placeholder\b|unknown\b|n\/a\b|none\b)/i.test(value)) {
    fail("invalid-field", source, `${key} must be a real value, not a placeholder`);
  }
  return value;
}

export async function loadRiskContract(root = new URL("../schemas/", import.meta.url)) {
  const load = (name) => readRecord(root instanceof URL ? new URL(name, root) : path.join(root, name));
  const { data: risk, source: riskSource } = await load("risk-profile.yml");
  const { data: matrix, source: matrixSource } = await load("artifact-matrix.yml");
  const gates = ["independent_review", "qa", "specialist_review"];
  expectKeys(risk, [...PROFILE_NAMES, "specialist_triggers"], riskSource);
  expectKeys(matrix, [...READINESS_TARGETS, "integration_reports"], matrixSource);
  const profiles = new Map(PROFILE_NAMES.map((name) => {
    const flags = risk[name];
    if (!flags || typeof flags !== "object" || Array.isArray(flags)) fail("invalid-field", riskSource, `${name} must be a mapping`);
    expectKeys(flags, gates, riskSource);
    const id = name.replace("_", "-");
    const [impact, uncertainty] = id.split("-");
    return [id, {
      id, impact, uncertainty,
      independentReview: expectBoolean(flags, "independent_review", riskSource),
      qa: expectBoolean(flags, "qa", riskSource),
      specialistReview: expectBoolean(flags, "specialist_review", riskSource),
    }];
  }));
  const specialistTriggers = expectStringList(risk, "specialist_triggers", riskSource);
  const stageArtifacts = new Map(READINESS_TARGETS.map((target) =>
    [target, expectStringList(matrix, target, matrixSource)]));
  if (stageArtifacts.get("verifying").length !== 1) {
    fail("invalid-field", matrixSource, "verifying must name the verification report");
  }
  const integrationReports = matrix.integration_reports;
  if (!integrationReports || typeof integrationReports !== "object" || Array.isArray(integrationReports)) {
    fail("invalid-field", matrixSource, "integration_reports must be a mapping");
  }
  expectKeys(integrationReports, gates, matrixSource);
  const artifactNames = [...stageArtifacts.values()].flat().concat(Object.values(integrationReports));
  if (new Set(artifactNames).size !== artifactNames.length ||
      artifactNames.some((name) => typeof name !== "string" || !/^[a-z-]+\.md$/.test(name))) {
    fail("invalid-field", matrixSource, "artifact names must be distinct kebab-case Markdown filenames");
  }
  return { profiles, specialistTriggers, stageArtifacts, integrationReports };
}

export function resolveRisk(workstream, contract) {
  const id = `${workstream.impact}-${workstream.uncertainty}`;
  const profile = contract.profiles.get(id);
  if (!profile) fail("invalid-risk-profile", workstream.source ?? ".", `unknown profile: ${id}`);
  return {
    ...profile,
    specialistReview: profile.specialistReview || Boolean(workstream.specialistTriggers?.length),
  };
}

export function integrationReports(profile, contract) {
  return Object.entries({
    independent_review: profile.independentReview,
    qa: profile.qa,
    specialist_review: profile.specialistReview,
  }).filter(([, required]) => required).map(([gate]) => contract.integrationReports[gate]);
}

export function requiredArtifacts(profile, contract, target = "complete") {
  const end = READINESS_TARGETS.indexOf(target);
  const artifacts = READINESS_TARGETS.slice(0, end + 1).flatMap((stage) => contract.stageArtifacts.get(stage));
  if (end >= READINESS_TARGETS.indexOf("integrating")) artifacts.push(...integrationReports(profile, contract));
  return artifacts;
}

async function readRecord(file, markdown = false) {
  const source = file instanceof URL ? file.pathname : String(file);
  const text = await readFile(file, "utf8");
  const header = markdown && /^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/.exec(text);
  if (markdown && !header) fail("missing-delimiter", source, "Markdown must start with structured frontmatter");
  return parseStructuredRecord(markdown ? header[0] : text, source);
}

export async function loadWorkstream(file) {
  const source = String(file);
  const { data } = await readRecord(file);
  const fields = [
    "workstream_id",
    "owner",
    "status",
    "artifacts",
    "evidence",
    "approvals",
    "impact",
    "uncertainty",
    "risk_rationale",
    "specialist_triggers",
    "overrides",
    "blockers",
    "revision",
    "next_action",
  ];
  expectKeys(data, fields, source);
  const workstreamId = expectNonEmptyString(data, "workstream_id", source);
  if (!WORKSTREAM_ID.test(workstreamId)) {
    fail("invalid-field", source, "workstream_id must match WS-####");
  }
  const artifacts = expectStringList(data, "artifacts", source);
  for (const artifact of artifacts) {
    if (!isOwnedPath(artifact, workstreamId)) {
      fail("invalid-field", source, `artifact not owned by ${workstreamId}: ${artifact}`);
    }
  }
  const approvals = expectStringList(data, "approvals", source);
  const overrides = expectStringList(data, "overrides", source);
  if ([...approvals, ...overrides].some((id) => !DECISION_ID.test(id))) {
    fail("invalid-field", source, "approvals and overrides must use DEC-#### IDs");
  }
  const revision = data.revision;
  if (revision !== "" && (typeof revision !== "string" || !REVISION.test(revision))) {
    fail("invalid-field", source, "revision must be blank or a full, nonzero Git object ID");
  }
  const blockers = expectStringList(data, "blockers", source);
  if (blockers.some((blocker) => /^(?:none|n\/a|tbd|<.*>)$/i.test(blocker))) {
    fail("invalid-field", source, "list real blockers or leave blockers empty");
  }
  return {
    source,
    workstreamId,
    owner: meaningful(data, "owner", source),
    status: expectNonEmptyString(data, "status", source),
    artifacts,
    evidence: expectStringList(data, "evidence", source),
    approvals,
    impact: expectEnum(data, "impact", ["low", "high"], source),
    uncertainty: expectEnum(data, "uncertainty", ["low", "high"], source),
    riskRationale: meaningful(data, "risk_rationale", source),
    specialistTriggers: expectStringList(data, "specialist_triggers", source),
    overrides,
    blockers,
    revision,
    nextAction: meaningful(data, "next_action", source),
  };
}

function projectRootFor(file) {
  let current = path.dirname(path.resolve(file));
  while (true) {
    if (path.basename(current) === "workstreams") return path.dirname(current);
    const parent = path.dirname(current);
    if (parent === current) return path.dirname(path.resolve(file));
    current = parent;
  }
}

export async function fingerprintFile(file) {
  const content = await readFile(file);
  return createHash("sha256").update(content).digest("hex");
}

export async function loadApproval(file, { verify = true } = {}) {
  const { source, data } = await readRecord(file);
  const fields = [
    "record_id",
    "workstream_id",
    "artifact_path",
    "artifact_sha256",
    "decision",
    "approved_by",
    "approved_at",
    "scope_summary",
    "evidence",
  ];
  expectKeys(data, fields, source, ["superseded_by"]);
  const recordId = expectNonEmptyString(data, "record_id", source);
  if (!DECISION_ID.test(recordId)) {
    fail("invalid-field", source, "record_id must match DEC-####");
  }
  const workstreamId = expectNonEmptyString(data, "workstream_id", source);
  if (!WORKSTREAM_ID.test(workstreamId)) {
    fail("invalid-field", source, "workstream_id must match WS-####");
  }
  const artifactPath = expectNonEmptyString(data, "artifact_path", source);
  if (!isOwnedPath(artifactPath, workstreamId)) fail("invalid-field", source, "artifact_path must be exact and owned by the workstream");
  const artifactSha256 = expectNonEmptyString(data, "artifact_sha256", source);
  if (!SHA256.test(artifactSha256)) {
    fail("invalid-field", source, "artifact_sha256 must be lowercase SHA-256");
  }
  const decision = expectEnum(data, "decision", ["approved", "rejected"], source);
  const approvedBy = meaningful(data, "approved_by", source);
  if (!/\p{L}/u.test(approvedBy) || /^(?:agent|copilot|claude|system|human|user|anonymous)(?:\b|_)/i.test(approvedBy)) {
    fail("invalid-approver", source, "approved_by must identify the responsible human");
  }
  const approvedAt = expectNonEmptyString(data, "approved_at", source);
  const day = new Date(`${approvedAt}T00:00:00Z`);
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(approvedAt) || Number.isNaN(day.valueOf()) ||
      day.toISOString().slice(0, 10) !== approvedAt) {
    fail("invalid-field", source, "approved_at must be a valid YYYY-MM-DD date");
  }
  const evidence = expectStringList(data, "evidence", source);
  if (!evidence.length || evidence.some((item) => !RAW_PATH.test(item) || !isPortablePath(item))) {
    fail("invalid-field", source, "evidence must cite one or more exact raw source paths");
  }
  const supersededBy = data.superseded_by ?? null;
  if (supersededBy !== null && (typeof supersededBy !== "string" || !DECISION_ID.test(supersededBy))) {
    fail("invalid-field", source, "superseded_by must be null or a DEC-#### ID");
  }
  const approval = {
    source,
    recordId,
    workstreamId,
    artifactPath,
    artifactSha256,
    decision,
    approvedBy,
    approvedAt,
    scopeSummary: meaningful(data, "scope_summary", source),
    evidence,
    supersededBy,
  };
  if (verify) await verifyApproval(projectRootFor(file), approval);
  return approval;
}

export async function verifyApproval(root, approval) {
  const { artifactPath, artifactSha256, source } = approval;
  if (!(await ownedFile(root, artifactPath))) {
    fail("missing-artifact", source, `approval artifact is not an owned regular file: ${artifactPath}`);
  }
  if ((await fingerprintFile(path.join(root, artifactPath))) !== artifactSha256) {
    fail("stale-approval", source, `artifact_sha256 does not match ${artifactPath}`);
  }
}

export async function loadPlanChecks(file) {
  const { source, data } = await readRecord(file, true);
  expectKeys(data, ["checks"], source);
  const checks = expectStringList(data, "checks", source);
  if (!checks.length) fail("invalid-field", source, "plan must name its verification checks");
  return checks;
}

export async function loadReport(file, verification = false) {
  const { source, data } = await readRecord(file, true);
  expectKeys(data, ["plan_approval", "plan_sha256", "revision", "reported_by", "outcome", "blockers",
    ...(verification ? ["checks"] : [])], source);
  const planApproval = expectNonEmptyString(data, "plan_approval", source);
  const planSha256 = expectNonEmptyString(data, "plan_sha256", source);
  const revision = expectNonEmptyString(data, "revision", source);
  if (!DECISION_ID.test(planApproval) || !SHA256.test(planSha256) || !REVISION.test(revision)) {
    fail("invalid-field", source, "report must bind a plan decision, plan SHA-256, and full candidate revision");
  }
  return {
    planApproval, planSha256, revision,
    reportedBy: meaningful(data, "reported_by", source),
    outcome: expectEnum(data, "outcome", ["pass", "clear", "fail", "blocked", "pending"], source),
    blockers: expectStringList(data, "blockers", source),
    checks: verification ? expectStringList(data, "checks", source) : [],
  };
}
