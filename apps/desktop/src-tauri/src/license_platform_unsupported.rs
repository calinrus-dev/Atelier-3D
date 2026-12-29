//! License platform for systems without a device identity or DPAPI. Every call
//! fails, so `licensing` can never report an active license here.
use crate::license_protocol::Result;

const UNSUPPORTED: &str = "Las licencias de Atelier 3D solo están disponibles en Windows";

pub fn device_code() -> Result<String> {
    Err(UNSUPPORTED.into())
}

pub fn protect(_bytes: &[u8], _encrypt: bool) -> Result<Vec<u8>> {
    Err(UNSUPPORTED.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::licensing;

    #[test]
    fn licensing_fails_closed_without_a_supported_platform() {
        assert_eq!(device_code().unwrap_err(), UNSUPPORTED);
        assert_eq!(protect(b"clock", true).unwrap_err(), UNSUPPORTED);
        assert_eq!(protect(b"clock", false).unwrap_err(), UNSUPPORTED);

        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("license.atelier-license");
        assert!(licensing::activate(dir.path(), "{}").is_err());
        assert!(!file.exists());
        std::fs::write(&file, "{}").unwrap();
        assert!(licensing::status(dir.path()).is_err());
        assert_eq!(licensing::require(dir.path()).unwrap_err(), UNSUPPORTED);
    }
}
