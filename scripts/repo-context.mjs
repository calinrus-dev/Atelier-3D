import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));

export const isMain = (url) =>
  Boolean(process.argv[1]) &&
  url === pathToFileURL(resolve(process.argv[1])).href;

export const loadDomains = (from = root) =>
  JSON.parse(readFileSync(resolve(from, "tools/repo-domains.json"), "utf8"));

export function checkDomains(domains, from = root) {
  const failures = [];
  const ids = new Set();
  for (const domain of domains) {
    if (ids.has(domain.id)) failures.push(`Dominio repetido: ${domain.id}`);
    ids.add(domain.id);
    for (const path of [...domain.files, ...domain.tests])
      if (!existsSync(resolve(from, path)))
        failures.push(`${domain.id}: ${path}`);
  }
  return failures;
}

export function unregisteredPaths(domains, paths) {
  const listed = new Set(domains.flatMap((domain) => domain.files));
  return paths.filter((path) => !listed.has(path));
}

function testCommands(tests) {
  const native = tests.filter((path) => path.endsWith(".mjs"));
  const vitest = tests.filter((path) => !path.endsWith(".mjs"));
  return [
    ...(vitest.length ? [`  npx vitest run ${vitest.join(" ")}`] : []),
    ...(native.length ? [`  node --test ${native.join(" ")}`] : []),
  ].join("\n");
}

function main(query) {
  const domains = loadDomains();
  if (query === "--check") {
    const failures = checkDomains(domains);
    if (failures.length) {
      console.error(failures.join("\n"));
      process.exitCode = 1;
    } else
      console.log(
        `${domains.length} dominios: referencias de código y pruebas válidas.`,
      );
  } else if (!query || query === "list") {
    console.log(
      domains.map((domain) => `${domain.id}: ${domain.title}`).join("\n"),
    );
  } else {
    const exact = domains.filter(
      (domain) => domain.id === query || domain.keywords.includes(query),
    );
    const matches = exact.length
      ? exact
      : domains.filter((domain) =>
          `${domain.id} ${domain.title} ${domain.keywords.join(" ")}`
            .toLowerCase()
            .includes(query),
        );
    if (!matches.length) {
      console.error("Sin dominio coincidente. Usa npm run context -- list.");
      process.exitCode = 1;
    }
    for (const domain of matches) {
      console.log(
        `\n${domain.title}\n${domain.note}\nEntrada:\n${domain.files.map((file) => `  ${file}`).join("\n")}\nPruebas:\n${testCommands(domain.tests)}\nConsulta:\n  npm run graph -- query "${domain.query}"`,
      );
    }
  }
}

if (isMain(import.meta.url))
  main(process.argv.slice(2).join(" ").trim().toLowerCase());
