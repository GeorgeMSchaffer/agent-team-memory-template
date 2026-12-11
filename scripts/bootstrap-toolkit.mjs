import { copyFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const BOOTSTRAP_MANIFEST = Object.freeze([
  "AGENTS.md",
  "PROJECT_BRIEF.md",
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
  "templates/approval.yml",
  "templates/work-plan.md",
  "templates/progress-handoff.md",
  "templates/review.md",
  "templates/qa-report.md",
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
]);

export class BootstrapError extends Error {
  constructor(message, actions = []) {
    super(message);
    this.name = "BootstrapError";
    this.actions = actions;
  }
}

async function fileExists(file) {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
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

  for (const sourcePath of manifest) {
    const from = path.join(root, sourcePath);
    const to = path.join(target, sourcePath);
    if (!(await fileExists(from))) {
      actions.push({ action: "missing-source", sourcePath, destinationPath: sourcePath });
    } else if (await fileExists(to)) {
      actions.push({ action: "skip-existing", sourcePath, destinationPath: sourcePath });
    } else {
      actions.push({ action: "create", sourcePath, destinationPath: sourcePath });
    }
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
      const destinationFile = path.join(target, action.destinationPath);
      await mkdir(path.dirname(destinationFile), { recursive: true });
      await copyFile(path.join(root, action.sourcePath), destinationFile);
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
