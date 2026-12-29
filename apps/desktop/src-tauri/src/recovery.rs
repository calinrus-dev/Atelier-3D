use crate::storage::{self, err, Result};
use serde_json::{json, Value};
use std::{
    fs,
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};
fn now() -> Result<u64> {
    Ok(SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(err)?
        .as_secs())
}
/// Keeps the serialized document of a project that `storage::save` has validated.
pub fn checkpoint(root: &Path, id: &str, document: &[u8]) -> Result<()> {
    let dir = root.join("recovery").join(id);
    fs::create_dir_all(&dir).map_err(err)?;
    let mut stamps: Vec<u64> = fs::read_dir(&dir)
        .map_err(err)?
        .filter_map(|e| e.ok())
        .filter_map(|e| e.path().file_stem()?.to_str()?.parse().ok())
        .collect();
    stamps.sort_unstable();
    let time = now()?;
    if stamps
        .last()
        .is_some_and(|last| time.saturating_sub(*last) < 300)
    {
        return Ok(());
    }
    storage::atomic(&dir.join(format!("{time}.json")), document)?;
    // Only immutable checkpoints created in this validated project directory rotate.
    let remove = stamps.len().saturating_sub(9);
    for stamp in stamps.into_iter().take(remove) {
        fs::remove_file(dir.join(format!("{stamp}.json"))).map_err(err)?;
    }
    Ok(())
}
pub fn list(root: &Path) -> Result<Vec<Value>> {
    let mut out = Vec::new();
    let recovery = root.join("recovery");
    if recovery.is_dir() {
        for entry in fs::read_dir(recovery).map_err(err)? {
            let entry = entry.map_err(err)?;
            let id = entry.file_name().to_string_lossy().into_owned();
            if !storage::valid_id(&id) || !entry.path().is_dir() {
                continue;
            }
            for file in fs::read_dir(entry.path()).map_err(err)? {
                let path = file.map_err(err)?.path();
                let Some(stamp) = path
                    .file_stem()
                    .and_then(|v| v.to_str())
                    .and_then(|v| v.parse::<u64>().ok())
                else {
                    continue;
                };
                if let Ok(doc) = read_checked(&path) {
                    out.push(json!({"id":id,"key":stamp.to_string(),"name":doc["name"],"modified":doc["modified"],"time":stamp}));
                }
            }
        }
    }
    for file in fs::read_dir(root.join("projects")).map_err(err)? {
        let path = file.map_err(err)?.path();
        let name = path.file_name().unwrap_or_default().to_string_lossy();
        let Some(id) = name
            .strip_suffix(".json.bak")
            .filter(|v| storage::valid_id(v))
        else {
            continue;
        };
        if let Ok(doc) = read_checked(&path) {
            out.push(json!({"id":id,"key":"backup","name":doc["name"],"modified":doc["modified"],"time":0}));
        }
    }
    let migrations = root.join("migration-backups");
    if migrations.is_dir() {
        for entry in fs::read_dir(migrations).map_err(err)? {
            let path = entry.map_err(err)?.path();
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            for version in ["v1", "v2"] {
                let Some(id) = name
                    .strip_suffix(&format!(".{version}.json"))
                    .filter(|v| storage::valid_id(v))
                else {
                    continue;
                };
                if let Ok(doc) = read_checked(&path) {
                    out.push(json!({"id":id,"key":format!("migration-{version}"),"name":format!("{} · Antes de actualizar", doc["name"].as_str().unwrap_or("Proyecto")),"modified":doc["modified"],"time":0}));
                }
            }
        }
    }
    out.sort_by(|a, b| b["modified"].as_str().cmp(&a["modified"].as_str()));
    out.truncate(1000);
    Ok(out)
}
fn read_checked(path: &Path) -> Result<Value> {
    if fs::metadata(path).map_err(err)?.len() > 20 * 1024 * 1024 {
        return Err("Copia demasiado grande".into());
    }
    let doc: Value = serde_json::from_slice(&fs::read(path).map_err(err)?).map_err(err)?;
    storage::validate(&doc)?;
    Ok(doc)
}
pub fn restore_copy(root: &Path, id: &str, key: &str) -> Result<Value> {
    if !storage::valid_id(id) {
        return Err("ID inválido".into());
    }
    let path = if let Some(version @ ("v1" | "v2")) = key.strip_prefix("migration-") {
        root.join("migration-backups")
            .join(format!("{id}.{version}.json"))
    } else if key == "backup" {
        root.join("projects").join(format!("{id}.json.bak"))
    } else {
        let stamp = key.parse::<u64>().map_err(|_| "Copia inválida")?;
        root.join("recovery").join(id).join(format!("{stamp}.json"))
    };
    let mut doc = read_checked(&path)?;
    if doc["id"] != id {
        return Err("La copia no corresponde al proyecto".into());
    }
    doc["id"] = json!(uuid::Uuid::new_v4().to_string());
    let title = doc["name"]
        .as_str()
        .unwrap_or("Proyecto")
        .chars()
        .take(155)
        .collect::<String>();
    doc["name"] = json!(format!("{title} · Recuperado"));
    storage::save(root, &doc)?;
    Ok(doc)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn recovery_keeps_original_and_rejects_paths() {
        let dir = tempfile::tempdir().unwrap();
        storage::init(dir.path()).unwrap();
        let doc = json!({"format":"atelier-project","version":1,"id":"fixture","name":"Prueba","nodes":[],"resources":{},"modified":"2026-09-26"});
        storage::save(dir.path(), &doc).unwrap();
        storage::save(dir.path(), &doc).unwrap();
        let entries = list(dir.path()).unwrap();
        assert!(entries.len() >= 2);
        let recovered =
            restore_copy(dir.path(), "fixture", entries[0]["key"].as_str().unwrap()).unwrap();
        assert_ne!(recovered["id"], doc["id"]);
        assert_eq!(
            read_checked(&dir.path().join("projects/fixture.json")).unwrap(),
            doc
        );
        assert!(restore_copy(dir.path(), "../outside", "backup").is_err());
        assert!(restore_copy(dir.path(), "fixture", "../1").is_err());
    }
}
