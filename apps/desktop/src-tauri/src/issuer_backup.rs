use crate::license_protocol::Result;
use aes_gcm::{
    aead::{Aead, KeyInit, Payload},
    Aes256Gcm, Nonce,
};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use zeroize::{Zeroize, Zeroizing};
const AAD: &[u8] = b"Atelier 3D issuer backup v1 / Argon2id m65536 t3 p1 / AES256GCM";
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Envelope {
    version: u8,
    salt: String,
    nonce: String,
    ciphertext: String,
}
fn cipher(password: &str, salt: &[u8]) -> Result<Aes256Gcm> {
    if password.chars().count() < 12 || password.len() > 1024 {
        return Err("Usa una contraseña de al menos 12 caracteres.".into());
    }
    let params = Params::new(65536, 3, 1, Some(32)).map_err(|e| e.to_string())?;
    let mut key = Zeroizing::new([0u8; 32]);
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(password.as_bytes(), salt, key.as_mut())
        .map_err(|e| e.to_string())?;
    Aes256Gcm::new_from_slice(key.as_ref()).map_err(|_| "No se pudo preparar el cifrado".into())
}
pub fn encrypt(bytes: &[u8], password: &str) -> Result<Vec<u8>> {
    let mut salt = [0u8; 16];
    let mut nonce = [0u8; 12];
    getrandom::fill(&mut salt).map_err(|e| e.to_string())?;
    getrandom::fill(&mut nonce).map_err(|e| e.to_string())?;
    let ciphertext = cipher(password, &salt)?
        .encrypt(
            Nonce::from_slice(&nonce),
            Payload {
                msg: bytes,
                aad: AAD,
            },
        )
        .map_err(|_| "No se pudo cifrar la copia")?;
    serde_json::to_vec(&Envelope {
        version: 1,
        salt: STANDARD.encode(salt),
        nonce: STANDARD.encode(nonce),
        ciphertext: STANDARD.encode(ciphertext),
    })
    .map_err(|e| e.to_string())
}
pub fn decrypt(bytes: &[u8], password: &str) -> Result<Zeroizing<Vec<u8>>> {
    if bytes.len() > 32 * 1024 * 1024 {
        return Err("Copia demasiado grande".into());
    }
    let e: Envelope = serde_json::from_slice(bytes).map_err(|_| "Copia de autoridad inválida")?;
    let salt = STANDARD.decode(e.salt).map_err(|_| "Copia inválida")?;
    let nonce = STANDARD.decode(e.nonce).map_err(|_| "Copia inválida")?;
    if e.version != 1 || salt.len() != 16 || nonce.len() != 12 {
        return Err("Formato de copia no compatible".into());
    }
    let ciphertext = STANDARD
        .decode(e.ciphertext)
        .map_err(|_| "Copia inválida")?;
    cipher(password, &salt)?
        .decrypt(
            Nonce::from_slice(&nonce),
            Payload {
                msg: &ciphertext,
                aad: AAD,
            },
        )
        .map(Zeroizing::new)
        .map_err(|_| "Contraseña incorrecta o copia dañada".into())
}
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Contents {
    pub seed: Vec<u8>,
    pub licenses: Vec<(String, String)>,
}
impl Drop for Contents {
    fn drop(&mut self) {
        self.seed.zeroize();
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn authenticated_backup_is_portable_and_rejects_password_or_tampering() {
        let raw = b"temporary-test-authority-only";
        let pass = "QA temporary passphrase 2026";
        let encrypted = encrypt(raw, pass).unwrap();
        assert!(!String::from_utf8_lossy(&encrypted).contains("temporary-test-authority"));
        assert_eq!(decrypt(&encrypted, pass).unwrap().as_slice(), raw);
        assert!(decrypt(&encrypted, "incorrect passphrase").is_err());
        let mut envelope: Envelope = serde_json::from_slice(&encrypted).unwrap();
        let mut data = STANDARD.decode(&envelope.ciphertext).unwrap();
        data[0] ^= 1;
        envelope.ciphertext = STANDARD.encode(data);
        assert!(decrypt(&serde_json::to_vec(&envelope).unwrap(), pass).is_err());
        assert_ne!(encrypted, encrypt(raw, pass).unwrap());
    }
}
