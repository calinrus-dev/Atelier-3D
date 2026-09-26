use crate::storage::{self, err, Result};
use serde_json::{json, Value};
use std::{
    fs,
    path::{Path, PathBuf},
    process::{Command, Stdio},
};
fn executable(path: &Path) -> Result<PathBuf> {
    let path = path.canonicalize().map_err(err)?;
    if !path.is_file()
        || !path
            .file_name()
            .is_some_and(|n| n.to_string_lossy().eq_ignore_ascii_case("blender.exe"))
    {
        return Err("Selecciona blender.exe".into());
    }
    Ok(path)
}
pub fn detect(root: &Path) -> Option<PathBuf> {
    if let Ok(bytes) = fs::read(root.join("blender.json")) {
        if let Ok(path) = serde_json::from_slice::<PathBuf>(&bytes) {
            if let Ok(p) = executable(&path) {
                return Some(p);
            }
        }
    }
    let base = PathBuf::from(std::env::var_os("ProgramFiles")?).join("Blender Foundation");
    let mut paths = fs::read_dir(base)
        .ok()?
        .flatten()
        .map(|e| e.path().join("blender.exe"))
        .filter(|p| p.is_file())
        .collect::<Vec<_>>();
    paths.sort();
    paths.pop()
}
pub fn configure(root: &Path, path: &Path) -> Result<PathBuf> {
    let p = executable(path)?;
    storage::atomic(
        &root.join("blender.json"),
        &serde_json::to_vec(&p).map_err(err)?,
    )?;
    Ok(p)
}
pub fn session(root: &Path, id: &str) -> Result<PathBuf> {
    uuid::Uuid::parse_str(id).map_err(err)?;
    let base = root.join("external-edit").canonicalize().map_err(err)?;
    let p = base.join(id).canonicalize().map_err(err)?;
    if p.parent() != Some(base.as_path()) {
        return Err("Edición externa fuera de su carpeta".into());
    }
    Ok(p)
}
pub fn start(root: &Path, hash: &str) -> Result<Value> {
    let exe = detect(root).ok_or("No se encuentra Blender. Selecciona su ejecutable.")?;
    let source = storage::asset_path(root, hash)?;
    let size = fs::metadata(&source).map_err(err)?.len();
    if size > 200 * 1024 * 1024 {
        return Err("El modelo supera 200 MB".into());
    }
    let id = uuid::Uuid::new_v4().to_string();
    let dir = root.join("external-edit").join(&id);
    fs::create_dir_all(&dir).map_err(err)?;
    fs::copy(source, dir.join("source.glb")).map_err(err)?;
    storage::atomic(&dir.join("bridge.py"), include_bytes!("blender_bridge.py"))?;
    storage::atomic(
        &dir.join("session.json"),
        &serde_json::to_vec(&json!({"id":id,"asset":hash})).map_err(err)?,
    )?;
    let mut command = Command::new(exe);
    command
        .args(["--factory-startup", "--disable-autoexec", "--python"])
        .arg(dir.join("bridge.py"))
        .arg("--")
        .arg(dir.join("source.glb"))
        .arg(dir.join("edited.glb"))
        .arg(dir.join("model.blend"))
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    command.spawn().map_err(err)?;
    Ok(json!({"id":id}))
}
pub fn result(root: &Path, id: &str) -> Result<Vec<u8>> {
    let dir = session(root, id)?;
    let path = dir
        .join("edited.glb")
        .canonicalize()
        .map_err(|_| "Pulsa «Guardar para Atelier» en el panel Atelier de Blender.")?;
    if path.parent() != Some(dir.as_path()) {
        return Err("Archivo fuera de la sesión".into());
    }
    let size = fs::metadata(&path).map_err(err)?.len();
    if !(20..=200 * 1024 * 1024).contains(&size) {
        return Err("Archivo GLB vacío o demasiado grande".into());
    }
    let bytes = fs::read(path).map_err(err)?;
    if &bytes[..4] != b"glTF"
        || u32::from_le_bytes(bytes[4..8].try_into().unwrap()) != 2
        || u32::from_le_bytes(bytes[8..12].try_into().unwrap()) as usize != bytes.len()
    {
        return Err("Blender todavía no ha terminado de escribir el GLB".into());
    }
    Ok(bytes)
}
