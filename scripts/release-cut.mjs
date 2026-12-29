import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { isMain } from "./repo-context.mjs";

const USAGE = `Usage:
  node scripts/release-cut.mjs X.Y.Z [--dry-run] [--allow-empty] [--roadmap]
  node scripts/release-cut.mjs X.Y.Z --notes-only FILE [--allow-empty]
  node scripts/release-cut.mjs --extract-notes X.Y.Z [--out FILE]`;
const FRAGMENTS = "docs/changelog.d";
const CHANGELOG = "CHANGELOG.md";
const ROADMAP = "docs/ROADMAP.md";
const SECTIONS = ["Breaking", "Security", "Added", "Changed", "Fixed"];
const EMPTY_NOTES = "No user-visible changes.\n";
const [START, END] = ["<!-- release-cut:start -->", "<!-- release-cut:end -->"];

function checkVersion(version) {
  if (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(version))
    throw new Error(`Version must be X.Y.Z, got ${JSON.stringify(version)}`);
}

export function parseFragment(name, text) {
  const sections = new Map();
  let items;
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const fail = (reason) => {
      throw new Error(`${name}:${index + 1}: ${reason}`);
    };
    const heading = line.match(/^### (.*)$/)?.[1];
    if (heading !== undefined) {
      if (!SECTIONS.includes(heading))
        fail(`unknown section ${JSON.stringify(heading)}, use ${SECTIONS.join(", ")}`);
      if (sections.has(heading)) fail(`repeated section ${heading}`);
      sections.set(heading, (items = []));
    } else if (/^- \S/.test(line)) {
      if (!items) fail("entry before a section heading");
      items.push(line.trimEnd());
    } else if (/^ {2,}\S/.test(line) && items?.length) items.push(`${items.pop()}\n${line.trimEnd()}`);
    else if (line.trim()) fail("expected '### Section', '- entry' or an indented continuation");
  }
  if (!sections.size) throw new Error(`${name}: no entries`);
  for (const [section, entries] of sections)
    if (!entries.length) throw new Error(`${name}: ${section} has no entries`);
  return sections;
}

export function renderNotes(fragments) {
  return SECTIONS.flatMap((section) => {
    const items = new Set(fragments.flatMap((fragment) => fragment.get(section) ?? []));
    return items.size ? [`### ${section}\n\n${[...items].join("\n")}\n`] : [];
  }).join("\n");
}

function readFragments(root) {
  const directory = join(root, FRAGMENTS);
  if (realpathSync(directory) !== join(realpathSync(root), FRAGMENTS))
    throw new Error(`${FRAGMENTS} is reached through a symbolic link`);
  const entries = readdirSync(directory, { withFileTypes: true }).filter(
    ({ name }) => name !== "README.md",
  );
  for (const entry of entries)
    if (!entry.isFile() || !/^[a-z0-9][a-z0-9.-]*\.md$/.test(entry.name))
      throw new Error(`${FRAGMENTS}/${entry.name}: expected a regular file named like slug.md`);
  // Code unit order, so the notes do not depend on the locale of the machine.
  const names = entries.map(({ name }) => name).sort();
  return names.map((name) => ({
    path: join(directory, name),
    sections: parseFragment(name, readFileSync(join(directory, name), "utf8")),
  }));
}

const sectionsOf = (changelog, version) =>
  changelog
    .replaceAll("\r\n", "\n")
    .split(/^(?=## )/m)
    .filter((section) => section.match(/^## (\S+)/)?.[1] === version);

export function extractNotes(changelog, version) {
  checkVersion(version);
  const found = sectionsOf(changelog, version);
  if (!found.length) throw new Error(`${CHANGELOG} has no section for ${version}`);
  if (found.length > 1) throw new Error(`${CHANGELOG} has ${found.length} sections for ${version}`);
  const body = found[0].replace(/^.*/, "").trim();
  if (!body) throw new Error(`The section for ${version} is empty`);
  return `${body}\n`;
}

function prependSection(changelog, section) {
  const at = changelog.search(/^## /m);
  return at < 0
    ? `${changelog.trimEnd()}\n\n${section}`
    : `${changelog.slice(0, at)}${section}\n${changelog.slice(at)}`;
}

// Returns undefined when the roadmap has no markers, which leaves it as it is.
function updateRoadmap(text, block) {
  const parts = text.split(new RegExp(`(${START}|${END})`));
  if (parts.length === 1) return;
  if (parts.length !== 5 || parts[1] !== START || parts[3] !== END)
    throw new Error(`${ROADMAP}: the release-cut markers must appear once and in order`);
  return `${parts[0]}${block}${parts[4]}`;
}

function runVersionScript(root, name, ...args) {
  const script = fileURLToPath(new URL(name, import.meta.url));
  execFileSync(process.execPath, [script, ...args], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
}

function cutRelease(root, version, options) {
  checkVersion(version);
  const changelog = readFileSync(join(root, CHANGELOG), "utf8");
  if (sectionsOf(changelog, version).length)
    throw new Error(`${CHANGELOG} already has a section for ${version}`);
  const fragments = readFragments(root);
  if (!fragments.length && !options["allow-empty"])
    throw new Error(`${FRAGMENTS} has no fragments; pass --allow-empty to release without notes`);
  const notes = renderNotes(fragments.map(({ sections }) => sections)) || EMPTY_NOTES;
  if (options["notes-only"]) return writeFileSync(options["notes-only"], notes);

  const date = new Date().toISOString().slice(0, 10);
  const section = `## ${version} - ${date}\n\n${notes}`;
  const block = `${START}\n**v${version}** was cut on ${date}. Its changes are in the [changelog](../${CHANGELOG}).\n${END}`;
  const roadmap = updateRoadmap(readFileSync(join(root, ROADMAP), "utf8"), block);
  console.log(section);
  if (options.roadmap && !roadmap) console.log(`${ROADMAP} has no markers. Block to paste:\n\n${block}\n`);
  if (options["dry-run"]) return console.log("Dry run: no file changed.");

  // The manifests go first: if they do not agree, the notes are still uncut.
  runVersionScript(root, "set-version.mjs", version);
  runVersionScript(root, "check-version.mjs");
  writeFileSync(join(root, CHANGELOG), prependSection(changelog, section));
  if (roadmap) writeFileSync(join(root, ROADMAP), roadmap);
  for (const { path } of fragments) rmSync(path);
  console.log(`Cut ${version} from ${fragments.length} fragments.`);
}

function main(root) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      "allow-empty": { type: "boolean" },
      "dry-run": { type: "boolean" },
      "extract-notes": { type: "string" },
      "notes-only": { type: "string" },
      out: { type: "string" },
      roadmap: { type: "boolean" },
    },
  });
  const requested = values["extract-notes"];
  if (positionals.length !== (requested === undefined ? 1 : 0)) throw new Error(USAGE);
  if (requested === undefined) return cutRelease(root, positionals[0], values);
  const notes = extractNotes(readFileSync(join(root, CHANGELOG), "utf8"), requested);
  if (values.out) writeFileSync(values.out, notes);
  else process.stdout.write(notes);
}

if (isMain(import.meta.url)) {
  try {
    main(process.cwd());
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
