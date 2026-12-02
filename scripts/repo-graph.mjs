import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  openSync,
  closeSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const hash = (value) => createHash("sha256").update(value).digest("hex");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const ignored =
  /^(?:public|assets|examples|release|dist|node_modules|target|Selector Starly|graphify-out|\.git|\.local-test|playwright-report|test-results)\//;

// Conservative: documentation and config changes also invalidate the map. No source
// text is stored in this stamp. Git excludes untracked secrets and generated assets.
export function sourceFingerprint(directory) {
  const files = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    { cwd: directory, encoding: "utf8" },
  )
    .split("\0")
    .filter(
      (file) =>
        file &&
        !ignored.test(file) &&
        !file.startsWith("tools/graphify/.venv/") &&
        (/\.(?:tsx?|[cm]?js|rs|py|ps1|sh|css|wgsl|html|json|toml|md|ya?ml)$/.test(
          file,
        ) ||
          [
            ".gitignore",
            ".graphifyignore",
            "tools/graphify/uv.lock",
            "tools/graphify/.python-version",
          ].includes(file)) &&
        existsSync(resolve(directory, file)),
    );
  return hash(
    JSON.stringify(
      [...new Set(files)]
        .sort()
        .map((file) => [file, hash(readFileSync(resolve(directory, file)))]),
    ),
  );
}

export function graphStatus(directory) {
  const output = resolve(directory, "graphify-out");
  if (
    !existsSync(resolve(output, "atelier-stamp.json")) ||
    !existsSync(resolve(output, "graph.json"))
  )
    return { state: "missing" };
  const stamp = read(resolve(output, "atelier-stamp.json"));
  const current = sourceFingerprint(directory);
  const intact =
    stamp.graphHash === hash(readFileSync(resolve(output, "graph.json")));
  return {
    state: stamp.fingerprint === current && intact ? "fresh" : "stale",
    ...stamp.stats,
    builtAt: stamp.builtAt,
  };
}

function uv(args) {
  const result = spawnSync("uv", args, {
    cwd: root,
    stdio: "inherit",
    windowsHide: true,
    env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" },
  });
  if (result.error?.code === "ENOENT")
    throw new Error(
      "Instala uv: https://docs.astral.sh/uv/getting-started/installation/",
    );
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(
      `Graphify/uv terminó con código ${result.status ?? result.signal}.`,
    );
}
const graphify = (...args) =>
  uv([
    "run",
    "--project",
    "tools/graphify",
    "--locked",
    "--no-sync",
    "graphify",
    ...args,
  ]);

function labelCommunities(output) {
  const graph = read(resolve(output, "graph.json"));
  const analysis = read(resolve(output, ".graphify_analysis.json"));
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const degree = new Map();
  for (const edge of graph.links ?? graph.edges)
    for (const id of [edge.source, edge.target])
      degree.set(id, (degree.get(id) ?? 0) + 1);
  const labels = {};
  for (const [id, members] of Object.entries(analysis.communities)) {
    const candidates = members
      .map((key) => nodes.get(key))
      .filter(Boolean)
      .sort(
        (a, b) =>
          (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0) ||
          a.id.localeCompare(b.id),
      );
    const hub =
      candidates.find(
        (node) =>
          node.source_file &&
          !/^(?:Props|Input|main|index|default)(?:\(\))?$/.test(node.label),
      ) ?? candidates[0];
    const scope =
      hub?.source_file?.split("/").slice(0, -1).slice(0, 2).join("/") || "code";
    labels[id] = hub ? `${scope} · ${hub.label}` : `Community ${id}`;
  }
  writeFileSync(
    resolve(output, ".graphify_labels.json"),
    JSON.stringify(labels, null, 2) + "\n",
  );
}

function build() {
  const output = resolve(root, "graphify-out");
  mkdirSync(output, { recursive: true });
  const lockPath = resolve(output, "atelier-build.lock");
  let lock;
  try {
    lock = openSync(lockPath, "wx");
  } catch {
    throw new Error(
      "Ya existe graphify-out/atelier-build.lock. Espera al otro build; si se interrumpió, elimina solo ese archivo y repite.",
    );
  }
  try {
    const stampPath = resolve(output, "atelier-stamp.json");
    if (existsSync(stampPath)) unlinkSync(stampPath);
    const before = sourceFingerprint(root);
    graphify("extract", ".", "--code-only", "--max-workers", "4");
    labelCommunities(output);
    // Labels are computed above; this flag forbids the upstream semantic naming pass.
    graphify("cluster-only", ".", "--no-label");
    graphify("export", "wiki");
    if (before !== sourceFingerprint(root))
      throw new Error(
        "El código cambió durante la indexación. Repite npm run graph:build.",
      );
    const graph = read(resolve(output, "graph.json"));
    const stats = {
      nodes: graph.nodes.length,
      edges: (graph.links ?? graph.edges).length,
      communities: Object.keys(
        read(resolve(output, ".graphify_analysis.json")).communities,
      ).length,
    };
    const stamp = {
      version: 1,
      fingerprint: before,
      graphHash: hash(readFileSync(resolve(output, "graph.json"))),
      builtAt: new Date().toISOString(),
      stats,
    };
    writeFileSync(`${stampPath}.tmp`, JSON.stringify(stamp, null, 2) + "\n");
    renameSync(`${stampPath}.tmp`, stampPath);
    console.log(JSON.stringify({ state: "fresh", ...stats }));
  } finally {
    closeSync(lock);
    unlinkSync(lockPath);
  }
}

function main(args) {
  const [command = "help", ...rest] = args;
  if (command === "setup")
    return uv(["sync", "--project", "tools/graphify", "--locked"]);
  if (command === "build") return build();
  if (command === "status") {
    const status = graphStatus(root);
    console.log(JSON.stringify(status, null, 2));
    if (status.state !== "fresh") process.exitCode = 1;
    return;
  }
  if (["query", "explain", "affected", "path"].includes(command)) {
    const count = command === "path" ? 2 : 1;
    if (
      rest.length !== count ||
      rest.some((arg) => !arg.trim() || arg.startsWith("--"))
    )
      throw new Error(
        `Uso: npm run graph -- ${command} ${count === 2 ? '"A" "B"' : '"símbolo o pregunta"'}`,
      );
    const status = graphStatus(root);
    if (status.state !== "fresh")
      throw new Error(
        `Grafo ${status.state}. Ejecuta npm run graph:build antes de consultarlo.`,
      );
    return graphify(
      command,
      ...rest,
      ...(command === "query" ? ["--budget", "1800"] : []),
    );
  }
  if (command !== "help") throw new Error(`Comando desconocido: ${command}`);
  console.log(
    'Graphify local: npm run graph -- setup|build|status|query "texto"|explain "símbolo"|affected "símbolo"|path "A" "B"\nMapa: graphify-out/graph.html · Wiki: graphify-out/wiki/index.md · Guía: docs/REPO_NAVIGATION_ES.md',
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
