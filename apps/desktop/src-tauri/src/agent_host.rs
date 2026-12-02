use crate::{
    agent_protocol::{endpoint, Request, Result, INPUT_LIMIT, OUTPUT_LIMIT},
    license_platform, AppState,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    os::windows::{
        fs::{MetadataExt, OpenOptionsExt},
        process::CommandExt,
    },
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};
use tauri::State;

const HASH: &str = env!("ATELIER_AGENT_SHA256");
const MAX_EXE: u64 = 64 * 1024 * 1024;
const MAX_CONFIG: usize = 512 * 1024;
const EXE: &str = "atelier-agent.exe";
#[derive(Default)]
pub(crate) struct AgentState {
    settings: Mutex<()>,
    tasks: Mutex<Tasks>,
}

#[derive(Default)]
struct Tasks {
    active: HashMap<String, Arc<AtomicBool>>,
    // Tauri may deliver a cancellation before the request has loaded its connection.
    early: HashMap<String, Instant>,
}
impl Tasks {
    fn start(&mut self, id: &str) -> Result<Arc<AtomicBool>> {
        self.early
            .retain(|_, t| t.elapsed() < Duration::from_secs(75));
        if self.early.remove(id).is_some() {
            return Err("Operación cancelada".into());
        }
        if self.active.len() >= 4 || self.active.contains_key(id) {
            return Err("Hay operaciones de agente en curso".into());
        }
        let flag = Arc::new(AtomicBool::new(false));
        self.active.insert(id.to_owned(), flag.clone());
        Ok(flag)
    }

    fn cancel(&mut self, id: String) {
        if let Some(task) = self.active.get(&id) {
            task.store(true, Ordering::Release);
        } else {
            self.early
                .retain(|_, t| t.elapsed() < Duration::from_secs(75));
            if self.early.len() < 64 {
                self.early.insert(id, Instant::now());
            }
        }
    }
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Connection {
    id: String,
    kind: String,
    name: String,
    endpoint: String,
    model: Option<String>,
    secret: Option<String>,
}
#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct ModelRecipient {
    endpoint: String,
    model: Option<String>,
}

fn check_recipient(connection: &Connection, expected: Option<&ModelRecipient>) -> Result<()> {
    if let Some(expected) = expected {
        if connection.kind != "provider"
            || connection.endpoint != expected.endpoint
            || connection.model != expected.model
        {
            return Err(
                "El destino del presupuesto ha cambiado. Selecciona de nuevo el proveedor.".into(),
            );
        }
    }
    Ok(())
}

fn folder(root: &Path) -> PathBuf {
    root.join("agent-extension")
}
fn valid_host_hash() -> bool {
    HASH.len() == 64 && HASH.bytes().all(|c| c.is_ascii_hexdigit())
}
fn config(root: &Path) -> Result<Vec<Connection>> {
    let path = folder(root).join("connections.dpapi");
    if !path.exists() {
        return Ok(Vec::new());
    }
    let bytes = read_file(&path, MAX_CONFIG as u64)?;
    let clear = license_platform::protect(&bytes, false)
        .map_err(|_| "Windows no pudo descifrar la configuración del agente")?;
    serde_json::from_slice(&clear).map_err(|_| "Configuración de conexiones inválida".into())
}
fn read_file(path: &Path, max: u64) -> Result<Vec<u8>> {
    let file = File::open(path).map_err(|_| "No se pudo abrir el archivo")?;
    let mut bytes = Vec::new();
    file.take(max + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "No se pudo leer el archivo")?;
    if bytes.len() as u64 > max {
        return Err("Archivo demasiado grande".into());
    }
    Ok(bytes)
}
fn replace(path: &Path, bytes: &[u8]) -> Result<()> {
    let dir = path.parent().ok_or("Directorio no válido")?;
    fs::create_dir_all(dir).map_err(|_| "No se pudo crear el directorio local del agente")?;
    let temp = dir.join(format!("{}.partial", uuid::Uuid::new_v4()));
    let result = (|| -> std::io::Result<()> {
        let mut file = File::create_new(&temp)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&temp, path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(temp);
    }
    result.map_err(|_| "No se pudo guardar el archivo local del agente".into())
}
fn write_config(root: &Path, connections: &[Connection]) -> Result<()> {
    let data = serde_json::to_vec(connections).map_err(|_| "Configuración inválida")?;
    let encrypted = license_platform::protect(&data, true)
        .map_err(|_| "Windows no pudo proteger la configuración del agente")?;
    if encrypted.len() > MAX_CONFIG {
        return Err("Configuración demasiado grande".into());
    }
    replace(&folder(root).join("connections.dpapi"), &encrypted)
}
fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 100
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
}
fn update(mut c: Connection, previous: Option<&Connection>) -> Result<Connection> {
    if !valid_id(&c.id)
        || !matches!(c.kind.as_str(), "provider" | "mcp")
        || c.name.trim().is_empty()
        || c.name.len() > 160
    {
        return Err("Datos de conexión inválidos".into());
    }
    c.endpoint = endpoint(c.endpoint.trim())?.to_string();
    c.name = c.name.trim().to_owned();
    if c.kind == "provider"
        && c.model
            .as_deref()
            .is_none_or(|m| m.trim().is_empty() || m.len() > 180)
    {
        return Err("Configura el identificador de modelo".into());
    }
    if c.kind == "mcp" {
        c.model = None;
    }
    if c.secret
        .as_ref()
        .is_some_and(|s| s.len() > 8192 || s.chars().any(char::is_control))
    {
        return Err("Credencial inválida".into());
    }
    if c.secret.is_none() {
        c.secret = previous
            .filter(|p| p.endpoint == c.endpoint && p.kind == c.kind)
            .and_then(|p| p.secret.clone());
    }
    c.secret = c.secret.filter(|s| !s.is_empty());
    Ok(c)
}
fn visible(c: Connection) -> Value {
    let mut data = json!({"id":c.id,"kind":c.kind,"name":c.name,"endpoint":c.endpoint,"hasSecret":c.secret.is_some()});
    if let Some(model) = c.model {
        data["model"] = json!(model);
    }
    data
}
fn checked_exe(root: &Path) -> Result<(PathBuf, File, File)> {
    if !valid_host_hash() {
        return Err("Este editor no incluye la huella de un complemento compatible".into());
    }
    checked_image(root, HASH)
}
fn checked_image(root: &Path, expected: &str) -> Result<(PathBuf, File, File)> {
    let dir = folder(root);
    if fs::symlink_metadata(&dir)
        .map_err(|_| "Instala el complemento de agente")?
        .file_attributes()
        & 0x400
        != 0
    {
        return Err("Directorio del complemento no válido".into());
    }
    // Keep the directory and image open without delete/write sharing while
    // checking and spawning. CreateProcess must open the same verified file.
    let directory = OpenOptions::new()
        .read(true)
        .share_mode(3)
        .custom_flags(0x0200_0000)
        .open(&dir)
        .map_err(|_| "Directorio del complemento no disponible")?;
    let path = dir
        .canonicalize()
        .map_err(|_| "Ruta del complemento inválida")?
        .join(EXE);
    if fs::symlink_metadata(&path)
        .map_err(|_| "Instala el complemento de agente")?
        .file_attributes()
        & 0x400
        != 0
    {
        return Err("Ruta del complemento no válida".into());
    }
    let mut lock = OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(&path)
        .map_err(|_| "No se pudo comprobar el complemento")?;
    let mut hash = Sha256::new();
    let len = std::io::copy(&mut (&mut lock).take(MAX_EXE + 1), &mut hash)
        .map_err(|_| "No se pudo comprobar el complemento")?;
    if len == 0 || len > MAX_EXE || format!("{:x}", hash.finalize()) != expected {
        return Err("El complemento no coincide con la huella de esta versión del editor".into());
    }
    Ok((path, lock, directory))
}
#[tauri::command]
pub(crate) async fn agent_status(s: State<'_, AppState>) -> Result<Value> {
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(
        move || json!({"installed":checked_exe(&root).is_ok(),"installable":valid_host_hash()}),
    )
    .await
    .map_err(|_| "No se pudo consultar el complemento".into())
}
#[tauri::command]
pub(crate) async fn agent_install(s: State<'_, AppState>) -> Result<bool> {
    s.require_license()?;
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || {
        if !valid_host_hash() {
            return Err("Este editor no incluye la huella de un complemento compatible".into());
        }
        let Some(path) = rfd::FileDialog::new()
            .add_filter("Complemento oficial de Atelier", &["exe"])
            .pick_file()
        else {
            return Ok(false);
        };
        let bytes = read_file(&path, MAX_EXE)?;
        if format!("{:x}", Sha256::digest(&bytes)) != HASH {
            return Err("El archivo no es el complemento oficial de esta versión".into());
        }
        replace(&folder(&root).join(EXE), &bytes)?;
        Ok(true)
    })
    .await
    .map_err(|_| "No se pudo instalar el complemento")?
}
#[tauri::command]
pub(crate) fn agent_uninstall(s: State<AppState>) -> Result<()> {
    s.require_license()?;
    match fs::remove_file(folder(&s.root).join(EXE)) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(_) => Err("No se pudo retirar el complemento; cierra las operaciones activas".into()),
    }
}
#[tauri::command]
pub(crate) fn agent_connections(
    s: State<AppState>,
    agent: State<AgentState>,
) -> Result<Vec<Value>> {
    s.require_license()?;
    let _guard = agent
        .settings
        .lock()
        .map_err(|_| "Configuración no disponible")?;
    Ok(config(&s.root)?.into_iter().map(visible).collect())
}
#[tauri::command]
pub(crate) fn agent_save_connection(
    s: State<AppState>,
    agent: State<AgentState>,
    connection: Connection,
) -> Result<()> {
    s.require_license()?;
    let _guard = agent
        .settings
        .lock()
        .map_err(|_| "Configuración no disponible")?;
    let mut data = config(&s.root)?;
    let i = data.iter().position(|c| c.id == connection.id);
    let new = update(connection, i.map(|i| &data[i]))?;
    if let Some(i) = i {
        data[i] = new;
    } else if data.len() < 64 {
        data.push(new);
    } else {
        return Err("Demasiadas conexiones".into());
    }
    write_config(&s.root, &data)
}
#[tauri::command]
pub(crate) fn agent_delete_connection(
    s: State<AppState>,
    agent: State<AgentState>,
    id: String,
) -> Result<()> {
    s.require_license()?;
    let _guard = agent
        .settings
        .lock()
        .map_err(|_| "Configuración no disponible")?;
    let mut data = config(&s.root)?;
    data.retain(|c| c.id != id);
    write_config(&s.root, &data)
}
#[tauri::command]
pub(crate) fn agent_cancel(agent: State<AgentState>, task_id: String) -> Result<()> {
    if uuid::Uuid::parse_str(&task_id).is_err() {
        return Err("Identificador de petición inválido".into());
    }
    agent
        .tasks
        .lock()
        .map_err(|_| "Agente no disponible")?
        .cancel(task_id);
    Ok(())
}
fn run_child(root: &Path, request: &Request, cancel: &AtomicBool) -> Result<Value> {
    let input = serde_json::to_vec(request).map_err(|_| "Petición inválida")?;
    if input.len() > INPUT_LIMIT {
        return Err("Petición demasiado grande".into());
    }
    let (path, _image, _directory) = checked_exe(root)?;
    if cancel.load(Ordering::Acquire) {
        return Err("Operación cancelada".into());
    }
    let mut child = Command::new(path)
        .creation_flags(0x0800_0000)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| "No se pudo iniciar el complemento")?;
    let mut stdin = child.stdin.take().ok_or("Canal de entrada no disponible")?;
    let stdout = child.stdout.take().ok_or("Canal de salida no disponible")?;
    let writer = thread::spawn(move || stdin.write_all(&input));
    let reader = thread::spawn(move || {
        let mut bytes = Vec::new();
        stdout
            .take(OUTPUT_LIMIT as u64 + 1)
            .read_to_end(&mut bytes)
            .map(|_| bytes)
    });
    let deadline = Instant::now() + Duration::from_secs(75);
    let status = loop {
        if cancel.load(Ordering::Acquire) || Instant::now() >= deadline {
            let _ = child.kill();
            let _ = child.wait();
            break Err(if cancel.load(Ordering::Acquire) {
                "Operación cancelada"
            } else {
                "El complemento superó el tiempo máximo"
            });
        }
        match child.try_wait() {
            Ok(Some(s)) if s.success() => break Ok(()),
            Ok(Some(_)) => break Err("El complemento no terminó correctamente"),
            Ok(None) => thread::sleep(Duration::from_millis(30)),
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                break Err("No se pudo esperar al complemento");
            }
        }
    };
    let wrote = writer.join();
    let output = reader.join();
    status?;
    wrote
        .map_err(|_| "Canal de entrada interrumpido")?
        .map_err(|_| "Canal de entrada interrumpido")?;
    let bytes = output
        .map_err(|_| "Canal de salida interrumpido")?
        .map_err(|_| "Canal de salida interrumpido")?;
    if bytes.len() > OUTPUT_LIMIT {
        return Err("Respuesta demasiado grande".into());
    }
    let value: Value =
        serde_json::from_slice(&bytes).map_err(|_| "Respuesta del complemento inválida")?;
    if value["ok"] == true {
        value
            .get("result")
            .cloned()
            .ok_or_else(|| "Respuesta sin resultado".into())
    } else {
        Err(value["error"]
            .as_str()
            .unwrap_or("El complemento no pudo completar la petición")
            .chars()
            .take(500)
            .collect())
    }
}
#[tauri::command]
pub(crate) async fn agent_request(
    s: State<'_, AppState>,
    agent: State<'_, AgentState>,
    id: String,
    task_id: String,
    operation: String,
    payload: Value,
    recipient: Option<ModelRecipient>,
) -> Result<Value> {
    s.require_license()?;
    if uuid::Uuid::parse_str(&task_id).is_err() {
        return Err("Identificador de petición inválido".into());
    }
    let c = {
        let _guard = agent
            .settings
            .lock()
            .map_err(|_| "Configuración no disponible")?;
        config(&s.root)?
            .into_iter()
            .find(|c| c.id == id)
            .ok_or("Conexión no configurada")?
    };
    if !matches!(
        (c.kind.as_str(), operation.as_str()),
        ("provider", "model") | ("mcp", "mcpList" | "mcpCall")
    ) {
        return Err("La operación no corresponde a esta conexión".into());
    }
    check_recipient(&c, recipient.as_ref())?;
    let request = Request {
        version: 1,
        endpoint: c.endpoint,
        secret: c.secret,
        model: c.model,
        operation,
        payload,
    };
    let root = s.root.clone();
    let flag = agent
        .tasks
        .lock()
        .map_err(|_| "Agente no disponible")?
        .start(&task_id)?;
    let result =
        tauri::async_runtime::spawn_blocking(move || run_child(&root, &request, &flag)).await;
    agent
        .tasks
        .lock()
        .map_err(|_| "Agente no disponible")?
        .active
        .remove(&task_id);
    result.map_err(|_| "No se pudo completar la petición")?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn commercial_consent_stays_with_its_original_provider_and_model() {
        let mut connection = Connection {
            id: "provider".into(),
            kind: "provider".into(),
            name: "Studio".into(),
            endpoint: "https://one.example.test/chat".into(),
            model: Some("A".into()),
            secret: None,
        };
        let recipient = ModelRecipient {
            endpoint: connection.endpoint.clone(),
            model: connection.model.clone(),
        };
        assert!(check_recipient(&connection, Some(&recipient)).is_ok());
        connection.model = Some("B".into());
        assert!(check_recipient(&connection, Some(&recipient)).is_err());
        connection.model = recipient.model.clone();
        connection.endpoint = "https://two.example.test/chat".into();
        assert!(check_recipient(&connection, Some(&recipient)).is_err());
        assert!(check_recipient(&connection, None).is_ok());
    }
    #[test]
    fn cancelling_before_or_after_registration_stops_the_request() {
        let mut tasks = Tasks::default();
        tasks.cancel("first".into());
        assert!(tasks.start("first").is_err());
        let flag = tasks.start("second").unwrap();
        assert!(tasks.start("second").is_err());
        tasks.cancel("second".into());
        assert!(flag.load(Ordering::Acquire));
    }

    #[test]
    fn verified_image_remains_locked_and_changes_invalidate_its_digest() {
        let dir = tempfile::tempdir().unwrap();
        let path = folder(dir.path()).join(EXE);
        let bytes = b"fixture";
        replace(&path, bytes).unwrap();
        let digest = format!("{:x}", Sha256::digest(bytes));
        let guards = checked_image(dir.path(), &digest).unwrap();
        assert!(fs::write(&path, b"changed").is_err());
        assert!(fs::remove_file(&path).is_err());
        drop(guards);
        fs::write(&path, b"changed").unwrap();
        assert!(checked_image(dir.path(), &digest).is_err());
    }

    #[test]
    fn credentials_are_user_encrypted_write_only_and_bound_to_the_endpoint() {
        let dir = tempfile::tempdir().unwrap();
        let c = Connection {
            id: "one".into(),
            kind: "provider".into(),
            name: "Modelo".into(),
            endpoint: "https://example.test/v1/chat/completions".into(),
            model: Some("demo".into()),
            secret: Some("only-an-inert-unit-test-marker".into()),
        };
        let original = update(c, None).unwrap();
        let marker = original.secret.as_deref().unwrap();
        write_config(dir.path(), std::slice::from_ref(&original)).unwrap();
        let bytes = fs::read(folder(dir.path()).join("connections.dpapi")).unwrap();
        assert!(!bytes.windows(marker.len()).any(|s| s == marker.as_bytes()));
        let loaded = config(dir.path()).unwrap().remove(0);
        assert_eq!(loaded.secret, original.secret);
        assert_eq!(visible(loaded.clone())["hasSecret"], true);
        assert!(visible(loaded.clone()).get("secret").is_none());
        let mut edited = Connection {
            secret: None,
            ..loaded.clone()
        };
        assert_eq!(
            update(edited.clone(), Some(&loaded)).unwrap().secret,
            original.secret
        );
        edited.endpoint = "https://different.test/v1/chat/completions".into();
        assert!(update(edited.clone(), Some(&loaded))
            .unwrap()
            .secret
            .is_none());
        edited.endpoint = loaded.endpoint.clone();
        edited.secret = Some(String::new());
        assert!(update(edited, Some(&loaded)).unwrap().secret.is_none());
    }
}
