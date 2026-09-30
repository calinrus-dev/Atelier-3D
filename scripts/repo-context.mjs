import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const domains = JSON.parse(
  readFileSync(resolve(root, "tools/repo-domains.json"), "utf8"),
);
const query = process.argv.slice(2).join(" ").trim().toLowerCase();
if (query === "--check") {
  const failures = [];
  const ids = new Set();
  for (const domain of domains) {
    if (ids.has(domain.id)) failures.push(`Dominio repetido: ${domain.id}`);
    ids.add(domain.id);
    for (const path of [...domain.files, ...domain.tests])
      if (!existsSync(resolve(root, path)))
        failures.push(`${domain.id}: ${path}`);
  }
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
      `\n${domain.title}\n${domain.note}\nEntrada:\n${domain.files.map((file) => `  ${file}`).join("\n")}\nPruebas:\n  npx vitest run ${domain.tests.join(" ")}\nConsulta:\n  npm run graph -- query "${domain.query}"`,
    );
  }
}
