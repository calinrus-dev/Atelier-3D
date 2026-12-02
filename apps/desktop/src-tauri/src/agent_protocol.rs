use serde::{Deserialize, Serialize};
use serde_json::Value;
use url::Url;

pub const INPUT_LIMIT: usize = 6 * 1024 * 1024;
pub const OUTPUT_LIMIT: usize = 2 * 1024 * 1024;
pub type Result<T> = std::result::Result<T, String>;
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Request {
    pub version: u8,
    pub operation: String,
    pub endpoint: String,
    pub model: Option<String>,
    pub secret: Option<String>,
    pub payload: Value,
}
pub fn endpoint(value: &str) -> Result<Url> {
    let url = Url::parse(value).map_err(|_| "URL no válida")?;
    let local = match url.host() {
        Some(url::Host::Ipv4(v)) => v.is_loopback(),
        Some(url::Host::Ipv6(v)) => v.is_loopback(),
        Some(url::Host::Domain(v)) => v.eq_ignore_ascii_case("localhost"),
        None => false,
    };
    if value.len() > 2048
        || url.host().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.fragment().is_some()
        || url.query().is_some()
        || !(url.scheme() == "https" || (url.scheme() == "http" && local))
    {
        return Err(
            "Usa HTTPS o HTTP local, sin credenciales, consulta ni fragmento en la URL.".into(),
        );
    }
    Ok(url)
}
