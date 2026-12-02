import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import path from "node:path";

// Run against the same executable installed by the desktop host.
const executable = path.resolve(
  process.argv[2] ?? "apps/desktop/src-tauri/target/debug/atelier-agent.exe",
);
const token = "atelier-qa-loopback";
const delayed = Promise.withResolvers();
const sessions = new Map();
let sessionCount = 0;
let answeredPings = 0;
const handles = new Set();
const tools = [
  {
    type: "function",
    function: {
      name: "get_scene",
      description: "Leer escena",
      parameters: { type: "object", properties: {} },
    },
  },
];
const tool = (name) => ({
  name,
  description: name,
  inputSchema: { type: "object", properties: {} },
});

function reply(res, status, value, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(value === undefined ? undefined : JSON.stringify(value));
}
function rpc(res, id, result, asEvents = false, pingId) {
  const response = { jsonrpc: "2.0", id, result };
  if (!asEvents) return reply(res, 200, response);
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  if (pingId) {
    const ping = { jsonrpc: "2.0", id: pingId, method: "ping" };
    res.write("event: message\r\ndata: " + JSON.stringify(ping) + "\r\n\r\n");
  }
  res.end("event: message\r\ndata: " + JSON.stringify(response) + "\r\n\r\n");
}
function model(req, res, body) {
  assert.equal(req.method, "POST");
  assert.equal(body.model, "fixture");
  const last = body.messages.at(-1);
  if (last.content === "Fallo de prueba")
    return reply(res, 503, { error: { message: "Indisponible" } });
  if (last.content === "Espera de prueba") {
    delayed.resolve();
    return;
  }
  assert.deepEqual(body.tools, tools);
  const message =
    last.role === "tool"
      ? { role: "assistant", content: "Se ha leído la escena." }
      : {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id: "scene-1",
              type: "function",
              function: { name: "get_scene", arguments: "{}" },
            },
          ],
        };
  if (last.role === "tool") {
    assert.equal(last.tool_call_id, "scene-1");
    assert.equal(body.messages.at(-2).tool_calls[0].id, "scene-1");
  }
  reply(res, 200, {
    id: "qa",
    object: "chat.completion",
    created: 1,
    model: "fixture",
    choices: [
      {
        index: 0,
        message,
        finish_reason: message.tool_calls ? "tool_calls" : "stop",
      },
    ],
  });
}
function mcp(req, res, body) {
  const sessionId = req.headers["mcp-session-id"];
  if (req.method === "DELETE") {
    assert(sessions.delete(sessionId), "Sesión MCP desconocida al cerrar");
    res.writeHead(204).end();
    return;
  }
  assert.equal(req.method, "POST");
  if (body.method === "initialize") {
    const protocolVersion = body.params.protocolVersion;
    const id = "qa-" + ++sessionCount;
    sessions.set(id, { protocolVersion, ready: false });
    return reply(
      res,
      200,
      {
        jsonrpc: "2.0",
        id: body.id,
        result: {
          protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: "atelier-qa", version: "1" },
        },
      },
      { "Mcp-Session-Id": id },
    );
  }
  const session = sessions.get(sessionId);
  assert(session, "Falta la sesión negociada");
  assert.equal(req.headers["mcp-protocol-version"], session.protocolVersion);
  if (body.method === "notifications/initialized") {
    session.ready = true;
    res.writeHead(202).end();
    return;
  }
  assert(session.ready, "Falta la notificación initialized");
  if (session.pingId && body.id === session.pingId) {
    assert.deepEqual(body, { jsonrpc: "2.0", id: session.pingId, result: {} });
    answeredPings++;
    delete session.pingId;
    res.writeHead(202).end();
    return;
  }
  if (body.method === "tools/list") {
    if (!body.params?.cursor)
      return rpc(res, body.id, {
        tools: [tool("piedra")],
        nextCursor: "segunda",
      });
    assert.equal(body.params.cursor, "segunda");
    session.pingId = "ping-" + sessionId;
    return rpc(res, body.id, { tools: [tool("madera")] }, true, session.pingId);
  }
  assert.equal(body.method, "tools/call");
  if (body.params.name === "fallo") {
    return rpc(res, body.id, {
      content: [{ type: "text", text: "Muestra agotada" }],
      isError: true,
    });
  }
  assert.equal(body.params.name, "madera");
  assert.deepEqual(body.params.arguments, { coleccion: "roble" });
  return rpc(
    res,
    body.id,
    { content: [{ type: "text", text: "Muestra Roble" }] },
    true,
  );
}
const server = createServer(async (req, res) => {
  try {
    assert.equal(req.headers.authorization, "Bearer " + token);
    const parts = [];
    for await (const part of req) parts.push(part);
    const body = parts.length
      ? JSON.parse(Buffer.concat(parts).toString("utf8"))
      : {};
    if (req.url === "/v1/chat/completions") return model(req, res, body);
    assert.equal(req.url, "/mcp");
    mcp(req, res, body);
  } catch (error) {
    console.error("Fallo del protocolo de prueba:", error.message);
    reply(res, 400, { error: "Solicitud incompatible con la prueba" });
  }
});

function launch(request) {
  const proc = spawn(executable, [], {
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
    timeout: 20000,
  });
  handles.add(proc);
  let stdout = "";
  let stderr = "";
  proc.stdout.setEncoding("utf8").on("data", (chunk) => (stdout += chunk));
  proc.stderr.setEncoding("utf8").on("data", (chunk) => (stderr += chunk));
  const finished = new Promise((resolve, reject) => {
    proc.once("error", reject);
    proc.once("close", (code, signal) => {
      handles.delete(proc);
      resolve({ code, signal, stdout, stderr });
    });
  });
  proc.stdin.end(JSON.stringify(request));
  return { proc, finished };
}
async function exchange(request) {
  const { stdout, stderr } = await launch(request).finished;
  assert(
    !stdout.includes(token) && !stderr.includes(token),
    "La respuesta expuso la credencial de la prueba",
  );
  return JSON.parse(stdout);
}
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
try {
  const base = "http://127.0.0.1:" + server.address().port;
  const request = (messages) => ({
    version: 1,
    operation: "model",
    endpoint: base + "/v1/chat/completions",
    secret: token,
    model: "fixture",
    payload: { messages, tools },
  });
  const prompt = { role: "user", content: "Lee la escena" };
  const first = await exchange(request([prompt]));
  assert.equal(first.ok, true, first.error);
  assert.equal(first.result.tool_calls[0].function.name, "get_scene");
  const second = await exchange(
    request([
      prompt,
      first.result,
      { role: "tool", tool_call_id: "scene-1", content: '{"revision":"r1"}' },
    ]),
  );
  assert.equal(second.result.content, "Se ha leído la escena.");
  assert.equal(
    (await exchange(request([{ role: "user", content: "Fallo de prueba" }])))
      .ok,
    false,
  );
  const slow = launch(request([{ role: "user", content: "Espera de prueba" }]));
  await Promise.race([
    delayed.promise,
    slow.finished.then(() => {
      throw Error("El proceso terminó antes de cancelar");
    }),
  ]);
  slow.proc.kill();
  await slow.finished;
  assert.equal((await exchange(request([prompt]))).ok, true);

  const external = (operation, payload) => ({
    version: 1,
    operation,
    endpoint: base + "/mcp",
    secret: token,
    payload,
  });
  const list = await exchange(external("mcpList", {}));
  assert.equal(list.ok, true, list.error);
  assert.deepEqual(
    list.result.map((t) => t.name),
    ["piedra", "madera"],
  );
  const call = await exchange(
    external("mcpCall", { name: "madera", arguments: { coleccion: "roble" } }),
  );
  assert.equal(call.ok, true, call.error);
  assert.equal(call.result.content[0].text, "Muestra Roble");
  const failedTool = await exchange(
    external("mcpCall", { name: "fallo", arguments: {} }),
  );
  assert.equal(failedTool.ok, true, failedTool.error);
  assert.equal(failedTool.result.isError, true);
  assert.equal(sessions.size, 0, "Quedaron sesiones MCP abiertas");
  assert.equal(
    answeredPings,
    1,
    "El agente no respondió al ping de la sesión MCP",
  );
  console.log(
    "Plugin verificado: conversación con herramientas, error HTTP, cancelación, recuperación, paginación MCP, JSON, SSE y cierre de sesiones.",
  );
} finally {
  for (const proc of handles) proc.kill();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
