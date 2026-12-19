# Security Policy

## Reporting a Vulnerability

Please report suspected security vulnerabilities — including Tauri IPC or filesystem traversal issues, malformed glTF/GLB/IFC/.atelierproj parser crashes, WebView CSP bypasses, private notebook/location leakage into exported web publications, local preview server origin flaws, or agent/MCP command injection — privately via [GitHub Security Advisories](https://github.com/calinrus-dev/Atelier-3D/security/advisories/new) or by email to `callinrus12@gmail.com`.

Include:
- Affected area (`apps/desktop/src-tauri/`, `packages/*`, `apps/viewer/`, or `atelier-agent.exe`)
- Minimal reproducing project file, payload, or step sequence
- Observed vs. expected behavior

## Security Architecture & Boundaries

- **Offline-First & Zero Telemetry:** Atelier 3D runs locally on Windows x64 without mandatory cloud accounts or background telemetry. Exporting a web configurator writes local files only and never uploads to the Internet.
- **Tauri 2 Content Security Policy:** [`apps/desktop/src-tauri/tauri.conf.json`](apps/desktop/src-tauri/tauri.conf.json) enforces a restrictive CSP (`default-src 'self'; object-src 'none'`) and limits local frames/images to `127.0.0.1`.
- **Privacy Redaction on Export:** Private studio notebook sections and exact geographic coordinates used in solar studies are stripped before generating client-facing web publications.
- **Ed25519 License Verification:** The desktop app embeds only the 32-byte Ed25519 public verifying key ([`license-public.json`](apps/desktop/src-tauri/resources/license-public.json)). Private signing keys are never stored in source control, installers, or distribution archives.
- **Isolated Optional AI Agent (`atelier-agent.exe`):** Distributed as a separate optional binary. Proposed scene edits and draft texts are staged as reviewable atomic transactions requiring explicit user approval before modifying a project.
- **Supply-Chain Integrity:** Official release packages publish SHA-256 checksums (`SHA256SUMS.txt`) and CycloneDX SBOM metadata (`atelier-agent.cdx.json`), verified in CI against clean Windows runners ([`.github/workflows/check-public-installer.yml`](.github/workflows/check-public-installer.yml)).
