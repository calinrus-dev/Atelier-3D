import type {
  AssistantTurn,
  Message,
  ToolDefinition,
} from "../../apps/desktop/src/agent/transport";
export * from "./agent-transport";
const text = (content: string): AssistantTurn => ({
  role: "assistant",
  content,
});
function call(id: string, name: string, args: unknown): AssistantTurn {
  return {
    role: "assistant",
    content: null,
    tool_calls: [
      {
        id,
        type: "function",
        function: { name, arguments: JSON.stringify(args) },
      },
    ],
  };
}
export async function modelTurn(
  _provider: string,
  messages: Message[],
  tools: ToolDefinition[],
): Promise<AssistantTurn> {
  window.dispatchEvent(
    new CustomEvent("qa-notebook-send", {
      detail: structuredClone({ messages, tools }),
    }),
  );
  const last = messages.at(-1)!;
  const result = (id: string) =>
    JSON.parse(
      String(
        messages.find((m) => m.role === "tool" && m.tool_call_id === id)
          ?.content,
      ),
    );
  if (last.role === "user") {
    if (last.content === "Consulta el índice sin compartir.")
      return call("denied", "list_documents", {});
    if (last.content === "Prepara la memoria de acabados del salón.")
      return call("scene", "get_scene", {});
    return text("Podemos seguir con la distribución.");
  }
  switch (last.tool_call_id) {
    case "denied":
      if (!result("denied").error)
        throw Error("El índice privado llegó sin permiso");
      return text("No se ha compartido el cuaderno.");
    case "scene":
      return call("index", "list_documents", {});
    case "index":
      return call("source", "read_document", { id: result("index")[0].id });
    case "source": {
      const source = result("source");
      if (!source.body.includes("MARFIL-27"))
        throw Error("No se recibió la referencia autorizada");
      return call("draft", "edit_scene", {
        revision: result("scene").revision,
        operations: [
          {
            type: "write_document",
            kind: "report",
            title: "Memoria de acabados",
            studio: "Estudio Serena",
            recipient: "Propiedad del salón",
            accent: "#496550",
            body:
              "Criterios del encargo\n" +
              source.body +
              "\n\nDistribución\nMantener el paso entre el sofá, la mesa baja y la entrada. Comprobar el giro de la hoja antes de confirmar la profundidad del aparador.\n\nAcabados y muestras\nComparar el lino y el terciopelo junto al suelo de roble. Revisar la textura a contraluz y con la lámpara encendida.\n\nPróxima revisión\nLa propiedad confirmará la muestra textil y el estudio cotejará la cantidad elegida con el presupuesto.",
          },
        ],
      });
    }
    case "draft":
      if (!result("draft").applied) throw Error("La memoria no se aplicó.");
      return text("La memoria está disponible para su revisión.");
    default:
      throw Error("Resultado de prueba inesperado.");
  }
}
