import type {
  AssistantTurn,
  Message,
} from "../../apps/desktop/src/agent/transport";
export * from "./agent-transport";
export async function modelTurn(
  _provider: string,
  messages: Message[],
): Promise<AssistantTurn> {
  const tool = (name: string, args: unknown): AssistantTurn => ({
    role: "assistant",
    content: null,
    tool_calls: [
      {
        id: name,
        type: "function",
        function: { name, arguments: JSON.stringify(args) },
      },
    ],
  });
  const last = messages.at(-1)!;
  if (last.role === "user") return tool("get_scene", {});
  const output = JSON.parse(String(last.content));
  if (last.tool_call_id === "get_scene")
    return tool("edit_scene", {
      revision: output.revision,
      operations: [
        {
          type: "create_room",
          alias: "salon",
          name: "Sala de trabajo",
          width: 6,
          depth: 5,
          height: 4.5,
          position: [0, 0, 0],
        },
        {
          type: "edit_measurement",
          edit: {
            action: "insert",
            name: "Ancho de prueba",
            projection: "plan",
            unit: "cm",
            offset: 0.3,
            a: { point: [0, 0, 0], nodeId: "@salon" },
            b: { point: [3, 4, 0], nodeId: "@salon" },
          },
        },
        {
          type: "set_solar_study",
          study: {
            latitude: 40.4168,
            longitude: -3.7038,
            date: "2026-06-21",
            time: "14:00",
            utcOffsetMinutes: 120,
            northDegrees: 15,
            ground: true,
          },
        },
      ],
    });
  if (!output.applied) throw Error(String(last.content));
  return {
    role: "assistant",
    content: "He aplicado la cota y el estudio solar.",
  };
}
