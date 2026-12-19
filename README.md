# Atelier 3D

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Proprietary%20%C2%B7%20All%20Rights%20Reserved-991B1B.svg" alt="License: Proprietary All Rights Reserved" /></a>
  <a href="https://github.com/calinrus-dev/Atelier-3D/actions/workflows/ci.yml"><img src="https://github.com/calinrus-dev/Atelier-3D/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/version-1.3.0-11141A.svg" alt="Version 1.3.0" />
  <img src="https://img.shields.io/badge/Desktop-Windows%20x64%20%C2%B7%20Tauri%202%20%2B%20Rust-11141A.svg" alt="Windows x64 Tauri 2 + Rust" />
  <img src="https://img.shields.io/badge/Graphics-WebGL2%20%2B%20Vulkan%20WGSL-11141A.svg" alt="WebGL2 + Vulkan WGSL" />
</p>

Atelier 3D is a local-first desktop 3D studio for interior design and architecture on **Windows x64**. Import glTF/GLB and IFC scenes, lay out connected rooms with associative CAD dimensions, run geographic solar studies, author Word/PDF client notebooks and itemized budgets, render progressive HD photographs with an optional Vulkan compute denoiser, and export standalone offline web configurators or H.264/AAC walkthrough videos. Built with **React 19**, **Three.js**, **Tauri 2**, **Rust**, and **wgpu/Vulkan**.

[Showcase & Downloads](https://calinrus-dev.github.io/atelier-3d-showcase/) · [v1.3.0 Release](https://github.com/calinrus-dev/atelier-3d-showcase/releases/tag/v1.3.0) · [Architecture](docs/ARCHITECTURE.md) · [1.3.0 Benchmarks](docs/evidence/1.3.0/README.md) · [Roadmap](docs/ROADMAP.md) · [Security](SECURITY.md)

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

- **Interactive showcase & downloads:** [calinrus-dev.github.io/atelier-3d-showcase](https://calinrus-dev.github.io/atelier-3d-showcase/)
- **Windows x64 preview (`1.3.0`) & stable (`1.0`):** [atelier-3d-showcase releases](https://github.com/calinrus-dev/atelier-3d-showcase/releases) (includes NSIS installer, optional `atelier-agent.exe`, and `SHA256SUMS.txt`).
- **Requirements:** Windows x64 with WebView2 and a WebGL 2 capable GPU (Vulkan driver optional for HD photo denoising).
- **Activation:** Official builds enforce offline Ed25519 signed 30-day QA/commercial licenses. Private signing keys never leave the issuer's machine; only the verifying public key ships in [`license-public.json`](apps/desktop/src-tauri/resources/license-public.json). See [`docs/LICENSES_ES.md`](docs/LICENSES_ES.md).

---

## Platform & Capability Matrix

Every subsystem marked **Verified** is exercised automatically by [`.github/workflows/ci.yml`](.github/workflows/ci.yml) across Ubuntu (editor, unit tests, catalog validation, sharded Playwright browser suites) and Windows 2022 (Rust host, Media Foundation H.264/AAC encoder, optional AI agent companion, Clippy, Cargo tests).

| Subsystem | Status | What Works Today | Honest Limitations / Next |
| --- | :---: | :--- | :--- |
| **Associative CAD & Solar Study (`packages/document`, `scene-core`)** | **Verified** | Connected multi-room geometry, shared-wall openings editable from either side, 3D & floor-plan associative dimensions anchored to world or local object points, geographic solar position (orientation, coordinates, date, time, UTC offset) with exterior shadow receiver, and architectural clearance/accessibility checks. | Persistent topological references across major wall remodels, dimension chains, and terrain profiles are staged in [`docs/ROADMAP.md`](docs/ROADMAP.md). |
| **3D Viewport, Progressive HD Photo & RCPG (`packages/viewer-runtime`)** | **Verified** | Three.js + React Three Fiber + `three-mesh-bvh` + `three-gpu-pathtracer`, BVH reuse across resolution changes, experimental Radiance Cascades Path Guiding (RCPG) option, first-person walk/orbit/gamepad/keyboard navigation with collision and customizable shortcuts, offline catalog of 109 validated models with provenance & licenses. | Standard path tracing remains the default (RCPG still has higher RMSE on tested Iris Xe scenes). Full Vulkan ray-traced path tracing is planned. |
| **Vulkan Compute Photo Denoiser (`apps/desktop/src-tauri/src/vulkan_photo.rs`)** | **Verified (Windows)** | Standalone `wgpu` 30.0 Vulkan + WGSL two-pass edge-preserving bilateral post-filter (`photo_filter.wgsl`) invoked optionally on photo save, preserving alpha and tonal transitions. | Post-processing only in 1.3.0; primary rendering remains WebGL2. |
| **Studio Notebook, Budgets & Exports (`packages/export-core`)** | **Verified** | Private studio notebook, project briefs, itemized room-by-room budgets and proposal diffs, Word (`.docx`) and PDF reports (`pdf-lib`), technical CAD PDF floor plans, and standalone offline HTML/JS web configurator exports (`apps/viewer`) with automatic private-note & GPS redaction. | UUID-linked revision tracking between notebook paragraphs and CAD dimensions is next in the roadmap. |
| **Native Video & WebXR (`video_encoder.rs`, `Immersive.tsx`)** | **Verified (Video) / Partial (XR)** | Built-in Windows Media Foundation H.264/AAC video encoder (`atelier-video.exe`) plus external FFmpeg support, 14 camera motions, transitions, and PNG sequence export. WebXR diagnostics and local HTTPS-ready external browser handoff. | Physical VR headset and mobile AR placement sessions remain pending real-hardware validation. |
| **Optional Project Agent & MCP Companion (`agent_extension.rs`)** | **Verified (Windows)** | Separately installed Rust companion (`atelier-agent.exe`, `--features agent-extension`) supporting Chat Completions providers and MCP tools. Prepares rooms, finishes, lights, cameras, and draft memories as reviewable atomic transactions requiring explicit user approval per batch. | Verified against local mock HTTP/MCP servers in CI; requires user-supplied provider credentials at runtime. |
| **Desktop Packaging & Signing (`.github/workflows/release.yml`)** | **Verified** | Windows x64 NSIS installer, `atelier-agent.exe` SBOM (`atelier-agent.cdx.json`), SHA-256 manifests, and clean-runner installation/activation verification in CI. | Release binaries are currently unsigned (Authenticode pipeline is wired and awaiting certificate). Linux/macOS native desktop builds are not target platforms yet. |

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
