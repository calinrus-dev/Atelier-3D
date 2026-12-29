import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import {
  addedLines,
  checkAttribution,
  checkCoverage,
  checkDiffLines,
  checkLoc,
  checkText,
} from "../scripts/pr-gates.mjs";
import { checkDomains } from "../scripts/repo-context.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));
const cli = join(repo, "scripts/pr-gates.mjs");

// Assembled at run time so this file passes the gate it tests.
const trailer = ["Co-Authored", "By: Bot <bot@example.com>"].join("-");
const footer = ["Generated", "with Claude Code"].join(" ");
const sessions = ["claude.ai/code", "chatgpt.com/c"].map(
  (prefix) => `https://${prefix}/session_01`,
);
const typographic = ["\u2014", "\u2013", "\u2018", "\u2019", "\u201c", "\u201d", "\u00a0", "\u2026"];

const loc = (path, added, text = "") => checkLoc([{ path, added }], [text]);
const diffLine = (path, text) => checkDiffLines([{ path, line: 1, text }]);

test("product LOC: accepts 600 added lines and rejects 601", () => {
  assert.deepEqual(loc("packages/a.ts", 600), []);
  assert.match(loc("packages/a.ts", 601)[0], /601 added product lines > 600/);
  assert.equal(
    checkLoc([{ path: "packages/a.ts", added: 400 }, { path: "tools/b.json", added: 201 }], []).length,
    1,
  );
});

test("product LOC: ignores non-product prefixes at the root only, and lockfiles", () => {
  for (const prefix of [
    ".github/", "build/", "dist/", "docs/", "tests/", "examples/", "test-results/", "playwright-report/",
  ])
    assert.deepEqual(loc(`${prefix}file.ts`, 5000), [], prefix);
  assert.deepEqual(loc("package-lock.json", 5000), []);
  assert.deepEqual(loc("apps/desktop/src-tauri/Cargo.lock", 5000), []);
  assert.equal(loc("apps/desktop/src-tauri/examples/bench.rs", 5000).length, 1);
});

test("product LOC: Scope-exception needs a reason on the same line", () => {
  assert.deepEqual(loc("packages/a.ts", 900, "Intro\r\nScope-exception: atomic format migration\r\n"), []);
  for (const empty of [
    "Scope-exception:",
    "Scope-exception:   \r\nAI: Claude Opus 5.6",
    "Scope-exception: <!-- reason -->",
  ])
    assert.match(loc("packages/a.ts", 900, empty)[0], /no reason/, empty);
  assert.match(loc("packages/a.ts", 900, "<!-- Scope-exception: template -->")[0], /900 added/);
});

test("PR text: accepts ASCII and rejects any other character", () => {
  assert.deepEqual(checkText("PR body", "Fix the walk path (<= 2 ms) - \"quoted\".\r\n\tDone."), []);
  for (const char of [...typographic, "\u00e9", "\u{1f916}"])
    assert.match(
      checkText("PR title", `fix${char}title`)[0],
      new RegExp(`PR title:1: .*U\\+${char.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`),
    );
});

test("PR text: rejects AI footers, not prose that mentions them", () => {
  for (const text of [trailer, trailer.toLowerCase(), footer, `[${footer}](https://example.com)`, ...sessions])
    assert.equal(checkText("PR body", `Intro\n\n${text}`).length, 1, text);
  assert.deepEqual(checkText("PR body", `Reject ${trailer} and textures ${footer.toLowerCase()}`), []);
});

test("diff lines: typographic characters fail in comments and pass in product copy", () => {
  for (const char of typographic) {
    assert.equal(diffLine("packages/a.ts", `  // walk ${char} path`).length, 1);
    assert.equal(diffLine("packages/a.ts", `const x = 1; // walk ${char} path`).length, 1);
    assert.equal(diffLine("packages/a.ts", ` * walk ${char} path`).length, 1);
    assert.equal(diffLine("tools/a.yml", `key: 1 # walk ${char} path`).length, 1);
    assert.deepEqual(diffLine("apps/a.tsx", `label={uiText("Buscar${char} // pieza")}`), []);
    assert.deepEqual(diffLine("apps/a.tsx", `<b>https://example.com ${char}</b>`), []);
  }
  assert.deepEqual(diffLine("packages/a.ts", "// posici\u00f3n en metros"), []);
});

test("diff lines: localized paths keep their typography but not AI footers", () => {
  for (const path of ["packages/i18n/index.ts", "docs/GUIA_ES.md", "README.md"]) {
    assert.deepEqual(diffLine(path, "// Cargando\u2026 \u4e2d\u6587 \u2014"), [], path);
    assert.equal(diffLine(path, `// ${footer}`).length, 1, path);
  }
  for (const text of [`// ${trailer}`, `// ${footer}`, `const url = "${sessions[0]}";`])
    assert.equal(diffLine("packages/a.ts", text).length, 1, text);
});

test("attribution: requires an AI line that names the exact model", () => {
  for (const line of ["AI: Claude Opus 5.6", "AI: Gemini 4 Neon", "AI: GPT-6.3 Astra (tests)"])
    assert.deepEqual(checkAttribution(`Body\r\n\r\n${line}\r\n`), [], line);
  for (const body of ["", "Body", "AI:", "AI:\nClaude Opus 5.6", "<!-- AI: Claude Opus 5.6 -->", "Uses AI: Claude Opus 5.6"])
    assert.match(checkAttribution(body)[0], /missing/, body);
  for (const name of ["Claude", "Gemini", "GPT", "AI", "LLM", "claude.", "Claude Code", "Claude (tests)"])
    assert.match(checkAttribution(`AI: ${name}`)[0], /vague/, name);
});

test("domain map: new product modules must be listed", () => {
  const domains = [{ id: "a", files: ["packages/a/listed.ts"], tests: [] }];
  assert.deepEqual(checkCoverage(domains, ["packages/a/listed.ts"]), []);
  for (const path of ["packages/a/new.ts", "apps/b/New.tsx", "apps/b/src-tauri/src/new.rs", "scripts/bench/new.mjs"])
    assert.match(checkCoverage(domains, [path])[0], /not listed/, path);
  assert.deepEqual(
    checkCoverage(domains, [
      "tests/new.test.ts", "docs/new.md", "packages/ui/new.css", "packages/a/new.test.ts",
      "packages/a/types.d.ts", "packages/a/generated/new.ts", "scripts/new.ps1", "tools/new.mjs",
    ]),
    [],
  );
});

test("domain map: reports duplicated ids and missing files", () => {
  const domains = [
    { id: "a", files: ["package.json"], tests: [] },
    { id: "a", files: ["packages/none.ts"], tests: [] },
  ];
  assert.deepEqual(checkDomains(domains, repo), ["Dominio repetido: a", "a: packages/none.ts"]);
});

test("diff parser: keeps line numbers and additions that look like headers", () => {
  const patch = [
    "diff --git a/a b.ts b/a b.ts", "--- a/a b.ts", "+++ b/a b.ts\t",
    "@@ -1 +4,2 @@ fn", "-old", "+++ counter", "+next", "",
  ].join("\n");
  assert.deepEqual(addedLines(patch), [
    { path: "a b.ts", line: 4, text: "++ counter" },
    { path: "a b.ts", line: 5, text: "next" },
  ]);
});

function withRepo(run) {
  const root = mkdtempSync(join(tmpdir(), "atelier gates "));
  const git = (...args) =>
    execFileSync(
      "git",
      ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args],
      { cwd: root, encoding: "utf8" },
    ).trim();
  const write = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  const commit = (message) => {
    git("add", "-A");
    git("commit", "--quiet", "--allow-empty", "-m", message);
    return git("rev-parse", "HEAD");
  };
  const gates = (body, { title = "feat: add module", login = "someone", args = [] } = {}) => {
    const event = join(root, ".git/event.json");
    writeFileSync(event, JSON.stringify({ pull_request: { title, body, user: { login } } }));
    const result = spawnSync(
      process.execPath,
      [cli, "--base", "base", "--head", "HEAD", "--pr-event", event, "--json", ...args],
      { cwd: root, encoding: "utf8" },
    );
    return { status: result.status, stderr: result.stderr, ...(result.stdout && JSON.parse(result.stdout)) };
  };
  try {
    git("init", "--quiet");
    write("tools/repo-domains.json", JSON.stringify([{ id: "a", files: ["packages/new.ts"], tests: [] }]));
    write("packages/old.ts", "old\n".repeat(700));
    commit("chore: start");
    git("branch", "base");
    run({ root, git, write, commit, gates });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("CLI: passes a clean PR and does not count deletions or changes made on the base", () =>
  withRepo(({ git, write, commit, gates }) => {
    write("packages/new.ts", "export const a = 1;\n".repeat(600));
    write("packages/old.ts", "");
    commit("feat: add module");
    const head = git("rev-parse", "HEAD");
    git("checkout", "--quiet", "base");
    write("scripts/unlisted.mjs", "x\n".repeat(700));
    commit(`feat: base work\n\n${trailer}`);
    git("checkout", "--quiet", "--detach", head);
    const result = gates("Adds a module.\n\nAI: Claude Opus 5.6");
    assert.equal(result.status, 0, JSON.stringify(result));
    assert.deepEqual([result.ok, result.productAdded, result.failures], [true, 600, []]);
  }));

test("CLI: a pure rename adds no product lines", () =>
  withRepo(({ git, commit, gates }) => {
    git("mv", "packages/old.ts", "packages/renamed.ts");
    commit("refactor: rename module");
    const result = gates("AI: Claude Opus 5.6");
    assert.deepEqual([result.productAdded, result.failures], [0, []]);
  }));

test("CLI: reports every failing gate in one run", () =>
  withRepo(({ write, commit, gates }) => {
    write("packages/unlisted.ts", `// a \u2014 b\n${"x\n".repeat(600)}`);
    commit(`feat: add module\n\n${trailer}`);
    const result = gates("Adds a module\u2026", { title: "feat \u2013 module" });
    assert.equal(result.status, 1);
    for (const pattern of [
      /601 added/, /PR title:1/, /PR body:1/, /commit \w+:3: AI footer/,
      /packages\/unlisted\.ts:1/, /missing/, /not listed/,
    ])
      assert.ok(result.failures.some((failure) => pattern.test(failure)), String(pattern));
    assert.equal(result.failures.length, 7);
  }));

test("CLI: takes Scope-exception from a commit trailer", () =>
  withRepo(({ write, commit, gates }) => {
    write("packages/new.ts", "x\n".repeat(601));
    commit("feat: add module\n\nScope-exception: vendored table");
    assert.equal(gates("AI: Claude Opus 5.6").status, 0);
  }));

test("CLI: Dependabot skips the text gates and keeps the diff gates", () =>
  withRepo(({ write, commit, gates }) => {
    const bot = { login: "dependabot[bot]" };
    write("package-lock.json", "x\n".repeat(700));
    commit("build(deps): bump\u2026");
    assert.equal(gates("Release notes \u2026", bot).status, 0);
    assert.equal(gates("Release notes \u2026").status, 1);
    write("packages/unlisted.ts", "x\n");
    commit("feat: add module");
    assert.match(gates("", bot).failures.join(), /not listed/);
  }));

test("CLI: treats PR text as data and exits 2 on unusable input", () =>
  withRepo(({ root, commit, gates }) => {
    commit("chore: empty");
    const body = "$(touch pwned) `touch pwned`; touch pwned\n\nAI: Claude Opus 5.6";
    assert.equal(gates(body, { title: "$(touch pwned)" }).status, 0);
    assert.throws(() => readFileSync(join(root, "pwned")), { code: "ENOENT" });
    for (const args of [["--base", "missing"], ["--base", "--output=pwned"], ["--unknown"], ["--pr-event", "missing"]])
      assert.equal(gates(body, { args }).status, 2, args.join(" "));
    writeFileSync(join(root, "push.json"), "{}");
    assert.match(gates(body, { args: ["--pr-event", "push.json"] }).stderr, /pull_request/);
  }));

test("workflow: read-only, pinned and free of event text in shell steps", () => {
  const read = (name) => readFileSync(join(repo, ".github/workflows", name), "utf8");
  const workflow = read("pr-gates.yml");
  assert.match(workflow, /^on:\n {2}pull_request:\n {4}types: \[opened, edited, synchronize, reopened\]\n/m);
  assert.doesNotMatch(workflow, /pull_request_target|: write|write-all|secrets\./);
  assert.match(workflow, /^permissions:\n {2}contents: read\n {2}pull-requests: read\n\n/m);
  assert.equal(workflow.match(/permissions:/g).length, 1);
  assert.match(workflow, /persist-credentials: false/);
  const uses = [...workflow.matchAll(/uses: (\S+)/g)].map(([, action]) => action);
  assert.equal(uses.length, 2);
  for (const action of uses) {
    assert.match(action, /@[0-9a-f]{40}$/);
    assert.ok(read("ci.yml").includes(action), action);
  }
  assert.doesNotMatch(workflow, /pull_request\.(title|body)|head\.ref|head_ref/);
  const steps = workflow.split(/^ {6}- /m).slice(1).filter((step) => /(^| )run:/m.test(step));
  assert.ok(steps.some((step) => step.includes("scripts/pr-gates.mjs")));
  for (const step of steps) assert.doesNotMatch(step.slice(step.search(/(^| )run:/m)), /\$\{\{/);
});
