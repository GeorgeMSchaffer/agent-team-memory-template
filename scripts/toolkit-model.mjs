import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

const KEY = /^([A-Za-z_][A-Za-z0-9_]*):(?: (.*))?$/;
const WORKSTREAM_ID = /^WS-\d{4}$/;
const DECISION_ID = /^DEC-\d{4}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const RISK_PROFILES = {
  "low-low": {
    id: "low-low",
    impact: "low",
    uncertainty: "low",
    independentReview: false,
    qa: false,
    specialistReview: false,
  },
  "high-low": {
    id: "high-low",
    impact: "high",
    uncertainty: "low",
    independentReview: true,
    qa: false,
    specialistReview: false,
  },
  "low-high": {
    id: "low-high",
    impact: "low",
    uncertainty: "high",
    independentReview: true,
    qa: false,
    specialistReview: false,
  },
  "high-high": {
    id: "high-high",
    impact: "high",
    uncertainty: "high",
    independentReview: true,
    qa: true,
    specialistReview: true,
  },
};
const ARTIFACT_MATRIX = {
  "low-low": [
    "intake.md",
    "project-brief.md",
    "design.md",
    "plan.md",
    "verification.md",
    "handoff.md",
    "memory-update.md",
  ],
  "high-low": [
    "intake.md",
    "project-brief.md",
    "design.md",
    "plan.md",
    "verification.md",
    "review.md",
    "handoff.md",
    "memory-update.md",
  ],
  "low-high": [
    "intake.md",
    "project-brief.md",
    "design.md",
    "plan.md",
    "verification.md",
    "review.md",
    "handoff.md",
    "memory-update.md",
  ],
  "high-high": [
    "intake.md",
    "project-brief.md",
    "design.md",
    "plan.md",
    "verification.md",
    "review.md",
    "qa-report.md",
    "handoff.md",
    "memory-update.md",
  ],
};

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
  if (value === "|" || value === ">" || value.startsWith("|") || value.startsWith(">")) {
    fail("unsupported-value", source, "multiline scalars are unsupported");
  }
  if (
    value.startsWith("!") ||
    value.startsWith("&") ||
    value.startsWith("*") ||
    value.includes("<<")
  ) {
    fail("unsupported-value", source, "tags, anchors, and aliases are unsupported");
  }
  if (value === "null") return null;
  if (value === "true") return true;
  if (value === "false") return false;
  if (/^-?\d+$/.test(value)) return Number.parseInt(value, 10);
  return value;
}

export function parseStructuredRecord(text, source) {
  if (!text.startsWith("---\n")) {
    fail("missing-delimiter", source, "record must start with ---");
  }
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  if (lines.length < 2 || lines.at(-1) !== "---") {
    fail("missing-delimiter", source, "record missing closing ---");
  }

  const body = lines.slice(1, -1);
  const data = {};
  let index = 0;
  while (index < body.length) {
    const line = body[index++];
    if (!line.trim()) continue;
    if (line.startsWith(" ")) {
      fail("unsupported-value", source, `malformed indentation near: ${line}`);
    }
    const match = KEY.exec(line);
    if (!match) fail("unsupported-value", source, `invalid field syntax: ${line}`);
    const [, key, inline] = match;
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

    const mapped = {};
    for (const child of children) {
      const mappedMatch = KEY.exec(child.slice(2));
      if (!mappedMatch) {
        fail("unsupported-value", source, `invalid mapping line: ${child}`);
      }
      const [, childKey, childValue] = mappedMatch;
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

function expectKeys(data, allowed, source) {
  const unknown = Object.keys(data).filter((key) => !allowed.has(key)).sort();
  if (unknown.length) fail("unknown-field", source, `unknown fields: ${unknown.join(", ")}`);
  const missing = [...allowed].filter((key) => !Object.hasOwn(data, key)).sort();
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
    value.some((item) => typeof item !== "string" || item.length === 0)
  ) {
    fail("invalid-field", source, `${key} must be a list of non-empty strings`);
  }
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

export function resolveRisk(workstream) {
  const id = `${workstream.impact}-${workstream.uncertainty}`;
  const profile = RISK_PROFILES[id];
  if (!profile) {
    throw new ToolkitModelError("invalid-risk-profile", workstream.source ?? ".", `unknown profile: ${id}`);
  }
  return { ...profile };
}

export function requiredArtifacts(profile) {
  const artifacts = ARTIFACT_MATRIX[profile.id];
  if (!artifacts) {
    throw new ToolkitModelError(
      "invalid-risk-profile",
      ".",
      `unknown profile: ${profile.id}`,
    );
  }
  return [...artifacts];
}

export async function loadWorkstream(file) {
  const source = String(file);
  const record = parseStructuredRecord(await readFile(file, "utf8"), source);
  const fields = new Set([
    "workstream_id",
    "owner",
    "status",
    "artifacts",
    "evidence",
    "approvals",
    "impact",
    "uncertainty",
    "security",
    "privacy",
    "overrides",
    "next_action",
  ]);
  expectKeys(record.data, fields, source);
  const workstreamId = expectNonEmptyString(record.data, "workstream_id", source);
  if (!WORKSTREAM_ID.test(workstreamId)) {
    fail("invalid-field", source, "workstream_id must match WS-####");
  }
  const artifacts = expectStringList(record.data, "artifacts", source);
  for (const artifact of artifacts) {
    if (!artifact.startsWith(`workstreams/${workstreamId}/`)) {
      fail("invalid-field", source, `artifact not owned by ${workstreamId}: ${artifact}`);
    }
  }
  return {
    source,
    workstreamId,
    owner: expectNonEmptyString(record.data, "owner", source),
    status: expectNonEmptyString(record.data, "status", source),
    artifacts,
    evidence: expectStringList(record.data, "evidence", source),
    approvals: expectStringList(record.data, "approvals", source),
    impact: expectEnum(record.data, "impact", ["low", "high"], source),
    uncertainty: expectEnum(record.data, "uncertainty", ["low", "high"], source),
    security: expectBoolean(record.data, "security", source),
    privacy: expectBoolean(record.data, "privacy", source),
    overrides: expectStringList(record.data, "overrides", source),
    nextAction: expectNonEmptyString(record.data, "next_action", source),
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

export async function loadApproval(file) {
  const source = String(file);
  const record = parseStructuredRecord(await readFile(file, "utf8"), source);
  const fields = new Set([
    "record_id",
    "workstream_id",
    "artifact_path",
    "artifact_sha256",
    "decision",
    "approved_by",
    "approved_at",
    "scope_summary",
    "evidence",
  ]);
  expectKeys(record.data, fields, source);
  const recordId = expectNonEmptyString(record.data, "record_id", source);
  if (!DECISION_ID.test(recordId)) {
    fail("invalid-field", source, "record_id must match DEC-####");
  }
  const workstreamId = expectNonEmptyString(record.data, "workstream_id", source);
  if (!WORKSTREAM_ID.test(workstreamId)) {
    fail("invalid-field", source, "workstream_id must match WS-####");
  }
  const artifactPath = expectNonEmptyString(record.data, "artifact_path", source);
  const artifactSha256 = expectNonEmptyString(record.data, "artifact_sha256", source);
  if (!SHA256.test(artifactSha256)) {
    fail("invalid-field", source, "artifact_sha256 must be lowercase SHA-256");
  }
  const decision = expectNonEmptyString(record.data, "decision", source);
  if (!["approved", "rejected"].includes(decision)) {
    fail("invalid-field", source, "decision must be approved or rejected");
  }
  const artifactFile = path.resolve(projectRootFor(file), artifactPath);
  let actualHash;
  try {
    actualHash = await fingerprintFile(artifactFile);
  } catch (error) {
    if (error?.code === "ENOENT") {
      fail("missing-artifact", source, `artifact does not exist: ${artifactPath}`);
    }
    throw error;
  }
  if (actualHash !== artifactSha256) {
    fail("invalid-field", source, "artifact_sha256 does not match artifact content");
  }
  return {
    source,
    recordId,
    workstreamId,
    artifactPath,
    artifactSha256,
    decision,
    approvedBy: expectNonEmptyString(record.data, "approved_by", source),
    approvedAt: expectNonEmptyString(record.data, "approved_at", source),
    scopeSummary: expectNonEmptyString(record.data, "scope_summary", source),
    evidence: expectStringList(record.data, "evidence", source),
  };
}
