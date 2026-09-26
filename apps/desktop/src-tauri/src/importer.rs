use crate::storage::{err, Result};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use std::{fs, path::Path};
pub fn read_selected(path: &Path) -> Result<Value> {
    let limit = 200 * 1024 * 1024u64;
    if fs::metadata(path).map_err(err)?.len() > limit {
        return Err("Límite de importación: 200 MB".into());
    }
    let bytes = fs::read(path).map_err(err)?;
    let name = path.file_name().ok_or("Nombre inválido")?.to_string_lossy();
    if path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("glb") || e.eq_ignore_ascii_case("ifc"))
    {
        return Ok(json!({"name":name,"data":STANDARD.encode(bytes)}));
    }
    if !path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("gltf"))
    {
        return Err("Se requiere GLB, glTF 2.0 o IFC".into());
    }
    let document: Value = serde_json::from_slice(&bytes).map_err(err)?;
    if document["asset"]["version"] != "2.0" {
        return Err("Se requiere glTF 2.0".into());
    }
    let root = path
        .parent()
        .ok_or("Carpeta ausente")?
        .canonicalize()
        .map_err(err)?;
    let mut total = bytes.len() as u64;
    let mut resources = serde_json::Map::new();
    for key in ["buffers", "images"] {
        if let Some(entries) = document[key].as_array() {
            for entry in entries {
                if let Some(uri) = entry["uri"].as_str() {
                    if uri.starts_with("data:") {
                        continue;
                    }
                    if resources.contains_key(uri) {
                        continue;
                    }
                    let decoded = percent_encoding::percent_decode_str(uri)
                        .decode_utf8()
                        .map_err(err)?;
                    let relative = Path::new(decoded.as_ref());
                    if relative.is_absolute()
                        || decoded.contains(':')
                        || decoded.contains('\\')
                        || relative
                            .components()
                            .any(|c| !matches!(c, std::path::Component::Normal(_)))
                    {
                        return Err(
                            "Dependencia fuera de la carpeta o URL remota no permitida".into()
                        );
                    }
                    let target = root
                        .join(relative)
                        .canonicalize()
                        .map_err(|_| format!("Falta la dependencia: {uri}"))?;
                    if !target.starts_with(&root) {
                        return Err("La dependencia sale de la carpeta autorizada".into());
                    }
                    total += fs::metadata(&target).map_err(err)?.len();
                    if total > limit || resources.len() >= 512 {
                        return Err("Demasiadas dependencias o más de 200 MB".into());
                    }
                    resources.insert(
                        uri.into(),
                        Value::String(STANDARD.encode(fs::read(target).map_err(err)?)),
                    );
                }
            }
        }
    }
    Ok(json!({"name":name,"json":document,"resources":resources}))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn external_unicode_and_escape() {
        let d = tempfile::tempdir().unwrap();
        fs::write(d.path().join("textura á.bin"), [1, 2, 3]).unwrap();
        let path = d.path().join("scene.gltf");
        fs::write(
            &path,
            r#"{"asset":{"version":"2.0"},"buffers":[{"uri":"textura%20%C3%A1.bin"}]}"#,
        )
        .unwrap();
        assert_eq!(
            read_selected(&path).unwrap()["resources"]["textura%20%C3%A1.bin"],
            "AQID"
        );
        fs::write(
            &path,
            r#"{"asset":{"version":"2.0"},"buffers":[{"uri":"../secret.bin"}]}"#,
        )
        .unwrap();
        assert!(read_selected(&path).is_err());
        fs::write(
            &path,
            r#"{"asset":{"version":"2.0"},"buffers":[{"uri":"https://example.com/a.bin"}]}"#,
        )
        .unwrap();
        assert!(read_selected(&path).is_err());
    }
}
