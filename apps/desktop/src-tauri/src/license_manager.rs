#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod license_platform;
mod license_protocol;
use base64::{engine::general_purpose::STANDARD, Engine};
use ed25519_dalek::{Signer, SigningKey};
use license_protocol::{Claims, Envelope, Result, DOMAIN, DURATION};
use serde::Deserialize;
use std::os::windows::process::CommandExt;
use std::{fs, path::PathBuf, process::Command};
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
    let dir = root()?.join("issued");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    fs::write(dir.join(format!("{}.atelier-license", claims.id)), &text)
        .map_err(|e| e.to_string())?;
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
        } else if request.method() == &tiny_http::Method::Post
            && ["issue", "close"].contains(&route.as_str())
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
            let mut body = String::new();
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
