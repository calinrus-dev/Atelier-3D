mod agent_protocol;
use agent_protocol::{endpoint, Request, Result, INPUT_LIMIT, OUTPUT_LIMIT};
use base64::{engine::general_purpose::STANDARD, Engine};
use reqwest::blocking::{Client, RequestBuilder, Response};
use serde_json::{json, Value};
use std::io::{self, BufRead, BufReader, Read};
use std::time::{Duration, Instant};
use url::Url;

const VERSIONS: [&str; 3] = ["2025-11-25", "2025-06-18", "2025-03-26"];
struct Remote {
    http: Client,
    url: Url,
    token: Option<String>,
    deadline: Instant,
    session: Option<String>,
    version: Option<String>,
}

fn bounded_json(reader: impl Read) -> Result<Value> {
    let mut bytes = Vec::new();
    reader
        .take(OUTPUT_LIMIT as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "No se pudo leer la respuesta")?;
    if bytes.len() > OUTPUT_LIMIT {
        return Err("Respuesta demasiado grande".into());
    }
    serde_json::from_slice(&bytes).map_err(|_| "Respuesta JSON inválida".into())
}
fn rpc_result(message: Value, id: u64) -> Result<Option<Value>> {
    if message["method"].is_string() || message["id"].as_u64() != Some(id) {
        return Ok(None);
    }
    if message["jsonrpc"] != "2.0" {
        return Err("Versión JSON-RPC inesperada".into());
    }
    if let Some(error) = message.get("error") {
        return Err(format!(
            "El servidor MCP devolvió un error JSON-RPC ({})",
            error["code"].as_i64().unwrap_or(-1)
        ));
    }
    message
        .get("result")
        .cloned()
        .map(Some)
        .ok_or_else(|| "Respuesta MCP sin resultado".into())
}
fn read_rpc(response: Response, id: u64, reply: impl Fn(&Value) -> Result<()>) -> Result<Value> {
    let media = response
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    if media == "application/json" {
        return rpc_result(bounded_json(response)?, id)?
            .ok_or_else(|| "Respuesta MCP de otra petición".into());
    }
    if media != "text/event-stream" {
        return Err("Formato de respuesta MCP incompatible".into());
    }
    let mut reader = BufReader::new(response.take(OUTPUT_LIMIT as u64 + 1));
    let mut line = String::new();
    let mut event = String::new();
    let mut read = 0;
    loop {
        line.clear();
        let n = reader
            .read_line(&mut line)
            .map_err(|_| "No se pudo leer el flujo MCP")?;
        read += n;
        if read > OUTPUT_LIMIT {
            return Err("Respuesta MCP demasiado grande".into());
        }
        let field = line.trim_end_matches(['\r', '\n']);
        if field.is_empty() && !event.is_empty() {
            let value: Value = serde_json::from_str(&event).map_err(|_| "Evento MCP inválido")?;
            if value["method"].is_string() && !value["id"].is_null() {
                reply(&value)?;
            } else if let Some(value) = rpc_result(value, id)? {
                return Ok(value);
            }
            event.clear();
        } else if let Some(data) = field.strip_prefix("data:") {
            event.push_str(data.strip_prefix(' ').unwrap_or(data));
            event.push('\n');
        }
        if n == 0 {
            return Err("El flujo MCP terminó sin respuesta".into());
        }
    }
}
impl Remote {
    fn headers(&self, mut req: RequestBuilder) -> Result<RequestBuilder> {
        let remaining = self
            .deadline
            .checked_duration_since(Instant::now())
            .ok_or("Se agotó el tiempo de la petición")?;
        req = req.timeout(remaining.min(Duration::from_secs(60)));
        if let Some(token) = &self.token {
            req = req.bearer_auth(token);
        }
        if let Some(session) = &self.session {
            req = req.header("Mcp-Session-Id", session);
        }
        if let Some(version) = &self.version {
            req = req.header("MCP-Protocol-Version", version);
        }
        Ok(req)
    }
    fn post(&self, body: &Value, mcp: bool) -> Result<Response> {
        let accept = if mcp {
            "application/json, text/event-stream"
        } else {
            "application/json"
        };
        let response = self
            .headers(self.http.post(self.url.clone()))?
            .header("accept", accept)
            .json(body)
            .send()
            .map_err(|_| "No se pudo conectar con el servicio dentro del plazo")?;
        if !response.status().is_success() {
            return Err(format!(
                "El servicio devolvió HTTP {}",
                response.status().as_u16()
            ));
        }
        Ok(response)
    }
    fn rpc(&self, id: u64, method: &str, params: Value) -> Result<Value> {
        let response = self.post(
            &json!({"jsonrpc":"2.0","id":id,"method":method,"params":params}),
            true,
        )?;
        read_rpc(response, id, |request| self.reply(request))
    }
    fn reply(&self, request: &Value) -> Result<()> {
        let id = &request["id"];
        if request["jsonrpc"] != "2.0" || !(id.is_string() || id.is_number()) {
            return Err("Petición JSON-RPC del servidor inválida".into());
        }
        let body = if request["method"] == "ping" {
            json!({"jsonrpc":"2.0","id":id,"result":{}})
        } else {
            json!({"jsonrpc":"2.0","id":id,"error":{"code":-32601,"message":"Method not found"}})
        };
        if self.post(&body, true)?.status().as_u16() != 202 {
            return Err("El servidor MCP no confirmó la respuesta del cliente".into());
        }
        Ok(())
    }
    fn initialize(&mut self) -> Result<()> {
        let response = self.post(&json!({"jsonrpc":"2.0","id":1,"method":"initialize","params":{
            "protocolVersion": VERSIONS[0], "capabilities":{}, "clientInfo":{"name":"atelier-agent","version":env!("CARGO_PKG_VERSION")}
        }}),true)?;
        self.session = response
            .headers()
            .get("Mcp-Session-Id")
            .map(|v| {
                let s = v
                    .to_str()
                    .map_err(|_| "Identificador de sesión MCP inválido")?;
                if s.is_empty() || s.len() > 512 || !s.bytes().all(|b| b.is_ascii_graphic()) {
                    return Err("Identificador de sesión MCP inválido");
                }
                Ok(s.to_owned())
            })
            .transpose()?;
        let result = read_rpc(response, 1, |request| self.reply(request))?;
        let version = result["protocolVersion"]
            .as_str()
            .ok_or("El servidor no ha negociado la versión MCP")?;
        if !VERSIONS.contains(&version) || !result["capabilities"]["tools"].is_object() {
            return Err("Versión MCP o capacidad de herramientas incompatible".into());
        }
        self.version = Some(version.to_owned());
        let response = self.post(
            &json!({"jsonrpc":"2.0","method":"notifications/initialized"}),
            true,
        )?;
        if response.status().as_u16() != 202 {
            return Err("El servidor MCP no confirmó la inicialización".into());
        }
        Ok(())
    }
    fn list(&self) -> Result<Value> {
        let mut tools = Vec::new();
        let mut cursor: Option<String> = None;
        let mut names = std::collections::HashSet::new();
        for id in 2..34 {
            let params = cursor
                .as_ref()
                .map(|c| json!({"cursor":c}))
                .unwrap_or_else(|| json!({}));
            let page = self.rpc(id, "tools/list", params)?;
            for tool in page["tools"]
                .as_array()
                .ok_or("Lista de herramientas MCP inválida")?
            {
                let name = tool["name"].as_str().ok_or("Herramienta MCP sin nombre")?;
                if name.is_empty()
                    || name.len() > 128
                    || !tool["inputSchema"].is_object()
                    || !names.insert(name.to_owned())
                    || tools.len() >= 1024
                {
                    return Err("Catálogo MCP inválido o demasiado grande".into());
                }
                tools.push(tool.clone());
            }
            cursor = page["nextCursor"].as_str().map(str::to_owned);
            if cursor.is_none() {
                return Ok(Value::Array(tools));
            }
        }
        Err("El catálogo MCP supera el límite de paginación".into())
    }
    fn mcp(&mut self, operation: &str, payload: &Value) -> Result<Value> {
        let result = (|| {
            self.initialize()?;
            if operation == "mcpList" {
                return self.list();
            }
            let name = payload["name"]
                .as_str()
                .filter(|n| !n.is_empty() && n.len() <= 128)
                .ok_or("Nombre de herramienta MCP inválido")?;
            if !payload["arguments"].is_object() {
                return Err("Argumentos MCP inválidos".into());
            }
            let result = self.rpc(
                2,
                "tools/call",
                json!({"name":name,"arguments":payload["arguments"]}),
            )?;
            if !result["content"].is_array() {
                return Err("Resultado MCP inválido".into());
            }
            Ok(result)
        })();
        if self.session.is_some() {
            if let Ok(req) = self.headers(self.http.delete(self.url.clone())) {
                let _ = req.timeout(Duration::from_secs(2)).send();
            }
        }
        result
    }
    fn model(&self, model: &str, payload: &Value) -> Result<Value> {
        let messages = payload["messages"]
            .as_array()
            .filter(|v| !v.is_empty() && v.len() <= 160)
            .ok_or("Historial de agente inválido")?;
        for m in messages {
            if !matches!(
                m["role"].as_str(),
                Some("system" | "assistant" | "user" | "tool")
            ) {
                return Err("Rol de mensaje inválido".into());
            }
            if let Some(parts) = m["content"].as_array() {
                for part in parts {
                    match part["type"].as_str() {
                        Some("text") if part["text"].is_string() => (),
                        Some("image_url") if m["role"] == "user" => {
                            let url = part["image_url"]["url"]
                                .as_str()
                                .ok_or("Adjunto de imagen inválido")?;
                            validate_image(url)?;
                        }
                        _ => return Err("Parte de mensaje no admitida".into()),
                    }
                }
            } else if !(m["content"].is_string()
                || m["role"] == "assistant" && m["content"].is_null())
            {
                return Err("Contenido de mensaje inválido".into());
            }
        }
        let tools = payload["tools"]
            .as_array()
            .filter(|v| v.len() <= 128)
            .ok_or("Catálogo de funciones inválido")?;
        let mut body = json!({"model":model,"messages":messages,"stream":false});
        if !tools.is_empty() {
            body["tools"] = Value::Array(tools.clone());
        }
        let response = bounded_json(self.post(&body, false)?)?;
        let message = &response["choices"][0]["message"];
        if message["role"] != "assistant"
            || !(message["content"].is_string() || message["content"].is_null())
        {
            return Err("El proveedor no devolvió un mensaje de asistente válido".into());
        }
        let mut answer = json!({"role":"assistant","content":message["content"]});
        if let Some(calls) = message.get("tool_calls").filter(|v| !v.is_null()) {
            let calls = calls
                .as_array()
                .filter(|c| c.len() <= 128)
                .ok_or("Lista de llamadas del proveedor inválida")?;
            for c in calls {
                if c["type"] != "function"
                    || c["id"].as_str().is_none_or(str::is_empty)
                    || c["function"]["name"].as_str().is_none_or(str::is_empty)
                    || !c["function"]["arguments"].is_string()
                {
                    return Err("Llamada de función del proveedor inválida".into());
                }
            }
            answer["tool_calls"] = Value::Array(calls.clone());
        }
        Ok(answer)
    }
}
fn validate_image(url: &str) -> Result<()> {
    let (encoded, signature): (&str, &[u8]) =
        if let Some(encoded) = url.strip_prefix("data:image/png;base64,") {
            (encoded, b"\x89PNG\r\n\x1a\n")
        } else if let Some(encoded) = url.strip_prefix("data:image/jpeg;base64,") {
            (encoded, &[0xff, 0xd8, 0xff])
        } else {
            return Err("Solo se admiten adjuntos PNG/JPEG locales".into());
        };
    if encoded.len() > 2_796_204 {
        return Err("Adjunto de imagen demasiado grande".into());
    }
    let image = STANDARD
        .decode(encoded)
        .map_err(|_| "Adjunto de imagen inválido")?;
    if !image.starts_with(signature) || image.len() > 2 * 1024 * 1024 {
        return Err("Adjunto de imagen inválido o demasiado grande".into());
    }
    Ok(())
}

fn run() -> Result<Value> {
    let mut bytes = Vec::new();
    io::stdin()
        .lock()
        .take(INPUT_LIMIT as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "No se pudo leer la petición")?;
    if bytes.len() > INPUT_LIMIT {
        return Err("Petición demasiado grande".into());
    }
    let r: Request =
        serde_json::from_slice(&bytes).map_err(|_| "Petición del complemento inválida")?;
    if r.version != 1 {
        return Err("Versión de transporte incompatible".into());
    }
    let http = Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(8))
        .build()
        .map_err(|_| "No se pudo iniciar el transporte HTTPS")?;
    let mut remote = Remote {
        http,
        url: endpoint(&r.endpoint)?,
        token: r.secret.filter(|s| !s.is_empty()),
        deadline: Instant::now() + Duration::from_secs(65),
        session: None,
        version: None,
    };
    match r.operation.as_str() {
        "model" => remote.model(
            r.model
                .as_deref()
                .filter(|m| !m.is_empty() && m.len() <= 180)
                .ok_or("Modelo no configurado")?,
            &r.payload,
        ),
        "mcpList" | "mcpCall" => remote.mcp(&r.operation, &r.payload),
        _ => Err("Operación de transporte desconocida".into()),
    }
}
fn main() {
    let value = match run() {
        Ok(result) => json!({"ok":true,"result":result}),
        Err(error) => json!({"ok":false,"error":error}),
    };
    let encoded = value.to_string();
    if encoded.len() > OUTPUT_LIMIT {
        println!("{{\"ok\":false,\"error\":\"Respuesta demasiado grande\"}}");
    } else {
        println!("{encoded}");
    }
}

#[cfg(test)]
mod tests {
    use super::validate_image;

    #[test]
    fn attachments_must_be_local_bounded_and_match_their_declared_type() {
        assert!(validate_image("data:image/png;base64,iVBORw0KGgo=").is_ok());
        assert!(validate_image("data:image/jpeg;base64,/9j/").is_ok());
        assert!(validate_image("https://example.test/preview.png").is_err());
        assert!(validate_image("data:image/png;base64,/9j/").is_err());
        assert!(validate_image("data:image/png;base64,invalid!").is_err());
        assert!(
            validate_image(&format!("data:image/png;base64,{}", "A".repeat(2_796_205))).is_err()
        );
    }
}
