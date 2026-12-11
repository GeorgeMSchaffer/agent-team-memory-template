import { lstat, readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAW_ID = /\bRAW-\d{4}\b/g;
const RAW_FILENAME = /^RAW-(\d{4})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;
const KEBAB_FILENAME = /^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const LOG_ENTRY = /^## \[(\d{4}-\d{2}-\d{2})\] (ingest|query|lint) \| (\S(?:.*\S)?)$/;
const MARKDOWN_LINK = /!?\[[^\]]*\]\(\s*([^)]+?)\s*\)/g;
const FRONTMATTER_FIELD = /^([A-Za-z_][A-Za-z0-9_]*):[ \t]*(.*)$/;
const SOURCE_ID = /\b(?:RAW|DEC)-\d{4}\b/;

const EXPECTED_FRONTMATTER = [
  "id",
  "title",
  "captured_on",
  "original_source",
  "status",
  "superseded_by",
];
const REQUIRED_FILES = [
  "raw/README.md",
  "raw/templates/source.md",
  "wiki/README.md",
  "wiki/index.md",
  "wiki/log.md",
  "wiki/overview.md",
  "wiki/templates/component.md",
  "wiki/templates/concept.md",
  "wiki/templates/decision.md",
  "wiki/templates/incident.md",
  "wiki/templates/open-question.md",
];
const EXAMPLES_REQUIRED_FILES = ["wiki/index.md", "wiki/log.md", "wiki/overview.md"];
const SCAFFOLD_WIKI_FILES = new Set(["README.md", "index.md", "log.md", "overview.md"]);
const APPROVED_LOG_HEADINGS = new Set(["## Sources", "## Format Specification"]);

function relative(root, file) {
  return path.relative(root, file).split(path.sep).join("/");
}

function isTemplate(root, file) {
  return path.relative(root, file).split(path.sep).includes("templates");
}

function isEmbeddedExample(root, file) {
  const [first] = path.relative(root, file).split(path.sep);
  return path.basename(root) !== "examples" && first === "examples";
}

function withoutComments(text) {
  return text.replace(/<!--[\s\S]*?-->/g, "");
}

function withoutCode(text) {
  return withoutComments(text)
    .replace(/```[\s\S]*?(?:```|$)/g, "")
    .replace(/`[^`\n]*`/g, "");
}

async function filesUnder(root) {
  const output = [];
  try {
    if (!(await lstat(root)).isDirectory()) return output;
  } catch (error) {
    if (error.code === "ENOENT") return output;
    throw error;
  }
  async function visit(directory) {
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error.code === "ENOENT") return;
      throw error;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules") await visit(file);
      else if (entry.isFile()) output.push(file);
    }
  }
  await visit(root);
  return output;
}

async function isFile(file) {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

async function read(file) {
  try {
    return [await readFile(file, "utf8"), null];
  } catch (error) {
    return [null, String(error.message ?? error)];
  }
}

function frontmatter(text) {
  const opening = /^---\r?\n/.exec(text);
  if (!opening) return [null, "malformed raw frontmatter"];
  const rest = text.slice(opening[0].length);
  const match = /^---[ \t]*$/m.exec(rest);
  if (!match) return [null, "malformed raw frontmatter"];
  const body = rest.slice(0, match.index);
  const fields = Object.create(null);
  let malformed = false;
  for (const line of body.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const fieldMatch = FRONTMATTER_FIELD.exec(line);
    if (!fieldMatch || Object.hasOwn(fields, fieldMatch[1])) {
      malformed = true;
      continue;
    }
    let value = fieldMatch[2].trim();
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
    }
    fields[fieldMatch[1]] = value;
  }
  return malformed ? [null, "malformed raw frontmatter"] : [fields, null];
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

async function validateRequired(root, errors, example) {
  for (const directory of ["raw", "wiki"]) {
    try {
      if (!(await stat(path.join(root, directory))).isDirectory()) {
        errors.push(`${directory}: missing required directory`);
      }
    } catch {
      errors.push(`${directory}: missing required directory`);
    }
  }
  const isExamples = example ?? (
    path.basename(root) === "examples" ||
    (path.basename(root) === "end-to-end" && path.basename(path.dirname(root)) === "examples"));
  const required = isExamples ? EXAMPLES_REQUIRED_FILES : REQUIRED_FILES;
  for (const item of required) {
    if (!(await isFile(path.join(root, item)))) errors.push(`${item}: missing required file`);
  }
  return isExamples;
}

export async function inspectRawSources(root) {
  const errors = [];
  const sources = new Map();
  const invalid = new Set();
  const rawDirectory = path.join(root, "raw");
  for (const file of (await filesUnder(rawDirectory)).filter((item) => item.endsWith(".md"))) {
    const itemRelative = relative(root, file);
    if (isTemplate(root, file) || path.basename(file) === "README.md") continue;
    const filenameMatch = RAW_FILENAME.exec(path.basename(file));
    if (!filenameMatch) {
      errors.push(`${itemRelative}: invalid raw filename`);
      continue;
    }
    const [text, problem] = await read(file);
    if (problem) {
      errors.push(`${itemRelative}: cannot read file (${problem})`);
      continue;
    }
    const [fields, frontmatterProblem] = frontmatter(text);
    if (frontmatterProblem) {
      errors.push(`${itemRelative}: ${frontmatterProblem}`);
      continue;
    }
    const before = errors.length;
    const missing = EXPECTED_FRONTMATTER.filter((field) => !Object.hasOwn(fields, field));
    const extra = Object.keys(fields).filter((field) => !EXPECTED_FRONTMATTER.includes(field)).sort();
    if (missing.length || extra.length) {
      const details = [];
      if (missing.length) details.push(`missing ${missing.join(", ")}`);
      if (extra.length) details.push(`unexpected ${extra.join(", ")}`);
      errors.push(`${itemRelative}: invalid raw frontmatter fields (${details.join("; ")})`);
    }
    const identifier = fields.id ?? "";
    if (!/^RAW-\d{4}$/.test(identifier)) {
      errors.push(`${itemRelative}: invalid raw id`);
    } else if (identifier !== `RAW-${filenameMatch[1]}`) {
      errors.push(`${itemRelative}: filename RAW-${filenameMatch[1]} does not match id ${identifier}`);
    }
    if (!fields.title?.trim()) errors.push(`${itemRelative}: raw title is empty`);
    if (!validDate(fields.captured_on ?? "")) errors.push(`${itemRelative}: invalid captured_on`);
    if (!fields.original_source?.trim()) errors.push(`${itemRelative}: raw original_source is empty`);
    if (!["active", "superseded"].includes(fields.status)) {
      errors.push(`${itemRelative}: invalid raw status`);
    } else if (fields.status === "active" && fields.superseded_by !== "null") {
      errors.push(`${itemRelative}: active source has superseded_by`);
    } else if (fields.status === "superseded" && !/^RAW-\d{4}$/.test(fields.superseded_by ?? "")) {
      errors.push(`${itemRelative}: superseded source has invalid successor`);
    }
    if (sources.has(identifier)) {
      errors.push(`${itemRelative}: duplicate raw id ${identifier}`);
      invalid.add(identifier);
    } else if (errors.length === before) {
      sources.set(identifier, { file, fields, text });
    }
  }
  for (const id of invalid) sources.delete(id);
  validateSupersession(root, sources, errors);
  return { sources, errors };
}

function validateSupersession(root, sources, errors) {
  for (const identifier of [...sources.keys()].sort()) {
    const { file, fields } = sources.get(identifier);
    const itemRelative = relative(root, file);
    if (fields.status === "superseded" && !sources.has(fields.superseded_by)) {
      errors.push(`${itemRelative}: supersession target ${fields.superseded_by} does not exist`);
    }
    const seen = new Set();
    let current = identifier;
    while (sources.has(current)) {
      if (seen.has(current)) {
        errors.push(`${itemRelative}: supersession cycle`);
        break;
      }
      seen.add(current);
      const next = sources.get(current).fields.superseded_by;
      if (!next || next === "null" || !sources.has(next)) break;
      current = next;
    }
  }
}

async function validateLinksAndCitations(root, sources, errors) {
  for (const file of (await filesUnder(root)).filter((item) => item.endsWith(".md"))) {
    if (isTemplate(root, file) || isEmbeddedExample(root, file)) continue;
    const [text, problem] = await read(file);
    const itemRelative = relative(root, file);
    if (problem) {
      errors.push(`${itemRelative}: cannot read file (${problem})`);
      continue;
    }
    const content = withoutCode(text);
    for (const match of content.matchAll(MARKDOWN_LINK)) {
      let target = match[1].trim();
      if (target.startsWith("<") && target.endsWith(">")) continue;
      if (target.startsWith("#") || target.startsWith("/") || target.startsWith("//")) continue;
      if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(target)) continue;
      target = target.split("#", 1)[0].split("?", 1)[0].trim();
      if (target.includes(" ")) target = target.split(/\s+/, 1)[0];
      if (!target) continue;
      const resolved = path.resolve(path.dirname(file), target);
      const insideRoot =
        resolved === root || resolved.startsWith(`${path.resolve(root)}${path.sep}`);
      if (!insideRoot || !(await isFile(resolved))) {
        errors.push(`${itemRelative}: broken relative link ${target}`);
      }
    }
    const citationContent = content.replace(/<[^>]*>/g, "");
    for (const identifier of new Set(citationContent.match(RAW_ID) ?? [])) {
      if (!sources.has(identifier)) {
        errors.push(`${itemRelative}: citation ${identifier} does not reference a real raw source`);
      }
    }
  }
}

async function validateSourcesSections(root, errors) {
  const wiki = path.join(root, "wiki");
  for (const file of (await filesUnder(wiki)).filter((item) => item.endsWith(".md"))) {
    if (isTemplate(root, file) || SCAFFOLD_WIKI_FILES.has(path.basename(file))) continue;
    const [text, problem] = await read(file);
    if (problem) continue;
    const lines = withoutComments(text).split(/\r?\n/);
    const sourceIndex = lines.findIndex((line) => line.trim() === "## Sources");
    const itemRelative = relative(root, file);
    if (sourceIndex === -1) {
      errors.push(`${itemRelative}: missing ## Sources section`);
      continue;
    }
    const section = [];
    for (const line of lines.slice(sourceIndex + 1)) {
      if (/^#{1,2}\s/.test(line)) break;
      section.push(line);
    }
    if (!SOURCE_ID.test(section.join("\n").replace(/<[^>]*>/g, ""))) {
      errors.push(`${itemRelative}: ## Sources has no RAW-#### or DEC-#### citation`);
    }
  }
}

function normalizeTitle(title) {
  return title.toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

async function validateTitles(root, errors) {
  const titles = new Map();
  const wiki = path.join(root, "wiki");
  for (const file of (await filesUnder(wiki)).filter((item) => item.endsWith(".md"))) {
    if (isTemplate(root, file)) continue;
    const itemRelative = relative(root, file);
    if (!SCAFFOLD_WIKI_FILES.has(path.basename(file)) && !KEBAB_FILENAME.test(path.basename(file))) {
      errors.push(`${itemRelative}: wiki filename is not kebab-case`);
    }
    const [text, problem] = await read(file);
    if (problem) continue;
    const title = withoutComments(text)
      .split(/\r?\n/)
      .find((line) => line.startsWith("# ") && line.slice(2).trim());
    if (!title) continue;
    const normalized = normalizeTitle(title.slice(2).trim());
    if (titles.has(normalized)) {
      errors.push(
        `${itemRelative}: duplicate normalized title ${JSON.stringify(normalized)} (also ${titles.get(normalized)})`,
      );
    } else {
      titles.set(normalized, itemRelative);
    }
  }
}

async function validateLog(root, errors) {
  const file = path.join(root, "wiki", "log.md");
  if (!(await isFile(file))) return;
  const [text, problem] = await read(file);
  if (problem) return;
  let previous = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith("## ") || APPROVED_LOG_HEADINGS.has(line)) continue;
    const match = LOG_ENTRY.exec(line);
    if (!match || !validDate(match[1])) {
      errors.push(`wiki/log.md: malformed log entry ${line}`);
      continue;
    }
    if (previous && match[1] < previous) errors.push("wiki/log.md: log entries out of order");
    previous = match[1];
  }
}

export async function validateRoot(value, { example, raw } = {}) {
  const root = path.resolve(value);
  const errors = [];
  const isExamples = await validateRequired(root, errors, example);
  const { sources, errors: rawErrors } = raw ?? await inspectRawSources(root);
  errors.push(...rawErrors);
  if (isExamples && sources.size === 0) {
    errors.push("raw: examples root requires at least one live raw source");
  }
  await validateLinksAndCitations(root, sources, errors);
  await validateSourcesSections(root, errors);
  await validateTitles(root, errors);
  await validateLog(root, errors);
  return [...new Set(errors)].sort((a, b) => {
    const aPath = a.split(":", 1)[0];
    const bPath = b.split(":", 1)[0];
    return aPath.localeCompare(bPath) || a.localeCompare(b);
  });
}

async function main() {
  const rootIndex = process.argv.indexOf("--root");
  if (rootIndex === -1 || !process.argv[rootIndex + 1]) {
    console.error("usage: node scripts/validate-wiki.mjs --root <path>");
    process.exitCode = 2;
    return;
  }
  const errors = await validateRoot(process.argv[rootIndex + 1]);
  for (const error of errors) console.log(error);
  process.exitCode = errors.length ? 1 : 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) await main();
