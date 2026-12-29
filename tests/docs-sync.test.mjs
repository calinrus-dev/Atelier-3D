import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const repo = fileURLToPath(new URL("../", import.meta.url));
const block = (name) => `<!-- docs-sync:${name}:start -->\n<!-- docs-sync:${name}:end -->\n`;
const CAPABILITIES = [
  {
    id: "render",
    name: "Render | photo",
    status: "partial",
    summary: "Draws the room.",
    evidence: ["tests/render.test.ts"],
    limit: "No GPU in CI.",
  },
];
const model = (license, bytes) => ({ bytes, credits: [{ license }] });
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const FILES = {
  "package.json": json({ version: "1.2.3" }),
  "CHANGELOG.md": "# Changelog\n\n## 1.2.3 - 2026-12-22\n\n### Added\n\n- Entry.\n",
  "docs/changelog.d/README.md": "Fragments.\n",
  "docs/capabilities.json": json(CAPABILITIES),
  "public/catalog/manifest.json": json({
    items: [model("CC0-1.0", 1_500_000), model("CC-BY-4.0", 250_000), model("CC0-1.0", 500_000)],
  }),
  "tools/repo-domains.json": json([
    { id: "ui", title: "Interfaz", files: ["packages/ui/b.ts", "packages/ui/a.ts", "apps/main.ts"], tests: [] },
  ]),
  "tests/render.test.ts": "",
  "README.md": `# Demo\n\n${["version-badge", "status", "capabilities", "catalog"].map(block).join("\n")}\nProse stays. See the 1.3.0 test evidence.\n`,
  "docs/ARCHITECTURE.md": `# Architecture\n\n${block("domains")}\n[Readme](../README.md#demo)\n`,
  "docs/ROADMAP.md": `# Roadmap\n\n${block("status")}\nPlans.\n`,
};

const run = (root, ...args) =>
  spawnSync(process.execPath, [join(repo, "scripts/docs-sync.mjs"), ...args], { cwd: root, encoding: "utf8" });
const read = (root, path) => readFileSync(join(root, path), "utf8");
const write = (root, path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const append = (root, path, text) => write(root, path, read(root, path) + text);
const lineOf = (root, path, text) => read(root, path).split("\n").findIndex((line) => line.includes(text)) + 1;

function rejects(root, expected) {
  const { status, stderr } = run(root, "--check");
  assert.equal(status, 1, stderr);
  assert.match(stderr, expected);
}

// Every case starts from a repository that passes, so each failure has one cause.
function withRepo(body) {
  const root = mkdtempSync(join(tmpdir(), "docs-sync-"));
  try {
    for (const [path, text] of Object.entries(FILES)) write(root, path, text);
    const { status, stderr } = run(root, "--write");
    assert.equal(status, 0, stderr);
    body(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("the live documents of this repository are in sync", () => {
  const { status, stderr } = run(repo, "--check");
  assert.equal(status, 0, stderr);
});

test("write fills the blocks from their sources and check accepts them", () =>
  withRepo((root) => {
    const readme = read(root, "README.md");
    assert.match(readme, /badge\/version-1\.2\.3-/);
    assert.match(readme, /\*\*1\.2\.3\*\* \(2026-12-22\)/);
    assert.match(readme, /\| \*\*Render \\\| photo\*\* \| Partial \|/);
    assert.match(readme, /\(tests\/render\.test\.ts\)/);
    assert.match(readme, /\| CC0-1\.0 \| 2 \| 2\.0 MB \|/);
    assert.match(readme, /\| CC-BY-4\.0 \| 1 \| 0\.3 MB \|/);
    assert.match(readme, /Prose stays\./);
    assert.match(read(root, "docs/ARCHITECTURE.md"), /\| `ui` \| Interfaz \| `apps`, `packages\/ui` \|/);
    assert.equal(run(root, "--check").status, 0);
    assert.equal(run(root, "--write").status, 0);
    assert.equal(read(root, "README.md"), readme);
  }));

test("check rejects a block edited by hand and a source that moved on, without writing", () =>
  withRepo((root) => {
    const edited = read(root, "README.md").replace("| CC0-1.0 | 2 |", "| CC0-1.0 | 9 |");
    write(root, "README.md", edited);
    rejects(root, new RegExp(`README\\.md:${lineOf(root, "README.md", "| CC0-1.0 | 9 |")}: .*catalog.*--write`));
    assert.equal(read(root, "README.md"), edited);
    assert.equal(run(root, "--write").status, 0);

    write(root, "package.json", json({ version: "1.2.4" }));
    rejects(root, /CHANGELOG\.md:1: no dated section for 1\.2\.4/);
    append(root, "CHANGELOG.md", "\n## 1.2.4 - 2026-12-30\n");
    rejects(root, /docs\/ROADMAP\.md:\d+: .*status/);
    assert.equal(run(root, "--write").status, 0);
    assert.equal(run(root, "--check").status, 0);
  }));

test("missing, repeated and unknown markers are rejected and never written over", () =>
  withRepo((root) => {
    const roadmap = read(root, "docs/ROADMAP.md");
    for (const [text, expected] of [
      ["# Roadmap\n", /ROADMAP\.md:1: .*status/],
      [roadmap + block("status"), /ROADMAP\.md:\d+: .*status/],
      [roadmap + block("other"), /ROADMAP\.md:\d+: .*other/],
      [roadmap.replace("<!-- docs-sync:status:end -->", ""), /ROADMAP\.md:\d+: .*status/],
    ]) {
      write(root, "docs/ROADMAP.md", text);
      rejects(root, expected);
      assert.equal(run(root, "--write").status, 1);
      assert.equal(read(root, "docs/ROADMAP.md"), text);
    }
  }));

test("broken relative links are rejected with their line", () =>
  withRepo((root) => {
    const roadmap = read(root, "docs/ROADMAP.md");
    for (const link of [
      "[a](MISSING.md)",
      "[`a`](./MISSING.md#part)",
      '![a](MISSING.png "Title")',
      '<img src="MISSING.png" alt="" />',
      "[a]: MISSING.md",
      "[a](../../outside.md)",
      "[a](/etc/hostname)",
      "[a](%E0%A4%A)",
    ]) {
      write(root, "docs/ROADMAP.md", `${roadmap}\n${link}\n`);
      rejects(root, new RegExp(`docs/ROADMAP\\.md:${lineOf(root, "docs/ROADMAP.md", link)}: `));
    }
    write(
      root,
      "docs/ROADMAP.md",
      `${roadmap}\n[a](https://example.com/x) [b](#plans) [c](mailto:a@example.com) \`[d](NO.md)\`\n\n\`\`\`md\n[e](NO.md)\n\`\`\`\n`,
    );
    assert.equal(run(root, "--check").status, 0);
  }));

test("a capability needs known fields and evidence inside the repository", () =>
  withRepo((root) => {
    const [capability] = CAPABILITIES;
    for (const [change, expected] of [
      [{ evidence: ["tests/gone.test.ts"] }, /capabilities\.json:8: .*tests\/gone\.test\.ts/],
      [{ evidence: ["../outside.ts"] }, /capabilities\.json:8: .*outside/],
      [{ evidence: ["/etc/hostname"] }, /capabilities\.json:8: .*hostname/],
      [{ evidence: [] }, /capabilities\.json:3: .*evidence/],
      [{ status: "perfect" }, /capabilities\.json:3: .*status/],
      [{ limit: "" }, /capabilities\.json:3: .*limit/],
    ]) {
      write(root, "docs/capabilities.json", json([{ ...capability, ...change }]));
      rejects(root, expected);
    }
  }));

test("hand-written test counts are rejected in the documents and in the capabilities", () =>
  withRepo((root) => {
    const readme = read(root, "README.md");
    for (const count of ["207 pruebas", "536 tests", "**1,207** unit tests", "tests: 536", "400+ passing browser tests"]) {
      write(root, "README.md", `${readme}\nRuns ${count}.\n`);
      rejects(root, new RegExp(`README\\.md:${lineOf(root, "README.md", "Runs ")}: .*test count`));
    }
    write(root, "README.md", readme);
    write(root, "docs/capabilities.json", json([{ ...CAPABILITIES[0], summary: "Has 207 tests." }]));
    rejects(root, /capabilities\.json:6: .*test count/);
  }));

test("historical documents are ignored", () =>
  withRepo((root) => {
    write(root, "docs/QA_REPORT.md", "207 pruebas. [Gone](GONE.md)\n");
    write(root, "docs/PLAN_1_0_ES.md", block("other"));
    assert.equal(run(root, "--check").status, 0);
  }));

test("symbolic links are rejected as document, evidence and link target", () =>
  withRepo((root) => {
    const outside = mkdtempSync(join(tmpdir(), "docs-sync-outside-"));
    try {
      write(outside, "a.ts", "");
      symlinkSync(outside, join(root, "linked"));
      append(root, "docs/ROADMAP.md", "\n[a](../linked/a.ts)\n");
      rejects(root, /docs\/ROADMAP\.md:\d+: .*symbolic link/);
      write(root, "docs/capabilities.json", json([{ ...CAPABILITIES[0], evidence: ["linked/a.ts"] }]));
      rejects(root, /capabilities\.json:8: .*symbolic link/);
      write(root, "docs/capabilities.json", FILES["docs/capabilities.json"]);

      renameSync(join(root, "README.md"), join(outside, "README.md"));
      symlinkSync(join(outside, "README.md"), join(root, "README.md"));
      const before = read(outside, "README.md");
      write(root, "public/catalog/manifest.json", json({ items: [model("CC0-1.0", 1)] }));
      const { status, stderr } = run(root, "--write");
      assert.equal(status, 1);
      assert.match(stderr, /README\.md:1: .*symbolic link/);
      assert.equal(read(outside, "README.md"), before);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  }));

test("the command line needs exactly one mode", () =>
  withRepo((root) => {
    for (const args of [[], ["--write", "--check"], ["--other"]]) assert.equal(run(root, ...args).status, 1);
  }));
