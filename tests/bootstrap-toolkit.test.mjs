import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import test, { after } from "node:test";

import {
  BOOTSTRAP_MANIFEST,
  BootstrapError,
  bootstrapRepository,
} from "../scripts/bootstrap-toolkit.mjs";

async function write(root, relative, content = relative) {
  const file = path.join(root, relative);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content, "utf8");
}

const fixtures = [];
async function fixture() {
  const root = await mkdtemp(path.resolve(".toolkit-test-bootstrap-"));
  fixtures.push(root);
  return root;
}
after(() => Promise.all(fixtures.map((root) => rm(root, { recursive: true, force: true }))));

async function sourceFixture() {
  const root = await fixture();
  for (const relative of BOOTSTRAP_MANIFEST) await write(root, relative);
  await write(root, ".git/config", "history");
  await write(root, "workstreams/WS-0001/state.yml", "active state");
  await write(root, "generated-report.md", "generated");
  return root;
}

test("bootstrap copies only manifest files", async () => {
  const source = await sourceFixture();
  const destination = await fixture();
  const result = await bootstrapRepository({ source, destination });
  assert.deepEqual(
    result.actions.every(({ sourcePath }) => BOOTSTRAP_MANIFEST.includes(sourcePath)),
    true,
  );
  assert.equal(await readFile(path.join(destination, "AGENTS.md"), "utf8"), "AGENTS.md");
  await assert.rejects(() => readFile(path.join(destination, ".git/config"), "utf8"), {
    code: "ENOENT",
  });
  await assert.rejects(
    () => readFile(path.join(destination, "workstreams/WS-0001/state.yml"), "utf8"),
    { code: "ENOENT" },
  );
});

test("bootstrap preserves existing destination files", async () => {
  const source = await sourceFixture();
  const destination = await fixture();
  await write(destination, "README.md", "keep me");
  const result = await bootstrapRepository({ source, destination });
  assert.equal(await readFile(path.join(destination, "README.md"), "utf8"), "keep me");
  assert.ok(result.actions.some(
    ({ sourcePath, action }) => sourcePath === "README.md" && action === "skip-existing",
  ));
});

test("bootstrap fails when a manifest source is missing", async () => {
  const source = await sourceFixture();
  const destination = await fixture();
  const { unlink } = await import("node:fs/promises");
  await unlink(path.join(source, "AGENTS.md"));
  await assert.rejects(() => bootstrapRepository({ source, destination }), BootstrapError);
  assert.deepEqual(await readdir(destination), []);
});

test("bootstrap dry run reports without writing", async () => {
  const source = await sourceFixture();
  const destination = await fixture();
  await write(destination, "README.md", "existing");
  const { unlink } = await import("node:fs/promises");
  await unlink(path.join(source, "AGENTS.md"));
  const result = await bootstrapRepository({ source, destination, dryRun: true });
  assert.ok(result.actions.some(({ action }) => action === "create"));
  assert.ok(result.actions.some(({ action }) => action === "skip-existing"));
  assert.ok(result.actions.some(({ action }) => action === "missing-source"));
  assert.deepEqual(await readdir(destination), ["README.md"]);
});

test("bootstrap never copies Git history or generated workstream state", async () => {
  const source = await sourceFixture();
  const destination = await fixture();
  await bootstrapRepository({ source, destination });
  const entries = await readdir(destination);
  assert.ok(!entries.includes(".git"));
  assert.ok(!entries.includes("generated-report.md"));
  await assert.rejects(
    () => readFile(path.join(destination, "workstreams/WS-0001/state.yml"), "utf8"),
    { code: "ENOENT" },
  );
});

test("bootstrap refuses unsafe manifest entries before writing any file", async () => {
  const source = await fixture();
  const destination = await fixture();
  await write(source, "AGENTS.md");
  for (const unsafe of ["../AGENTS.md", "C:\\AGENTS.md", "wiki/../AGENTS.md", "wiki/file:stream", ".git/config"]) {
    await assert.rejects(() => bootstrapRepository({
      source, destination, manifest: ["AGENTS.md", unsafe],
    }), /unsafe manifest/i);
  }
  assert.deepEqual(await readdir(destination), []);
});

test("bootstrap refuses a destination directory linked outside the destination", async () => {
  const source = await fixture();
  const destination = await fixture();
  const outside = await fixture();
  await write(source, "wiki/page.md");
  await symlink(outside, path.join(destination, "wiki"), "junction");
  await assert.rejects(() => bootstrapRepository({
    source, destination, manifest: ["wiki/page.md"],
  }), /symbolic link/i);
  assert.deepEqual(await readdir(outside), []);
});

test("concurrent bootstraps create each file only once", async () => {
  const [first, second, destination] = await Promise.all([fixture(), fixture(), fixture()]);
  await Promise.all([write(first, "README.md", "first"), write(second, "README.md", "second")]);
  const results = await Promise.all([first, second].map((source) =>
    bootstrapRepository({ source, destination, manifest: ["README.md"] })));
  assert.deepEqual(results.map(({ actions }) => actions[0].action).sort(), ["create", "skip-existing"]);
  const winner = results.findIndex(({ actions }) => actions[0].action === "create");
  assert.equal(await readFile(path.join(destination, "README.md"), "utf8"), ["first", "second"][winner]);
});
