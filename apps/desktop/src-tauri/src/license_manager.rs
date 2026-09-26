#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod issuer_backup;
mod license_platform;
mod license_protocol;
use base64::{engine::general_purpose::STANDARD, Engine};
use ed25519_dalek::{Signer, SigningKey};
use license_protocol::{Claims, Envelope, Result, DOMAIN, DURATION};
use serde::Deserialize;
use std::os::windows::process::CommandExt;
use std::{fs, path::PathBuf, process::Command};
use zeroize::{Zeroize, Zeroizing};
fn write_synced(path: &std::path::Path, bytes: &[u8]) -> Result<()> {
    use std::io::Write;
    let temp = path.with_extension(format!("{}.partial", uuid::Uuid::new_v4()));
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temp)
        .map_err(|e| e.to_string())?;
    file.write_all(bytes)
        .and_then(|_| file.sync_all())
        .map_err(|e| e.to_string())?;
    drop(file);
    fs::rename(temp, path).map_err(|e| e.to_string())
}
fn backup_authority(password: &str) -> Result<serde_json::Value> {
    let key = load_key()?;
    let mut contents = issuer_backup::Contents {
        seed: key.to_bytes().to_vec(),
        licenses: vec![],
    };
    let dir = issued_root()?;
    for folder in [dir.clone(), dir.join("Archivadas")] {
        if !folder.is_dir() {
            continue;
        }
        for entry in fs::read_dir(&folder).map_err(|e| e.to_string())? {
            let path = entry.map_err(|e| e.to_string())?.path();
            if path.extension().is_none_or(|e| e != "atelier-license") {
                continue;
            }
            let c = read_issued(&path)?;
            let name = if folder == dir {
                format!("{}.atelier-license", c.id)
            } else {
                format!("Archivadas/{}.atelier-license", c.id)
            };
            contents
                .licenses
                .push((name, fs::read_to_string(path).map_err(|e| e.to_string())?));
            if contents.licenses.len() > 5000 {
                return Err("Demasiadas licencias en la copia".into());
            }
        }
    }
    let bytes = Zeroizing::new(serde_json::to_vec(&contents).map_err(|e| e.to_string())?);
    if bytes.len() > 20 * 1024 * 1024 {
        return Err("La copia supera 20 MB".into());
    }
    let encrypted = issuer_backup::encrypt(&bytes, password)?;
    // Verify before opening the save dialog; a failed operation cannot publish a bad backup.
    if issuer_backup::decrypt(&encrypted, password)?.as_slice() != bytes.as_slice() {
        return Err("No se pudo verificar la copia".into());
    }
    let target = rfd::FileDialog::new()
        .set_title("Guardar copia cifrada de autoridad")
        .set_file_name("Atelier-autoridad.atelier-authority")
        .add_filter("Autoridad cifrada", &["atelier-authority"])
        .save_file()
        .ok_or("Operación cancelada")?;
    write_synced(&target, &encrypted)?;
    Ok(serde_json::json!({"path":target,"licenses":contents.licenses.len()}))
}
fn restore_contents(
    contents: &issuer_backup::Contents,
    authority: &std::path::Path,
    issued: &std::path::Path,
    expected: [u8; 32],
) -> Result<usize> {
    let mut seed: [u8; 32] = contents
        .seed
        .as_slice()
        .try_into()
        .map_err(|_| "Clave emisora inválida")?;
    let key = SigningKey::from_bytes(&seed);
    seed.zeroize();
    if key.verifying_key().to_bytes() != expected {
        return Err("Esta copia pertenece a otra autoridad de firma".into());
    }
    if contents.licenses.len() > 5000 {
        return Err("Demasiadas licencias".into());
    }
    let mut seen = std::collections::HashSet::new();
    for (name, text) in &contents.licenses {
        let base = name.strip_prefix("Archivadas/").unwrap_or(name);
        let id = base
            .strip_suffix(".atelier-license")
            .ok_or("Nombre de licencia inválido")?;
        uuid::Uuid::parse_str(id).map_err(|_| "Nombre de licencia inválido")?;
        if !seen.insert(name) || text.len() > 16384 {
            return Err("Licencia duplicada o demasiado grande".into());
        }
        let envelope: Envelope =
            serde_json::from_str(text).map_err(|_| "Licencia inválida en la copia")?;
        let claims: Claims = serde_json::from_slice(
            &STANDARD
                .decode(envelope.payload)
                .map_err(|_| "Licencia inválida")?,
        )
        .map_err(|_| "Licencia inválida")?;
        license_protocol::verify(text, &expected, &claims.device, claims.issued_at)?;
        if claims.id != id {
            return Err("El archivo de licencia no coincide con su firma".into());
        }
        let dest = issued.join(name);
        if dest.exists() && fs::read_to_string(&dest).map_err(|e| e.to_string())? != *text {
            return Err("Ya hay una licencia distinta con el mismo identificador".into());
        }
    }
    fs::create_dir_all(authority).map_err(|e| e.to_string())?;
    fs::create_dir_all(issued.join("Archivadas")).map_err(|e| e.to_string())?;
    let protected = license_platform::protect(&key.to_bytes(), true)?;
    if license_platform::protect(&protected, false)?.as_slice() != key.to_bytes() {
        return Err("Windows no pudo verificar la autoridad restaurada".into());
    }
    for (name, text) in &contents.licenses {
        let dest = issued.join(name);
        if !dest.exists() {
            write_synced(&dest, text.as_bytes())?;
        }
    }
    let target = authority.join("issuer-key.dpapi");
    if target.exists() {
        fs::copy(
            &target,
            authority.join(format!("issuer-key-{}.dpapi.bak", uuid::Uuid::new_v4())),
        )
        .map_err(|e| e.to_string())?;
    }
    write_synced(&target, &protected)?;
    Ok(contents.licenses.len())
}
fn restore_authority(password: &str) -> Result<serde_json::Value> {
    let path = rfd::FileDialog::new()
        .set_title("Restaurar autoridad cifrada")
        .add_filter("Autoridad cifrada", &["atelier-authority"])
        .pick_file()
        .ok_or("Operación cancelada")?;
    if fs::metadata(&path).map_err(|e| e.to_string())?.len() > 32 * 1024 * 1024 {
        return Err("Copia demasiado grande".into());
    }
    let decrypted = issuer_backup::decrypt(&fs::read(path).map_err(|e| e.to_string())?, password)?;
    let contents: issuer_backup::Contents =
        serde_json::from_slice(&decrypted).map_err(|_| "Contenido de copia inválido")?;
    let count = restore_contents(
        &contents,
        &root()?,
        &issued_root()?,
        license_protocol::public_key()?,
    )?;
    Ok(serde_json::json!({"licenses":count}))
}
fn issued_root() -> Result<PathBuf> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let dir = exe
        .parent()
        .ok_or("No se encuentra la carpeta del gestor")?
        .join("Llaves");
    fs::create_dir_all(&dir)
        .map_err(|e| format!("No se puede escribir en la carpeta Llaves: {e}"))?;
    Ok(dir)
}
fn issued_file(id: &str) -> Result<PathBuf> {
    uuid::Uuid::parse_str(id).map_err(|_| "Identificador de licencia inválido")?;
    Ok(issued_root()?.join(format!("{id}.atelier-license")))
}
fn read_issued(path: &std::path::Path) -> Result<Claims> {
    if fs::metadata(path).map_err(|e| e.to_string())?.len() > 16384 {
        return Err("Licencia demasiado grande".into());
    }
    let text = fs::read_to_string(path).map_err(|e| e.to_string())?;
    let envelope: Envelope = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let claims: Claims = serde_json::from_slice(
        &STANDARD
            .decode(&envelope.payload)
            .map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;
    license_protocol::verify(
        &text,
        &license_protocol::public_key()?,
        &claims.device,
        claims.issued_at,
    )
}
fn list_issued() -> Result<serde_json::Value> {
    let dir = issued_root()?;
    let mut licenses = Vec::new();
    let mut unreadable = 0;
    for entry in fs::read_dir(&dir).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        if path.extension().is_none_or(|v| v != "atelier-license") {
            continue;
        }
        match read_issued(&path) {
            Ok(c) if path.file_stem().and_then(|s| s.to_str()) == Some(&c.id) => licenses.push(c),
            _ => unreadable += 1,
        }
    }
    licenses.sort_by_key(|c| std::cmp::Reverse(c.issued_at));
    Ok(
        serde_json::json!({"licenses":licenses,"folder":dir,"unreadable":unreadable,"now":license_protocol::now()?}),
    )
}
fn migrate_issued() -> Result<()> {
    let previous = root()?.join("issued");
    if !previous.is_dir() {
        return Ok(());
    }
    for entry in fs::read_dir(previous).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        if let Ok(c) = read_issued(&path) {
            let target = issued_file(&c.id)?;
            let archived = issued_root()?
                .join("Archivadas")
                .join(format!("{}.atelier-license", c.id));
            if !target.exists() && !archived.exists() {
                fs::copy(path, target).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}
fn root() -> Result<PathBuf> {
    Ok(
        PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("LOCALAPPDATA no disponible")?)
            .join("Atelier3D-LicenseManager"),
    )
}
fn load_key() -> Result<SigningKey> {
    let bytes = fs::read(root()?.join("issuer-key.dpapi"))
        .map_err(|_| "No se encuentra la clave emisora de esta cuenta de Windows")?;
    let mut seed: [u8; 32] = license_platform::protect(&bytes, false)?
        .try_into()
        .map_err(|_| "Clave emisora inválida")?;
    let key = SigningKey::from_bytes(&seed);
    seed.fill(0);
    if key.verifying_key().to_bytes() != license_protocol::public_key()? {
        return Err("La clave emisora no corresponde a esta versión de Atelier".into());
    }
    Ok(key)
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Issue {
    subject: String,
    device: String,
}
fn issue(k: &SigningKey, input: Issue) -> Result<(Claims, String)> {
    if input.subject.trim().is_empty()
        || input.subject.len() > 160
        || !license_protocol::valid_device(input.device.trim())
    {
        return Err("Indica el titular y el código completo de su equipo (64 caracteres)".into());
    }
    let time = license_protocol::now()?;
    let claims = Claims {
        version: 1,
        product: "atelier-3d".into(),
        id: uuid::Uuid::new_v4().to_string(),
        subject: input.subject.trim().into(),
        device: input.device.trim().into(),
        issued_at: time,
        not_before: time,
        expires_at: time + DURATION,
    };
    let bytes = serde_json::to_vec(&claims).map_err(|e| e.to_string())?;
    let envelope = Envelope {
        payload: STANDARD.encode(&bytes),
        signature: STANDARD.encode(k.sign(&[DOMAIN, &bytes].concat()).to_bytes()),
    };
    let text = serde_json::to_string_pretty(&envelope).map_err(|e| e.to_string())?;
    license_protocol::verify(&text, &k.verifying_key().to_bytes(), &claims.device, time)?;
    let target = issued_file(&claims.id)?;
    let temporary = target.with_extension("partial");
    use std::io::Write;
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temporary)
        .map_err(|e| e.to_string())?;
    file.write_all(text.as_bytes())
        .and_then(|_| file.sync_all())
        .map_err(|e| e.to_string())?;
    drop(file);
    fs::rename(&temporary, &target).map_err(|e| e.to_string())?;
    Ok((claims, text))
}
fn init() -> Result<()> {
    let dir = root()?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join("issuer-key.dpapi");
    let key = if path.exists() {
        let seed: [u8; 32] =
            license_platform::protect(&fs::read(&path).map_err(|e| e.to_string())?, false)?
                .try_into()
                .map_err(|_| "Clave inválida")?;
        SigningKey::from_bytes(&seed)
    } else {
        let mut seed = [0u8; 32];
        getrandom::fill(&mut seed).map_err(|e| e.to_string())?;
        let key = SigningKey::from_bytes(&seed);
        let bytes = license_platform::protect(&seed, true)?;
        seed.fill(0);
        // Never overwrite an existing signing authority.
        use std::io::Write;
        fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
            .map_err(|e| e.to_string())?
            .write_all(&bytes)
            .map_err(|e| e.to_string())?;
        key
    };
    let public = serde_json::to_vec(&key.verifying_key().to_bytes()).map_err(|e| e.to_string())?;
    fs::write(
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/license-public.json"),
        public,
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}
fn run() -> Result<()> {
    if std::env::args().any(|s| s == "--init-authority") {
        return init();
    }
    migrate_issued()?;
    if std::env::args().any(|s| s == "--issue-self") {
        let (_, text) = issue(
            &load_key()?,
            Issue {
                subject: "Titular · Equipo principal".into(),
                device: license_platform::device_code()?,
            },
        )?;
        fs::write(root()?.join("mi-licencia-30-dias.atelier-license"), text)
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    let server = tiny_http::Server::http("127.0.0.1:0").map_err(|e| e.to_string())?;
    let authority = server.server_addr().to_string();
    let origin = format!("http://{authority}");
    let token = uuid::Uuid::new_v4().to_string();
    let prefix = format!("/{token}/");
    let url = format!("{origin}{prefix}");
    Command::new("rundll32.exe")
        .creation_flags(0x08000000)
        .arg("url.dll,FileProtocolHandler")
        .arg(&url)
        .spawn()
        .map_err(|e| e.to_string())?;
    // Store only the local address for troubleshooting, never the signing key.
    fs::write(root()?.join("manager-url.txt"), &url).map_err(|e| e.to_string())?;
    for mut request in server.incoming_requests() {
        let route = request
            .url()
            .strip_prefix(&prefix)
            .unwrap_or("INVALID")
            .to_owned();
        let host = request
            .headers()
            .iter()
            .find(|h| h.field.equiv("Host"))
            .map(|h| h.value.as_str());
        if host != Some(&authority) || route == "INVALID" {
            let _ = request.respond(tiny_http::Response::empty(404));
            continue;
        }
        let response = if request.method() == &tiny_http::Method::Get && route.is_empty() {
            let html = include_str!("license_manager.html")
                .replace("__DEVICE__", &license_platform::device_code()?)
                .replace("__NONCE__", &token);
            tiny_http::Response::from_string(html).with_header(tiny_http::Header::from_bytes("Content-Type","text/html; charset=utf-8").unwrap()).with_header(tiny_http::Header::from_bytes("Content-Security-Policy",format!("default-src 'none'; script-src 'nonce-{token}'; style-src 'nonce-{token}'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'")).unwrap())
        } else if request.method() == &tiny_http::Method::Get && route == "list" {
            let (data, status) = match list_issued() {
                Ok(v) => (v, 200),
                Err(e) => (serde_json::json!({"error":e}), 500),
            };
            tiny_http::Response::from_string(data.to_string())
                .with_status_code(status)
                .with_header(
                    tiny_http::Header::from_bytes("Content-Type", "application/json").unwrap(),
                )
        } else if request.method() == &tiny_http::Method::Get && route.starts_with("file/") {
            let id = route.trim_start_matches("file/");
            let result = issued_file(id).and_then(|p| {
                read_issued(&p)?;
                fs::read_to_string(p).map_err(|e| e.to_string())
            });
            match result {
                Ok(text) => tiny_http::Response::from_string(text)
                    .with_header(
                        tiny_http::Header::from_bytes("Content-Type", "application/json").unwrap(),
                    )
                    .with_header(
                        tiny_http::Header::from_bytes(
                            "Content-Disposition",
                            format!("attachment; filename=\"{id}.atelier-license\""),
                        )
                        .unwrap(),
                    ),
                Err(_) => {
                    let _ = request.respond(tiny_http::Response::empty(404));
                    continue;
                }
            }
        } else if request.method() == &tiny_http::Method::Post
            && ["issue", "close", "folder", "archive", "backup", "restore"]
                .contains(&route.as_str())
        {
            let allowed = request
                .headers()
                .iter()
                .any(|h| h.field.equiv("Origin") && h.value.as_str() == origin)
                && request.headers().iter().any(|h| {
                    h.field.equiv("Content-Type") && h.value.as_str() == "application/json"
                });
            if !allowed || request.body_length().is_none_or(|n| n > 4096) {
                let _ = request.respond(tiny_http::Response::empty(403));
                continue;
            }
            if route == "close" {
                let _ = request.respond(tiny_http::Response::from_string("{}"));
                break;
            }
            if route == "folder" {
                let result = Command::new("explorer.exe")
                    .arg(issued_root()?)
                    .spawn()
                    .map_err(|e| e.to_string());
                let value = match result {
                    Ok(_) => serde_json::json!({"ok":true}),
                    Err(e) => serde_json::json!({"error":e}),
                };
                let _ = request.respond(tiny_http::Response::from_string(value.to_string()));
                continue;
            }
            let mut body = String::new();
            if route == "backup" || route == "restore" {
                let result = (|| -> Result<serde_json::Value> {
                    request
                        .as_reader()
                        .read_to_string(&mut body)
                        .map_err(|e| e.to_string())?;
                    let mut value: serde_json::Value =
                        serde_json::from_str(&body).map_err(|_| "Solicitud inválida")?;
                    let password = Zeroizing::new(
                        value["password"]
                            .as_str()
                            .ok_or("Falta la contraseña")?
                            .to_owned(),
                    );
                    if let serde_json::Value::String(s) = &mut value["password"] {
                        s.zeroize();
                    }
                    body.zeroize();
                    if route == "backup" {
                        backup_authority(&password)
                    } else {
                        restore_authority(&password)
                    }
                })();
                let value = match result {
                    Ok(v) => v,
                    Err(e) => serde_json::json!({"error":e}),
                };
                let _ = request.respond(
                    tiny_http::Response::from_string(value.to_string()).with_header(
                        tiny_http::Header::from_bytes("Cache-Control", "no-store").unwrap(),
                    ),
                );
                continue;
            }
            if route == "archive" {
                let result = request
                    .as_reader()
                    .read_to_string(&mut body)
                    .map_err(|e| e.to_string())
                    .and_then(|_| {
                        let value: serde_json::Value =
                            serde_json::from_str(&body).map_err(|e| e.to_string())?;
                        let id = value["id"].as_str().ok_or("Falta el identificador")?;
                        let from = issued_file(id)?;
                        read_issued(&from)?;
                        let dir = issued_root()?.join("Archivadas");
                        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
                        let to = dir.join(from.file_name().ok_or("Nombre inválido")?);
                        if to.exists() {
                            return Err("La licencia ya está archivada".into());
                        }
                        fs::rename(from, to).map_err(|e| e.to_string())
                    });
                let value = match result {
                    Ok(()) => serde_json::json!({"ok":true}),
                    Err(e) => serde_json::json!({"error":e}),
                };
                let _ = request.respond(tiny_http::Response::from_string(value.to_string()));
                continue;
            }
            let result = request
                .as_reader()
                .read_to_string(&mut body)
                .map_err(|e| e.to_string())
                .and_then(|_| {
                    serde_json::from_str::<Issue>(&body).map_err(|_| "Solicitud inválida".into())
                })
                .and_then(|i| issue(&load_key()?, i));
            let value = match result {
                Ok((claims, text)) => serde_json::json!({"claims":claims,"text":text}),
                Err(e) => serde_json::json!({"error":e}),
            };
            tiny_http::Response::from_string(value.to_string()).with_header(
                tiny_http::Header::from_bytes("Content-Type", "application/json").unwrap(),
            )
        } else {
            let _ = request.respond(tiny_http::Response::empty(404));
            continue;
        };
        let _ = request.respond(
            response
                .with_header(tiny_http::Header::from_bytes("Cache-Control", "no-store").unwrap()),
        );
    }
    Ok(())
}
fn main() {
    if let Err(e) = run() {
        rfd::MessageDialog::new()
            .set_title("Licencias Atelier 3D")
            .set_description(e)
            .set_level(rfd::MessageLevel::Error)
            .show();
        std::process::exit(1);
    }
}
#[cfg(test)]
mod backup_tests {
    use super::*;
    #[test]
    fn restore_in_fresh_profile_verifies_previous_licenses_and_preserves_existing_authority() {
        let temp = tempfile::tempdir().unwrap();
        let issuer = temp.path().join("new-profile");
        let issued = temp.path().join("Llaves");
        let key = SigningKey::from_bytes(&[42; 32]);
        let expected = key.verifying_key().to_bytes();
        let c = Claims {
            version: 1,
            product: "atelier-3d".into(),
            id: uuid::Uuid::new_v4().to_string(),
            subject: "QA fixture".into(),
            device: "a".repeat(64),
            issued_at: 100,
            not_before: 100,
            expires_at: 100 + DURATION,
        };
        let payload = serde_json::to_vec(&c).unwrap();
        let envelope = Envelope {
            payload: STANDARD.encode(&payload),
            signature: STANDARD.encode(key.sign(&[DOMAIN, &payload].concat()).to_bytes()),
        };
        let text = serde_json::to_string(&envelope).unwrap();
        let contents = issuer_backup::Contents {
            seed: key.to_bytes().to_vec(),
            licenses: vec![(format!("{}.atelier-license", c.id), text.clone())],
        };
        let password = "Fixture recovery passphrase";
        let raw = Zeroizing::new(serde_json::to_vec(&contents).unwrap());
        let backup = issuer_backup::encrypt(&raw, password).unwrap();
        let restored: issuer_backup::Contents =
            serde_json::from_slice(&issuer_backup::decrypt(&backup, password).unwrap()).unwrap();
        assert_eq!(
            restore_contents(&restored, &issuer, &issued, expected).unwrap(),
            1
        );
        let protected = fs::read(issuer.join("issuer-key.dpapi")).unwrap();
        assert_eq!(
            license_platform::protect(&protected, false).unwrap(),
            key.to_bytes()
        );
        assert_eq!(
            fs::read_to_string(issued.join(format!("{}.atelier-license", c.id))).unwrap(),
            text
        );
        assert!(license_protocol::verify(&text, &expected, &c.device, 101).is_ok());
        restore_contents(&restored, &issuer, &issued, expected).unwrap();
        assert_eq!(
            fs::read_dir(&issuer)
                .unwrap()
                .filter_map(|e| e.ok())
                .filter(|e| e.path().extension().is_some_and(|e| e == "bak"))
                .count(),
            1
        );
        let corrupt = issuer_backup::Contents {
            seed: vec![99; 32],
            licenses: vec![],
        };
        assert!(restore_contents(&corrupt, &issuer, &issued, expected).is_err());
        let malicious = issuer_backup::Contents {
            seed: key.to_bytes().to_vec(),
            licenses: vec![("../escape.atelier-license".into(), text)],
        };
        assert!(restore_contents(&malicious, &issuer, &issued, expected).is_err());
    }
}
