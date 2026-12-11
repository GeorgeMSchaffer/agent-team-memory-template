import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import test, { after } from "node:test";

import { validateRoot } from "../scripts/validate-wiki.mjs";

const fixtures = [];
async function fixture() {
  const root = await mkdtemp(path.resolve(".toolkit-test-wiki-"));
  fixtures.push(root);
  return root;
}
after(() => Promise.all(fixtures.map((root) => rm(root, { recursive: true, force: true }))));

async function write(root, relative, content) {
  const file = path.join(root, relative);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content, "utf8");
}

async function validRoot() {
  const root = await fixture();
  for (const relative of [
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
  ]) {
    await write(root, relative, `# ${relative}\n`);
  }
  await write(
    root,
    "raw/RAW-0001-source.md",
    "---\nid: RAW-0001\ntitle: Source\ncaptured_on: 2026-01-01\n" +
      "original_source: notes\nstatus: active\nsuperseded_by: null\n---\n# Source\n",
  );
  await write(
    root,
    "wiki/page.md",
    "# A Page\n\nA fact from RAW-0001. See [overview](overview.md).\n\n## Sources\n- RAW-0001\n",
  );
  await write(
    root,
    "wiki/log.md",
    "# Log\n\n## [2026-01-01] lint | Initial check\n\n## Sources\n- DEC-0001\n",
  );
  return root;
}

test("valid main root has no errors", async () => {
  assert.deepEqual(await validateRoot(await validRoot()), []);
});

test("reports missing links and unknown raw citations in path order", async () => {
  const root = await validRoot();
  await write(
    root,
    "wiki/z-page.md",
    "# Z Page\n\nRAW-9999\n[missing](does-not-exist.md)\n\n## Sources\n- RAW-9999\n",
  );
  await write(
    root,
    "wiki/a-page.md",
    "# An A Page\n\nRAW-8888\n[missing](also-missing.md)\n\n## Sources\n- RAW-8888\n",
  );
  const errors = await validateRoot(root);
  assert.deepEqual(
    errors.slice(0, 4).map((error) => path.basename(error.split(":")[0])),
    ["a-page.md", "a-page.md", "z-page.md", "z-page.md"],
  );
});

test("ignores template placeholders and angle-bracket examples", async () => {
  const root = await validRoot();
  await write(
    root,
    "wiki/templates/example.md",
    "# [RAW-9999] Example\n\n<RAW-8888> <DEC-7777> [link](<target.md>)\n",
  );
  await write(
    root,
    "wiki/example.md",
    "# Live Example\n\nUse `<RAW-7777>` and `<DEC-7777>` as placeholders.\n\n## Sources\n- DEC-0001\n",
  );
  assert.deepEqual(await validateRoot(root), []);
});

test("checks supersession chains, duplicate titles, and log order", async () => {
  const root = await validRoot();
  await write(
    root,
    "raw/RAW-0001-source.md",
    "---\nid: RAW-0001\ntitle: Source\ncaptured_on: 2026-01-01\noriginal_source: notes\n" +
      "status: superseded\nsuperseded_by: RAW-0002\n---\n",
  );
  await write(
    root,
    "raw/RAW-0002-new.md",
    "---\nid: RAW-0002\ntitle: New\ncaptured_on: 2026-01-02\noriginal_source: notes\n" +
      "status: superseded\nsuperseded_by: RAW-0001\n---\n",
  );
  await write(root, "wiki/duplicate.md", "# A Page\n\n## Sources\n- DEC-0001\n");
  await write(
    root,
    "wiki/log.md",
    "# Log\n\n## [2026-02-01] lint | Later\n## [2026-01-01] lint | Earlier\n" +
      "## [not-a-date] lint | Broken\n",
  );
  const errors = await validateRoot(root);
  assert.ok(errors.some((error) => error.includes("supersession cycle")));
  assert.ok(errors.some((error) => error.includes("duplicate normalized title")));
  assert.ok(errors.some((error) => error.includes("out of order")));
  assert.ok(errors.some((error) => error.includes("malformed log entry")));
});

test("examples root needs only core files and one live raw source", async () => {
  const parent = await fixture();
  const root = path.join(parent, "examples");
  for (const relative of ["raw/README.md", "wiki/index.md", "wiki/log.md", "wiki/overview.md"]) {
    await write(root, relative, `# ${relative}\n`);
  }
  await write(root, "wiki/log.md", "# Log\n\n## [2026-01-01] lint | Example\n");
  await write(root, "example.md", "# Example\n\n## Sources\n- DEC-0001\n");
  const source = path.join(await validRoot(), "raw/RAW-0001-source.md");
  const { readFile } = await import("node:fs/promises");
  await write(root, "raw/RAW-0001-source.md", await readFile(source, "utf8"));
  assert.deepEqual(await validateRoot(root), []);
});

test("examples root reports missing core files and live evidence", async () => {
  const parent = await fixture();
  const root = path.join(parent, "examples");
  const errors = await validateRoot(root);
  assert.ok(errors.includes("wiki/index.md: missing required file"));
  assert.ok(errors.includes("wiki/log.md: missing required file"));
  assert.ok(errors.includes("wiki/overview.md: missing required file"));
  assert.ok(errors.includes("raw: examples root requires at least one live raw source"));
});

test("validates image links and live citations without code placeholders", async () => {
  const root = await validRoot();
  await write(root, "wiki/image.png", "not an image");
  await write(
    root,
    "wiki/links.md",
    "# Links\n\n[ok](index.md) ![image](image.png) [web](https://example.test)\n" +
      "![missing](missing.png)\n\n## Sources\n- DEC-0001\n",
  );
  await write(root, "README.md", "RAW-9999\n`RAW-8888`\n<RAW-7777>\n");
  const errors = await validateRoot(root);
  assert.ok(errors.includes("wiki/links.md: broken relative link missing.png"));
  assert.ok(errors.some((error) => error.includes("README.md: citation RAW-9999")));
  assert.ok(!errors.some((error) => error.includes("RAW-8888")));
  assert.ok(!errors.some((error) => error.includes("RAW-7777")));
});

test("generated pages require a cited Sources section", async () => {
  const root = await validRoot();
  await write(root, "wiki/no-sources.md", "# No Sources\n");
  await write(root, "wiki/empty-sources.md", "# Empty Sources\n\n## Sources\n");
  await write(root, "wiki/decision-source.md", "# Decision Source\n\n## Sources\n- DEC-0001\n");
  const errors = await validateRoot(root);
  assert.ok(errors.includes("wiki/no-sources.md: missing ## Sources section"));
  assert.ok(
    errors.includes("wiki/empty-sources.md: ## Sources has no RAW-#### or DEC-#### citation"),
  );
  assert.ok(!errors.some((error) => error.startsWith("wiki/decision-source.md:")));
});

test("raw frontmatter and backticked wiki sources accept CRLF", async () => {
  const root = await validRoot();
  await write(
    root,
    "raw/RAW-0001-source.md",
    "---\r\nid: RAW-0001\r\ntitle: Source\r\ncaptured_on: 2026-01-01\r\n"
      + "original_source: notes\r\nstatus: active\r\nsuperseded_by: null\r\n---\r\n"
      + "# Source\r\n",
  );
  await write(
    root,
    "wiki/crlf-sources.md",
    "# CRLF Sources\r\n\r\n## Sources\r\n- `RAW-0001`\r\n",
  );
  assert.deepEqual(await validateRoot(root), []);
});

test("enforces raw frontmatter, filename, id, and supersession contracts", async () => {
  const root = await validRoot();
  const source = "---\nid: RAW-0001\ntitle: Source\ncaptured_on: 2026-01-01\n" +
    "original_source: notes\nstatus: active\nsuperseded_by: null\n---\n";
  await write(root, "raw/RAW-0002-Bad_Name.md", source);
  await write(
    root,
    "raw/RAW-0003-other.md",
    "---\nid: RAW-0004\ntitle: Source\ncaptured_on: not-a-date\noriginal_source: notes\n" +
      "status: active\nsuperseded_by: RAW-0002\nextra: value\n---\n",
  );
  const errors = await validateRoot(root);
  assert.ok(errors.includes("raw/RAW-0002-Bad_Name.md: invalid raw filename"));
  assert.ok(errors.some((error) => error.includes("filename RAW-0003 does not match id RAW-0004")));
  assert.ok(errors.some((error) => error.includes("invalid raw frontmatter fields")));
  assert.ok(errors.some((error) => error.includes("invalid captured_on")));
  assert.ok(errors.some((error) => error.includes("active source has superseded_by")));
});

test("enforces unique titles, kebab filenames, and strict log entries", async () => {
  const root = await validRoot();
  await write(root, "wiki/first-page.md", "# Same Title\n\n## Sources\n- DEC-0001\n");
  await write(root, "wiki/second-page.md", "# Same Title\n\n## Sources\n- DEC-0001\n");
  await write(root, "wiki/Bad_Page.md", "# Bad Filename\n\n## Sources\n- DEC-0001\n");
  await write(
    root,
    "wiki/log.md",
    "# Log\n## [2026-02-01] lint | Later\n## [2026-01-01] lint | Earlier\n" +
      "## [2026-02-30] lint | Invalid date\n## [2026-01-01] invalid | Bad kind\n" +
      "## Other heading\n## Sources\n## Format Specification\n",
  );
  const errors = await validateRoot(root);
  assert.ok(errors.some((error) => error.includes("duplicate normalized title")));
  assert.ok(errors.includes("wiki/Bad_Page.md: wiki filename is not kebab-case"));
  assert.ok(errors.some((error) => error.includes("out of order")));
  assert.ok(errors.some((error) => error.includes("malformed log entry")));
});
