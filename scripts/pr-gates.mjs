import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { isMain, unregisteredPaths } from "./repo-context.mjs";

const LOC_CAP = 600;
const NON_PRODUCT =
  /^(?:\.github|build|dist|docs|tests|examples|test-results|playwright-report)\/|(?:^|\/)(?:package-lock\.json|[^/]+\.lock)$/;
const MODULE = /^(?:(?:packages|apps)\/.*\.(?:ts|tsx|rs)|scripts\/.*\.(?:mjs|js|ts))$/;
const NON_MODULE =
  /(?:^|\/)(?:tests?|__tests__|generated|gen|dist|target|node_modules|baker-assets)\/|\.(?:test|spec|e2e|generated|d)\.\w+$/;

// Footers count only at the start of a line, after comment or Markdown marks,
// so prose may still mention them.
const FOOTER =
  /^\W*(?:co-authored-by\s*:|generated with\s)|claude\.ai\/code\/session|chatgpt\.com\/c\//i;
const NON_ASCII = /[^\t\x20-\x7e]/u;

// PR titles, PR bodies and commit messages are plain ASCII. In the diff, only
// this typography is rejected, and only inside comments: UI copy lives in string
// literals and JSX text all over the app, where an ellipsis or a dash is correct.
// Translations and prose documents are exempt altogether.
const TYPOGRAPHY = /[\u2013\u2014\u2018\u2019\u201c\u201d\u00a0\u2026]/u;
const LOCALIZED = /^(?:packages\/i18n|docs|examples|public)\/|\.(?:md|txt)$/;
const HASH_COMMENTS = /\.(?:ya?ml|toml|py|sh|ps1)$/;
const STRING = String.raw`"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|` + "`(?:[^`\\\\]|\\\\.)*`";
const SLASH_TOKENS = new RegExp(
  String.raw`${STRING}|(?<!:)\/\/.*|\/\*.*?(?:\*\/|$)|<!--.*?(?:-->|$)|^\s*\*.*`,
  "g",
);
const HASH_TOKENS = new RegExp(String.raw`${STRING}|(?<!\S)#.*`, "g");

const VAGUE_WORDS = new Set(
  "a ai an agent anthropic assistant chatgpt claude code codex copilot gemini google gpt llm model openai".split(" "),
);

const codePoint = (char) =>
  `U+${char.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`;
const visible = (body) =>
  body.replace(/\r\n?/g, "\n").replace(/<!--[\s\S]*?(?:-->|$)/g, "");

export function checkLoc(files, texts) {
  const total = productLines(files);
  if (total <= LOC_CAP) return [];
  const exceptions = texts.flatMap((text) => [
    ...visible(text).matchAll(/^Scope-exception:(.*)$/gm),
  ]);
  if (exceptions.some(([, reason]) => reason.trim())) return [];
  return [
    `${total} added product lines > ${LOC_CAP}: ${
      exceptions.length
        ? "Scope-exception has no reason"
        : "split the change or add 'Scope-exception: REASON' to the PR body"
    }`,
  ];
}

const productLines = (files) =>
  files.reduce((sum, { path, added }) => sum + (NON_PRODUCT.test(path) ? 0 : added), 0);

export function checkText(label, text) {
  return text.split(/\r\n|\r|\n/).flatMap((line, index) => {
    const at = `${label}:${index + 1}`;
    const char = line.match(NON_ASCII)?.[0];
    return [
      ...(char ? [`${at}: non-ASCII character ${codePoint(char)}`] : []),
      ...(FOOTER.test(line) ? [`${at}: AI footer or session URL`] : []),
    ];
  });
}

function comments(path, text) {
  const tokens = text.match(HASH_COMMENTS.test(path) ? HASH_TOKENS : SLASH_TOKENS) ?? [];
  return tokens.filter((token) => !/^["'`]/.test(token)).join(" ");
}

export function checkDiffLines(lines) {
  return lines.flatMap(({ path, line, text }) => {
    const at = `${JSON.stringify(path)}:${line}`.replace(/^"([\w@./ -]+)"/, "$1");
    const char = LOCALIZED.test(path) ? undefined : comments(path, text).match(TYPOGRAPHY)?.[0];
    return [
      ...(char ? [`${at}: typographic character ${codePoint(char)} in a comment`] : []),
      ...(FOOTER.test(text) ? [`${at}: AI footer or session URL`] : []),
    ];
  });
}

export function checkAttribution(body) {
  const names = [...visible(body).matchAll(/^AI:[ \t]+(\S.*)$/gm)].map(([, name]) => name.trim());
  if (!names.length)
    return ["PR body: missing the model line, for example 'AI: Claude Opus 5.6'"];
  return names
    .filter((name) => {
      const words = name.replace(/\(.*?\)/g, " ").toLowerCase().match(/[\w.-]*\w/g) ?? [];
      return words.every((word) => VAGUE_WORDS.has(word));
    })
    .map((name) => `PR body: vague model line ${JSON.stringify(name)}, name the exact model`);
}

export function checkCoverage(domains, addedPaths) {
  const modules = addedPaths.filter((path) => MODULE.test(path) && !NON_MODULE.test(path));
  return unregisteredPaths(domains, modules).map(
    (path) => `${JSON.stringify(path)}: new module not listed in tools/repo-domains.json`,
  );
}

export function addedLines(patch) {
  const lines = [];
  let path;
  let next = 0; // Line in the new file; 0 while reading a file header.
  for (const raw of patch.split("\n")) {
    if (raw.startsWith("diff --git ")) next = 0;
    else if (raw.startsWith("@@ ")) next = Number(raw.match(/ \+(\d+)/)[1]);
    else if (!next) path = raw.match(/^\+\+\+ "?b\/(.*?)"?\t?$/)?.[1] ?? path;
    else if (raw.startsWith("+")) lines.push({ path, line: next++, text: raw.slice(1) });
  }
  return lines;
}

function gitReader(cwd) {
  const git = (...args) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      maxBuffer: 2 ** 29,
      stdio: ["ignore", "pipe", "pipe"],
    });
  return {
    git,
    commit: (ref) =>
      git("rev-parse", "--verify", "--quiet", "--end-of-options", `${ref}^{commit}`).trim(),
    diff: (range, ...args) => git("diff", "--no-ext-diff", "--no-textconv", "-M", ...args, range, "--"),
  };
}

function changedFiles(numstat) {
  const fields = numstat.split("\0");
  const files = [];
  for (let i = 0; fields[i]; i++) {
    const [added, , path] = fields[i].split(/\t(.*?)\t/s);
    // A rename leaves the path empty and puts the old and new ones in the next fields.
    files.push({ path: path || fields[(i += 2)], added: Number(added) || 0 });
  }
  return files;
}

export function runGates({ cwd, base, head, pr }) {
  const { git, commit, diff } = gitReader(cwd);
  const [from, to] = [commit(base), commit(head)];
  const range = `${from}...${to}`;
  const files = changedFiles(diff(range, "--numstat", "-z"));
  const created = diff(range, "--name-only", "--diff-filter=A", "-z").split("\0");
  const patch = diff(range, "-U0", "--no-color", "--src-prefix=a/", "--dst-prefix=b/");
  const commits = git("log", "-z", "--format=%h%n%B", `${from}..${to}`)
    .split("\0")
    .filter(Boolean)
    .map((entry) => {
      const end = entry.indexOf("\n");
      return { sha: entry.slice(0, end), message: entry.slice(end + 1).trimEnd() };
    });
  const domains = JSON.parse(git("show", `${to}:tools/repo-domains.json`));
  const body = pr?.body ?? "";
  // Dependabot writes its own text from upstream release notes; its diff is still checked.
  const authored = pr?.user?.login !== "dependabot[bot]";
  const failures = [
    ...checkLoc(files, [body, ...commits.map(({ message }) => message)]),
    ...(authored
      ? commits.flatMap(({ sha, message }) => checkText(`commit ${sha}`, message))
      : []),
    ...(pr && authored
      ? [...checkText("PR title", pr.title), ...checkText("PR body", body), ...checkAttribution(body)]
      : []),
    ...checkDiffLines(addedLines(patch)),
    ...checkCoverage(domains, created),
  ];
  return {
    ok: !failures.length,
    productAdded: productLines(files),
    prText: pr ? (authored ? "checked" : "skipped: Dependabot") : "skipped: no --pr-event",
    failures,
  };
}

function main() {
  const { values } = parseArgs({
    options: {
      base: { type: "string" },
      head: { type: "string" },
      "pr-event": { type: "string" },
      json: { type: "boolean" },
    },
  });
  const path = values["pr-event"];
  const pr = path && JSON.parse(readFileSync(resolve(path), "utf8")).pull_request;
  if (path && !pr) throw new Error(`${path} has no pull_request`);
  const result = runGates({
    cwd: process.cwd(),
    base: values.base ?? pr?.base?.sha ?? "origin/main",
    head: values.head ?? pr?.head?.sha ?? "HEAD",
    pr,
  });
  if (values.json) console.log(JSON.stringify(result, null, 2));
  else {
    for (const failure of result.failures) console.error(`FAIL ${failure}`);
    console.log(
      `PR gates ${result.ok ? "passed" : "failed"}: ${result.productAdded}/${LOC_CAP} product lines, PR text ${result.prText}.`,
    );
  }
  process.exitCode = result.ok ? 0 : 1;
}

if (isMain(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`PR gates could not run: ${error.message}`);
    process.exitCode = 2;
  }
}
