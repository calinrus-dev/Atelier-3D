use base64::{engine::general_purpose::STANDARD, Engine};
use ed25519_dalek::{Signature, VerifyingKey};
use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};
pub type Result<T> = std::result::Result<T, String>;
pub const DURATION: u64 = 30 * 24 * 60 * 60;
pub const DOMAIN: &[u8] = b"Atelier 3D license v1\n";
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(deny_unknown_fields)]
pub struct Claims {
    pub version: u8,
    pub product: String,
    pub id: String,
    pub subject: String,
    pub device: String,
    pub issued_at: u64,
    pub not_before: u64,
    pub expires_at: u64,
}
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Envelope {
    pub payload: String,
    pub signature: String,
}
pub fn now() -> Result<u64> {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|v| v.as_secs())
        .map_err(|e| e.to_string())
}
pub fn public_key() -> Result<[u8; 32]> {
    serde_json::from_str(include_str!("../resources/license-public.json"))
        .map_err(|e| e.to_string())
}
pub fn valid_device(code: &str) -> bool {
    code.len() == 64
        && code
            .bytes()
            .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
}
pub fn verify(text: &str, public: &[u8; 32], device: &str, time: u64) -> Result<Claims> {
    if text.len() > 16384 {
        return Err("Archivo de licencia demasiado grande".into());
    }
    let envelope: Envelope =
        serde_json::from_str(text).map_err(|_| "Archivo de licencia inválido")?;
    let bytes = STANDARD
        .decode(&envelope.payload)
        .map_err(|_| "Contenido de licencia inválido")?;
    let signature = STANDARD
        .decode(&envelope.signature)
        .map_err(|_| "Firma inválida")?;
    let signature = Signature::from_slice(&signature).map_err(|_| "Firma inválida")?;
    let key = VerifyingKey::from_bytes(public).map_err(|_| "Clave pública inválida")?;
    let signed = [DOMAIN, &bytes].concat();
    key.verify_strict(&signed, &signature)
        .map_err(|_| "La firma de esta licencia no es válida")?;
    let c: Claims = serde_json::from_slice(&bytes).map_err(|_| "Datos de licencia inválidos")?;
    if c.version != 1
        || c.product != "atelier-3d"
        || c.id.is_empty()
        || c.id.len() > 64
        || c.subject.trim().is_empty()
        || c.subject.len() > 160
        || !valid_device(&c.device)
        || c.not_before != c.issued_at
        || c.expires_at.checked_sub(c.issued_at) != Some(DURATION)
    {
        return Err("Condiciones de licencia inválidas".into());
    }
    if c.device != device {
        return Err("Esta licencia corresponde a otro equipo".into());
    }
    if time < c.not_before {
        return Err("La licencia aún no ha comenzado. Comprueba la fecha del equipo".into());
    }
    if time >= c.expires_at {
        return Err("La licencia de 30 días ha caducado".into());
    }
    Ok(c)
}
#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};
    fn signed(c: &Claims, k: &SigningKey) -> String {
        let b = serde_json::to_vec(c).unwrap();
        serde_json::to_string(&Envelope {
            payload: STANDARD.encode(&b),
            signature: STANDARD.encode(k.sign(&[DOMAIN, &b].concat()).to_bytes()),
        })
        .unwrap()
    }
    #[test]
    fn signature_device_and_exact_expiry() {
        let k = SigningKey::from_bytes(&[73; 32]);
        let c = Claims {
            version: 1,
            product: "atelier-3d".into(),
            id: "test".into(),
            subject: "Prueba".into(),
            device: "a".repeat(64),
            issued_at: 1000,
            not_before: 1000,
            expires_at: 1000 + DURATION,
        };
        let text = signed(&c, &k);
        let p = k.verifying_key().to_bytes();
        assert!(verify(&text, &p, &c.device, 1000).is_ok());
        assert!(verify(&text, &p, &c.device, c.expires_at - 1).is_ok());
        assert!(verify(&text, &p, &c.device, c.expires_at)
            .unwrap_err()
            .contains("caducado"));
        assert!(verify(&text, &p, &c.device, 999).is_err());
        assert!(verify(&text, &p, &"b".repeat(64), 1000)
            .unwrap_err()
            .contains("otro equipo"));
        assert!(verify(
            &text,
            &SigningKey::from_bytes(&[72; 32]).verifying_key().to_bytes(),
            &c.device,
            1000
        )
        .is_err());
        let mut env: Envelope = serde_json::from_str(&text).unwrap();
        let mut forged = c.clone();
        forged.expires_at += DURATION;
        env.payload = STANDARD.encode(serde_json::to_vec(&forged).unwrap());
        assert!(
            verify(&serde_json::to_string(&env).unwrap(), &p, &c.device, 1000)
                .unwrap_err()
                .contains("firma")
        );
        assert!(verify(&signed(&forged, &k), &p, &c.device, 1000).is_err());
    }
}
