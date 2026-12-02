fn main() {
    let stamp = ".agent-sha256";
    let hash = if std::env::var_os("CARGO_FEATURE_AGENT_EXTENSION").is_none() {
        println!("cargo:rerun-if-changed={stamp}");
        std::fs::read_to_string(stamp).unwrap_or_default()
    } else {
        // The separately built image must never depend on its own digest or a
        // wall-clock PE timestamp. The host consumes the final signed bytes.
        if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
            println!("cargo:rustc-link-arg-bin=atelier-agent=/Brepro");
        }
        String::new()
    };
    let hash = hash.trim();
    assert!(
        hash.is_empty() || hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit()),
        "Invalid agent SHA256"
    );
    println!("cargo:rustc-env=ATELIER_AGENT_SHA256={hash}");
    tauri_build::build()
}
