import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { parseArgs } from "node:util";
import { isMain, loadDomains } from "./repo-context.mjs";

const USAGE = `Usage:
  node scripts/docs-sync.mjs --check
  node scripts/docs-sync.mjs --write`;
const CAPABILITIES = "docs/capabilities.json";
const CHANGELOG = "CHANGELOG.md";

// The only documents that are read. Every other file in docs/ is history.
const LIVE = {
  "README.md": {
    "version-badge": versionBadge,
    status: (root) => versionStatus(root, "docs/changelog.d/README.md"),
    capabilities: capabilityTable,
    catalog: catalogTable,
  },
  "docs/ARCHITECTURE.md": { domains: domainTable },
  "docs/ROADMAP.md": { status: (root) => versionStatus(root, "changelog.d/README.md") },
};
const STATUS = { verified: "Verified", partial: "Partial", experimental: "Experimental" };

const MARKER = /<!-- docs-sync:([\w-]+):(start|end) -->/g;
const LINK =
  /\]\(\s*(?:<([^>\n]*)>|([^\s)]+))|\b(?:href|src)="([^"]*)"|^ {0,3}\[[^\]\n]+\]:[ \t]*<?([^\s>]+)/gm;
// Versions such as "1.3.0 tests" are not counts. A count may wrap to the next
// line, but not to another paragraph.
const GAP = String.raw`[*_\`]*(?:[^\S\n]|\n(?=\S))+[*_\`]*`;
const TEST_COUNT = new RegExp(
  String.raw`(?<![\w.,])\d+(?:[.,]\d{3})*\+?${GAP}(?:[\w-]+${GAP}){0,2}(?:tests|pruebas)\b|\b(?:tests|pruebas)[*_\`]*[ \t]*[:=][ \t]*[*_\`]*\d+`,
  "gi",
);

const lineAt = (text, index) => text.slice(0, index).split("\n").length;
const read = (root, path) => readFileSync(join(root, path), "utf8");
const readJson = (root, path) => JSON.parse(read(root, path));
const cell = (text) => text.replace(/\s+/g, " ").replaceAll("|", "\\|");
const table = (header, align, rows) =>
  [header, align, ...rows].map((cells) => `| ${cells.join(" | ")} |`);

class DocsError extends Error {}

// Returns why a path relative to the repository cannot be cited, if it cannot.
function pathProblem(root, path) {
  if (posix.isAbsolute(path) || path.includes("\\") || path.split("/")[0] === "..")
    return "leaves the repository";
  const expected = join(realpathSync(root), path);
  try {
    return realpathSync(expected) === expected ? undefined : "is reached through a symbolic link";
  } catch {
    return "does not exist";
  }
}

function currentVersion(root) {
  const { version } = readJson(root, "package.json");
  const sections = read(root, CHANGELOG).matchAll(/^## (\S+) - (\d{4}-\d{2}-\d{2})\s*$/gm);
  const date = [...sections].find(([, name]) => name === version)?.[2];
  if (!date) throw new DocsError(`${CHANGELOG}:1: no dated section for ${version}, the version in package.json`);
  return { version, date };
}

function versionBadge(root) {
  const { version } = currentVersion(root);
  const label = version.replaceAll("-", "--");
  return [
    `  <img src="https://img.shields.io/badge/version-${label}-11141A.svg" alt="Version ${version}" />`,
  ];
}

function versionStatus(root, fragments) {
  const { version, date } = currentVersion(root);
  return [
    `Current version: **${version}** (${date}). Changes made after it wait in [\`docs/changelog.d\`](${fragments}).`,
  ];
}

function capabilityTable(root) {
  const rows = readJson(root, CAPABILITIES).map(({ name, status, summary, evidence, limit }) => [
    `**${cell(name)}**`,
    STATUS[status],
    cell(summary),
    evidence.map((path) => `[\`${posix.basename(path)}\`](${path})`).join(", "),
    cell(limit),
  ]);
  return table(
    ["Capability", "Status", "What works", "Evidence", "Known limit"],
    ["---", ":---:", "---", "---", "---"],
    rows,
  );
}

function catalogTable(root) {
  const groups = new Map();
  const total = { models: 0, bytes: 0 };
  for (const { bytes, credits } of readJson(root, "public/catalog/manifest.json").items) {
    const license = [...new Set(credits.map((credit) => credit.license))].sort().join(" + ");
    if (!groups.has(license)) groups.set(license, { models: 0, bytes: 0 });
    for (const group of [groups.get(license), total]) {
      group.models += 1;
      group.bytes += bytes;
    }
  }
  const row = (name, { models, bytes }) => [name, models, `${(bytes / 1e6).toFixed(1)} MB`];
  const licenses = [...groups.keys()].sort();
  return table(
    ["Model license", "Models", "Size"],
    ["---", "---:", "---:"],
    [...licenses.map((name) => row(cell(name), groups.get(name))), row("**Total**", total)],
  );
}

// Directories and not files, so that registering a module in a known directory
// does not make parallel branches conflict in ARCHITECTURE.md.
function domainTable(root) {
  const rows = loadDomains(root).map(({ id, title, files }) => [
    `\`${id}\``,
    cell(title),
    [...new Set(files.map((file) => posix.dirname(file)))]
      .sort()
      .map((directory) => `\`${directory}\``)
      .join(", "),
  ]);
  return table(["Domain", "Scope", "Directories"], ["---", "---", "---"], rows);
}

const testCounts = (path, text) =>
  [...text.matchAll(TEST_COUNT)].map(
    ({ 0: count, index }) =>
      `${path}:${lineAt(text, index)}: hand-written test count ${JSON.stringify(count)}, it goes stale with every change`,
  );

function checkCapabilities(root) {
  const text = read(root, CAPABILITIES);
  const problems = testCounts(CAPABILITIES, text);
  const seen = new Set();
  let from = 0;
  // Searching forward from the previous match gives each entry its own line.
  const locate = (value) => {
    const at = text.indexOf(JSON.stringify(value), from);
    if (at >= 0) from = at;
    return `${CAPABILITIES}:${lineAt(text, from)}`;
  };
  for (const { id, evidence, ...fields } of JSON.parse(text)) {
    const at = locate(id);
    if (!id || seen.has(id)) problems.push(`${at}: missing or repeated id ${JSON.stringify(id)}`);
    seen.add(id);
    for (const field of ["name", "summary", "limit"])
      if (typeof fields[field] !== "string" || !fields[field].trim())
        problems.push(`${at}: ${field} must be a non-empty text`);
    if (!Object.hasOwn(STATUS, fields.status))
      problems.push(`${at}: status must be one of ${Object.keys(STATUS).join(", ")}`);
    if (!Array.isArray(evidence) || !evidence.length) {
      problems.push(`${at}: evidence must list at least one path`);
      continue;
    }
    for (const path of evidence) {
      const problem = pathProblem(root, path);
      if (problem) problems.push(`${locate(path)}: evidence ${path} ${problem}`);
    }
  }
  return problems;
}

// Pairs the markers of a document with its generators. Ranges are line indexes
// that leave the markers out.
function findBlocks(path, text, names) {
  const markers = [...text.matchAll(MARKER)].map(({ 1: name, 2: edge, index }) => ({
    name,
    edge,
    line: lineAt(text, index),
  }));
  const problems = markers
    .filter(({ name }) => !names.includes(name))
    .map(({ name, line }) => `${path}:${line}: unknown block ${name}`);
  const blocks = [];
  for (const name of names) {
    const own = markers.filter((marker) => marker.name === name);
    const [start, end] = own;
    const paired =
      own.length === 2 &&
      start.edge === "start" &&
      end.edge === "end" &&
      start.line < end.line &&
      markers.indexOf(end) === markers.indexOf(start) + 1;
    if (paired) blocks.push({ name, from: start.line, to: end.line - 1 });
    else
      problems.push(
        `${path}:${start?.line ?? 1}: block ${name} needs one start marker and one end marker, on their own lines`,
      );
  }
  return { blocks: blocks.sort((a, b) => a.from - b.from), problems };
}

function checkLinks(root, path, text) {
  // Code is blanked instead of removed to keep the line numbers.
  const blank = (code) => code.replace(/[^\n]/g, " ");
  const prose = text.replace(/^ {0,3}(```+|~~~+)[\s\S]*?^ {0,3}\1/gm, blank).replace(/`[^`\n]+`/g, blank);
  return [...prose.matchAll(LINK)].flatMap(({ index, ...groups }) => {
    const target = groups[1] ?? groups[2] ?? groups[3] ?? groups[4];
    const file = target.replace(/[?#].*$/, "");
    if (!file || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(target)) return [];
    let problem;
    try {
      const decoded = decodeURIComponent(file);
      const resolved = posix.isAbsolute(decoded) ? decoded : posix.join(posix.dirname(path), decoded);
      problem = pathProblem(root, resolved.replace(/(?<=.)\/$/, ""));
    } catch {
      problem = "is not a valid URL";
    }
    return problem ? [`${path}:${lineAt(prose, index)}: link ${target} ${problem}`] : [];
  });
}

function syncDocument(root, path, generators, write) {
  const unreadable = pathProblem(root, path);
  if (unreadable) return [`${path}:1: the document ${unreadable}`];
  const text = read(root, path).replaceAll("\r\n", "\n");
  const { blocks, problems } = findBlocks(path, text, Object.keys(generators));
  if (problems.length) return problems;

  const lines = text.split("\n");
  const output = [];
  const handWritten = [...lines];
  let next = 0;
  for (const { name, from, to } of blocks) {
    const current = lines.slice(from, to);
    const expected = generators[name](root);
    output.push(...lines.slice(next, from), ...expected);
    next = to;
    handWritten.fill("", from, to);
    if (write || current.join("\n") === expected.join("\n")) continue;
    const differs = expected.findIndex((line, index) => line !== current[index]);
    const offset = differs < 0 ? expected.length : differs;
    problems.push(
      `${path}:${from + 1 + offset}: block ${name} is out of date, run node scripts/docs-sync.mjs --write`,
    );
  }
  const synced = [...output, ...lines.slice(next)].join("\n");
  if (write && synced !== text) {
    writeFileSync(join(root, path), synced);
    console.log(`Updated ${path}`);
  }
  // Links count inside the blocks too: their sources can cite a missing file.
  return [
    ...problems,
    ...testCounts(path, handWritten.join("\n")),
    ...checkLinks(root, path, write ? synced : text),
  ];
}

export function syncDocs(root, { write = false } = {}) {
  const unreadable = pathProblem(root, CAPABILITIES);
  if (unreadable) return [`${CAPABILITIES}:1: the file ${unreadable}`];
  const invalid = checkCapabilities(root);
  if (invalid.length) return invalid;
  try {
    return Object.entries(LIVE).flatMap(([path, generators]) =>
      syncDocument(root, path, generators, write),
    );
  } catch (error) {
    if (error instanceof DocsError) return [error.message];
    throw error;
  }
}

function main() {
  const { values } = parseArgs({ options: { check: { type: "boolean" }, write: { type: "boolean" } } });
  if (Boolean(values.check) === Boolean(values.write)) throw new Error(USAGE);
  const problems = syncDocs(process.cwd(), values);
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exitCode = 1;
  else console.log(`${Object.keys(LIVE).length} live documents in sync.`);
}

if (isMain(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
