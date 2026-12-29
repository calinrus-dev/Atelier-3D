use base64::{engine::general_purpose::STANDARD, Engine};
use rusqlite::{params, Connection};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, HashSet},
    fs,
    io::{Read, Seek, Write},
    path::{Path, PathBuf},
};
pub type Result<T> = std::result::Result<T, String>;
pub fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
pub fn hash(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
pub fn valid_id(s: &str) -> bool {
    !s.is_empty()
        && s.len() < 180
        && !["__proto__", "constructor", "prototype"].contains(&s)
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}
pub fn valid_hash(s: &str) -> bool {
    s.len() == 64
        && s.bytes()
            .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
}
pub fn decode(data: &str, max: usize) -> Result<Vec<u8>> {
    if data.len() > max * 4 / 3 + 8 {
        return Err("Archivo demasiado grande".into());
    }
    let bytes = STANDARD.decode(data).map_err(err)?;
    if bytes.len() > max {
        return Err("Archivo demasiado grande".into());
    }
    Ok(bytes)
}
pub fn mutation_lock() -> Result<std::sync::MutexGuard<'static, ()>> {
    static WRITES: std::sync::Mutex<()> = std::sync::Mutex::new(());
    WRITES.lock().map_err(err)
}
const INDEX_SCHEMA: &str = "CREATE TABLE IF NOT EXISTS library(id TEXT PRIMARY KEY, json TEXT NOT NULL); CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,name TEXT NOT NULL,modified TEXT NOT NULL);";
fn checked_index(root: &Path) -> rusqlite::Result<Connection> {
    let connection = Connection::open(root.join("catalog.sqlite"))?;
    connection.busy_timeout(std::time::Duration::from_secs(5))?;
    let check: String = connection.query_row("PRAGMA quick_check", [], |row| row.get(0))?;
    if check != "ok" {
        return Err(rusqlite::Error::SqliteFailure(
            rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_CORRUPT),
            Some(check),
        ));
    }
    connection.execute_batch(INDEX_SCHEMA)?;
    Ok(connection)
}
fn quarantine(root: &Path, path: &Path) -> Result<PathBuf> {
    // Only a caller-owned file is moved; never recurse or follow a link to its target.
    if path.parent() != Some(root) && path.parent() != Some(root.join("library").as_path()) {
        return Err("Archivo fuera del almacén".into());
    }
    let dir = root
        .join("recovery-files")
        .join(uuid::Uuid::new_v4().to_string());
    fs::create_dir_all(&dir).map_err(err)?;
    let to = dir.join(path.file_name().ok_or("Archivo sin nombre")?);
    fs::rename(path, &to).map_err(err)?;
    Ok(to)
}
fn read_library_file(path: &Path) -> Result<Value> {
    if fs::metadata(path).map_err(err)?.len() > 20 * 1024 * 1024 {
        return Err("Recurso demasiado grande".into());
    }
    let value: Value = serde_json::from_slice(&fs::read(path).map_err(err)?).map_err(err)?;
    validate_library(&value)?;
    Ok(value)
}
pub fn validate_library(asset: &Value) -> Result<()> {
    let id = asset["id"]
        .as_str()
        .filter(|v| valid_id(v))
        .ok_or("ID inválido")?;
    let scope = &asset["scope"];
    match scope["kind"].as_str() {
        Some("all-projects") => (),
        Some("single-project") if scope["projectId"].as_str().is_some_and(valid_id) => (),
        Some("selected-projects")
            if scope["projectIds"].as_array().is_some_and(|v| {
                !v.is_empty()
                    && v.len() <= 1000
                    && v.iter().all(|x| x.as_str().is_some_and(valid_id))
            }) => {}
        _ => return Err("Alcance inválido".into()),
    }
    validate(
        &json!({"format":"atelier-project","version":1,"id":id,"nodes":asset["nodes"],"resources":asset["resources"]}),
    )
}
pub fn init(root: &Path) -> Result<()> {
    let _guard = mutation_lock()?;
    for dir in ["assets", "projects", "exports", "jobs", "library"] {
        fs::create_dir_all(root.join(dir)).map_err(err)?;
    }
    let mut notices = Vec::new();
    let mut connection = match checked_index(root) {
        Ok(connection) => connection,
        Err(error) => {
            // Busy/permission/full-disk failures are not corruption and must not move data.
            let corrupt = matches!(&error, rusqlite::Error::SqliteFailure(code, _) if matches!(
                code.code, rusqlite::ErrorCode::DatabaseCorrupt | rusqlite::ErrorCode::NotADatabase
            ));
            if !corrupt {
                return Err(format!("No se pudo abrir el índice local: {error}"));
            }
            for name in [
                "catalog.sqlite",
                "catalog.sqlite-wal",
                "catalog.sqlite-shm",
                "catalog.sqlite-journal",
            ] {
                let path = root.join(name);
                if path.exists() {
                    quarantine(root, &path)?;
                }
            }
            notices.push(json!({"kind":"index","name":"Índice local","message":"Se ha reconstruido el índice. El archivo anterior está conservado en Recuperación."}));
            checked_index(root).map_err(err)?
        }
    };
    // Preserve legacy DB-only entries before making file manifests authoritative.
    {
        let mut query = connection
            .prepare("SELECT json FROM library")
            .map_err(err)?;
        for serialized in query
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(err)?
        {
            let serialized = serialized.map_err(err)?;
            if let Ok(value) = serde_json::from_str::<Value>(&serialized) {
                if validate_library(&value).is_ok() {
                    let path = root
                        .join("library")
                        .join(format!("{}.json", value["id"].as_str().unwrap()));
                    if !path.exists() {
                        atomic(&path, serialized.as_bytes())?;
                    }
                }
            }
        }
    }
    let transaction = connection.transaction().map_err(err)?;
    transaction
        .execute("DELETE FROM library", [])
        .map_err(err)?;
    for item in fs::read_dir(root.join("library")).map_err(err)? {
        let entry = item.map_err(err)?;
        let path = entry.path();
        if !entry.file_type().map_err(err)?.is_file()
            || path.extension().is_none_or(|e| e != "json")
        {
            continue;
        }
        let value = match read_library_file(&path) {
            Ok(value) => value,
            Err(error) => {
                let name = path.file_name().unwrap().to_string_lossy().into_owned();
                let backup = path.with_file_name(format!("{name}.bak"));
                let previous = read_library_file(&backup).ok();
                match quarantine(root, &path) {
                    Ok(_) => {
                        notices.push(json!({"kind":"library","name":name,"message":if previous.is_some() { "Se ha restaurado la copia anterior del recurso." } else { "Se ha apartado un recurso ilegible; los demás siguen disponibles." },"detail":error}));
                        match previous {
                            Some(value) => {
                                atomic(&path, &serde_json::to_vec(&value).map_err(err)?)?;
                                value
                            }
                            None => continue,
                        }
                    }
                    Err(_) => {
                        notices.push(json!({"kind":"library","name":name,"message":"No se puede leer este recurso. Se conserva en su ubicación y se omite del índice.","detail":error}));
                        continue;
                    }
                }
            }
        };
        if path.file_stem().and_then(|s| s.to_str()) != value["id"].as_str() {
            notices.push(json!({"kind":"library","name":path.file_name().unwrap().to_string_lossy(),"message":"El identificador del recurso no coincide con su archivo. No se ha cargado."}));
            continue;
        }
        transaction
            .execute(
                "INSERT OR REPLACE INTO library VALUES (?1,?2)",
                params![
                    value["id"].as_str().unwrap(),
                    serde_json::to_string(&value).map_err(err)?
                ],
            )
            .map_err(err)?;
    }
    transaction
        .execute("DELETE FROM projects", [])
        .map_err(err)?;
    for (id, path) in project_files(root)? {
        if let Some((name, modified)) = read_listing(&id, &path) {
            transaction
                .execute(
                    "INSERT INTO projects VALUES (?1,?2,?3)",
                    params![id, name, modified],
                )
                .map_err(err)?;
        }
    }
    transaction.commit().map_err(err)?;
    if !notices.is_empty() {
        atomic(
            &root.join("recovery-notices.json"),
            &serde_json::to_vec(&notices).map_err(err)?,
        )?;
    }
    Ok(())
}
pub fn db(root: &Path) -> Result<Connection> {
    let connection = Connection::open(root.join("catalog.sqlite")).map_err(err)?;
    connection
        .busy_timeout(std::time::Duration::from_secs(5))
        .map_err(err)?;
    Ok(connection)
}
pub fn atomic(path: &Path, data: &[u8]) -> Result<()> {
    let tmp = path.with_extension(format!("{}.partial", uuid::Uuid::new_v4()));
    let mut file = fs::File::create(&tmp).map_err(err)?;
    file.write_all(data).map_err(err)?;
    file.sync_all().map_err(err)?;
    drop(file);
    if path.exists() {
        // Preserve the extension: project.json and project.png must not share a backup.
        let backup = path.with_file_name(format!(
            "{}.bak",
            path.file_name().ok_or("Ruta sin nombre")?.to_string_lossy()
        ));
        fs::copy(path, backup).map_err(err)?;
    }
    fs::rename(&tmp, path).map_err(err)?;
    Ok(())
}
pub fn put_asset(root: &Path, bytes: &[u8]) -> Result<String> {
    if bytes.len() > 200 * 1024 * 1024 || bytes.len() < 20 || &bytes[0..4] != b"glTF" {
        return Err("Se requiere un GLB de hasta 200 MB".into());
    }
    let h = hash(bytes);
    let dest = root.join("assets").join(format!("{h}.glb"));
    if !dest.exists() {
        atomic(&dest, bytes)?;
    }
    Ok(h)
}
pub fn asset_path(root: &Path, h: &str) -> Result<PathBuf> {
    if !valid_hash(h) {
        return Err("Hash inválido".into());
    }
    Ok(root.join("assets").join(format!("{h}.glb")))
}
/// Entries of `requires` that this build can open.
const FEATURES: [&str; 1] = ["scenario-deltas"];
/// What a file declares before anything else in it is interpreted.
#[derive(Default, Deserialize)]
#[serde(default)]
struct Envelope {
    version: Value,
    requires: Value,
}
fn only(s: &str, valid: fn(&u8) -> bool) -> bool {
    !s.is_empty() && s.as_bytes().iter().all(valid)
}
fn valid_writer(s: &str) -> bool {
    let (rest, build) = s.split_once('+').unwrap_or((s, "0"));
    let (core, tag) = rest.split_once('-').unwrap_or((rest, "0"));
    let label = |s| only(s, |b| b.is_ascii_alphanumeric() || b".-".contains(b));
    let number = |s: &str| only(s, u8::is_ascii_digit) && (s == "0" || !s.starts_with('0'));
    let core = core.split('.').map(number);
    s.len() <= 64 && label(build) && label(tag) && core.eq([true; 3])
}
fn valid_requires(value: &Value) -> bool {
    let part = |s| only(s, |b| b.is_ascii_lowercase() || b.is_ascii_digit());
    let mut seen = HashSet::new();
    let mut name = |s| {
        str::len(s) <= 64
            && !s.starts_with(|c: char| c.is_ascii_digit())
            && s.split('-').all(part)
            && seen.insert(s)
    };
    value
        .as_array()
        .is_some_and(|v| v.len() <= 64 && v.iter().all(|v| v.as_str().is_some_and(&mut name)))
}
fn understood(requires: &Value) -> bool {
    let known = |name: &Value| FEATURES.iter().any(|feature| name == feature);
    requires.as_array().is_none_or(|v| v.iter().all(known))
}
/// Optional before version 3, but checked and honoured whenever it is present.
fn readable(doc: &Value) -> bool {
    let present = |key, valid: &dyn Fn(&Value) -> bool| match doc.get(key) {
        Some(value) => valid(value),
        None => doc["version"] != 3,
    };
    doc["format"] == "atelier-project"
        && [1, 2, 3].iter().any(|version| doc["version"] == *version)
        && present("writerVersion", &|v| v.as_str().is_some_and(valid_writer))
        && present("requires", &|v| valid_requires(v) && understood(v))
}
/// Nodes of a scenario stored as its difference from `base`: the base without
/// `removed`, plus each record of `placed` at its final position.
fn place_nodes<'a>(base: &'a Value, delta: &'a Value) -> Option<Vec<&'a Value>> {
    let list = |key| delta[key].as_array().filter(|v| v.len() <= 10000);
    let (removed, placed) = (list("removed")?, list("placed")?);
    let base = base["nodes"].as_array()?;
    let mut kept: HashSet<&str> = base.iter().filter_map(|n| n["id"].as_str()).collect();
    let mut remove = |id: &'a Value| id.as_str().is_some_and(|id| kept.remove(id));
    if !removed.iter().all(&mut remove) {
        return None;
    }
    for record in placed {
        kept.remove(record["node"]["id"].as_str()?);
    }
    let mut rest = base
        .iter()
        .filter(|n| n["id"].as_str().is_some_and(|id| kept.contains(id)));
    let mut nodes = Vec::with_capacity(kept.len() + placed.len());
    for record in placed {
        let at = record["at"].as_u64()?;
        while (nodes.len() as u64) < at {
            nodes.push(rest.next()?);
        }
        if nodes.len() as u64 != at {
            return None;
        }
        nodes.push(&record["node"]);
    }
    nodes.extend(rest);
    Some(nodes)
}
/// Sections that the base has and its difference neither replaces nor inherits.
fn omitted_sections<'a>(base: &Value, delta: &'a Value) -> Option<HashSet<&'a str>> {
    let names = delta["omitted"].as_array().filter(|v| v.len() <= 32)?;
    let mut omitted = HashSet::new();
    for name in names {
        let name = name.as_str()?;
        if ["nodes", "selections"].contains(&name)
            || base.get(name).is_none()
            || delta.get(name).is_some()
            || !omitted.insert(name)
        {
            return None;
        }
    }
    Some(omitted)
}
pub fn validate(doc: &Value) -> Result<()> {
    if !readable(doc) || !valid_id(doc["id"].as_str().unwrap_or("")) {
        return Err("Proyecto o versión no compatible".into());
    }
    let nodes = doc["nodes"].as_array().ok_or("Faltan nodos")?;
    if let Some(snapshots) = doc["snapshots"].as_array() {
        if snapshots.len() > 12 {
            return Err("Demasiados escenarios".into());
        }
        let announced = |v: &Vec<Value>| v.contains(&json!("scenario-deltas"));
        let deltas = doc["version"] == 3 && doc["requires"].as_array().is_some_and(announced);
        let mut seen = HashSet::new();
        let mut complete = HashMap::new();
        for snapshot in snapshots {
            let id = snapshot["id"].as_str().ok_or("Escenario sin ID")?;
            if !valid_id(id) || !seen.insert(id) {
                return Err("Escenario inválido o duplicado".into());
            }
            let (nodes, base, omitted) = match snapshot.get("base") {
                None => {
                    complete.insert(id, snapshot);
                    let nodes = snapshot["nodes"].as_array().ok_or("Faltan nodos")?;
                    (nodes.iter().collect(), &Value::Null, HashSet::new())
                }
                Some(base) => base
                    .as_str()
                    .filter(|_| deltas && snapshot.get("nodes").is_none())
                    .and_then(|base| complete.get(base).copied())
                    .and_then(|base| {
                        let nodes = place_nodes(base, snapshot)?;
                        Some((nodes, base, omitted_sections(base, snapshot)?))
                    })
                    .ok_or("Escenario inválido o duplicado")?,
            };
            let section = |key| {
                let inherited = || base.get(key).filter(|_| !omitted.contains(key));
                snapshot.get(key).or_else(inherited)
            };
            let resources = section("resources").unwrap_or(&doc["resources"]);
            if resources
                .as_object()
                .is_none_or(|r| r.keys().any(|h| doc["resources"].get(h).is_none()))
            {
                return Err("Faltan recursos de escenario en el proyecto".into());
            }
            validate_scene(
                &nodes,
                resources,
                section("options").unwrap_or(&Value::Null),
            )?;
        }
    }
    validate_scene(
        &nodes.iter().collect::<Vec<_>>(),
        &doc["resources"],
        &doc["options"],
    )
}
fn validate_scene(nodes: &[&Value], resources: &Value, options: &Value) -> Result<()> {
    if nodes.len() > 10000 {
        return Err("Demasiados nodos".into());
    }
    let mut parents = HashMap::with_capacity(nodes.len());
    for n in nodes {
        let id = n["id"].as_str().ok_or("Nodo sin ID")?;
        if !valid_id(id) || parents.insert(id, n["parentId"].as_str()).is_some() {
            return Err("ID inválido o duplicado".into());
        }
        let m = n["matrix"].as_array().ok_or("Matriz ausente")?;
        if m.len() != 16 || m.iter().any(|x| x.as_f64().is_none_or(|v| !v.is_finite())) {
            return Err("Matriz inválida".into());
        }
        let v: Vec<f64> = m.iter().map(|v| v.as_f64().unwrap()).collect();
        let det = v[0] * (v[5] * v[10] - v[6] * v[9]) - v[4] * (v[1] * v[10] - v[2] * v[9])
            + v[8] * (v[1] * v[6] - v[2] * v[5]);
        if !det.is_finite()
            || det.abs() < 1e-12
            || v[3].abs() > 1e-10
            || v[7].abs() > 1e-10
            || v[11].abs() > 1e-10
            || (v[15] - 1.0).abs() > 1e-10
        {
            return Err("Matriz singular o no afín".into());
        }
        let hash = n["asset"].as_str().ok_or("Recurso ausente")?;
        if !valid_hash(hash) || resources.get(hash).is_none() {
            return Err("Referencia de recurso inválida".into());
        }
        if let Some(materials) = n["materials"].as_object() {
            for material in materials.values() {
                if let Some(maps) = material["maps"].as_object() {
                    for value in maps.values() {
                        let hash = value.as_str().ok_or("Textura inválida")?;
                        if !valid_hash(hash) || resources.get(hash).is_none() {
                            return Err("Falta una textura del material".into());
                        }
                    }
                }
            }
        }
    }
    // Ancestor counts of checked nodes, so shared ancestors are walked once.
    let mut depths: HashMap<&str, usize> = HashMap::with_capacity(nodes.len());
    let mut path = Vec::new();
    for n in nodes {
        let mut cursor = n["id"].as_str().unwrap();
        let mut depth = loop {
            if let Some(depth) = depths.get(cursor) {
                break *depth;
            }
            let Some(parent) = parents[cursor] else {
                depths.insert(cursor, 0);
                break 0;
            };
            path.push(cursor);
            // A cycle never reaches a checked node, so it also ends here.
            if path.len() > 100 {
                return Err("Ciclo de jerarquía".into());
            }
            if !parents.contains_key(parent) {
                return Err("Padre inexistente".into());
            }
            cursor = parent;
        };
        if depth + path.len() > 100 {
            return Err("Ciclo de jerarquía".into());
        }
        while let Some(id) = path.pop() {
            depth += 1;
            depths.insert(id, depth);
        }
    }
    if let Some(options) = options.as_array() {
        if options.len() > 1000 {
            return Err("Demasiadas opciones".into());
        }
        let mut option_ids = HashSet::new();
        for o in options {
            let oid = o["id"].as_str().ok_or("Opción sin ID")?;
            if !valid_id(oid)
                || !option_ids.insert(oid)
                || !parents.contains_key(o["nodeId"].as_str().unwrap_or(""))
                || !["color", "material", "visibility", "model"]
                    .contains(&o["kind"].as_str().unwrap_or(""))
            {
                return Err("Opción inválida".into());
            }
            let values = o["values"].as_array().ok_or("Faltan valores de opción")?;
            if values.len() < 2
                || values.len() > 30
                || !values.iter().any(|v| v["id"] == o["initial"])
            {
                return Err("Valores de opción inválidos".into());
            }
            for value in values {
                for key in ["showNodes", "hideNodes"] {
                    if let Some(targets) = value[key].as_array() {
                        if targets
                            .iter()
                            .any(|t| !parents.contains_key(t.as_str().unwrap_or("")))
                        {
                            return Err("Variante con referencia ausente".into());
                        }
                    }
                }
            }
        }
    }
    Ok(())
}
pub fn save(root: &Path, doc: &Value) -> Result<()> {
    let _guard = mutation_lock()?;
    validate(doc)?;
    for (h, _) in doc["resources"].as_object().ok_or("Faltan recursos")? {
        if !asset_path(root, h)?.exists() {
            return Err(format!("Recurso faltante: {h}"));
        }
    }
    let id = doc["id"].as_str().unwrap();
    let bytes = serde_json::to_vec(doc).map_err(err)?;
    if bytes.len() > 20 * 1024 * 1024 {
        return Err("Documento demasiado grande".into());
    }
    let project_path = root.join("projects").join(format!("{id}.json"));
    if project_path.is_file() {
        let previous = fs::read(&project_path).map_err(err)?;
        let replaced: Envelope = serde_json::from_slice(&previous).unwrap_or_default();
        let number = |version: &Value| version.as_f64().unwrap_or(0.0);
        let (from, to) = (number(&replaced.version), number(&doc["version"]));
        // Another build saved something that this one would destroy.
        if from > to || !understood(&replaced.requires) {
            return Err("Proyecto o versión no compatible".into());
        }
        if from < to && [1.0, 2.0].contains(&from) {
            let dir = root.join("migration-backups");
            fs::create_dir_all(&dir).map_err(err)?;
            let archive = dir.join(format!("{id}.v{from}.json"));
            if !archive.exists() {
                atomic(&archive, &previous)?;
            }
        }
    }
    atomic(&project_path, &bytes)?;
    let checkpoint = crate::recovery::checkpoint(root, id, &bytes);
    // The document is already replaced, so index it even if its checkpoint failed.
    db(root)?
        .execute(
            "INSERT OR REPLACE INTO projects VALUES (?1,?2,?3)",
            params![
                id,
                doc["name"].as_str().unwrap_or("Proyecto"),
                doc["modified"].as_str().unwrap_or("")
            ],
        )
        .map_err(err)?;
    checkpoint
}
fn project_files(root: &Path) -> Result<Vec<(String, PathBuf)>> {
    let mut files = vec![];
    for entry in fs::read_dir(root.join("projects")).map_err(err)? {
        let path = entry.map_err(err)?.path();
        if let Some(id) = path
            .file_name()
            .and_then(|v| v.to_str())
            .and_then(|v| v.strip_suffix(".json"))
            .filter(|v| valid_id(v))
        {
            files.push((id.to_owned(), path));
        }
    }
    Ok(files)
}
/// Name and modification date, as `save` indexes them.
type Listing = (String, String);
fn read_listing(id: &str, path: &Path) -> Option<Listing> {
    let doc: Value = serde_json::from_slice(&fs::read(path).ok()?).ok()?;
    if doc["id"] != id || validate(&doc).is_err() {
        return None;
    }
    Some((
        doc["name"].as_str().unwrap_or("Proyecto").to_owned(),
        doc["modified"].as_str().unwrap_or("").to_owned(),
    ))
}
fn indexed_projects(index: &Connection) -> rusqlite::Result<HashMap<String, Listing>> {
    index.execute_batch(INDEX_SCHEMA)?;
    let mut query = index.prepare("SELECT id, name, modified FROM projects")?;
    let rows = query.query_map([], |row| Ok((row.get(0)?, (row.get(1)?, row.get(2)?))))?;
    rows.collect()
}
fn repair_index(
    index: &Connection,
    missing: &[(String, Listing)],
    stale: &[&String],
) -> rusqlite::Result<()> {
    let transaction = index.unchecked_transaction()?;
    for (id, (name, modified)) in missing {
        // A concurrent save may have indexed a newer revision.
        transaction.execute(
            "INSERT OR IGNORE INTO projects VALUES (?1,?2,?3)",
            params![id, name, modified],
        )?;
    }
    for id in stale {
        transaction.execute("DELETE FROM projects WHERE id = ?1", [id])?;
    }
    transaction.commit()
}
pub fn recent(root: &Path) -> Result<Vec<Value>> {
    let projects = root.join("projects");
    let index = db(root).and_then(|index| {
        let rows = indexed_projects(&index).map_err(err)?;
        Ok((index, rows))
    });
    let (index, mut rows) = match index {
        Ok((index, rows)) => (Some(index), rows),
        Err(_) => (None, HashMap::new()),
    };
    let mut items = vec![];
    let mut missing = vec![];
    for (id, path) in project_files(root)? {
        let (name, modified) = match rows.remove(&id) {
            Some(listing) => listing,
            None => {
                let Some(listing) = read_listing(&id, &path) else {
                    continue;
                };
                missing.push((id.clone(), listing.clone()));
                listing
            }
        };
        let thumbnail = fs::read(projects.join(format!("{id}.png")))
            .map(|b| format!("data:image/png;base64,{}", STANDARD.encode(b)))
            .unwrap_or_default();
        items.push(json!({"id":id,"name":name,"modified":modified,"thumbnail":thumbnail}));
    }
    let stale: Vec<_> = rows
        .keys()
        .filter(|id| !projects.join(format!("{id}.json")).is_file())
        .collect();
    if let Some(index) = index.filter(|_| !missing.is_empty() || !stale.is_empty()) {
        // The listing is complete without the repair; the next call retries it.
        let _ = repair_index(&index, &missing, &stale);
    }
    items.sort_by(|a, b| b["modified"].as_str().cmp(&a["modified"].as_str()));
    Ok(items)
}
pub fn remove_project(root: &Path, id: &str) -> Result<()> {
    let _guard = mutation_lock()?;
    if !valid_id(id) {
        return Err("ID inválido".into());
    }
    let projects = root.join("projects");
    if !projects.join(format!("{id}.json")).is_file() {
        return Err("Proyecto inexistente".into());
    }
    let archive = root
        .join("deleted-projects")
        .join(uuid::Uuid::new_v4().to_string());
    fs::create_dir_all(&archive).map_err(err)?;
    let mut moved = Vec::new();
    let result = (|| -> Result<()> {
        for extension in ["json", "png", "json.bak", "png.bak"] {
            let name = format!("{id}.{extension}");
            let from = projects.join(&name);
            if from.exists() {
                let to = archive.join(name);
                fs::rename(&from, &to).map_err(err)?;
                moved.push((from, to));
            }
        }
        db(root)?
            .execute("DELETE FROM projects WHERE id = ?1", [id])
            .map_err(err)?;
        Ok(())
    })();
    if result.is_err() {
        for (from, to) in moved.into_iter().rev() {
            fs::rename(to, from).map_err(err)?;
        }
    }
    result
}
pub fn write_portable(root: &Path, doc: &Value, dest: &Path) -> Result<()> {
    validate(doc)?;
    let resources = doc["resources"].as_object().ok_or("Faltan recursos")?;
    let document = serde_json::to_vec(doc).map_err(err)?;
    let mut total = document.len() as u64;
    if resources.len() > 999 || total > 20 * 1024 * 1024 {
        return Err("El paquete supera el límite de archivos o metadatos".into());
    }
    for h in resources.keys() {
        total += fs::metadata(asset_path(root, h)?).map_err(err)?.len();
    }
    if total > 500 * 1024 * 1024 {
        return Err("El paquete supera 500 MB".into());
    }
    let temp = dest.with_extension(format!("{}.partial", uuid::Uuid::new_v4()));
    let file = fs::File::create(&temp).map_err(err)?;
    let mut zip = zip::ZipWriter::new(file);
    let opt = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);
    zip.start_file("project.json", opt).map_err(err)?;
    zip.write_all(&document).map_err(err)?;
    for h in doc["resources"]
        .as_object()
        .ok_or("Faltan recursos")?
        .keys()
    {
        zip.start_file(format!("assets/{h}.glb"), opt)
            .map_err(err)?;
        zip.write_all(&fs::read(asset_path(root, h)?).map_err(err)?)
            .map_err(err)?;
    }
    zip.finish().map_err(err)?.sync_all().map_err(err)?;
    fs::rename(temp, dest).map_err(err)?;
    Ok(())
}
fn read_entries(
    source: impl Read + Seek,
    entry_limit: u64,
    total_limit: u64,
) -> Result<HashMap<String, Vec<u8>>> {
    let mut zip = zip::ZipArchive::new(source).map_err(err)?;
    if zip.len() > 1000 {
        return Err("Demasiados archivos".into());
    }
    let mut remaining = total_limit;
    let mut files = HashMap::new();
    for i in 0..zip.len() {
        let mut f = zip.by_index(i).map_err(err)?;
        let name = f.name().to_string();
        if name.contains("..")
            || name.contains('\\')
            || name.starts_with('/')
            || f.unix_mode().is_some_and(|m| m & 0o170000 == 0o120000)
        {
            return Err("Ruta o tamaño de paquete no permitido".into());
        }
        if name != "project.json"
            && !(name.starts_with("assets/")
                && name.ends_with(".glb")
                && valid_hash(&name[7..name.len() - 4]))
        {
            return Err("Archivo no permitido en el paquete".into());
        }
        let limit = entry_limit.min(remaining);
        let mut bytes = vec![];
        f.by_ref()
            .take(limit + 1)
            .read_to_end(&mut bytes)
            .map_err(err)?;
        let read = bytes.len() as u64;
        if read > limit || files.insert(name, bytes).is_some() {
            return Err("Archivo duplicado o excesivo".into());
        }
        remaining -= read;
    }
    Ok(files)
}
pub fn read_portable(root: &Path, path: &Path) -> Result<Value> {
    let files = read_entries(
        fs::File::open(path).map_err(err)?,
        200 * 1024 * 1024,
        500 * 1024 * 1024,
    )?;
    let doc: Value = serde_json::from_slice(files.get("project.json").ok_or("Falta project.json")?)
        .map_err(err)?;
    validate(&doc)?;
    for h in doc["resources"]
        .as_object()
        .ok_or("Faltan recursos")?
        .keys()
    {
        let b = files
            .get(&format!("assets/{h}.glb"))
            .ok_or("Recurso ausente")?;
        if hash(b) != *h {
            return Err("Hash incorrecto".into());
        }
    }
    for h in doc["resources"].as_object().unwrap().keys() {
        put_asset(root, &files[&format!("assets/{h}.glb")])?;
    }
    Ok(doc)
}
#[cfg(test)]
mod tests {
    #[test]
    fn migration_keeps_original_after_repeated_saves_and_restores_as_copy() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        super::init(root).unwrap();
        let mut doc = serde_json::json!({"format":"atelier-project","version":1,"id":"migration","name":"Original","nodes":[],"resources":{},"modified":"2026-09-26"});
        super::save(root, &doc).unwrap();
        let original = std::fs::read(root.join("projects/migration.json")).unwrap();
        doc["version"] = serde_json::json!(2);
        doc["name"] = serde_json::json!("Actualizado");
        super::save(root, &doc).unwrap();
        super::save(root, &doc).unwrap();
        assert_eq!(
            std::fs::read(root.join("migration-backups/migration.v1.json")).unwrap(),
            original
        );
        let restored = crate::recovery::restore_copy(root, "migration", "migration-v1").unwrap();
        assert_ne!(restored["id"], "migration");
        assert_eq!(restored["version"], 1);
        assert!(crate::recovery::list(root)
            .unwrap()
            .iter()
            .any(|v| v["key"] == "migration-v1"));
        assert_eq!(
            serde_json::from_slice::<serde_json::Value>(
                &std::fs::read(root.join("projects/migration.json")).unwrap()
            )
            .unwrap()["name"],
            "Actualizado"
        );
    }
    use super::*;
    #[test]
    fn corrupt_index_and_manifest_recover_without_losing_projects() {
        let root = tempfile::tempdir().unwrap();
        init(root.path()).unwrap();
        let project = json!({"format":"atelier-project","version":1,"id":"keep","name":"Original","modified":"2026-09-26","nodes":[],"resources":{}});
        save(root.path(), &project).unwrap();
        let before = fs::read(root.path().join("projects/keep.json")).unwrap();
        let item = json!({"id":"valid","name":"Recurso","scope":{"kind":"all-projects"},"nodes":[],"resources":{}});
        atomic(
            &root.path().join("library/valid.json"),
            &serde_json::to_vec(&item).unwrap(),
        )
        .unwrap();
        fs::write(root.path().join("library/broken.json"), b"{invalid").unwrap();
        fs::write(root.path().join("catalog.sqlite"), b"not a database").unwrap();
        init(root.path()).unwrap();
        assert_eq!(
            before,
            fs::read(root.path().join("projects/keep.json")).unwrap()
        );
        assert_eq!(
            db(root.path())
                .unwrap()
                .query_row("SELECT count(*) FROM library", [], |row| row
                    .get::<_, u32>(0))
                .unwrap(),
            1
        );
        assert_eq!(recent(root.path()).unwrap().len(), 1);
        let notices: Value =
            serde_json::from_slice(&fs::read(root.path().join("recovery-notices.json")).unwrap())
                .unwrap();
        assert_eq!(notices.as_array().unwrap().len(), 2);
        assert!(!root.path().join("library/broken.json").exists());
        assert_eq!(
            fs::read_dir(root.path().join("recovery-files"))
                .unwrap()
                .count(),
            2
        );
        init(root.path()).unwrap();
        assert_eq!(recent(root.path()).unwrap().len(), 1);
    }
    #[test]
    fn invalid_library_restores_backup_and_keeps_legacy_index_records() {
        let root = tempfile::tempdir().unwrap();
        init(root.path()).unwrap();
        let item =
            json!({"id":"previous","scope":{"kind":"all-projects"},"nodes":[],"resources":{}});
        let bytes = serde_json::to_vec(&item).unwrap();
        fs::write(root.path().join("library/previous.json.bak"), &bytes).unwrap();
        fs::write(root.path().join("library/previous.json"), b"broken").unwrap();
        let legacy =
            json!({"id":"legacy","scope":{"kind":"all-projects"},"nodes":[],"resources":{}});
        db(root.path())
            .unwrap()
            .execute(
                "INSERT INTO library VALUES (?1,?2)",
                params!["legacy", serde_json::to_string(&legacy).unwrap()],
            )
            .unwrap();
        init(root.path()).unwrap();
        assert_eq!(
            read_library_file(&root.path().join("library/previous.json")).unwrap(),
            item
        );
        assert_eq!(
            read_library_file(&root.path().join("library/legacy.json")).unwrap(),
            legacy
        );
    }
    #[test]
    fn deleting_project_preserves_shared_resources_and_other_projects() {
        let root = tempfile::tempdir().unwrap();
        init(root.path()).unwrap();
        let projects = root.path().join("projects");
        for name in ["chosen.json", "chosen.json.bak", "chosen.png", "other.json"] {
            fs::write(projects.join(name), name).unwrap();
        }
        let asset = hash(b"shared model");
        fs::write(asset_path(root.path(), &asset).unwrap(), b"shared model").unwrap();
        assert!(remove_project(root.path(), "../outside").is_err());
        remove_project(root.path(), "chosen").unwrap();
        assert!(!projects.join("chosen.json").exists());
        assert!(projects.join("other.json").exists());
        assert!(asset_path(root.path(), &asset).unwrap().exists());
        let archive = fs::read_dir(root.path().join("deleted-projects"))
            .unwrap()
            .next()
            .unwrap()
            .unwrap()
            .path();
        assert_eq!(
            fs::read(archive.join("chosen.json")).unwrap(),
            b"chosen.json"
        );
        assert!(archive.join("chosen.json.bak").exists());
        assert!(remove_project(root.path(), "chosen").is_err());
    }
    #[test]
    #[ignore = "requires node scripts/package-release.mjs"]
    fn release_portables_open_in_empty_storage() {
        let release = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../release");
        for name in ["estudio.atelierproj", "secuencia-estancias.atelierproj"] {
            let root = tempfile::tempdir().unwrap();
            init(root.path()).unwrap();
            let doc = read_portable(root.path(), &release.join(name)).unwrap();
            assert!(!doc["nodes"].as_array().unwrap().is_empty());
            assert!(!doc["resources"].as_object().unwrap().is_empty());
            if name == "secuencia-estancias.atelierproj" {
                assert_eq!(doc["film"]["shots"].as_array().unwrap().len(), 3);
            }
            save(root.path(), &doc).unwrap();
            let copy = root.path().join("roundtrip.atelierproj");
            write_portable(root.path(), &doc, &copy).unwrap();
            let second = tempfile::tempdir().unwrap();
            init(second.path()).unwrap();
            assert_eq!(read_portable(second.path(), &copy).unwrap(), doc);
            for h in doc["resources"].as_object().unwrap().keys() {
                let bytes = fs::read(asset_path(second.path(), h).unwrap()).unwrap();
                assert_eq!(hash(&bytes), *h);
            }
        }
    }
    #[test]
    fn portable_roundtrip_and_hashes() {
        let examples = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../examples");
        let fixture = examples.join("demo-project.json");
        if !fixture.exists() {
            return;
        }
        let doc: Value = serde_json::from_slice(&fs::read(fixture).unwrap()).unwrap();
        let a = tempfile::tempdir().unwrap();
        init(a.path()).unwrap();
        let bytes = fs::read(examples.join("salon.glb")).unwrap();
        let h = put_asset(a.path(), &bytes).unwrap();
        assert!(doc["resources"].get(&h).is_some());
        save(a.path(), &doc).unwrap();
        let portable = examples.join("salon-serena.atelierproj");
        write_portable(a.path(), &doc, &portable).unwrap();
        let b = tempfile::tempdir().unwrap();
        init(b.path()).unwrap();
        let reopened = read_portable(b.path(), &portable).unwrap();
        assert_eq!(doc, reopened);
        assert_eq!(fs::read(asset_path(b.path(), &h).unwrap()).unwrap(), bytes);
    }
    #[test]
    fn resource_pack_roundtrip_in_empty_storage() {
        let a = tempfile::tempdir().unwrap();
        init(a.path()).unwrap();
        let bytes =
            fs::read(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../public/demo/salon.glb"))
                .unwrap();
        let h = put_asset(a.path(), &bytes).unwrap();
        let doc = json!({"format":"atelier-project","version":1,"id":"pack-095","name":"Recursos","nodes":[{"id":"model","parentId":null,"asset":h,"matrix":[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}],"resources":{h.clone():{"name":"model.glb","bytes":bytes.len()}},"resourcePack":{"version":1,"entries":[{"name":"Modelo","nodeIds":["model"],"category":"Muebles","tags":[],"thumbnail":"","revision":"1"}]}});
        let path = a.path().join("modelos.atelierpack");
        write_portable(a.path(), &doc, &path).unwrap();
        let b = tempfile::tempdir().unwrap();
        init(b.path()).unwrap();
        assert_eq!(read_portable(b.path(), &path).unwrap(), doc);
        assert_eq!(fs::read(asset_path(b.path(), &h).unwrap()).unwrap(), bytes);
    }
    #[test]
    #[ignore = "requires scripts/package-release-0.5.mjs"]
    fn apartment_portable_opens_in_empty_storage() {
        let release =
            Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../release/piso.atelierproj");
        let root = tempfile::tempdir().unwrap();
        init(root.path()).unwrap();
        let doc = read_portable(root.path(), &release).unwrap();
        assert_eq!(
            doc["nodes"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|n| n["roomConfig"].is_object())
                .count(),
            5
        );
        assert_eq!(doc["lights"].as_array().unwrap().len(), 5);
        assert_eq!(doc["film"]["shots"][0]["path"].as_array().unwrap().len(), 6);
        save(root.path(), &doc).unwrap();
        let roundtrip = root.path().join("piso.atelierproj");
        write_portable(root.path(), &doc, &roundtrip).unwrap();
        let other = tempfile::tempdir().unwrap();
        init(other.path()).unwrap();
        fn first_difference(a: &Value, b: &Value, path: &str) -> Option<String> {
            if a == b {
                return None;
            }
            match (a, b) {
                (Value::Object(a), Value::Object(b)) => {
                    for (k, v) in a {
                        if let Some(d) = first_difference(v, &b[k], &format!("{path}/{k}")) {
                            return Some(d);
                        }
                    }
                }
                (Value::Array(a), Value::Array(b)) if a.len() == b.len() => {
                    for (i, (a, b)) in a.iter().zip(b).enumerate() {
                        if let Some(d) = first_difference(a, b, &format!("{path}/{i}")) {
                            return Some(d);
                        }
                    }
                }
                _ => {}
            }
            Some(format!("{path}: {a} != {b}"))
        }
        assert_eq!(
            first_difference(&read_portable(other.path(), &roundtrip).unwrap(), &doc, ""),
            None
        );
    }
    #[test]
    fn zip_traversal_rejected() {
        let d = tempfile::tempdir().unwrap();
        init(d.path()).unwrap();
        let p = d.path().join("attack.zip");
        let mut z = zip::ZipWriter::new(fs::File::create(&p).unwrap());
        z.start_file("../escape.json", zip::write::SimpleFileOptions::default())
            .unwrap();
        z.write_all(b"{}").unwrap();
        z.finish().unwrap();
        assert!(read_portable(d.path(), &p).is_err());
        assert!(!d.path().parent().unwrap().join("escape.json").exists());
    }
    #[test]
    fn package_limits_count_bytes_read() {
        let names = ["a", "b"].map(|c| format!("assets/{}.glb", c.repeat(64)));
        let mut z = zip::ZipWriter::new(std::io::Cursor::new(vec![]));
        for name in &names {
            z.start_file(name, zip::write::SimpleFileOptions::default())
                .unwrap();
            z.write_all(&[7; 4096]).unwrap();
        }
        let packed = z.finish().unwrap().into_inner();
        for declared in [4096u32, 1, u32::MAX - 1] {
            let mut bytes = packed.clone();
            // The uncompressed size sits at offset 24 of each central directory header.
            for at in 0..bytes.len() - 28 {
                if bytes[at..].starts_with(b"PK\x01\x02") {
                    bytes[at + 24..at + 28].copy_from_slice(&declared.to_le_bytes());
                }
            }
            let read = |entry, total| read_entries(std::io::Cursor::new(&bytes), entry, total);
            let files = read(4096, 8192).unwrap();
            assert!(names.iter().all(|name| files[name] == [7; 4096]));
            assert!(
                read(4095, 8192).is_err(),
                "entry limit, declared {declared}"
            );
            assert!(
                read(4096, 8191).is_err(),
                "total limit, declared {declared}"
            );
        }
    }
    #[test]
    fn malicious_names() {
        assert!(!valid_id("../foo"));
        assert!(!valid_hash("../../etc/passwd"));
    }
    #[test]
    fn atomic_roundtrip() {
        let d = tempfile::tempdir().unwrap();
        let p = d.path().join("x.json");
        atomic(&p, b"one").unwrap();
        atomic(&p, b"two").unwrap();
        assert_eq!(fs::read(&p).unwrap(), b"two");
        assert_eq!(
            fs::read(p.with_file_name(format!("{}.bak", p.file_name().unwrap().to_string_lossy())))
                .unwrap(),
            b"one"
        );
    }
    #[test]
    fn document_and_thumbnail_backups_are_independent() {
        let dir = tempfile::tempdir().unwrap();
        let document = dir.path().join("scene.json");
        let thumbnail = dir.path().join("scene.png");
        atomic(&document, b"old document").unwrap();
        atomic(&thumbnail, b"old image").unwrap();
        atomic(&document, b"new document").unwrap();
        atomic(&thumbnail, b"new image").unwrap();
        assert_eq!(
            fs::read(dir.path().join("scene.json.bak")).unwrap(),
            b"old document"
        );
        assert_eq!(
            fs::read(dir.path().join("scene.png.bak")).unwrap(),
            b"old image"
        );
        assert_eq!(fs::read(document).unwrap(), b"new document");
    }
    #[test]
    fn rejects_cycle() {
        let doc = json!({"format":"atelier-project","version":1,"id":"ok","nodes":[{"id":"a","parentId":"a","matrix":[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],"asset":"a".repeat(64)}],"resources":{"a".repeat(64):{}}});
        assert!(validate(&doc).is_err());
    }
    fn scale_doc(parents: impl Iterator<Item = Option<String>>) -> Value {
        let asset = "a".repeat(64);
        let nodes: Vec<Value> = parents
            .enumerate()
            .map(|(i, parent)| json!({"id":format!("n{i}"),"name":format!("Nodo {i}"),"parentId":parent,"asset":asset,"matrix":[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}))
            .collect();
        json!({"format":"atelier-project","version":2,"id":"scale","name":"Escala","modified":"2026-12-29","nodes":nodes,"resources":{asset:{}}})
    }
    fn scale_chains(nodes: usize, length: usize) -> Value {
        scale_doc((0..nodes).map(|i| (i % length != 0).then(|| format!("n{}", i - 1))))
    }
    #[test]
    fn scale_validates_ten_thousand_nodes_in_linear_time() {
        let limit = if cfg!(debug_assertions) { 500 } else { 50 };
        for length in [4, 100] {
            let doc = scale_chains(10_000, length);
            let best = (0..3)
                .map(|_| {
                    let start = std::time::Instant::now();
                    validate(&doc).unwrap();
                    start.elapsed()
                })
                .min()
                .unwrap();
            println!("10000 nodes, chains of {length}: {best:?}");
            assert!(best.as_millis() <= limit, "chains of {length}: {best:?}");
        }
    }
    #[test]
    fn scale_hierarchy_verdicts() {
        let doc = |parents: &[Option<usize>]| {
            scale_doc(parents.iter().map(|p| p.map(|p| format!("n{p}"))))
        };
        // Root first and leaf first, so ancestors are visited in both orders.
        let down = |n: usize| (0..n).map(|i| i.checked_sub(1)).collect::<Vec<_>>();
        let up = |n: usize| (1..=n).map(|i| (i < n).then_some(i)).collect::<Vec<_>>();
        let orphan = |n: usize| (1..=n).map(Some).collect::<Vec<_>>();
        let (cycle, missing) = ("Ciclo de jerarquía", "Padre inexistente");
        for (name, parents, error) in [
            ("100 ancestors", down(101), None),
            ("100 ancestors, leaf first", up(101), None),
            ("101 ancestors", down(102), Some(cycle)),
            ("101 ancestors, leaf first", up(102), Some(cycle)),
            ("missing parent", vec![None, Some(9)], Some(missing)),
            ("missing 100th ancestor", orphan(100), Some(missing)),
            ("missing 101st ancestor", orphan(101), Some(cycle)),
            ("self parent", vec![None, Some(1)], Some(cycle)),
            ("cycle", vec![Some(2), Some(0), Some(1)], Some(cycle)),
            (
                "branch into cycle",
                vec![Some(1), Some(2), Some(1)],
                Some(cycle),
            ),
        ] {
            let mut doc = doc(&parents);
            assert_eq!(validate(&doc).err().as_deref(), error, "{name}");
            doc["snapshots"] = json!([{"id":"s","nodes":doc["nodes"],"selections":{}}]);
            doc["nodes"] = json!([]);
            assert_eq!(validate(&doc).err().as_deref(), error, "snapshot: {name}");
        }
        let mut duplicate = doc(&[None, None]);
        duplicate["nodes"][1]["id"] = json!("n0");
        assert_eq!(validate(&duplicate).unwrap_err(), "ID inválido o duplicado");
    }
    #[test]
    fn scale_saves_compact_json_with_twelve_snapshots() {
        let root = tempfile::tempdir().unwrap();
        init(root.path()).unwrap();
        let mut doc = scale_chains(5000, 4);
        doc["resources"] = json!({});
        for node in doc["nodes"].as_array_mut().unwrap() {
            node["materials"] = json!({"0":{"color":"#ffffff","roughness":0.5}});
        }
        let hash = put_asset(root.path(), b"glTF fixture with padding").unwrap();
        for node in doc["nodes"].as_array_mut().unwrap() {
            node["asset"] = json!(hash);
        }
        doc["resources"][&hash] = json!({});
        let nodes = doc["nodes"].clone();
        doc["snapshots"] = (0..12)
            .map(|i| json!({"id":format!("s{i}"),"nodes":nodes,"selections":{}}))
            .collect();
        let pretty = serde_json::to_vec_pretty(&doc).unwrap().len();
        let compact = serde_json::to_vec(&doc).unwrap().len();
        println!(
            "bytes per node: pretty {}, compact {}; total {pretty} and {compact}",
            pretty / 65_000,
            compact / 65_000
        );
        assert!(pretty > 20 * 1024 * 1024);
        save(root.path(), &doc).unwrap();
        let path = root.path().join("projects/scale.json");
        assert_eq!(fs::metadata(&path).unwrap().len(), compact as u64);
        assert_eq!(
            serde_json::from_slice::<Value>(&fs::read(path).unwrap()).unwrap(),
            doc
        );
    }
    #[test]
    fn scale_recent_serves_the_index_and_repairs_it() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        init(root).unwrap();
        let project = |id: &str| json!({"format":"atelier-project","version":2,"id":id,"name":id,"modified":"2026-12-29","nodes":[],"resources":{}});
        let names = || -> Vec<String> {
            let mut names: Vec<_> = recent(root)
                .unwrap()
                .iter()
                .map(|v| v["name"].as_str().unwrap().to_owned())
                .collect();
            names.sort();
            names
        };
        let sql = |sql: &str| db(root).unwrap().execute_batch(sql).unwrap();
        for id in ["a", "b", "c"] {
            save(root, &project(id)).unwrap();
        }
        // A name that only the index holds shows that the document was not parsed.
        sql("UPDATE projects SET name = 'indexed' WHERE id = 'a'");
        assert_eq!(names(), ["b", "c", "indexed"]);

        // Deleted, unindexed and unreadable files.
        fs::remove_file(root.join("projects/b.json")).unwrap();
        sql("DELETE FROM projects WHERE id = 'c'");
        fs::write(root.join("projects/broken.json"), b"{invalid").unwrap();
        assert_eq!(names(), ["c", "indexed"]);
        let rows = |filter: &str| -> u32 {
            db(root)
                .unwrap()
                .query_row(
                    &format!("SELECT count(*) FROM projects WHERE {filter}"),
                    [],
                    |row| row.get(0),
                )
                .unwrap()
        };
        assert_eq!((rows("id = 'b'"), rows("id = 'c'")), (0, 1));

        remove_project(root, "c").unwrap();
        assert_eq!(names(), ["indexed"]);
        sql("DROP TABLE projects");
        assert_eq!(names(), ["a"]);
        assert_eq!(rows("id = 'a'"), 1);

        fs::write(root.join("catalog.sqlite"), b"not a database").unwrap();
        assert_eq!(names(), ["a"]);
        init(root).unwrap();
        assert_eq!(rows("id = 'a'"), 1);
    }
    /// A JSON block that the contract shares with the TypeScript tests.
    fn published(name: &str) -> Value {
        let contract = include_str!("../../../../docs/DOCUMENT_FORMAT_V3_ES.md");
        let block = contract.split(&format!("<!-- {name} -->")).nth(1).unwrap();
        let json = block.split("```").nth(1).unwrap();
        serde_json::from_str(json.trim_start_matches("json")).unwrap()
    }
    /// The first scenario complete and the second as its difference.
    fn format_v3_doc() -> Value {
        let node = |id: &str| json!({"id":id,"name":id,"parentId":null,"asset":"a".repeat(64),"matrix":[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]});
        let nodes = ["n0", "n1", "n2", "n3", "n4", "n5"].map(node);
        json!({
            "format":"atelier-project","version":3,"writerVersion":"1.6.0","requires":["scenario-deltas"],
            "id":"v3","name":"Contrato","modified":"2026-12-29","weather":{"wind":3},
            "nodes":[nodes[0]],"resources":{"a".repeat(64):{}},"options":[],"selections":{},
            "snapshots":[
                {"id":"first","nodes":nodes,"selections":{},"lighting":{},"lights":[],
                 "options":[{"id":"o","nodeId":"n0","kind":"color","initial":"v0","values":[{"id":"v0"},{"id":"v1"}]}]},
                {"id":"second","base":"first","omitted":["lighting","lights"],"removed":["n4"],"selections":{"o":"v1"},
                 "placed":[{"at":0,"node":node("new")},{"at":4,"node":node("n2")},{"at":6,"node":node("end")}]}
            ]
        })
    }
    /// Replace the given fields of an object; null removes one.
    fn changed(value: &Value, change: &Value) -> Value {
        let mut value = value.clone();
        for (key, new) in change.as_object().unwrap() {
            value[key] = new.clone();
            if new.is_null() {
                value.as_object_mut().unwrap().remove(key);
            }
        }
        value
    }
    #[test]
    fn format_v3_reaches_the_published_verdicts() {
        let vectors = published("format-vectors");
        let check = |name: &str, accepts: &dyn Fn(&Value) -> bool| {
            for verdict in ["valid", "kept", "invalid", "repaired"] {
                let expected = ["valid", "kept"].contains(&verdict);
                for value in vectors[name][verdict].as_array().into_iter().flatten() {
                    assert_eq!(accepts(value), expected, "{name} {value}");
                }
            }
        };
        let matrix = |cells: &[(usize, &Value)]| {
            let mut doc = format_v3_doc();
            for (at, value) in cells {
                doc["nodes"][0]["matrix"][*at] = (*value).clone();
            }
            validate(&doc).is_ok()
        };
        check("fileId", &|v| valid_id(v.as_str().unwrap()));
        check("hash", &|v| valid_hash(v.as_str().unwrap()));
        check("writerVersion", &|v| {
            validate(&changed(&format_v3_doc(), &json!({"writerVersion":v}))).is_ok()
        });
        check("requires", &valid_requires);
        check("determinant", &|v| matrix(&[(0, v)]));
        check("affineRow", &|v| {
            matrix(&[(3, &v[0]), (7, &v[1]), (11, &v[2]), (15, &v[3])])
        });
        // Finite elements with an infinite and an undefined determinant.
        let huge = json!(1e200);
        assert!(!matrix(&[0, 5, 10].map(|at| (at, &huge))));
        assert!(!matrix(&[0, 1, 2, 4, 5, 6, 8, 9, 10].map(|at| (at, &huge))));
        let table = published("format-table");
        assert_eq!(table["features"], json!(FEATURES));
        let mut reserved = table["reservedKeys"].as_array().unwrap().iter();
        assert!(reserved.all(|key| !valid_id(key.as_str().unwrap())));
        let names = |n| json!((0..n).map(|i| format!("f{i}")).collect::<Vec<_>>());
        assert!(valid_requires(&names(64)) && !valid_requires(&names(65)));
    }
    #[test]
    fn format_v3_envelope_decides_what_opens() {
        let cases = json!([
            [true, {}], [false, {"version":4}], [false, {"version":1e300}], [false, {"version":2.5}],
            [false, {"writerVersion":null}], [false, {"requires":null}], [false, {"requires":[]}],
            [false, {"requires":["scenario-deltas","wall-graph"]}],
            [false, {"version":2}], [true, {"version":2,"snapshots":[]}],
            [true, {"version":2,"snapshots":[],"requires":null,"writerVersion":null}],
            [false, {"version":2,"snapshots":[],"requires":["wall-graph"]}]
        ]);
        for case in cases.as_array().unwrap() {
            let doc = changed(&format_v3_doc(), &case[1]);
            assert_eq!(validate(&doc).is_ok(), case[0] == true, "{case}");
        }
    }
    #[test]
    fn format_v3_restores_differences_in_order() {
        let doc = format_v3_doc();
        let nodes = place_nodes(&doc["snapshots"][0], &doc["snapshots"][1]).unwrap();
        let ids: Vec<_> = nodes.iter().map(|n| n["id"].as_str().unwrap()).collect();
        assert_eq!(ids, ["new", "n0", "n1", "n3", "n2", "n5", "end"]);
    }
    #[test]
    fn format_v3_restores_and_validates_the_nodes_after_the_last_placed() {
        let doc = format_v3_doc();
        let [first, second] = [0, 1].map(|i| &doc["snapshots"][i]);
        // n0 to n3 come before the last record; n5 is left for the end.
        let placed = json!([{"at":2,"node":first["nodes"][2]}]);
        let second = changed(second, &json!({"placed":placed}));
        let nodes = place_nodes(first, &second).unwrap();
        let ids: Vec<_> = nodes.iter().map(|n| n["id"].as_str().unwrap()).collect();
        assert_eq!(ids, ["n0", "n1", "n2", "n3", "n5"]);
        let with = |second: &Value| {
            validate(&changed(&doc, &json!({"snapshots":[first, second]}))).is_ok()
        };
        // Only the trailing n5 satisfies this option, and only it is an orphan
        // once its parent n4 is removed.
        let option = |node: &str| changed(&first["options"][0], &json!({"nodeId":node}));
        assert!(with(&changed(&second, &json!({"options":[option("n5")]}))));
        assert!(!with(&changed(&second, &json!({"options":[option("n4")]}))));
        let mut orphaned = first.clone();
        orphaned["nodes"][5]["parentId"] = json!("n4");
        let snapshots = |second: &Value| json!({"snapshots":[orphaned, second]});
        assert!(validate(&changed(&doc, &snapshots(&second))).is_err());
        let kept = changed(&second, &json!({"removed":[]}));
        assert!(validate(&changed(&doc, &snapshots(&kept))).is_ok());
    }
    #[test]
    fn format_v3_refuses_broken_differences() {
        let doc = format_v3_doc();
        let [first, second] = [0, 1].map(|i| &doc["snapshots"][i]);
        let [new, moved, end] = [0, 1, 2].map(|i| &second["placed"][i]);
        let orphan = changed(&end["node"], &json!({"parentId":"n4"}));
        let cases = json!([
            {"base":"ghost"}, {"base":"second"}, {"base":null}, {"nodes":[]}, {"placed":null},
            {"removed":["n4","ghost"]}, {"removed":["n4","n4"]}, {"removed":["n0","n4"],"placed":[]},
            {"placed":[new,moved,{"at":40,"node":end["node"]}]},
            {"placed":[end,moved,new]},
            {"placed":[new,{"at":0,"node":moved["node"]}]},
            {"placed":[{"at":-1,"node":new["node"]}]},
            {"placed":[new,moved,{"at":6,"node":new["node"]}]},
            {"placed":[new,moved,{"at":6,"node":orphan}]},
            {"omitted":["bake"]}, {"omitted":["lights","lights"]}, {"omitted":["nodes"]},
            {"omitted":["selections"]}, {"omitted":["selections"],"selections":null}
        ]);
        let with = |snapshots: Value| validate(&changed(&doc, &json!({"snapshots":snapshots})));
        for case in cases.as_array().unwrap() {
            let broken = json!([first, changed(second, case)]);
            assert!(with(broken).is_err(), "{case}");
        }
        assert!(with(json!([second, first])).is_err(), "base stored later");
        let chained = changed(second, &json!({"id":"third","base":"second"}));
        assert!(with(json!([first, second, chained])).is_err(), "chained");
    }
    #[test]
    fn format_v3_save_never_replaces_a_newer_document() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        init(root).unwrap();
        let path = root.join("projects/v3.json");
        let empty = json!({"nodes":[],"resources":{},"snapshots":[]});
        let doc = changed(&format_v3_doc(), &empty);
        let newer = json!([{"version":4}, {"version":1e300}, {"requires":["wall-graph"]}]);
        for newer in newer.as_array().unwrap() {
            let newer = changed(&doc, newer).to_string();
            fs::write(&path, &newer).unwrap();
            assert!(save(root, &doc).is_err(), "{newer}");
            assert_eq!(fs::read_to_string(&path).unwrap(), newer);
        }
        // An unreadable file has nothing to protect; `atomic` keeps its copy.
        fs::write(&path, b"{invalid").unwrap();
        save(root, &doc).unwrap();
        save(root, &doc).unwrap();
        assert!(save(root, &changed(&doc, &json!({"version":2}))).is_err());
        assert_eq!(fs::read(&path).unwrap(), serde_json::to_vec(&doc).unwrap());
        assert!(!root.join("migration-backups").exists());
    }
    #[test]
    fn format_v3_migration_keeps_the_first_original_of_each_version() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        init(root).unwrap();
        for from in [1, 2] {
            let id = format!("from{from}");
            let empty = json!({"id":id,"nodes":[],"resources":{},"snapshots":[]});
            let doc = changed(&format_v3_doc(), &empty);
            let old = changed(&doc, &json!({"version":from,"name":"Original"}));
            for version in [&old, &doc, &doc] {
                save(root, version).unwrap();
            }
            let archive = root.join(format!("migration-backups/{id}.v{from}.json"));
            assert_eq!(fs::read_to_string(&archive).unwrap(), old.to_string());
            // An older file put back by hand migrates again, but its copy does
            // not replace the first one.
            let other = changed(&old, &json!({"name":"Otro"})).to_string();
            let path = root.join(format!("projects/{id}.json"));
            fs::write(&path, &other).unwrap();
            save(root, &doc).unwrap();
            assert_eq!(fs::read_to_string(&path).unwrap(), doc.to_string());
            assert_eq!(fs::read_to_string(&archive).unwrap(), old.to_string());
            let key = format!("migration-v{from}");
            let copies = crate::recovery::list(root).unwrap();
            assert!(copies.iter().any(|v| v["id"] == *id && v["key"] == *key));
            let restored = crate::recovery::restore_copy(root, &id, &key).unwrap();
            assert_eq!(restored["version"], from);
        }
        assert!(crate::recovery::restore_copy(root, "from1", "migration-v3").is_err());
    }
    #[test]
    fn format_v3_portable_is_compact_and_keeps_unknown_fields() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        init(root).unwrap();
        let hash = put_asset(root, b"glTF fixture with padding").unwrap();
        let text = format_v3_doc().to_string().replace(&"a".repeat(64), &hash);
        let doc: Value = serde_json::from_str(&text).unwrap();
        save(root, &doc).unwrap();
        let path = root.join("package.atelierproj");
        write_portable(root, &doc, &path).unwrap();
        let files = read_entries(fs::File::open(&path).unwrap(), 1 << 20, 1 << 20).unwrap();
        let project = fs::read(root.join("projects/v3.json")).unwrap();
        assert_eq!(files["project.json"], project);
        assert_eq!(read_portable(root, &path).unwrap(), doc);
        assert_eq!(doc["weather"]["wind"], 3);
    }
}
