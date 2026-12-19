# Contributing & Issue Reporting

## Source-Available Policy

Atelier 3D is **Proprietary Source-Available software (All Rights Reserved)** governed by [`LICENSE`](LICENSE). This repository is public for read-only technical inspection, security auditing, and QA transparency.

- **Bug Reports & QA Feedback:** Welcome via [GitHub Issues](https://github.com/calinrus-dev/Atelier-3D/issues) (include Atelier 3D version, Windows/GPU version, and reproduction steps).
- **Code Submissions:** Unsolicited pull requests are not accepted for general redistribution. Any feedback or patch voluntarily submitted may be used by the copyright holder without restriction unless covered by a separate written Contributor License Agreement (CLA).
- **AI Coding Agents:** Internal maintainer rules live in [`AGENTS.md`](AGENTS.md).

## Verification Gates (Maintainer Reference)

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs three stages on Node `24.17.0` and Rust `1.96.0`:

```bash
# 1. Web, TypeScript, schema, catalog, and unit checks
npm ci
npm run typecheck
npm run lint
npm run context:check
npm run test:tooling
npm test
node scripts/validate-catalog.mjs
npm run build
node scripts/check-production.mjs

# 2. Browser acceptance suite (Playwright Chromium)
npm run test:web
```

```powershell
# 3. Windows native host, Media Foundation video, and optional agent checks
node scripts/build-native-video.mjs
npm run agent:build
node scripts/check-agent-plugin.mjs release/atelier-agent.exe
cargo fmt --manifest-path apps/desktop/src-tauri/Cargo.toml -- --check
cargo clippy --locked --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets --features license-issuer,agent-extension -- -D warnings
cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml --bins --features license-issuer,agent-extension
node scripts/check-native-video.mjs
```
