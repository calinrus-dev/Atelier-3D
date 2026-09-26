use crate::{
    license_platform,
    license_protocol::{self, Claims, Result},
    storage,
};
use serde::Serialize;
use std::{fs, path::Path};
#[derive(Serialize)]
pub struct LicenseStatus {
    pub active: bool,
    pub device: String,
    pub message: String,
    pub license: Option<Claims>,
}
pub fn status(root: &Path) -> Result<LicenseStatus> {
    let device = license_platform::device_code()?;
    let result = (|| {
        let text = fs::read_to_string(root.join("license.atelier-license"))
            .map_err(|_| "Activa una licencia de 30 días para este equipo")?;
        let time = license_protocol::now()?;
        let claims =
            license_protocol::verify(&text, &license_protocol::public_key()?, &device, time)?;
        let path = root.join("license-clock.dat");
        let last = if path.exists() {
            let b = license_platform::protect(&fs::read(&path).map_err(|e| e.to_string())?, false)?;
            u64::from_le_bytes(b.try_into().map_err(|_| "Registro de fecha inválido")?)
        } else {
            0
        };
        if time.saturating_add(300) < last {
            return Err("La fecha del equipo ha retrocedido. Corrígela para continuar".into());
        }
        if time > last.saturating_add(60) {
            storage::atomic(
                &path,
                &license_platform::protect(&time.to_le_bytes(), true)?,
            )?;
        }
        Ok(claims)
    })();
    Ok(match result {
        Ok(c) => LicenseStatus {
            active: true,
            device,
            message: "Licencia activa".into(),
            license: Some(c),
        },
        Err(message) => LicenseStatus {
            active: false,
            device,
            message,
            license: None,
        },
    })
}
pub fn activate(root: &Path, text: &str) -> Result<LicenseStatus> {
    // Verify signature, device and dates before replacing the current license.
    let device = license_platform::device_code()?;
    license_protocol::verify(
        text,
        &license_protocol::public_key()?,
        &device,
        license_protocol::now()?,
    )?;
    storage::atomic(&root.join("license.atelier-license"), text.as_bytes())?;
    status(root)
}
pub fn require(root: &Path) -> Result<()> {
    let s = status(root)?;
    if s.active {
        Ok(())
    } else {
        Err(s.message)
    }
}
