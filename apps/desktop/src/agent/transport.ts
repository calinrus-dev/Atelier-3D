import { invoke } from "../backend";

export type JsonObject = Record<string, unknown>;
export interface Connection {
  id: string;
  kind: "provider" | "mcp";
  name: string;
  endpoint: string;
  model?: string;
  hasSecret: boolean;
}
export type ModelRecipient = Pick<Connection, "endpoint" | "model">;
export type ConnectionInput = Omit<Connection, "hasSecret"> & {
  secret?: string;
};
export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}
export interface Message {
  role: "system" | "user" | "assistant" | "tool";
  content:
    | string
    | null
    | Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      >;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}
export interface ToolDefinition {
  type: "function";
  function: { name: string; description?: string; parameters: JsonObject };
}
export interface AssistantTurn {
  role: "assistant";
  content: string | null;
  tool_calls?: ToolCall[];
}
export interface McpTool {
  name: string;
  description?: string;
  inputSchema: JsonObject;
  annotations?: JsonObject;
}
export interface McpResult {
  content: Array<{ type: string; text?: string; [key: string]: unknown }>;
  structuredContent?: JsonObject;
  isError?: boolean;
}
export const getAgentStatus = () =>
  invoke<{ installed: boolean; installable: boolean }>("agent_status");
export const installAgent = () => invoke<boolean>("agent_install");
export const uninstallAgent = () => invoke<void>("agent_uninstall");
export const listConnections = () => invoke<Connection[]>("agent_connections");
export const saveConnection = (connection: ConnectionInput) =>
  invoke<void>("agent_save_connection", { connection });
export const deleteConnection = (id: string) =>
  invoke<void>("agent_delete_connection", { id });

async function request<T>(
  id: string,
  operation: string,
  payload: JsonObject,
  signal?: AbortSignal,
  recipient?: ModelRecipient,
): Promise<T> {
  signal?.throwIfAborted();
  const taskId = crypto.randomUUID();
  const cancel = () => {
    void invoke("agent_cancel", { taskId }).catch(() => undefined);
  };
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    const result = await invoke<T>("agent_request", {
      taskId,
      id,
      operation,
      payload,
      recipient,
    });
    signal?.throwIfAborted();
    return result;
  } catch (error) {
    signal?.throwIfAborted();
    throw error;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}
export const modelTurn = (
  providerId: string,
  messages: Message[],
  tools: ToolDefinition[],
  signal?: AbortSignal,
  recipient?: ModelRecipient,
) =>
  request<AssistantTurn>(
    providerId,
    "model",
    { messages, tools },
    signal,
    recipient,
  );
export const listMcpTools = (serverId: string, signal?: AbortSignal) =>
  request<McpTool[]>(serverId, "mcpList", {}, signal);
export const callMcpTool = (
  serverId: string,
  name: string,
  args: JsonObject,
  signal?: AbortSignal,
) => request<McpResult>(serverId, "mcpCall", { name, arguments: args }, signal);
