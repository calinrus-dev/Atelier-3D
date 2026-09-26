#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod license_platform;
mod license_protocol;
use base64::{engine::general_purpose::STANDARD, Engine};
use ed25519_dalek::{Signer, SigningKey};
use license_protocol::{Claims, Envelope, Result, DOMAIN, DURATION};
use serde::Deserialize;
use std::os::windows::process::CommandExt;
use std::{fs, path::PathBuf, process::Command};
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
    let key = load_key()?;
    migrate_issued()?;
    if std::env::args().any(|s| s == "--issue-self") {
        let (_, text) = issue(
            &key,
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
            && ["issue", "close", "folder", "archive"].contains(&route.as_str())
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
                .and_then(|i| issue(&key, i));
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
