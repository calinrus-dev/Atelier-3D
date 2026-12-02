import { z } from "zod";
import type { Project } from "../../../../packages/document";
import {
  summarizeProposal,
  compareProposals,
} from "../../../../packages/export-core/proposal-analysis";

const proposal = z
  .string()
  .min(1)
  .max(180)
  .nullable()
  .describe(
    "ID de la propuesta devuelto por get_scene, o null para el proyecto abierto.",
  );
const page = {
  roomId: z
    .string()
    .max(180)
    .optional()
    .describe(
      "Filtra las partidas de una estancia por ID. La cadena vacía indica elementos sin estancia.",
    ),
  offset: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(20).default(8),
  roomOffset: z.number().int().min(0).optional(),
};
const summary = z.strictObject({ scenarioId: proposal.optional(), ...page });
const comparison = z.strictObject({
  leftId: proposal,
  rightId: proposal,
  ...page,
});
function definition(
  name: string,
  description: string,
  schema: typeof summary | typeof comparison,
) {
  const { $schema: _dialect, ...inputSchema } = z.toJSONSchema(schema, {
    io: "input",
  });
  return { name, description, inputSchema };
}
export const budgetTools = [
  definition(
    "get_budget_summary",
    "Consulta el presupuesto del proyecto o de una propuesta. Incluye subtotales por estancia, impuestos, moneda, partidas pendientes y origen de las tarifas. Pagina para ver más partidas.",
    summary,
  ),
  definition(
    "compare_proposals",
    "Compara dos propuestas en el orden A → B, identifica las partidas que explican el cambio por estancia y el impuesto. Usa sus IDs. Respeta las divisas y las partidas pendientes.",
    comparison,
  ),
];
export function readBudgetTool(doc: Project, name: string, args: unknown) {
  if (name === "compare_proposals") {
    const { leftId, rightId, ...filter } = comparison.parse(args);
    return compareProposals(doc, leftId, rightId, filter);
  }
  if (name === "get_budget_summary") {
    const { scenarioId, ...filter } = summary.parse(args);
    return summarizeProposal(doc, scenarioId ?? null, filter);
  }
  throw Error("Unknown budget tool");
}
