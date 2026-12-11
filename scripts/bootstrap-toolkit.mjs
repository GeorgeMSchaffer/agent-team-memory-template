import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { isPortablePath } from "./toolkit-model.mjs";

export const BOOTSTRAP_MANIFEST = Object.freeze([
  ".gitattributes",
  "AGENTS.md",
  "README.md",
  "package.json",
  "agents/producer.md",
  "agents/dev.md",
  "agents/qa.md",
  "agents/reviewer.md",
  "workflows/intake-to-scope.md",
  "workflows/design-to-plan.md",
  "workflows/implement-and-verify.md",
  "workflows/handoff-and-memory.md",
  "templates/project-brief.md",
  "templates/workstream.md",
  "templates/wiki-log.md",
  "templates/approval.yml",
  "templates/verification.md",
  "templates/work-plan.md",
  "templates/progress-handoff.md",
  "templates/review.md",
  "templates/qa-report.md",
  "templates/specialist-review.md",
  "schemas/risk-profile.yml",
  "schemas/artifact-matrix.yml",
  "scripts/toolkit-model.mjs",
  "scripts/validate-wiki.mjs",
  "scripts/validate-toolkit.mjs",
  "scripts/bootstrap-toolkit.mjs",
  "tests/toolkit-model.test.mjs",
  "tests/validate-wiki.test.mjs",
  "tests/validate-toolkit.test.mjs",
  "tests/bootstrap-toolkit.test.mjs",
  "workstreams/README.md",
  "raw/README.md",
  "raw/templates/source.md",
  "raw/assets/.gitkeep",
  "wiki/README.md",
  "wiki/index.md",
  "wiki/log.md",
  "wiki/overview.md",
  "wiki/templates/component.md",
  "wiki/templates/concept.md",
  "wiki/templates/decision.md",
  "wiki/templates/incident.md",
  "wiki/templates/open-question.md",
  "examples/end-to-end/README.md",
  "examples/end-to-end/PROJECT_BRIEF.md",
  "examples/end-to-end/raw/README.md",
  "examples/end-to-end/raw/RAW-0001-notification-request.md",
  "examples/end-to-end/raw/RAW-0002-notification-decisions.md",
  "examples/end-to-end/wiki/index.md",
  "examples/end-to-end/wiki/log.md",
  "examples/end-to-end/wiki/overview.md",
  "examples/end-to-end/wiki/notification-preferences.md",
  "examples/end-to-end/wiki/open-questions/product-update-default.md",
  "examples/end-to-end/wiki/decisions/product-update-consent.md",
  "examples/end-to-end/workstreams/WS-0001/state.yml",
  "examples/end-to-end/workstreams/WS-0001/intake.md",
  "examples/end-to-end/workstreams/WS-0001/project-brief.md",
  "examples/end-to-end/workstreams/WS-0001/open-question.md",
  "examples/end-to-end/workstreams/WS-0001/design.md",
  "examples/end-to-end/workstreams/WS-0001/plan.md",
  "examples/end-to-end/workstreams/WS-0001/verification.md",
  "examples/end-to-end/workstreams/WS-0001/review.md",
  "examples/end-to-end/workstreams/WS-0001/qa-report.md",
  "examples/end-to-end/workstreams/WS-0001/specialist-review.md",
  "examples/end-to-end/workstreams/WS-0001/handoff.md",
  "examples/end-to-end/workstreams/WS-0001/dev-handoff.md",
  "examples/end-to-end/workstreams/WS-0001/memory-update.md",
  "examples/end-to-end/workstreams/WS-0001/approvals/DEC-0001.yml",
  "examples/end-to-end/workstreams/WS-0001/approvals/DEC-0002.yml",
  "examples/end-to-end/workstreams/WS-0001/approvals/DEC-0003.yml",
  "examples/incomplete/README.md",
  "examples/incomplete/PROJECT_BRIEF.md",
  "examples/incomplete/raw/README.md",
  "examples/incomplete/raw/RAW-0001-settings-request.md",
  "examples/incomplete/wiki/index.md",
  "examples/incomplete/wiki/log.md",
  "examples/incomplete/wiki/overview.md",
  "examples/incomplete/workstreams/WS-0001/state.yml",
  "examples/incomplete/workstreams/WS-0001/intake.md",
]);

export class BootstrapError extends Error {
  constructor(message, actions = []) {
    super(message);
    this.name = "BootstrapError";
    this.actions = actions;
  }
}

async function entryInfo(file) {
  try {
    return await lstat(file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function validateManifest(manifest) {
  const seen = new Set();
  for (const name of manifest) {
    if (!isPortablePath(name) || /(?:^|\/)\.(?:git|superpowers)(?:\/|$)/i.test(name) ||
        /^docs\/superpowers(?:\/|$)/i.test(name) || seen.has(name.toLowerCase())) {
      throw new BootstrapError(`unsafe manifest path: ${name}`);
    }
    seen.add(name.toLowerCase());
  }
}

async function safeEntry(file, directory) {
  const info = await entryInfo(file);
  if (!info) return false;
  if (info.isSymbolicLink()) throw new BootstrapError(`unsafe symbolic link: ${file}`);
  if (!(directory ? info.isDirectory() : info.isFile())) {
    throw new BootstrapError(`expected a regular ${directory ? "directory" : "file"}: ${file}`);
  }
  return true;
}

async function safeDirectory(directory, create = false) {
  const { root } = path.parse(directory);
  let current = root;
  for (const segment of path.relative(root, directory).split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    if (await safeEntry(current, true)) continue;
    if (!create) return false;
    try {
      await mkdir(current);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    if (!(await safeEntry(current, true))) throw new BootstrapError(`directory disappeared: ${current}`);
  }
  return true;
}

async function containedParent(root, file, create = false) {
  const parent = path.dirname(file);
  if (!(await safeDirectory(parent, create))) return false;
  const resolved = await realpath(parent);
  const rel = path.relative(root, resolved);
  if (path.isAbsolute(rel) || rel === ".." || rel.startsWith(`..${path.sep}`)) {
    throw new BootstrapError(`path escapes bootstrap root: ${file}`);
  }
  return true;
}

function preflightParent() {
  const checks = new Map();
  return (root, file) => {
    const key = path.dirname(file);
    if (!checks.has(key)) checks.set(key, containedParent(root, file));
    return checks.get(key);
  };
}

export async function bootstrapRepository({
  source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
  destination,
  dryRun = false,
  manifest = BOOTSTRAP_MANIFEST,
}) {
  if (!destination) throw new BootstrapError("destination is required");
  const root = path.resolve(source);
  const target = path.resolve(destination);
  const actions = [];
  validateManifest(manifest);
  const defaultManifest = manifest === BOOTSTRAP_MANIFEST;
  const entries = manifest.map((name) => [defaultManifest && name === "wiki/log.md" ? "templates/wiki-log.md" : name, name]);
  if (defaultManifest) entries.push(["templates/project-brief.md", "PROJECT_BRIEF.md"]);
  const sourceParent = preflightParent();
  const destinationParent = preflightParent();

  for (const [sourcePath, destinationPath] of entries) {
    const from = path.join(root, sourcePath);
    const to = path.join(target, destinationPath);
    const sourceExists = await sourceParent(root, from) && await safeEntry(from, false);
    const targetExists = await destinationParent(target, to) && await safeEntry(to, false);
    const action = !sourceExists ? "missing-source" : targetExists ? "skip-existing" : "create";
    actions.push({ action, sourcePath, destinationPath });
  }

  const missing = actions.filter(({ action }) => action === "missing-source");
  if (missing.length && !dryRun) {
    throw new BootstrapError(
      `bootstrap source is incomplete: ${missing.map(({ sourcePath }) => sourcePath).join(", ")}`,
      actions,
    );
  }
  if (!dryRun) {
    for (const action of actions.filter(({ action: kind }) => kind === "create")) {
      const sourceFile = path.join(root, action.sourcePath);
      const destinationFile = path.join(target, action.destinationPath);
      if (!(await containedParent(root, sourceFile)) || !(await safeEntry(sourceFile, false))) {
        throw new BootstrapError(`bootstrap source disappeared: ${action.sourcePath}`, actions);
      }
      const content = await readFile(sourceFile);
      await containedParent(target, destinationFile, true);
      try {
        await writeFile(destinationFile, content, { flag: "wx" });
      } catch (error) {
        if (error.code !== "EEXIST" || !(await safeEntry(destinationFile, false))) throw error;
        action.action = "skip-existing";
      }
    }
  }
  return { actions, dryRun };
}

async function main() {
  const destinationIndex = process.argv.indexOf("--destination");
  const dryRun = process.argv.includes("--dry-run");
  if (process.argv.includes("--force")) {
    console.error("--force is intentionally unsupported; bootstrap never overwrites files");
    process.exitCode = 2;
    return;
  }
  if (destinationIndex === -1 || !process.argv[destinationIndex + 1]) {
    console.error("usage: node scripts/bootstrap-toolkit.mjs --destination <path> [--dry-run]");
    process.exitCode = 2;
    return;
  }
  try {
    const result = await bootstrapRepository({
      destination: process.argv[destinationIndex + 1],
      dryRun,
    });
    for (const action of result.actions) {
      console.log(`${action.action}\t${action.destinationPath}`);
    }
    process.exitCode = result.actions.some(({ action }) => action === "missing-source") ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) await main();
