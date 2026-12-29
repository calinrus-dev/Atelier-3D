#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#[cfg(windows)]
mod agent_host;
#[cfg(not(windows))]
#[path = "agent_host_unsupported.rs"]
mod agent_host;
#[cfg(windows)]
mod agent_protocol;
mod blender;
mod importer;
#[cfg(windows)]
mod license_platform;
#[cfg(not(windows))]
#[path = "license_platform_unsupported.rs"]
mod license_platform;
mod license_protocol;
mod licensing;
mod outputs;
mod photo_gpu_host;
mod recovery;
mod storage;
// `video::command` only mutates its builder on Windows.
#[cfg_attr(not(windows), allow(unused_mut))]
mod video;
mod vulkan_photo;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
};
use storage::{err, Result};
use tauri::{Emitter, Manager, State};
struct AppState {
    root: PathBuf,
    jobs: Mutex<HashMap<String, Arc<video::Job>>>,
    ffmpeg: Mutex<Option<PathBuf>>,
    preview: Mutex<Option<Arc<AtomicBool>>>,
    preview_url: Mutex<Option<String>>,
    external_preview: Mutex<Option<Arc<AtomicBool>>>,
    license_lock: Mutex<()>,
    dropped: Mutex<Option<PathBuf>>,
}
impl AppState {
    fn require_license(&self) -> Result<()> {
        let _guard = self.license_lock.lock().unwrap();
        licensing::require(&self.root)
    }
    fn release_preview(&self, flag: Arc<AtomicBool>) {
        let retained = self.external_preview.lock().unwrap();
        if !retained
            .as_ref()
            .is_some_and(|external| Arc::ptr_eq(external, &flag))
        {
            flag.store(true, Ordering::SeqCst);
        }
    }
}
#[tauri::command]
fn license_status(s: State<AppState>) -> Result<licensing::LicenseStatus> {
    let _guard = s.license_lock.lock().unwrap();
    licensing::status(&s.root)
}
#[tauri::command]
fn license_activate(s: State<AppState>, text: String) -> Result<licensing::LicenseStatus> {
    let _guard = s.license_lock.lock().unwrap();
    licensing::activate(&s.root, &text)
}
#[tauri::command]
async fn license_choose(s: State<'_, AppState>) -> Result<Option<licensing::LicenseStatus>> {
    let text = tauri::async_runtime::spawn_blocking(|| -> Result<Option<String>> {
        let Some(path) = rfd::FileDialog::new()
            .add_filter("Licencia Atelier", &["atelier-license"])
            .pick_file()
        else {
            return Ok(None);
        };
        if fs::metadata(&path).map_err(err)?.len() > 16384 {
            return Err("Archivo de licencia demasiado grande".into());
        }
        Ok(Some(fs::read_to_string(path).map_err(err)?))
    })
    .await
    .map_err(err)??;
    let _guard = s.license_lock.lock().unwrap();
    text.map(|t| licensing::activate(&s.root, &t)).transpose()
}
#[tauri::command]
fn output_list(s: State<AppState>) -> Result<Vec<Value>> {
    outputs::list(&s.root)
}
#[tauri::command]
fn output_record(s: State<AppState>, item: Value) -> Result<Value> {
    outputs::record(&s.root, item)
}
#[tauri::command]
fn output_rename(s: State<AppState>, id: String, name: String) -> Result<()> {
    outputs::update(&s.root, &id, &name)
}
#[tauri::command]
fn output_delete(s: State<AppState>, id: String) -> Result<()> {
    outputs::remove(&s.root, &id)
}
#[tauri::command]
fn output_deleted(s: State<AppState>) -> Result<Vec<Value>> {
    outputs::deleted(&s.root)
}
#[tauri::command]
fn output_restore(s: State<AppState>, archive_id: String) -> Result<Value> {
    outputs::restore(&s.root, &archive_id)
}
#[tauri::command]
fn output_preview(s: State<AppState>, id: String) -> Result<String> {
    *s.preview_url.lock().unwrap() = None;
    let (url, flag) = outputs::preview(&s.root, &id)?;
    if let Some(old) = s.preview.lock().unwrap().replace(flag) {
        s.release_preview(old);
    }
    Ok(url)
}
#[tauri::command]
async fn output_copy(s: State<'_, AppState>, id: String) -> Result<Option<String>> {
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || outputs::copy(&root, &id))
        .await
        .map_err(err)?
}
#[tauri::command]
async fn output_reconnect(s: State<'_, AppState>, id: String) -> Result<Option<Value>> {
    s.require_license()?;
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let item = outputs::get(&root, &id)?;
        let kind = item["kind"].as_str().ok_or("Formato ausente")?;
        if ["web", "frames"].contains(&kind) {
            return Err("Vuelve a exportar esta publicación o secuencia.".into());
        }
        let Some(path) = rfd::FileDialog::new()
            .set_title("Localizar archivo de exportación")
            .add_filter("Exportación", &[kind])
            .pick_file()
        else {
            return Ok(None);
        };
        outputs::reconnect(&root, &id, &path).map(Some)
    })
    .await
    .map_err(err)?
}
#[tauri::command]
fn catalogs_read(s: State<AppState>) -> Result<Value> {
    let path = s.root.join("catalogs.json");
    if !path.exists() {
        return Ok(json!([]));
    }
    serde_json::from_slice(&fs::read(path).map_err(err)?).map_err(err)
}
#[tauri::command]
fn catalogs_save(s: State<AppState>, catalogs: Value) -> Result<()> {
    s.require_license()?;
    let items = catalogs.as_array().ok_or("Catálogos inválidos")?;
    if items.len() > 200
        || items.iter().any(|c| {
            !c["id"].as_str().is_some_and(storage::valid_id)
                || c["name"]
                    .as_str()
                    .is_none_or(|s| s.is_empty() || s.len() > 300)
                || c["items"].as_array().is_none_or(|a| a.len() > 5000)
        })
    {
        return Err("Catálogos inválidos".into());
    }
    let bytes = serde_json::to_vec_pretty(&catalogs).map_err(err)?;
    if bytes.len() > 1024 * 1024 {
        return Err("Catálogos demasiado grandes".into());
    }
    storage::atomic(&s.root.join("catalogs.json"), &bytes)
}
#[tauri::command]
fn blender_start(s: State<AppState>, hash: String) -> Result<Value> {
    s.require_license()?;
    blender::start(&s.root, &hash)
}
#[tauri::command]
fn blender_result(s: State<AppState>, id: String) -> Result<tauri::ipc::Response> {
    s.require_license()?;
    Ok(tauri::ipc::Response::new(blender::result(&s.root, &id)?))
}
#[tauri::command]
async fn blender_choose(s: State<'_, AppState>) -> Result<bool> {
    let chosen = tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .set_title("Seleccionar Blender")
            .add_filter("Blender", &["exe"])
            .pick_file()
    })
    .await
    .map_err(err)?;
    if let Some(path) = chosen {
        blender::configure(&s.root, &path)?;
        return Ok(true);
    }
    Ok(false)
}
#[tauri::command]
fn app_info(s: State<AppState>) -> Value {
    json!({"root":s.root,"version":env!("CARGO_PKG_VERSION")})
}
#[tauri::command]
fn recovery_notices(s: State<AppState>) -> Result<Value> {
    let path = s.root.join("recovery-notices.json");
    if !path.exists() {
        return Ok(json!([]));
    }
    serde_json::from_slice(&fs::read(path).map_err(err)?).map_err(err)
}
#[tauri::command]
async fn recovery_reindex(s: State<'_, AppState>) -> Result<Value> {
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || {
        storage::init(&root)?;
        Ok(json!({"completed":true}))
    })
    .await
    .map_err(err)?
}
#[tauri::command]
fn appearance_read(s: State<AppState>) -> Result<Value> {
    let path = s.root.join("appearance.json");
    if !path.exists() {
        return Ok(Value::Null);
    }
    serde_json::from_slice(&fs::read(path).map_err(err)?).map_err(err)
}
#[tauri::command]
fn close_app(app: tauri::AppHandle) {
    app.exit(0);
}
#[tauri::command]
fn appearance_save(
    app: tauri::AppHandle,
    s: State<AppState>,
    theme: String,
    accent: String,
    scale: u16,
) -> Result<()> {
    let native_theme = match theme.as_str() {
        "light" => Some(tauri::Theme::Light),
        "dark" => Some(tauri::Theme::Dark),
        "system" => None,
        _ => return Err("Tema inválido".into()),
    };
    if accent.len() != 7
        || !accent.starts_with('#')
        || !accent[1..].bytes().all(|b| b.is_ascii_hexdigit())
        || ![0, 90, 100, 110, 125, 150, 175].contains(&scale)
    {
        return Err("Apariencia inválida".into());
    }
    if let Some(window) = app.get_webview_window("main") {
        window.set_theme(native_theme).map_err(err)?;
        // Keep WebView and window opaque: transparent Mica composition can
        // flash black/white when resizing or recreating a WebGL surface.
        let dark = window.theme().map_err(err)? == tauri::Theme::Dark;
        window
            .set_background_color(Some(if dark {
                tauri::utils::config::Color(21, 25, 23, 255)
            } else {
                tauri::utils::config::Color(229, 228, 221, 255)
            }))
            .map_err(err)?;
    }
    storage::atomic(
        &s.root.join("appearance.json"),
        &serde_json::to_vec(&json!({"theme":theme,"accent":accent,"scale":scale})).map_err(err)?,
    )
}
#[tauri::command]
fn recent_projects(s: State<AppState>) -> Result<Vec<Value>> {
    storage::recent(&s.root)
}
#[tauri::command]
fn project_delete(s: State<AppState>, id: String) -> Result<()> {
    s.require_license()?;
    storage::remove_project(&s.root, &id)
}
#[tauri::command]
fn read_project(s: State<AppState>, id: String) -> Result<Value> {
    if !storage::valid_id(&id) {
        return Err("ID inválido".into());
    }
    let doc = serde_json::from_slice(
        &fs::read(s.root.join("projects").join(format!("{id}.json"))).map_err(err)?,
    )
    .map_err(err)?;
    storage::validate(&doc)?;
    Ok(doc)
}
#[tauri::command]
async fn save_project(
    s: State<'_, AppState>,
    document: Value,
    thumbnail: Option<String>,
) -> Result<()> {
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || {
        storage::save(&root, &document)?;
        if let Some(data) = thumbnail {
            let id = document["id"]
                .as_str()
                .ok_or_else(|| String::from("Documento sin identificador"))?;
            let bytes = storage::decode(&data, 4 * 1024 * 1024)?;
            storage::atomic(&root.join("projects").join(format!("{id}.png")), &bytes)?;
        }
        Ok(())
    })
    .await
    .map_err(err)?
}
#[tauri::command]
async fn recovery_list(s: State<'_, AppState>) -> Result<Vec<Value>> {
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || recovery::list(&root))
        .await
        .map_err(err)?
}
#[tauri::command]
async fn recovery_restore(s: State<'_, AppState>, id: String, key: String) -> Result<Value> {
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || recovery::restore_copy(&root, &id, &key))
        .await
        .map_err(err)?
}
#[tauri::command]
fn save_thumbnail(s: State<AppState>, id: String, data: String) -> Result<()> {
    if !storage::valid_id(&id) || !s.root.join("projects").join(format!("{id}.json")).is_file() {
        return Err("Proyecto inexistente o ID inválido".into());
    }
    let bytes = storage::decode(&data, 4 * 1024 * 1024)?;
    if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("Miniatura PNG inválida".into());
    }
    storage::atomic(&s.root.join("projects").join(format!("{id}.png")), &bytes)
}
#[tauri::command]
fn store_asset(s: State<AppState>, data: String) -> Result<String> {
    s.require_license()?;
    storage::put_asset(&s.root, &storage::decode(&data, 200 * 1024 * 1024)?)
}
#[tauri::command]
fn read_asset(s: State<AppState>, hash: String) -> Result<tauri::ipc::Response> {
    Ok(tauri::ipc::Response::new(
        fs::read(storage::asset_path(&s.root, &hash)?).map_err(err)?,
    ))
}
#[tauri::command]
async fn choose_import() -> Result<Option<Value>> {
    tauri::async_runtime::spawn_blocking(|| {
        let Some(path) = rfd::FileDialog::new()
            .add_filter("Modelo GLB / glTF / IFC", &["glb", "gltf", "ifc"])
            .pick_file()
        else {
            return Ok(None);
        };
        Ok(Some(importer::read_selected(&path)?))
    })
    .await
    .map_err(err)?
}
#[tauri::command]
async fn consume_drop(s: State<'_, AppState>) -> Result<Value> {
    s.require_license()?;
    let path = s
        .dropped
        .lock()
        .unwrap()
        .take()
        .ok_or("No hay un archivo soltado pendiente")?;
    tauri::async_runtime::spawn_blocking(move || importer::read_selected(&path))
        .await
        .map_err(err)?
}
#[tauri::command]
fn library_list(s: State<AppState>) -> Result<Vec<Value>> {
    let db = storage::db(&s.root)?;
    let mut q = db
        .prepare("SELECT json FROM library ORDER BY rowid DESC")
        .map_err(err)?;
    let values = q
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(err)?;
    let mut items = vec![];
    for v in values {
        items.push(serde_json::from_str(&v.map_err(err)?).map_err(err)?)
    }
    Ok(items)
}
#[tauri::command]
fn library_save(s: State<AppState>, asset: Value) -> Result<()> {
    s.require_license()?;
    let _guard = storage::mutation_lock()?;
    storage::validate_library(&asset)?;
    let id = asset["id"].as_str().ok_or("ID ausente")?;
    if !storage::valid_id(id) {
        return Err("ID inválido".into());
    }
    let scope = &asset["scope"];
    match scope["kind"].as_str() {
        Some("all-projects") => (),
        Some("single-project") if scope["projectId"].as_str().is_some_and(storage::valid_id) => (),
        Some("selected-projects")
            if scope["projectIds"].as_array().is_some_and(|v| {
                !v.is_empty() && v.iter().all(|x| x.as_str().is_some_and(storage::valid_id))
            }) => {}
        _ => return Err("Alcance inválido".into()),
    }
    let pseudo = json!({"format":"atelier-project","version":1,"id":id,"nodes":asset["nodes"],"resources":asset["resources"]});
    storage::validate(&pseudo)?;
    let serialized = serde_json::to_string(&asset).map_err(err)?;
    if serialized.len() > 20 * 1024 * 1024 {
        return Err("Recurso demasiado grande".into());
    }
    storage::atomic(
        &s.root.join("library").join(format!("{id}.json")),
        serialized.as_bytes(),
    )?;
    storage::db(&s.root)?
        .execute(
            "INSERT OR REPLACE INTO library VALUES (?1,?2)",
            rusqlite::params![id, serialized],
        )
        .map_err(err)?;
    Ok(())
}
#[tauri::command]
async fn portable_save(s: State<'_, AppState>, document: Value) -> Result<Option<String>> {
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = rfd::FileDialog::new()
            .add_filter("Proyecto Atelier", &["atelierproj"])
            .set_file_name("proyecto.atelierproj")
            .save_file()
        else {
            return Ok(None);
        };
        storage::write_portable(&root, &document, &path)?;
        Ok(Some(path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(err)?
}
#[tauri::command]
async fn portable_open(s: State<'_, AppState>) -> Result<Option<Value>> {
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = rfd::FileDialog::new()
            .add_filter("Proyecto Atelier", &["atelierproj"])
            .pick_file()
        else {
            return Ok(None);
        };
        Ok(Some(storage::read_portable(&root, &path)?))
    })
    .await
    .map_err(err)?
}
#[tauri::command]
fn save_output(s: State<AppState>, kind: String, data: String) -> Result<Value> {
    s.require_license()?;
    let ext = match kind.as_str() {
        "png" => "png",
        "glb" => "glb",
        "pdf" => "pdf",
        "docx" => "docx",
        "csv" => "csv",
        _ => return Err("Formato no permitido".into()),
    };
    let bytes = storage::decode(&data, 200 * 1024 * 1024)?;
    let valid = match ext {
        "png" => bytes.starts_with(b"\x89PNG\r\n\x1a\n"),
        "pdf" => bytes.starts_with(b"%PDF-"),
        "docx" => zip::ZipArchive::new(std::io::Cursor::new(&bytes)).is_ok_and(|archive| {
            archive.index_for_name("[Content_Types].xml").is_some()
                && archive.index_for_name("word/document.xml").is_some()
        }),
        "csv" => std::str::from_utf8(&bytes).is_ok() && !bytes.contains(&0),
        "glb" => {
            bytes.len() >= 12
                && bytes.starts_with(b"glTF")
                && u32::from_le_bytes(bytes[8..12].try_into().map_err(err)?) as usize == bytes.len()
        }
        _ => false,
    };
    if !valid {
        return Err("El contenido no corresponde al formato de salida".into());
    }
    let id = format!("imagen-{}.{}", uuid::Uuid::new_v4(), ext);
    let path = s.root.join("exports").join(&id);
    storage::atomic(&path, &bytes)?;
    Ok(json!({"id":id,"path":path}))
}
#[tauri::command]
async fn resource_pack_save(s: State<'_, AppState>, document: Value) -> Result<Option<String>> {
    s.require_license()?;
    let root = s.root.clone();
    if document["resourcePack"]["version"] != 1 {
        return Err("Paquete de recursos inválido".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = rfd::FileDialog::new()
            .add_filter("Recursos Atelier", &["atelierpack"])
            .set_file_name("recursos.atelierpack")
            .save_file()
        else {
            return Ok(None);
        };
        storage::write_portable(&root, &document, &path)?;
        Ok(Some(path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(err)?
}
#[tauri::command]
async fn resource_pack_open(s: State<'_, AppState>) -> Result<Option<Value>> {
    s.require_license()?;
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = rfd::FileDialog::new()
            .add_filter("Recursos Atelier", &["atelierpack"])
            .pick_file()
        else {
            return Ok(None);
        };
        let doc = storage::read_portable(&root, &path)?;
        if doc["resourcePack"]["version"] != 1 {
            return Err("El archivo no contiene un paquete de recursos".into());
        }
        Ok(Some(doc))
    })
    .await
    .map_err(err)?
}
#[tauri::command]
fn export_web(
    s: State<AppState>,
    manifest: Value,
    data: String,
    poster: String,
    wrapper: String,
    additional_assets: Option<HashMap<String, String>>,
    ar_files: Option<HashMap<String, String>>,
) -> Result<Value> {
    s.require_license()?;
    storage::validate(&manifest["scene"])?;
    let bytes = storage::decode(&data, 200 * 1024 * 1024)?;
    let hash = storage::hash(&bytes);
    let mut extra = HashMap::new();
    let mut total = bytes.len();
    let mut ar = HashMap::new();
    for (name, encoded) in ar_files.unwrap_or_default() {
        let stem = name.strip_prefix("ar/").and_then(|v| v.rsplit_once('.'));
        let Some((h, ext)) = stem else {
            return Err("Archivo AR inválido".into());
        };
        if !storage::valid_hash(h) || !["glb", "usdz"].contains(&ext) || ar.len() >= 40 {
            return Err("Archivo AR inválido".into());
        }
        let buffer = storage::decode(&encoded, 100 * 1024 * 1024)?;
        total += buffer.len();
        if total > 400 * 1024 * 1024
            || buffer.len() < 20
            || (ext == "glb" && (&buffer[..4] != b"glTF" || storage::hash(&buffer) != h))
            || (ext == "usdz" && &buffer[..2] != b"PK")
        {
            return Err("Archivo AR alterado o demasiado grande".into());
        }
        ar.insert(name, buffer);
    }
    if let Some(models) = manifest["ar"].as_array() {
        if models.len() > 20
            || models.iter().any(|m| {
                ["glb", "usdz"]
                    .iter()
                    .any(|k| !m[k].as_str().is_some_and(|p| ar.contains_key(p)))
            })
        {
            return Err("Faltan archivos AR".into());
        }
    }
    for (key, encoded) in additional_assets.unwrap_or_default() {
        if !storage::valid_hash(&key) || extra.len() >= 12 {
            return Err("Recursos de escenario inválidos".into());
        }
        let buffer = storage::decode(&encoded, 200 * 1024 * 1024)?;
        total += buffer.len();
        if total > 400 * 1024 * 1024 || storage::hash(&buffer) != key {
            return Err("Recursos de escenario alterados o demasiado grandes".into());
        }
        if buffer.len() < 20 || &buffer[0..4] != b"glTF" {
            return Err("GLB de escenario inválido".into());
        }
        extra.insert(key, buffer);
    }
    if manifest["scene"]["resources"].as_object().is_none_or(|r| {
        !r.contains_key(&hash) || r.keys().any(|key| key != &hash && !extra.contains_key(key))
    }) {
        return Err("Manifiesto y GLB no coinciden".into());
    }
    let id = format!("publicacion-{}", uuid::Uuid::new_v4());
    let staging = s.root.join("exports").join(format!("{id}.partial"));
    let dest = s.root.join("exports").join(&id);
    fs::create_dir(&staging).map_err(err)?;
    let result = (|| {
        let runtime: HashMap<String, String> =
            serde_json::from_str(include_str!("../resources/viewer.json")).map_err(err)?;
        for (name, b64) in runtime {
            let rel = Path::new(&name);
            if rel.is_absolute()
                || rel
                    .components()
                    .any(|c| !matches!(c, std::path::Component::Normal(_)))
            {
                return Err("Ruta no permitida en el visor embebido".into());
            }
            let path = staging.join(rel);
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent).map_err(err)?;
            }
            fs::write(path, storage::decode(&b64, 20 * 1024 * 1024)?).map_err(err)?;
        }
        fs::create_dir_all(staging.join("assets")).map_err(err)?;
        fs::write(staging.join("assets").join(format!("{hash}.glb")), &bytes).map_err(err)?;
        if !ar.is_empty() {
            fs::create_dir(staging.join("ar")).map_err(err)?;
            for (name, buffer) in &ar {
                fs::write(staging.join(name), buffer).map_err(err)?;
            }
        }
        for (key, buffer) in &extra {
            fs::write(staging.join("assets").join(format!("{key}.glb")), buffer).map_err(err)?;
        }
        fs::write(
            staging.join("manifest.json"),
            serde_json::to_vec_pretty(&manifest).map_err(err)?,
        )
        .map_err(err)?;
        let mut credits = String::from("# Créditos de los modelos\n\nAtelier 3D conserva las atribuciones de los recursos incluidos. Las dimensiones de referencia no son fichas comerciales certificadas.\n\n");
        if let Some(resources) = manifest["scene"]["resources"].as_object() {
            for resource in resources.values() {
                if let Some(items) = resource["credits"].as_array() {
                    for item in items {
                        credits.push_str(&format!(
                            "- {} — {}. {}. {}\n  {}\n",
                            item["name"].as_str().unwrap_or("Modelo"),
                            item["author"].as_str().unwrap_or(""),
                            item["license"].as_str().unwrap_or(""),
                            item["url"].as_str().unwrap_or(""),
                            item["notes"].as_str().unwrap_or("")
                        ));
                    }
                }
            }
        }
        credits.push_str("\nCC0: https://creativecommons.org/publicdomain/zero/1.0/\nCC BY 4.0: https://creativecommons.org/licenses/by/4.0/\nLos materiales, escala o disposición pueden haberse modificado en el editor.\n");
        fs::write(staging.join("CREDITOS.md"), credits).map_err(err)?;
        fs::write(
            staging.join("poster.png"),
            storage::decode(&poster, 20 * 1024 * 1024)?,
        )
        .map_err(err)?;
        fs::create_dir(staging.join("integration")).map_err(err)?;
        fs::write(staging.join("integration/AtelierConfigurator.tsx"), wrapper).map_err(err)?;
        fs::write(staging.join("README_PUBLICACION_ES.md"),"# Publicación Atelier 3D\nSirve esta carpeta con un servidor estático o súbela a tu hosting autorizado. index.html no está diseñado para file://. El botón Previsualizar usa un servidor exclusivamente local. La URL 127.0.0.1 no es compartible por Internet.\nFramer: copia integration/AtelierConfigurator.tsx y configura tu URL HTTPS real. Wrapper generado; no validado en una cuenta Framer. No se incluyen adaptadores WordPress/Shopify en esta versión.\n").map_err(err)?;
        let nodes = manifest["scene"]["nodes"]
            .as_array()
            .ok_or_else(|| String::from("Escena sin nodos"))?
            .len();
        fs::write(
            staging.join("export-report.json"),
            serde_json::to_vec_pretty(&json!({
                "assetSha256": hash,
                "bytes": bytes.len(),
                "runtime": env!("CARGO_PKG_VERSION"),
                "nodes": nodes
            }))
            .map_err(err)?,
        )
        .map_err(err)?;
        fs::rename(&staging, &dest).map_err(err)?;
        Ok(json!({"id":id,"path":dest}))
    })();
    if result.is_err() {
        let _ = fs::remove_dir_all(&staging);
    }
    result
}
#[tauri::command]
fn preview_stop(s: State<AppState>) {
    *s.preview_url.lock().unwrap() = None;
    if let Some(flag) = s.preview.lock().unwrap().take() {
        s.release_preview(flag);
    }
}
#[tauri::command]
fn preview_web(s: State<AppState>, id: String) -> Result<String> {
    if !storage::valid_id(&id) || !id.starts_with("publicacion-") {
        return Err("Publicación inválida".into());
    }
    let root = s.root.join("exports").join(&id);
    if !root.join("manifest.json").exists() {
        return Err("Publicación inexistente".into());
    }
    if let Some(flag) = s.preview.lock().unwrap().take() {
        s.release_preview(flag);
    }
    let server = tiny_http::Server::http("127.0.0.1:0").map_err(err)?;
    let addr = server.server_addr();
    let token = uuid::Uuid::new_v4().to_string();
    let url = format!("http://{addr}/{token}/");
    let flag = Arc::new(AtomicBool::new(false));
    *s.preview.lock().unwrap() = Some(flag.clone());
    std::thread::spawn(move || {
        while !flag.load(Ordering::SeqCst) {
            if let Ok(Some(request)) = server.recv_timeout(std::time::Duration::from_millis(200)) {
                let target = request.url().split('?').next().unwrap_or("");
                let prefix = format!("/{token}/");
                let rel = target.strip_prefix(&prefix).unwrap_or("INVALID");
                let rel = if rel.is_empty() { "index.html" } else { rel };
                let safe = !rel.contains("..")
                    && !rel.contains('%')
                    && !rel.contains('\\')
                    && !rel.starts_with('/')
                    && rel != "INVALID"
                    && request.method() == &tiny_http::Method::Get;
                let path = root.join(rel);
                if safe && path.is_file() {
                    let mime = match path.extension().and_then(|s| s.to_str()) {
                        Some("html") => "text/html; charset=utf-8",
                        Some("js") => "text/javascript",
                        Some("css") => "text/css",
                        Some("json") => "application/json",
                        Some("png") => "image/png",
                        Some("glb") => "model/gltf-binary",
                        Some("usdz") => "model/vnd.usdz+zip",
                        _ => "application/octet-stream",
                    };
                    if let Ok(data) = fs::read(path) {
                        let response = tiny_http::Response::from_data(data).with_header(
                            tiny_http::Header::from_bytes("Content-Type", mime).unwrap(),
                        );
                        let _ = request.respond(response);
                    }
                } else {
                    let _ = request.respond(tiny_http::Response::empty(404));
                }
            }
        }
    });
    *s.preview_url.lock().unwrap() = Some(url.clone());
    Ok(url)
}
#[tauri::command]
fn preview_open_browser(s: State<AppState>) -> Result<()> {
    // Only the URL generated by our loopback preview server may be opened.
    let url = s
        .preview_url
        .lock()
        .unwrap()
        .clone()
        .ok_or("Abre primero una publicación")?;
    let flag = s
        .preview
        .lock()
        .unwrap()
        .clone()
        .ok_or("Vista previa cerrada")?;
    #[cfg(windows)]
    video::command("rundll32.exe")
        .arg("url.dll,FileProtocolHandler")
        .arg(url)
        .spawn()
        .map_err(err)?;
    #[cfg(not(windows))]
    video::command("xdg-open").arg(url).spawn().map_err(err)?;
    if let Some(old) = s.external_preview.lock().unwrap().replace(flag.clone()) {
        if !Arc::ptr_eq(&old, &flag) {
            old.store(true, Ordering::SeqCst);
        }
    }
    Ok(())
}
#[tauri::command]
fn reveal_exports(s: State<AppState>) -> Result<()> {
    #[cfg(windows)]
    {
        video::command("explorer.exe")
            .arg(s.root.join("exports"))
            .spawn()
            .map_err(err)?;
    }
    #[cfg(not(windows))]
    video::command("xdg-open")
        .arg(s.root.join("exports"))
        .spawn()
        .map_err(err)?;
    Ok(())
}
#[tauri::command]
async fn encoder_probe(s: State<'_, AppState>) -> Result<Value> {
    let path = s.ffmpeg.lock().unwrap().clone();
    tauri::async_runtime::spawn_blocking(move || video::probe(path.as_deref()))
        .await
        .map_err(err)?
}
#[tauri::command]
async fn encoder_native(s: State<'_, AppState>) -> Result<Value> {
    let result = tauri::async_runtime::spawn_blocking(|| video::probe(None))
        .await
        .map_err(err)??;
    storage::atomic(&s.root.join("encoder.json"), b"null")?;
    *s.ffmpeg.lock().unwrap() = None;
    Ok(result)
}
#[tauri::command]
async fn encoder_choose(s: State<'_, AppState>) -> Result<Value> {
    let path = tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .set_title("Selecciona FFmpeg; ffprobe debe estar en la misma carpeta")
            .add_filter("FFmpeg", &["exe"])
            .pick_file()
    })
    .await
    .map_err(err)?
    .ok_or("Selección cancelada")?;
    let test = path.clone();
    let result = tauri::async_runtime::spawn_blocking(move || video::probe(Some(&test)))
        .await
        .map_err(err)??;
    *s.ffmpeg.lock().unwrap() = Some(path.clone());
    storage::atomic(
        &s.root.join("encoder.json"),
        &serde_json::to_vec(&path).map_err(err)?,
    )?;
    Ok(result)
}
#[tauri::command]
fn video_start(
    s: State<AppState>,
    spec: video::VideoSpec,
    snapshot: Option<Value>,
) -> Result<String> {
    s.require_license()?;
    let mut jobs = s.jobs.lock().unwrap();
    if !jobs.is_empty() {
        return Err("Ya hay un trabajo activo".into());
    }
    if let Some(ref snapshot) = snapshot {
        storage::validate(&snapshot["document"])?;
    }
    let job = video::start(&s.root, spec)?;
    if let Some(snapshot) = snapshot {
        if let Err(error) = storage::atomic(
            &job.dir.join("render.json"),
            &serde_json::to_vec(&snapshot).map_err(err)?,
        ) {
            let _ = video::cancel(&job);
            return Err(error);
        }
    }
    let id = job.id.clone();
    jobs.insert(id.clone(), job);
    Ok(id)
}
#[tauri::command]
async fn video_pending(s: State<'_, AppState>) -> Result<Vec<Value>> {
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || video::pending(&root))
        .await
        .map_err(err)?
}
#[tauri::command]
async fn video_enqueue(
    s: State<'_, AppState>,
    spec: video::VideoSpec,
    snapshot: Value,
) -> Result<String> {
    s.require_license()?;
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || video::enqueue(&root, spec, snapshot))
        .await
        .map_err(err)?
}
#[tauri::command]
async fn video_queue_order(s: State<'_, AppState>, ids: Vec<String>) -> Result<()> {
    s.require_license()?;
    let root = s.root.clone();
    tauri::async_runtime::spawn_blocking(move || video::queue_order(&root, &ids))
        .await
        .map_err(err)?
}
#[tauri::command]
fn video_suspend(s: State<AppState>, id: String) -> Result<()> {
    let mut jobs = s.jobs.lock().unwrap();
    if let Some(job) = jobs.get(&id) {
        if job.encoding.load(Ordering::SeqCst) {
            return Err("Espera a que termine la codificación".into());
        }
    }
    jobs.remove(&id);
    Ok(())
}
#[tauri::command]
fn video_resume(s: State<AppState>, id: String) -> Result<Value> {
    s.require_license()?;
    let mut jobs = s.jobs.lock().unwrap();
    if !jobs.is_empty() {
        return Err("Ya hay un trabajo activo".into());
    }
    let job = video::restore_job(&s.root, &id)?;
    let snapshot = video::job_snapshot(&job)?;
    let info =
        json!({"id":id,"spec":job.spec,"snapshot":snapshot,"next":job.next.load(Ordering::SeqCst)});
    jobs.insert(id, job);
    Ok(info)
}
#[tauri::command]
fn video_discard(s: State<AppState>, id: String) -> Result<()> {
    let jobs = s.jobs.lock().unwrap();
    if jobs.contains_key(&id) {
        return Err("El trabajo está activo".into());
    }
    let job = video::restore_job(&s.root, &id)?;
    video::cancel(&job)
}
#[tauri::command]
fn video_audio(s: State<AppState>, request: tauri::ipc::Request<'_>) -> Result<()> {
    let id = request
        .headers()
        .get("x-job-id")
        .and_then(|v| v.to_str().ok())
        .ok_or("Falta trabajo")?;
    let jobs = s.jobs.lock().unwrap();
    let job = jobs.get(id).ok_or("Trabajo inexistente")?;
    match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => video::audio(job, bytes),
        _ => Err("Se requiere audio WAV".into()),
    }
}
#[tauri::command]
fn video_frame(s: State<AppState>, request: tauri::ipc::Request<'_>) -> Result<u32> {
    let id = request
        .headers()
        .get("x-job-id")
        .and_then(|v| v.to_str().ok())
        .ok_or("Falta trabajo")?;
    let index = request
        .headers()
        .get("x-frame-index")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .ok_or("Falta índice")?;
    let jobs = s.jobs.lock().unwrap();
    let job = jobs.get(id).ok_or("Trabajo inexistente")?;
    match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => video::frame(job, index, bytes),
        _ => Err("Se requiere PNG binario".into()),
    }
}
#[tauri::command]
fn video_cancel(s: State<AppState>, id: String) -> Result<()> {
    let mut jobs = s.jobs.lock().unwrap();
    let job = jobs.get(&id).ok_or("Trabajo inexistente")?;
    video::cancel(job)?;
    if !job.encoding.load(Ordering::SeqCst) {
        jobs.remove(&id);
    }
    Ok(())
}
#[tauri::command]
async fn video_finish(s: State<'_, AppState>, id: String) -> Result<Value> {
    let job = s
        .jobs
        .lock()
        .unwrap()
        .get(&id)
        .cloned()
        .ok_or("Trabajo inexistente")?;
    let root = s.root.clone();
    let encoder = s.ffmpeg.lock().unwrap().clone();
    let result = tauri::async_runtime::spawn_blocking(move || video::finish(&root, job, encoder))
        .await
        .map_err(err)?;
    s.jobs.lock().unwrap().remove(&id);
    result
}
fn main() {
    let result = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .on_page_load(|webview, _| {
            if let Err(error) = webview.set_zoom(1.0) {
                eprintln!("No se pudo restablecer la escala de WebView: {error}");
            }
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                if let Some(state) = window.try_state::<AppState>() {
                    if paths.len() == 1 {
                        *state.dropped.lock().unwrap() = Some(paths[0].clone());
                        let _ = window.emit("atelier-file-drop", ());
                    } else {
                        let _ = window.emit(
                            "atelier-drop-error",
                            "Suelta un modelo cada vez para revisar su importación",
                        );
                    }
                }
            }
        })
        .setup(|app| {
            app.manage(agent_host::AgentState::default());
            if let Some(window) = app.get_webview_window("main") {
                // UI scale is an explicit app preference; discard accidental browser magnification.
                window.set_zoom(1.0)?;
            }
            let root = app.path().app_data_dir()?;
            storage::init(&root).map_err(std::io::Error::other)?;
            let ffmpeg = fs::read(root.join("encoder.json"))
                .ok()
                .and_then(|b| serde_json::from_slice(&b).ok());
            app.manage(AppState {
                root,
                jobs: Mutex::new(HashMap::new()),
                ffmpeg: Mutex::new(ffmpeg),
                preview: Mutex::new(None),
                preview_url: Mutex::new(None),
                external_preview: Mutex::new(None),
                license_lock: Mutex::new(()),
                dropped: Mutex::new(None),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            photo_gpu_host::vulkan_photo_status,
            photo_gpu_host::vulkan_photo_filter,
            agent_host::agent_status,
            agent_host::agent_install,
            agent_host::agent_uninstall,
            agent_host::agent_connections,
            agent_host::agent_save_connection,
            agent_host::agent_delete_connection,
            agent_host::agent_cancel,
            agent_host::agent_request,
            license_status,
            recovery_list,
            recovery_restore,
            recovery_notices,
            recovery_reindex,
            license_activate,
            license_choose,
            output_list,
            output_deleted,
            output_restore,
            output_record,
            output_rename,
            output_delete,
            output_preview,
            output_copy,
            output_reconnect,
            catalogs_read,
            catalogs_save,
            app_info,
            blender_start,
            blender_result,
            blender_choose,
            appearance_read,
            close_app,
            appearance_save,
            recent_projects,
            project_delete,
            read_project,
            save_project,
            save_thumbnail,
            store_asset,
            read_asset,
            choose_import,
            consume_drop,
            library_list,
            library_save,
            portable_save,
            portable_open,
            save_output,
            resource_pack_open,
            resource_pack_save,
            export_web,
            preview_web,
            preview_open_browser,
            preview_stop,
            reveal_exports,
            encoder_probe,
            encoder_native,
            encoder_choose,
            video_start,
            video_pending,
            video_enqueue,
            video_queue_order,
            video_suspend,
            video_resume,
            video_discard,
            video_frame,
            video_audio,
            video_cancel,
            video_finish
        ])
        .run(tauri::generate_context!());
    if let Err(error) = result {
        rfd::MessageDialog::new()
            .set_title("No se pudo abrir Atelier 3D")
            .set_description(format!("No se han eliminado tus proyectos. Comprueba el espacio disponible y los permisos de tu carpeta de usuario.\n\n{error}"))
            .set_level(rfd::MessageLevel::Error)
            .show();
    }
}
