import test from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { parse } from "yaml";
import { extractNotes, parseFragment, renderNotes } from "../scripts/release-cut.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));
const script = (name) => join(repo, "scripts", name);
const FRAGMENTS = "docs/changelog.d";
const MANIFESTS = [
  "package.json",
  "package-lock.json",
  "apps/desktop/src-tauri/Cargo.toml",
  "apps/desktop/src-tauri/Cargo.lock",
  "apps/desktop/src-tauri/tauri.conf.json",
];
const HISTORY = "# Changelog\n\nPreamble.\n\n## 1.3.0 - 2026-12-22\n\n### Added\n\n- Old entry.\n";
const NOTES =
  "### Added\n\n- Alpha.\n- Zeta.\n\n### Fixed\n\n- Shared fix\n  on two lines.\n- Zeta fix.\n";

const node = (cwd, file, ...args) => spawnSync(process.execPath, [file, ...args], { cwd, encoding: "utf8" });
const cut = (root, ...args) => node(root, script("release-cut.mjs"), ...args);
const read = (root, path) => readFileSync(join(root, path), "utf8");
const write = (root, path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const snapshot = (root) =>
  Object.fromEntries(
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .sort()
      .map((path) => [path, readFileSync(path, "utf8")]),
  );

function withRepo(run) {
  const root = mkdtempSync(join(tmpdir(), "release-cut-"));
  try {
    for (const path of MANIFESTS) cpSync(join(repo, path), join(root, path));
    write(root, "CHANGELOG.md", HISTORY);
    write(root, "docs/ROADMAP.md", "# Roadmap\n\nProse.\n");
    write(root, `${FRAGMENTS}/README.md`, "Not a fragment.\n");
    write(root, `${FRAGMENTS}/b.md`, "### Fixed\n\n- Shared fix\n  on two lines.\n- Zeta fix.\n\n### Added\n\n- Zeta.\n");
    write(root, `${FRAGMENTS}/a.md`, "### Added\r\n\r\n- Alpha.\r\n\r\n### Fixed\r\n\r\n- Shared fix\r\n  on two lines.\r\n");
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function rejected(root, args, message) {
  const before = snapshot(root);
  const result = cut(root, ...args);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stderr, message);
  assert.deepEqual(snapshot(root), before);
}

test("rejects versions that are not X.Y.Z, and repeated releases", () =>
  withRepo((root) => {
    for (const version of ["1.5", "v1.5.1", "01.5.1", "1.5.1-rc.1", "1.5.1\n", "../1.5.1"])
      rejected(root, [version], /X\.Y\.Z/);
    rejected(root, [], /Usage/);
    rejected(root, ["1.3.0"], /already has a section for 1\.3\.0/);
  }));

test("rejects malformed fragments", () => {
  for (const [text, message] of [
    ["", /no entries/],
    ["### Added\n", /no entries/],
    ["### Added\n\n### Fixed\n\n- Entry.\n", /Added has no entries/],
    ["- Entry.\n", /before a section heading/],
    ["### Improved\n\n- Entry.\n", /unknown section/],
    ["### Added\n\nLoose prose.\n", /bad\.md:3/],
    ["### Added\n\n- Entry.\n\n## 9.9.9 - 2026-01-01\n", /bad\.md:5/],
    ["### Added\n\n  Continuation first.\n", /bad\.md:3/],
    ["### Added\n\n- \n", /bad\.md:3/],
  ])
    assert.throws(() => parseFragment("bad.md", text), message, JSON.stringify(text));
});

test("rejects fragments that are not regular files inside the repository", () => {
  withRepo((root) => {
    symlinkSync(join(root, "CHANGELOG.md"), join(root, FRAGMENTS, "link.md"));
    rejected(root, ["9.8.7"], /link\.md.*regular/);
  });
  withRepo((root) => {
    write(root, `${FRAGMENTS}/nested/c.md`, "### Added\n\n- Entry.\n");
    rejected(root, ["9.8.7"], /nested.*regular/);
  });
  withRepo((root) => {
    write(root, `${FRAGMENTS}/c.txt`, "### Added\n\n- Entry.\n");
    rejected(root, ["9.8.7"], /c\.txt/);
  });
  withRepo((root) => {
    renameSync(join(root, FRAGMENTS), join(root, "elsewhere"));
    symlinkSync(join(root, "elsewhere"), join(root, FRAGMENTS));
    rejected(root, ["9.8.7"], /symbolic link/);
  });
});

test("groups entries in a fixed order whatever order the fragments arrive in", () => {
  const a = parseFragment("a.md", "### Security\n\n- S.\n\n### Added\n\n- One.\n");
  const b = parseFragment("b.md", "### Breaking\n\n- B.\n\n### Added\n\n- One.\n- Two.\n");
  assert.equal(
    renderNotes([a, b]),
    "### Breaking\n\n- B.\n\n### Security\n\n- S.\n\n### Added\n\n- One.\n- Two.\n",
  );
});

test("empty notes need --allow-empty and stay extractable", () =>
  withRepo((root) => {
    rmSync(join(root, FRAGMENTS, "a.md"));
    rmSync(join(root, FRAGMENTS, "b.md"));
    rejected(root, ["9.8.7"], /--allow-empty/);
    assert.equal(cut(root, "9.8.7", "--allow-empty").status, 0);
    assert.equal(cut(root, "--extract-notes", "9.8.7").stdout, "No user-visible changes.\n");
  }));

test("--dry-run and --notes-only leave the repository untouched", () =>
  withRepo((root) => {
    const before = snapshot(root);
    const dry = cut(root, "9.8.7", "--dry-run");
    assert.equal(dry.status, 0, dry.stderr);
    assert.ok(dry.stdout.includes(NOTES));
    assert.deepEqual(snapshot(root), before);

    const out = join(root, "notes.md");
    assert.equal(cut(root, "9.8.7", "--notes-only", out).status, 0);
    assert.equal(readFileSync(out, "utf8"), NOTES);
    rmSync(out);
    assert.deepEqual(snapshot(root), before);
  }));

test("a cut bumps every manifest, prepends the section and consumes the fragments", () =>
  withRepo((root) => {
    const result = cut(root, "9.8.7");
    assert.equal(result.status, 0, result.stderr);
    assert.match(node(root, script("check-version.mjs")).stdout, /9\.8\.7/);
    for (const path of MANIFESTS) assert.ok(read(root, path).includes("9.8.7"), path);

    const changelog = read(root, "CHANGELOG.md");
    const [heading] = changelog.match(/^## 9\.8\.7 - \d{4}-\d{2}-\d{2}$/m);
    assert.equal(changelog, HISTORY.replace("## 1.3.0", `${heading}\n\n${NOTES}\n## 1.3.0`));
    assert.deepEqual(readdirSync(join(root, FRAGMENTS)), ["README.md"]);
    assert.equal(read(root, "docs/ROADMAP.md"), "# Roadmap\n\nProse.\n");
  }));

test("a failed version check keeps the changelog and the fragments", () =>
  withRepo((root) => {
    write(root, "apps/desktop/src-tauri/Cargo.toml", '[package]\nname = "other"\nversion = "1.0.0"\n');
    const result = cut(root, "9.8.7");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Cargo\.toml/);
    assert.equal(read(root, "CHANGELOG.md"), HISTORY);
    assert.ok(existsSync(join(root, FRAGMENTS, "a.md")));
  }));

test("the roadmap changes only between its markers", () => {
  const [start, end] = ["<!-- release-cut:start -->", "<!-- release-cut:end -->"];
  withRepo((root) => {
    write(root, "docs/ROADMAP.md", `# Roadmap\n\n${start}\nold\n${end}\n\nProse.\n`);
    assert.equal(cut(root, "9.8.7").status, 0);
    assert.match(
      read(root, "docs/ROADMAP.md"),
      /^# Roadmap\n\n<!-- release-cut:start -->\n\*\*v9\.8\.7\*\*.*\n<!-- release-cut:end -->\n\nProse\.\n$/,
    );
  });
  withRepo((root) => {
    write(root, "docs/ROADMAP.md", `${end}\n${start}\n`);
    rejected(root, ["9.8.7"], /markers/);
  });
  withRepo((root) => {
    const result = cut(root, "9.8.7", "--roadmap");
    assert.ok(result.stdout.includes(start));
    assert.equal(read(root, "docs/ROADMAP.md"), "# Roadmap\n\nProse.\n");
  });
});

test("--extract-notes returns one exact section or fails", () =>
  withRepo((root) => {
    write(root, "CHANGELOG.md", `# Changelog\n\n## 1.5.10 - 2027-01-02\n\n- Ten.\n\n## 1.5.2 - 2027-01-01\n\n${HISTORY.slice(HISTORY.indexOf("## 1.3.0"))}`);
    assert.equal(cut(root, "--extract-notes", "1.5.10").stdout, "- Ten.\n");
    const out = join(root, "notes.md");
    assert.equal(cut(root, "--extract-notes", "1.3.0", "--out", out).status, 0);
    assert.equal(readFileSync(out, "utf8"), "### Added\n\n- Old entry.\n");
    rejected(root, ["--extract-notes", "1.5.1"], /no section for 1\.5\.1/);
    rejected(root, ["--extract-notes", "1.5.2"], /1\.5\.2 is empty/);
    rejected(root, ["--extract-notes", "v1.3.0"], /X\.Y\.Z/);
    assert.throws(() => extractNotes("## 1.0.0\n\n- A.\n\n## 1.0.0\n\n- B.\n", "1.0.0"), /2 sections/);
  }));

test("the repository's own changelog and fragments are valid", () => {
  assert.match(extractNotes(read(repo, "CHANGELOG.md"), "1.3.0"), /^### Added/);
  for (const name of readdirSync(join(repo, FRAGMENTS)))
    if (name !== "README.md") parseFragment(name, read(repo, `${FRAGMENTS}/${name}`));
});

const { permissions, jobs } = parse(read(repo, ".github/workflows/release.yml"));
const step = (job, pattern) => jobs[job].steps.find((item) => pattern.test(item.run ?? item.uses));

test("release.yml rejects a tag that differs from the manifests and extracts its notes", () =>
  withRepo((root) => {
    cpSync(join(repo, "scripts"), join(root, "scripts"), { recursive: true });
    assert.equal(cut(root, "9.8.7").status, 0);
    const { run, env } = step("metadata", /--extract-notes/);
    assert.equal(env.RELEASE_TAG, "${{ github.ref_name }}");
    const publish = (tag) =>
      spawnSync("bash", ["-e", "-c", run], { cwd: root, encoding: "utf8", env: { ...process.env, RELEASE_TAG: tag } });
    assert.equal(publish("v9.8.7").status, 0);
    assert.equal(read(root, "release-notes.md"), NOTES);
    for (const tag of ["v1.3.0", "9.8.7", "v9.8.7-rc.1"]) assert.notEqual(publish(tag).status, 0, tag);
  }));

test("release.yml publishes a draft with those notes and the least permissions", () => {
  assert.deepEqual(permissions, { contents: "read" });
  assert.deepEqual(
    Object.fromEntries(Object.entries(jobs).map(([name, job]) => [name, job.permissions])),
    {
      metadata: undefined,
      checks: undefined,
      package: { contents: "read", "id-token": "write", attestations: "write" },
      "draft-release": { contents: "write" },
    },
  );
  assert.ok(jobs.package.needs.includes("metadata"));
  const { run } = step("draft-release", /gh release create/);
  for (const flag of ["--draft", "--verify-tag", "--notes-file"]) assert.ok(run.includes(flag), flag);
  assert.doesNotMatch(run, /--notes\s/);

  const attest = step("package", /^actions\/attest-build-provenance@[0-9a-f]{40}$/);
  const upload = step("package", /^actions\/upload-artifact@/);
  assert.equal(attest.with["subject-path"], upload.with.path);
  const steps = jobs.package.steps;
  assert.ok(steps.findIndex((item) => /check-installer/.test(item.run)) < steps.indexOf(attest));
});
