# Atelier 3D

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Proprietary%20%C2%B7%20All%20Rights%20Reserved-991B1B.svg" alt="License: Proprietary All Rights Reserved" /></a>
  <a href="https://github.com/calinrus-dev/Atelier-3D/actions/workflows/ci.yml"><img src="https://github.com/calinrus-dev/Atelier-3D/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <!-- docs-sync:version-badge:start -->
  <img src="https://img.shields.io/badge/version-1.3.0-11141A.svg" alt="Version 1.3.0" />
  <!-- docs-sync:version-badge:end -->
  <img src="https://img.shields.io/badge/Desktop-Windows%20x64%20%C2%B7%20Tauri%202%20%2B%20Rust-11141A.svg" alt="Windows x64 Tauri 2 + Rust" />
  <img src="https://img.shields.io/badge/Graphics-WebGL2%20%2B%20Vulkan%20WGSL-11141A.svg" alt="WebGL2 + Vulkan WGSL" />
</p>

Atelier 3D is a local-first desktop 3D studio for interior design and architecture on **Windows x64**. Import glTF/GLB and IFC scenes, lay out connected rooms with associative CAD dimensions, run geographic solar studies, author Word/PDF client notebooks and itemized budgets, render progressive HD photographs with an optional Vulkan compute denoiser, and export standalone offline web configurators or H.264/AAC walkthrough videos. Built with **React 19**, **Three.js**, **Tauri 2**, **Rust**, and **wgpu/Vulkan**.

<!-- docs-sync:status:start -->
Current version: **1.3.0** (2026-12-22). Changes made after it wait in [`docs/changelog.d`](docs/changelog.d/README.md).
<!-- docs-sync:status:end -->

[Architecture](docs/ARCHITECTURE.md) · [1.3.0 Benchmarks](docs/evidence/1.3.0/README.md) · [Roadmap](docs/ROADMAP.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

<p align="center">
  <img src="docs/evidence/1.3.0/cuaderno-serena.png" alt="Atelier 3D 1.3.0 — Studio notebook and Serena living room workspace" width="32%" />
  <img src="docs/evidence/1.3.0/cotas-solares.png" alt="Atelier 3D 1.3.0 — Associative CAD dimensions and geographic solar study" width="32%" />
  <img src="docs/evidence/1.3.0/foto-cascadas.png" alt="Atelier 3D 1.3.0 — Progressive HD Photo output" width="32%" />
</p>
<p align="center">
  <sub><em>Verified captures from Atelier 3D 1.3.0 on Windows x64 — Studio Notebook (left), Associative CAD Dimensions &amp; Solar Study (center), and HD Photo output (right). See <a href="docs/evidence/1.3.0/README.md">1.3.0 test evidence</a> and <a href="docs/evidence/1.3.0/Comparacion-guiado.png">path-guiding comparison</a>.</em></sub>
</p>

> [!CAUTION]
> **Source-Available · All Rights Reserved.** This repository is public strictly for read-only inspection, security auditing, and benchmark verification. It is **not** open source. Copying, modifying, redistributing, commercial use, AI/ML training, or circumventing the Ed25519 license gate are strictly prohibited without a written license from the copyright holder. See [`LICENSE`](LICENSE).

---

## Official Binaries & Licensing

End users and QA studios do not need Node, Rust, or a compiler:

- **Releases & QA licenses:** Official Windows x64 NSIS installers (v1.0 stable / v1.3.0 preview), optional `atelier-agent.exe`, and `SHA256SUMS.txt` are distributed directly by the copyright holder (`callinrus12@gmail.com`).
- **Requirements:** Windows x64 with WebView2 and a WebGL 2 capable GPU (Vulkan driver optional for HD photo denoising).
- **Activation:** Official builds enforce offline Ed25519 signed 30-day QA/commercial licenses. Private signing keys never leave the issuer's machine; only the verifying public key ships in [`license-public.json`](apps/desktop/src-tauri/resources/license-public.json). See [`docs/LICENSES_ES.md`](docs/LICENSES_ES.md).

---

## Platform & Capability Matrix

This table describes the code on this branch, which can be ahead of the latest release. **Verified** capabilities have automated tests in [`ci.yml`](.github/workflows/ci.yml) or [`release.yml`](.github/workflows/release.yml), **Partial** ones still depend on a manual or physical check, and **Experimental** ones are opt-in. It is generated from [`docs/capabilities.json`](docs/capabilities.json).

<!-- docs-sync:capabilities:start -->
| Capability | Status | What works | Evidence | Known limit |
| --- | :---: | --- | --- | --- |
| **Associative CAD and solar study** | Verified | Connected rooms with shared-wall openings, plan and 3D dimensions that follow their objects, and sun position by coordinates, date and time. | [`cotas-asociativas.test.ts`](tests/cotas-asociativas.test.ts), [`solar-study.test.ts`](tests/solar-study.test.ts), [`walls.test.ts`](tests/walls.test.ts), [`cotas-solares-agente.e2e.ts`](tests/cotas-solares-agente.e2e.ts) | A dimension that loses its reference in a remodel is flagged and must be linked again by hand. The clearance scan is geometric and does not certify building codes. |
| **Viewport and HD photo** | Verified | WebGL2 viewport with physical glass, water and mirrors, supersampled stills, and a progressive path-traced photo that shares its sky and exterior. | [`visual.e2e.ts`](tests/visual.e2e.ts), [`photo-parity.e2e.ts`](tests/photo-parity.e2e.ts), [`still-quality.e2e.ts`](tests/still-quality.e2e.ts) | Reference images are rendered on a software GPU, so they do not cover driver differences or frame rate. |
| **Radiance cascades path guiding** | Experimental | Opt-in guiding for the HD photo that keeps the energy of a white furnace scene. | [`guiding-furnace.e2e.ts`](tests/guiding-furnace.e2e.ts), [`radiance-guide.test.ts`](tests/radiance-guide.test.ts), [`README.md`](docs/evidence/1.3.0/README.md) | Its RMSE is higher than standard sampling in both measured scenes, so standard sampling stays the default. |
| **Vulkan photo filter** | Partial | Optional two-pass bilateral filter in wgpu and WGSL, applied when a photo is saved. | [`vulkan_photo.rs`](apps/desktop/src-tauri/src/vulkan_photo.rs), [`vulkan.json`](docs/evidence/1.3.0/vulkan.json) | CI covers PNG handling but not the GPU pass, which was measured by hand on one NVIDIA GPU. Rendering itself stays on WebGL2. |
| **Notebook, budgets and client offers** | Verified | Private studio notebook, quantities and budgets, Word and PDF documents, scaled plans, and client offers with an acceptance receipt. | [`notebook.test.ts`](tests/notebook.test.ts), [`delivery-features.test.ts`](tests/delivery-features.test.ts), [`client-offer.test.ts`](tests/client-offer.test.ts), [`cuaderno-estudio.e2e.ts`](tests/cuaderno-estudio.e2e.ts) | Notebook paragraphs are not linked to the revision of the dimensions that they mention. |
| **Offline web publication** | Verified | Standalone HTML and JS viewer with materials, HDR, audio, baked light and scenarios, without the private notebook. | [`delivery.e2e.ts`](tests/delivery.e2e.ts), [`publicacion-huecos.e2e.ts`](tests/publicacion-huecos.e2e.ts), [`presentation-resources.test.ts`](tests/presentation-resources.test.ts) | A publication carries no catalog: visitors can only swap furniture for the variants that the author prepared. |
| **Video export** | Verified | Camera shots, transitions and a render queue, encoded to H.264 and AAC with Windows Media Foundation. | [`cinema.test.ts`](tests/cinema.test.ts), [`video-queue.test.ts`](tests/video-queue.test.ts), [`check-native-video.mjs`](scripts/check-native-video.mjs) | The built-in encoder is Windows only. CI encodes and decodes a short clip, not a long production. |
| **VR and live editing** | Partial | Move, rotate, refinish and swap furniture in VR and walk mode, with undo, saved cameras and guided tours. | [`xr-live.e2e.ts`](tests/xr-live.e2e.ts), [`live-editing.test.ts`](tests/live-editing.test.ts), [`EXPERIENCIA_1_5_ES.md`](docs/EXPERIENCIA_1_5_ES.md) | Tested with an emulated headset only. Comfort, frame rate and real hand tracking are pending on physical devices. Placing published furniture in AR exists but has no automated test and has not been checked on a phone. |
| **Optional project agent** | Verified | Separate Windows companion for chat providers and MCP tools. Its edits are reviewable batches that the user approves and can undo. | [`agente.e2e.ts`](tests/agente.e2e.ts), [`agent-turn.test.ts`](tests/agent-turn.test.ts), [`check-agent-plugin.mjs`](scripts/check-agent-plugin.mjs) | Tested against local mock servers. It needs the credentials of a provider that the user chooses. |
| **Windows distribution** | Verified | x64 installer with checksums, installed and started on a clean runner up to the license screen by the release workflow. | [`release.yml`](.github/workflows/release.yml), [`check-installer.mjs`](scripts/check-installer.mjs) | Binaries carry no Authenticode signature yet. There are no Linux or macOS builds. |
<!-- docs-sync:capabilities:end -->

### Offline Catalog

Models bundled with the editor, from [`manifest.json`](public/catalog/manifest.json). The size excludes previews. Authors and sources are in [`docs/ASSET_LICENSES.md`](docs/ASSET_LICENSES.md).

<!-- docs-sync:catalog:start -->
| Model license | Models | Size |
| --- | ---: | ---: |
| CC-BY-4.0 | 1 | 7.5 MB |
| CC0-1.0 | 108 | 68.2 MB |
| **Total** | 109 | 75.7 MB |
<!-- docs-sync:catalog:end -->

---

## Measured Benchmarks (v1.3.0)

Full per-seed JSON logs, reference images, and reproduction instructions are published in [`docs/evidence/1.3.0/README.md`](docs/evidence/1.3.0/README.md) and [`docs/BENCHMARKS_ES.md`](docs/BENCHMARKS_ES.md).

### Studio Operations & BVH Reuse
Measured on Windows 11 x64, Intel Core i7-12700H, 16 GB RAM, Edge 158, Intel Iris Xe (ANGLE D3D11) via `npm run bench:studio`:

| Workload (Median) | v1.2 | v1.3.0 | Notes |
| --- | ---: | ---: | --- |
| **BVH geometry builds for two photo resolutions** | `2` | **`1`** | Reuses accelerated BVH when stepping `160x90 -> 320x180` |
| **Second resolution to PNG ready** | `701.9 ms` | **`124.8 ms`** | **5.62x** faster resolution change after preview |
| **First photo preview** | `716.4 ms` | `800.8 ms` | `+84.4 ms` upfront setup trade-off |
| **Rasterization (GPU / CPU submit, 640x360)** | `1.882 ms` / `0.900 ms` | `1.837 ms` / `0.900 ms` | Steady interactive frame cost |
| **CAD floor-plan calculation / Door edit** | `1.70 ms` / `3.50 ms` | `1.70 ms` / `3.50 ms` | 5 warmups, 24 iterations |

### Vulkan Compute Post-Filter (`photo_filter.wgsl`)
Measured on NVIDIA GeForce RTX 3070 Ti Laptop GPU (`1280x720` RGBA8 synthetic noise test, 3 warmups, 10 runs, strength `0.65`) via `cargo run --locked --release --manifest-path apps/desktop/src-tauri/Cargo.toml --example photo_vulkan_bench`:

| Metric | Measured |
| --- | ---: |
| **Two-pass bilateral filter (GPU median)** | **`0.224 ms`** |
| **Upload + filter + readback (median)** | **`4.182 ms`** |
| **Full PNG decode + filter + PNG re-encode (median)** | `184.76 ms` |
| **RMSE vs. ground truth (`0–255` scale)** | `11.20 -> 5.28` |

### Experimental Radiance Cascades Path Guiding (Honest Negative Result)
Measured on Intel Iris Xe (80×80 linear RGB, 5 bounces, 3 seeds, 10 s fixed budget, 2,048–4,096 spp references) via `npm run bench:guiding`:
- **Hidden-emitter interior:** Cascades reduced p99 pixel error by `6.54%` (`0.23473 -> 0.21938`), but increased overall RMSE by `+2.85%` (`0.05305 -> 0.05456`).
- **Window + asymmetric HDR sky:** Cascades increased RMSE by `+72.25%` (`0.006582 -> 0.011338`).
- **Decision:** Standard path tracing remains the default; Radiance Cascades stays opt-in for further calibration.

---

## Local Verification Commands (Read-Only Inspection)

Tested toolchain versions pinned in `.node-version` (`Node 24.17.0`) and `rust-toolchain.toml` (`Rust 1.96.0`):

```bash
# Web, TypeScript, catalog, and unit checks (Linux or Windows)
npm ci
npm run typecheck
npm run lint
npm run context:check
node scripts/docs-sync.mjs --check
npm run test:tooling
npm test
node scripts/validate-catalog.mjs
npm run build
```

```powershell
# Windows x64 native Rust & desktop checks (requires MSVC + WebView2)
cargo fmt --manifest-path apps/desktop/src-tauri/Cargo.toml -- --check
cargo clippy --locked --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets --features license-issuer,agent-extension -- -D warnings
cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml --bins --features license-issuer,agent-extension
```

---

## Workspace Layout & Documentation

| Path | Contents |
| :--- | :--- |
| [`apps/desktop/`](apps/desktop/) | React 19 editor UI and Rust Tauri 2 host (`src-tauri/`: SQLite storage, Vulkan denoiser, Media Foundation encoder, optional MCP agent, Ed25519 licensing). |
| [`apps/viewer/`](apps/viewer/) | Precompiled standalone web configurator embedded inside the desktop app for offline HTML/JS client exports. |
| [`packages/document/`](packages/document/) | Project schema, associative CAD dimensions, solar studies, architectural levels, studio notebook, commercial budgets, behaviors, and versioning. |
| [`packages/scene-core/`](packages/scene-core/) | Room/opening geometry, IFC & glTF/GLB pipelines, BVH spatial indexing, snapping, floor plans, clearance scans, and atomic editor transactions. |
| [`packages/viewer-runtime/`](packages/viewer-runtime/) | Three.js / R3F viewport, progressive HD photo renderer, experimental RCPG shader, camera/walk/gamepad/XR controllers, and spatial audio. |
| [`packages/export-core/`](packages/export-core/) | `.docx` and PDF studio notebooks, technical CAD PDFs, budgets/quantities, client offers, and web publication bundler. |
| [`packages/ui/`](packages/ui/) & [`packages/i18n/`](packages/i18n/) | Design tokens, light/dark studio themes, icons, and 8-language localization (`es`, `en`, `de`, `fr`, `it`, `pt`, `hi`, `zh`). |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Package layering, native Rust subsystems, rendering/denoising pipeline, and privacy/licensing boundaries. |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Next engineering milestones for RCPG, Vulkan rendering, CAD topology, and multi-platform support. |
| [`docs/evidence/1.3.0/README.md`](docs/evidence/1.3.0/README.md) | Measured 1.3.0 benchmarks, raw JSON reports, binary checksums, and visual comparisons. |
| [`docs/USER_GUIDE_ES.md`](docs/USER_GUIDE_ES.md) & [`docs/LICENSES_ES.md`](docs/LICENSES_ES.md) | Detailed Spanish user manual and offline Ed25519 license workflow. |
| [`docs/THIRD_PARTY_NOTICES.txt`](docs/THIRD_PARTY_NOTICES.txt) & [`docs/ASSET_LICENSES.md`](docs/ASSET_LICENSES.md) | Third-party open-source dependency notices and 3D catalog asset attributions. |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) & [`SECURITY.md`](SECURITY.md) | Source-available policy, verification gates, and private vulnerability reporting. |

---

## License

Copyright (c) 2026 Calin Rus. **All Rights Reserved.**

Atelier 3D is released as **Proprietary Source-Available** software under [`LICENSE`](LICENSE) strictly for read-only inspection and verification. Third-party open-source dependencies ([`docs/THIRD_PARTY_NOTICES.txt`](docs/THIRD_PARTY_NOTICES.txt)) and 3D catalog assets ([`docs/ASSET_LICENSES.md`](docs/ASSET_LICENSES.md)) remain under their respective original licenses.

<p align="center">
  <img src="public/brand.svg" alt="Atelier 3D Emblem" width="88" />
</p>
