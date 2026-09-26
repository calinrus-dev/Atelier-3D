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
pub fn list(root: &Path) -> Result<Vec<Value>> {
    let p = root.join("output-history.json");
    if !p.exists() {
        return Ok(vec![]);
    }
    serde_json::from_slice(&fs::read(p).map_err(err)?).map_err(err)
}
fn save(root: &Path, items: &[Value]) -> Result<()> {
    atomic(
        &root.join("output-history.json"),
        &serde_json::to_vec_pretty(items).map_err(err)?,
    )
}
pub fn record(root: &Path, mut item: Value) -> Result<Value> {
    confined(root, item["path"].as_str().ok_or("Falta archivo")?)?;
    if !item["projectId"].as_str().is_some_and(valid_id)
        || !["mp4", "png", "glb", "web", "frames", "pdf"]
            .contains(&item["kind"].as_str().unwrap_or(""))
    {
        return Err("Registro de exportación inválido".into());
    }
    item["id"] = json!(uuid::Uuid::new_v4().to_string());
    item["created"] = json!(std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(err)?
        .as_millis() as u64);
    let mut items = list(root)?;
    items.insert(0, item.clone());
    save(root, &items)?;
    Ok(item)
}
pub fn update(root: &Path, id: &str, name: &str) -> Result<()> {
    if name.trim().is_empty() || name.len() > 300 {
        return Err("Nombre inválido".into());
    }
    let mut items = list(root)?;
    let item = items
        .iter_mut()
        .find(|a| a["id"] == id)
        .ok_or("Salida no encontrada")?;
    item["name"] = json!(name.trim());
    save(root, &items)
}
pub fn get(root: &Path, id: &str) -> Result<Value> {
    list(root)?
        .into_iter()
        .find(|a| a["id"] == id)
        .ok_or("Salida no encontrada".into())
}
pub fn remove(root: &Path, id: &str) -> Result<()> {
    let item = get(root, id)?;
    let path = confined(root, item["path"].as_str().ok_or("Falta archivo")?)?;
    if path.is_dir() {
        fs::remove_dir_all(&path).map_err(err)?;
    } else {
        fs::remove_file(&path).map_err(err)?;
    }
    let mut items = list(root)?;
    items.retain(|a| a["id"] != id);
    save(root, &items)
}
pub fn preview(root: &Path, id: &str) -> Result<(String, Arc<AtomicBool>)> {
    let item = get(root, id)?;
    let file = confined(root, item["path"].as_str().ok_or("Falta archivo")?)?;
    let mime = match file.extension().and_then(|s| s.to_str()) {
        Some("mp4") => "video/mp4",
        Some("png") => "image/png",
        Some("pdf") => "application/pdf",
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
                for (name, value) in [
                    ("Content-Type", mime.to_string()),
                    ("Accept-Ranges", "bytes".into()),
                    ("Access-Control-Allow-Origin", "*".into()),
                    ("Cache-Control", "no-store".into()),
                ] {
                    if let Ok(h) = tiny_http::Header::from_bytes(name, value) {
                        response.add_header(h);
                    }
                }
                if status == 206 {
                    response.add_header(
                        tiny_http::Header::from_bytes(
                            "Content-Range",
                            format!("bytes {start}-{end}/{len}"),
                        )
                        .unwrap(),
                    );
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
    }
}
