use super::{
    vulkan_photo::{decode_png, encode_png, AdapterDetails, PhotoFilter, MAX_PNG_BYTES},
    AppState,
};
use std::sync::{Mutex, OnceLock};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    State,
};

fn with_filter<T>(call: impl FnOnce(&PhotoFilter) -> Result<T, String>) -> Result<T, String> {
    static GPU: OnceLock<Mutex<Option<PhotoFilter>>> = OnceLock::new();
    let mut slot = GPU
        .get_or_init(|| Mutex::new(None))
        .lock()
        .map_err(|_| "No se pudo acceder al filtro Vulkan.")?;
    if slot.is_none() {
        *slot = Some(tauri::async_runtime::block_on(PhotoFilter::open())?);
    }
    let result = call(slot.as_ref().unwrap());
    if result.is_err() {
        *slot = None;
    }
    result
}
#[tauri::command]
pub(crate) async fn vulkan_photo_status(s: State<'_, AppState>) -> Result<AdapterDetails, String> {
    s.require_license()?;
    tauri::async_runtime::spawn_blocking(|| with_filter(|gpu| Ok(gpu.adapter.clone())))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
pub(crate) async fn vulkan_photo_filter(
    s: State<'_, AppState>,
    request: Request<'_>,
) -> Result<Response, String> {
    s.require_license()?;
    let strength: f32 = request
        .headers()
        .get("x-atelier-strength")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .filter(|v| (0.0..=1.0).contains(v))
        .ok_or("Intensidad no válida.")?;
    let bytes = match request.body() {
        InvokeBody::Raw(data) if data.len() <= MAX_PNG_BYTES => data.clone(),
        _ => return Err("Se necesita una foto PNG.".into()),
    };
    tauri::async_runtime::spawn_blocking(move || {
        let (w, h, rgba) = decode_png(&bytes)?;
        let (filtered, _) = with_filter(|gpu| gpu.filter_rgba(w, h, &rgba, strength))?;
        Ok(Response::new(encode_png(w, h, &filtered)?))
    })
    .await
    .map_err(|e| e.to_string())?
}
