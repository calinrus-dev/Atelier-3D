use crate::storage::{atomic, err, valid_id, Result};
use serde_json::{json, Value};
use std::{
    fs,
    io::{Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
};
pub fn confined(root: &Path, path: &str) -> Result<PathBuf> {
    let base = root.join("exports").canonicalize().map_err(err)?;
    let target = Path::new(path).canonicalize().map_err(err)?;
    if target == base || !target.starts_with(&base) {
        return Err("Salida fuera de la carpeta de exportaciones".into());
    }
    Ok(target)
}
fn read_history(path: &Path) -> Result<Vec<Value>> {
    if fs::metadata(path).map_err(err)?.len() > 20 * 1024 * 1024 {
        return Err("Historial demasiado grande".into());
    }
    let items: Vec<Value> = serde_json::from_slice(&fs::read(path).map_err(err)?).map_err(err)?;
    if items.len() > 20000
        || items
            .iter()
            .any(|i| !i["id"].as_str().is_some_and(valid_id) || !i["path"].is_string())
    {
        return Err("Historial inválido".into());
    }
    Ok(items)
}
fn write_record(root: &Path, item: &Value) -> Result<()> {
    let id = item["id"]
        .as_str()
        .filter(|s| valid_id(s))
        .ok_or("ID de salida inválido")?;
    let folder = root.join("output-records");
    fs::create_dir_all(&folder).map_err(err)?;
    atomic(
        &folder.join(format!("{id}.json")),
        &serde_json::to_vec(item).map_err(err)?,
    )
}
fn recover_operation(root: &Path) -> Result<()> {
    let pending = root.join("output-pending.json");
    if !pending.exists() {
        return Ok(());
    }
    if fs::metadata(&pending).map_err(err)?.len() > 1024 * 1024 {
        return Err("Operación pendiente inválida".into());
    }
    let op: Value = serde_json::from_slice(&fs::read(&pending).map_err(err)?).map_err(err)?;
    let from = PathBuf::from(op["from"].as_str().ok_or("Origen ausente")?);
    let to = PathBuf::from(op["to"].as_str().ok_or("Destino ausente")?);
    // Reconciliation only reads these paths; it never executes a recovered move.
    let allowed = |p: &Path| -> bool {
        p.canonicalize().is_ok_and(|v| {
            ["exports", "deleted-outputs"].iter().any(|d| {
                root.join(d)
                    .canonicalize()
                    .is_ok_and(|base| v.starts_with(&base) && v != base)
            })
        })
    };
    if to.exists() && !from.exists() {
        if !allowed(&to) {
            return Err("Operación fuera del almacén".into());
        }
        let mut item = op["item"].clone();
        item["deleted"] = json!(op["kind"] == "remove");
        write_record(root, &item)?;
    } else if !from.exists() || to.exists() || !allowed(&from) {
        return Err(
            "No se puede reconciliar la operación pendiente; sus archivos permanecen conservados"
                .into(),
        );
    }
    fs::remove_file(pending).map_err(err)
}
fn list_inner(root: &Path) -> Result<Vec<Value>> {
    recover_operation(root)?;
    let path = root.join("output-history.json");
    let mut items = if path.exists() {
        match read_history(&path) {
            Ok(items) => items,
            Err(_) => {
                // Permission and IO failures must never be treated as corrupt JSON.
                let _file = fs::File::open(&path).map_err(err)?;
                drop(_file);
                let folder = root
                    .join("recovery-files")
                    .join(uuid::Uuid::new_v4().to_string());
                fs::create_dir_all(&folder).map_err(err)?;
                fs::rename(&path, folder.join("output-history.json")).map_err(err)?;
                read_history(&root.join("output-history.json.bak")).unwrap_or_default()
            }
        }
    } else {
        vec![]
    };
    let records = root.join("output-records");
    if records.exists() {
        for entry in fs::read_dir(records).map_err(err)? {
            let entry = entry.map_err(err)?;
            if !entry.file_type().map_err(err)?.is_file()
                || entry.path().extension().is_none_or(|s| s != "json")
                || entry.metadata().map_err(err)?.len() > 1024 * 1024
            {
                continue;
            }
            if let Ok(item) = fs::read(entry.path())
                .map_err(err)
                .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).map_err(err))
            {
                if !item["id"].as_str().is_some_and(valid_id) || !item["path"].is_string() {
                    continue;
                }
                items.retain(|old| old["id"] != item["id"]);
                if item["deleted"] != true {
                    items.push(item);
                }
            }
        }
    }
    // A crash after moving a file to trash must not leave a broken gallery entry.
    let trash = deleted(root)?;
    items.retain(|item| !trash.iter().any(|old| old["id"] == item["id"]));
    items.sort_by_key(|item| std::cmp::Reverse(item["created"].as_u64().unwrap_or(0)));
    Ok(items)
}
pub fn list(root: &Path) -> Result<Vec<Value>> {
    let _guard = crate::storage::mutation_lock()?;
    let mut items = list_inner(root)?;
    for item in &mut items {
        item["missing"] = json!(confined(root, item["path"].as_str().unwrap_or("")).is_err());
    }
    Ok(items)
}
pub fn reconnect(root: &Path, id: &str, source: &Path) -> Result<Value> {
    let _guard = crate::storage::mutation_lock()?;
    let mut items = list_inner(root)?;
    let item = items
        .iter_mut()
        .find(|item| item["id"] == id)
        .ok_or("Salida no encontrada")?;
    let kind = item["kind"].as_str().ok_or("Formato ausente")?.to_string();
    if ["web", "frames"].contains(&kind.as_str()) {
        return Err(
            "Vuelve a exportar la publicación o secuencia para recuperar todos sus recursos."
                .into(),
        );
    }
    if source
        .extension()
        .and_then(|e| e.to_str())
        .is_none_or(|e| !e.eq_ignore_ascii_case(&kind))
        || !source.is_file()
    {
        return Err("El archivo elegido no tiene el formato de esta exportación.".into());
    }
    let size = fs::metadata(source).map_err(err)?.len();
    if size == 0 || size > 8 * 1024 * 1024 * 1024 {
        return Err("Archivo vacío o mayor de 8 GB.".into());
    }
    let export_id = format!("reconectado-{}", uuid::Uuid::new_v4());
    let target = root.join("exports").join(format!("{export_id}.{kind}"));
    let partial = target.with_extension("partial");
    // Copy into managed storage; the selected original is never moved or deleted.
    let copied = (|| {
        let mut input = fs::File::open(source).map_err(err)?;
        let mut output = fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&partial)
            .map_err(err)?;
        std::io::copy(&mut input, &mut output).map_err(err)?;
        output.sync_all().map_err(err)?;
        fs::rename(&partial, &target).map_err(err)
    })();
    if copied.is_err() {
        let _ = fs::remove_file(&partial);
    }
    copied?;
    item["previousPath"] = item["path"].clone();
    item["path"] = json!(target);
    item["exportId"] = json!(export_id);
    item["reconnected"] = json!(true);
    write_record(root, item)?;
    let result = item.clone();
    save(root, &items)?;
    Ok(result)
}
fn save(root: &Path, items: &[Value]) -> Result<()> {
    let path = root.join("output-history.json");
    if read_history(&path).is_ok() {
        atomic(
            &root.join("output-history.json.bak"),
            &fs::read(&path).map_err(err)?,
        )?;
    }
    atomic(&path, &serde_json::to_vec_pretty(items).map_err(err)?)
}
pub fn record(root: &Path, mut item: Value) -> Result<Value> {
    let _guard = crate::storage::mutation_lock()?;
    confined(root, item["path"].as_str().ok_or("Falta archivo")?)?;
    if !item["projectId"].as_str().is_some_and(valid_id)
        || !["mp4", "png", "glb", "web", "frames", "pdf", "docx", "csv"]
            .contains(&item["kind"].as_str().unwrap_or(""))
    {
        return Err("Registro de exportación inválido".into());
    }
    let mut items = list_inner(root)?;
    let previous = items
        .iter()
        .find(|old| old["path"] == item["path"] && old["projectId"] == item["projectId"])
        .cloned();
    item["id"] = previous
        .as_ref()
        .map(|v| v["id"].clone())
        .unwrap_or_else(|| json!(uuid::Uuid::new_v4().to_string()));
    item["created"] = json!(std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(err)?
        .as_millis() as u64);
    if let Some(previous) = previous {
        item["created"] = previous["created"].clone();
    }
    items.retain(|old| old["id"] != item["id"]);
    write_record(root, &item)?;
    items.insert(0, item.clone());
    save(root, &items)?;
    Ok(item)
}
pub fn update(root: &Path, id: &str, name: &str) -> Result<()> {
    let _guard = crate::storage::mutation_lock()?;
    if name.trim().is_empty() || name.len() > 300 {
        return Err("Nombre inválido".into());
    }
    let mut items = list_inner(root)?;
    let item = items
        .iter_mut()
        .find(|a| a["id"] == id)
        .ok_or("Salida no encontrada")?;
    item["name"] = json!(name.trim());
    write_record(root, item)?;
    save(root, &items)
}
fn get_inner(root: &Path, id: &str) -> Result<Value> {
    list_inner(root)?
        .into_iter()
        .find(|a| a["id"] == id)
        .ok_or("Salida no encontrada".into())
}
pub fn get(root: &Path, id: &str) -> Result<Value> {
    let _guard = crate::storage::mutation_lock()?;
    get_inner(root, id)
}
pub fn remove(root: &Path, id: &str) -> Result<()> {
    let _guard = crate::storage::mutation_lock()?;
    let item = get_inner(root, id)?;
    let original = item["path"].as_str().ok_or("Falta archivo")?;
    if !Path::new(original).exists() {
        let mut removed = item.clone();
        removed["deleted"] = json!(true);
        write_record(root, &removed)?;
        let mut items = list_inner(root)?;
        items.retain(|a| a["id"] != id);
        return save(root, &items);
    }
    let path = confined(root, original)?;
    let archive = root
        .join("deleted-outputs")
        .join(uuid::Uuid::new_v4().to_string());
    fs::create_dir_all(&archive).map_err(err)?;
    let archived_path = archive.join(path.file_name().ok_or("Salida sin nombre")?);
    atomic(
        &archive.join("entry.json"),
        &serde_json::to_vec(&item).map_err(err)?,
    )?;
    let mut items = list_inner(root)?;
    let pending = root.join("output-pending.json");
    atomic(
        &pending,
        &serde_json::to_vec(&json!({"kind":"remove","from":path,"to":archived_path,"item":item}))
            .map_err(err)?,
    )?;
    fs::rename(&path, &archived_path).map_err(err)?;
    let mut removed = item.clone();
    removed["deleted"] = json!(true);
    write_record(root, &removed)?;
    items.retain(|a| a["id"] != id);
    save(root, &items)?;
    fs::remove_file(pending).map_err(err)?;
    Ok(())
}
fn archived_file(root: &Path, archive_id: &str, item: &Value) -> Result<PathBuf> {
    uuid::Uuid::parse_str(archive_id).map_err(err)?;
    let base = root.join("deleted-outputs").canonicalize().map_err(err)?;
    let folder = base.join(archive_id).canonicalize().map_err(err)?;
    if folder.parent() != Some(base.as_path()) {
        return Err("Papelera fuera de su carpeta".into());
    }
    let name = Path::new(item["path"].as_str().ok_or("Salida sin ruta")?)
        .file_name()
        .ok_or("Salida sin nombre")?;
    let file = folder.join(name).canonicalize().map_err(err)?;
    if file.parent() != Some(folder.as_path()) {
        return Err("Archivo fuera de la papelera".into());
    }
    Ok(file)
}
pub fn deleted(root: &Path) -> Result<Vec<Value>> {
    let base = root.join("deleted-outputs");
    if !base.exists() {
        return Ok(vec![]);
    }
    let mut items = vec![];
    for entry in fs::read_dir(base).map_err(err)? {
        let entry = entry.map_err(err)?;
        let id = entry.file_name().to_string_lossy().to_string();
        if uuid::Uuid::parse_str(&id).is_err() || !entry.file_type().map_err(err)?.is_dir() {
            continue;
        }
        let path = entry.path().join("entry.json");
        if !fs::metadata(&path).is_ok_and(|m| m.len() <= 1024 * 1024) {
            continue;
        }
        if let Ok(mut item) = fs::read(&path)
            .map_err(err)
            .and_then(|b| serde_json::from_slice::<Value>(&b).map_err(err))
        {
            if item.is_object()
                && item["id"].as_str().is_some_and(valid_id)
                && archived_file(root, &id, &item).is_ok()
            {
                item["archiveId"] = json!(id);
                items.push(item);
            }
        }
    }
    Ok(items)
}
pub fn restore(root: &Path, archive_id: &str) -> Result<Value> {
    let _guard = crate::storage::mutation_lock()?;
    recover_operation(root)?;
    let mut item = deleted(root)?
        .into_iter()
        .find(|i| i["archiveId"] == archive_id)
        .ok_or("Salida no recuperable")?;
    let source = archived_file(root, archive_id, &item)?;
    let id = format!("recuperado-{}", uuid::Uuid::new_v4());
    let filename = if source.is_dir() {
        id.clone()
    } else {
        format!(
            "{}.{}",
            id,
            source.extension().and_then(|s| s.to_str()).unwrap_or("bin")
        )
    };
    let target = root.join("exports").join(filename);
    let mut items = list_inner(root)?;
    item["path"] = json!(target);
    item["exportId"] = json!(id);
    item.as_object_mut()
        .ok_or("Registro inválido")?
        .remove("archiveId");
    let pending = root.join("output-pending.json");
    atomic(
        &pending,
        &serde_json::to_vec(&json!({"kind":"restore","from":source,"to":target,"item":item}))
            .map_err(err)?,
    )?;
    fs::rename(&source, &target).map_err(err)?;
    item["deleted"] = json!(false);
    write_record(root, &item)?;
    items.retain(|old| old["id"] != item["id"]);
    items.insert(0, item.clone());
    save(root, &items)?;
    fs::remove_file(pending).map_err(err)?;
    Ok(item)
}
pub fn preview(root: &Path, id: &str) -> Result<(String, Arc<AtomicBool>)> {
    let item = get(root, id)?;
    let file = confined(root, item["path"].as_str().ok_or("Falta archivo")?)?;
    let mime = match file.extension().and_then(|s| s.to_str()) {
        Some("mp4") => "video/mp4",
        Some("png") => "image/png",
        Some("pdf") => "application/pdf",
        Some("docx") => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        Some("csv") => "text/plain; charset=utf-8",
        Some("glb") => "model/gltf-binary",
        _ => return Err("Usa Abrir carpeta para esta salida".into()),
    };
    let server = tiny_http::Server::http("127.0.0.1:0").map_err(err)?;
    let token = format!("/{}", uuid::Uuid::new_v4());
    let url = format!("http://{}{token}", server.server_addr());
    let stop = Arc::new(AtomicBool::new(false));
    let flag = stop.clone();
    std::thread::spawn(move || {
        while !flag.load(Ordering::SeqCst) {
            if let Ok(Some(request)) = server.recv_timeout(std::time::Duration::from_millis(200)) {
                if request.url() != token {
                    let _ = request.respond(tiny_http::Response::empty(404));
                    continue;
                }
                let Ok(mut stream) = fs::File::open(&file) else {
                    let _ = request.respond(tiny_http::Response::empty(404));
                    continue;
                };
                let len = stream.metadata().map(|m| m.len() as usize).unwrap_or(0);
                if len == 0 {
                    let _ = request.respond(tiny_http::Response::empty(404));
                    continue;
                }
                let range = request
                    .headers()
                    .iter()
                    .find(|h| h.field.equiv("Range"))
                    .and_then(|h| h.value.as_str().strip_prefix("bytes="))
                    .and_then(|s| s.split_once('-'))
                    .and_then(|(a, b)| {
                        Some((
                            a.parse::<usize>().ok()?,
                            b.parse::<usize>().unwrap_or(len.saturating_sub(1)),
                        ))
                    });
                let (start, end, status) = match range {
                    Some((a, b)) if a <= b && a < len => (a, b.min(len - 1), 206),
                    Some(_) => {
                        let _ = request.respond(tiny_http::Response::empty(416));
                        continue;
                    }
                    None => (0, len.saturating_sub(1), 200),
                };
                if stream.seek(SeekFrom::Start(start as u64)).is_err() {
                    let _ = request.respond(tiny_http::Response::empty(500));
                    continue;
                }
                let mut response = tiny_http::Response::new(
                    tiny_http::StatusCode(status),
                    vec![],
                    stream.take((end - start + 1) as u64),
                    Some(end - start + 1),
                    None,
                );
                let origin = request
                    .headers()
                    .iter()
                    .find(|h| h.field.equiv("Origin"))
                    .map(|h| h.value.as_str())
                    .filter(|o| {
                        matches!(
                            *o,
                            "http://tauri.localhost"
                                | "https://tauri.localhost"
                                | "tauri://localhost"
                        ) || o.starts_with("http://127.0.0.1:")
                    });
                for (name, value) in [
                    ("Content-Type", mime.to_string()),
                    ("Accept-Ranges", "bytes".into()),
                    ("Cache-Control", "no-store".into()),
                ] {
                    if let Ok(h) = tiny_http::Header::from_bytes(name, value) {
                        response.add_header(h);
                    }
                }
                if let Some(allowed) = origin {
                    if let Ok(h) =
                        tiny_http::Header::from_bytes("Access-Control-Allow-Origin", allowed)
                    {
                        response.add_header(h);
                    }
                    if let Ok(h) = tiny_http::Header::from_bytes("Vary", "Origin") {
                        response.add_header(h);
                    }
                }
                if status == 206 {
                    if let Ok(h) = tiny_http::Header::from_bytes(
                        "Content-Range",
                        format!("bytes {start}-{end}/{len}"),
                    ) {
                        response.add_header(h);
                    }
                }
                let _ = request.respond(response);
            }
        }
    });
    Ok((url, stop))
}
pub fn copy(root: &Path, id: &str) -> Result<Option<String>> {
    let item = get(root, id)?;
    let source = confined(root, item["path"].as_str().ok_or("Falta archivo")?)?;
    let name = item["name"]
        .as_str()
        .unwrap_or("Exportación")
        .chars()
        .filter(|c| !"<>:\"/\\|?*".contains(*c))
        .collect::<String>();
    let ext = if source.is_dir() {
        "zip"
    } else {
        source.extension().and_then(|s| s.to_str()).unwrap_or("bin")
    };
    let Some(dest) = rfd::FileDialog::new()
        .set_title("Guardar copia para compartir")
        .set_file_name(format!("{name}.{ext}"))
        .save_file()
    else {
        return Ok(None);
    };
    let resolved_parent = dest
        .parent()
        .ok_or("Destino inválido")?
        .canonicalize()
        .map_err(err)?;
    let resolved_dest = resolved_parent.join(dest.file_name().ok_or("Destino inválido")?);
    if resolved_dest == source || (source.is_dir() && resolved_dest.starts_with(&source)) {
        return Err("Elige otra carpeta para guardar la copia".into());
    }
    if source.is_dir() {
        let mut zip = zip::ZipWriter::new(fs::File::create(&dest).map_err(err)?);
        fn add(zip: &mut zip::ZipWriter<fs::File>, base: &Path, dir: &Path) -> Result<()> {
            for entry in fs::read_dir(dir).map_err(err)? {
                let e = entry.map_err(err)?;
                let p = e.path();
                if e.file_type().map_err(err)?.is_symlink() {
                    continue;
                }
                if p.is_dir() {
                    add(zip, base, &p)?;
                } else {
                    zip.start_file(
                        p.strip_prefix(base)
                            .map_err(err)?
                            .to_string_lossy()
                            .replace('\\', "/"),
                        zip::write::SimpleFileOptions::default()
                            .compression_method(zip::CompressionMethod::Deflated),
                    )
                    .map_err(err)?;
                    zip.write_all(&fs::read(p).map_err(err)?).map_err(err)?;
                }
            }
            Ok(())
        }
        add(&mut zip, &source, &source)?;
        zip.finish().map_err(err)?;
    } else {
        fs::copy(&source, &dest).map_err(err)?;
    }
    Ok(Some(dest.to_string_lossy().into()))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn missing_file_reconnect_keeps_original_and_history() {
        let d = tempfile::tempdir().unwrap();
        let root = d.path();
        fs::create_dir(root.join("exports")).unwrap();
        let old = root.join("exports/old.png");
        fs::write(&old, b"image bytes").unwrap();
        let item = record(
            root,
            json!({"projectId":"test","kind":"png","path":old,"name":"Original"}),
        )
        .unwrap();
        let id = item["id"].as_str().unwrap();
        let external = root.join("external.png");
        fs::rename(&old, &external).unwrap();
        assert_eq!(list(root).unwrap()[0]["missing"], true);
        assert!(reconnect(root, id, &root.join("output-history.json")).is_err());
        let repaired = reconnect(root, id, &external).unwrap();
        assert_eq!(repaired["created"], item["created"]);
        assert_eq!(
            fs::read(repaired["path"].as_str().unwrap()).unwrap(),
            b"image bytes"
        );
        assert_eq!(list(root).unwrap()[0]["missing"], false);
        remove(root, id).unwrap();
        assert!(external.exists());
        assert!(list(root).unwrap().is_empty());
    }
    #[test]
    fn concurrent_output_records_do_not_overwrite_each_other() {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir(root.path().join("exports")).unwrap();
        let mut handles = Vec::new();
        for i in 0..16 {
            let root = root.path().to_path_buf();
            handles.push(std::thread::spawn(move || {
                let path = root.join("exports").join(format!("{i}.png"));
                fs::write(&path, b"test").unwrap();
                record(
                    &root,
                    json!({"projectId":"test","kind":"png","path":path,"name":i.to_string()}),
                )
                .unwrap();
            }));
        }
        for handle in handles {
            handle.join().unwrap();
        }
        assert_eq!(list(root.path()).unwrap().len(), 16);
    }
    #[test]
    fn recovers_corrupt_history_and_interrupted_moves() {
        let d = tempfile::tempdir().unwrap();
        let root = d.path();
        fs::create_dir(root.join("exports")).unwrap();
        let path = root.join("exports/test.png");
        fs::write(&path, b"png").unwrap();
        let input = json!({"projectId":"test","kind":"png","path":path,"name":"Imagen"});
        let item = record(root, input.clone()).unwrap();
        record(root, input).unwrap();
        assert_eq!(list(root).unwrap().len(), 1);
        fs::write(root.join("output-history.json"), b"{bad").unwrap();
        assert_eq!(list(root).unwrap()[0]["id"], item["id"]);
        assert!(root.join("recovery-files").exists());
        let folder = root
            .join("deleted-outputs")
            .join(uuid::Uuid::new_v4().to_string());
        fs::create_dir_all(&folder).unwrap();
        let target = folder.join("test.png");
        atomic(
            &folder.join("entry.json"),
            &serde_json::to_vec(&item).unwrap(),
        )
        .unwrap();
        atomic(
            &root.join("output-pending.json"),
            &serde_json::to_vec(&json!({"kind":"remove","from":path,"to":target,"item":item}))
                .unwrap(),
        )
        .unwrap();
        fs::rename(&path, &target).unwrap();
        assert!(list(root).unwrap().is_empty());
        assert_eq!(deleted(root).unwrap().len(), 1);
        let restored = root.join("exports/restored.png");
        let mut next = item.clone();
        next["path"] = json!(restored);
        atomic(
            &root.join("output-pending.json"),
            &serde_json::to_vec(&json!({"kind":"restore","from":target,"to":restored,"item":next}))
                .unwrap(),
        )
        .unwrap();
        fs::rename(&target, &restored).unwrap();
        assert_eq!(list(root).unwrap()[0]["path"], json!(restored));
        assert!(deleted(root).unwrap().is_empty());
        assert!(!root.join("output-pending.json").exists());
    }
    #[test]
    fn history_and_boundary() {
        let d = tempfile::tempdir().unwrap();
        fs::create_dir(d.path().join("exports")).unwrap();
        let p = d.path().join("exports/test.png");
        fs::write(&p, b"data").unwrap();
        let outside = d.path().join("keep");
        fs::write(&outside, b"safe").unwrap();
        assert!(confined(d.path(), outside.to_str().unwrap()).is_err());
        let a = record(
            d.path(),
            json!({"projectId":"test","kind":"png","path":p,"name":"Image"}),
        )
        .unwrap();
        let id = a["id"].as_str().unwrap();
        update(d.path(), id, "Renamed").unwrap();
        assert_eq!(get(d.path(), id).unwrap()["name"], "Renamed");
        remove(d.path(), id).unwrap();
        assert!(!p.exists());
        assert!(outside.exists());
        assert!(list(d.path()).unwrap().is_empty());
        let trash = deleted(d.path()).unwrap();
        assert_eq!(trash.len(), 1);
        let restored = restore(d.path(), trash[0]["archiveId"].as_str().unwrap()).unwrap();
        assert_eq!(
            fs::read(restored["path"].as_str().unwrap()).unwrap(),
            b"data"
        );
        assert_eq!(list(d.path()).unwrap().len(), 1);
        assert!(deleted(d.path()).unwrap().is_empty());
        assert!(restore(d.path(), "../outside").is_err());
    }
}
