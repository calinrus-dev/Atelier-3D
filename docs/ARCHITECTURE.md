# Architecture Overview

Atelier 3D is organized as a modular TypeScript + Rust monorepo delivering a **Windows x64 Tauri 2 desktop studio** and an embedded **standalone offline web configurator**.

```text
+-----------------------------------------------------------------------+
|  Applications                                                         |
|  - apps/desktop/  (React 19 + Tauri 2 Studio UI + Rust native host)   |
|  - apps/viewer/   (Precompiled standalone HTML/JS client configurator)|
+-----------------------------------+-----------------------------------+
                                    |
                                    v
+-----------------------------------------------------------------------+
|  Shared TypeScript Packages (packages/)                               |
|  - document/        Schema, CAD dimensions, solar, notebook, budgets  |
|  - scene-core/      Room/opening CAD, IFC/glTF, BVH, atomic edits     |
|  - viewer-runtime/  Three.js/R3F, GPU pathtracer, RCPG, XR, audio     |
|  - export-core/     DOCX/PDF notebooks, CAD PDFs, budgets, web pack   |
|  - ui/ & i18n/      Tokens, themes, icons, 8-language dictionaries    |
+-----------------------------------+-----------------------------------+
                                    |  Tauri IPC
                                    v
+-----------------------------------------------------------------------+
|  Rust Native Host & Companion Binaries (apps/desktop/src-tauri/src/)  |
|  - main.rs, storage.rs, recovery.rs   SQLite + atomic backup recovery |
|  - vulkan_photo.rs, photo_filter.wgsl wgpu 30 Vulkan bilateral filter |
|  - video_encoder.rs, video.rs         Win32 Media Foundation H.264/AAC|
|  - agent_extension.rs, agent_host.rs  Optional AI/MCP companion       |
|  - license_protocol.rs, licensing.rs  Offline Ed25519 public verifier |
+-----------------------------------------------------------------------+
```

---

## 1. Shared Package Boundaries (`packages/`)

- **`packages/document/`:** Canonical versioned project model. Defines room architecture, multi-level buildings, shared boundaries between adjacent rooms, associative CAD dimensions (world-space and object-local anchors), geographic solar studies, interactive behaviors (`hinge`, `slide`, `spin`, `switch`), spatial audio, studio notebooks, commercial pricing/scenarios, and portable resource packs (`.atelierproj`).
- **`packages/scene-core/`:** Pure geometry and validation layer. Computes procedural rooms, shared-wall openings editable from both sides, stairs, snapping, constraints, architectural clearance/accessibility scans, glTF/GLB (`@gltf-transform`) and IFC (`web-ifc` worker) import/re-import, BVH spatial indexing, and atomic undoable editor transactions (`automation.ts`).
- **`packages/viewer-runtime/`:** Interactive WebGL2 rendering and navigation built on Three.js, React Three Fiber, `three-mesh-bvh`, and `three-gpu-pathtracer`.
  - **Progressive HD Photography (`photo.ts`):** Reuses the accelerated scene BVH across resolution changes (`160x90 -> 320x180 -> final`).
  - **Experimental Radiance Cascades Path Guiding (`radiance-guide.ts`, `guiding-shader.ts`, `mesh-emitter-guide.ts`):** Builds near/far radiance caches over the scene BVH using an 864 KiB directional table (64 equal-solid-angle sectors × 26 orientations) and blends guided directions with BSDF sampling. Kept opt-in while standard path tracing remains the default.
  - **Controls & XR:** Unified orbit, first-person collision walk, gamepad, customizable keyboard shortcuts, spatial audio, scenario comparison, and WebXR capability diagnostics.
- **`packages/export-core/`:** Document and delivery generators producing `.docx` (`notebook-docx.ts`), styled PDF notebooks (`notebook-pdf.ts`), dimensioned technical CAD PDFs (`technical-pdf.ts`), room-by-room budgets/quantities, and self-contained offline web publications (`publication-cache.ts`). Private notebook entries and exact geographic coordinates are stripped before web publication export.
- **`packages/ui/` & `packages/i18n/`:** Design tokens, light/dark themes, icon library, and 8-language localization (`es`, `en`, `de`, `fr`, `it`, `pt`, `hi`, `zh`).

### Code Domains

Generated from [`tools/repo-domains.json`](../tools/repo-domains.json), which also lists the entry files and tests of each domain. `npm run context -- ID` prints them. Titles are in Spanish, as registered.

<!-- docs-sync:domains:start -->
| Domain | Scope | Directories |
| --- | --- | --- |
| `ui` | Interfaz, estilos, iconos y espacio de trabajo | `apps/desktop/src/workspace`, `apps/desktop/src/workspace/ui`, `packages/ui` |
| `commands` | Comandos atómicos, historial y herramientas de IA | `apps/desktop/src`, `apps/desktop/src/workspace`, `packages/scene-core` |
| `behaviors` | Estados, puertas, interruptores y ventiladores | `apps/desktop/src`, `packages/document`, `packages/scene-core` |
| `audio` | Sonido espacial y recursos multimedia | `apps/desktop/src`, `packages/document`, `packages/scene-core`, `packages/viewer-runtime` |
| `xr` | Realidad aumentada y virtual | `apps/desktop/src/workspace`, `packages/document`, `packages/scene-core`, `packages/viewer-runtime` |
| `navigation` | Cámara, recorrido, colisiones y escaleras | `packages/viewer-runtime` |
| `architecture` | Muros, huecos, plantas y edificios | `apps/desktop/src`, `packages/document`, `packages/scene-core` |
| `render` | Visor, carga, iluminación y exteriores | `apps/desktop/src-tauri/examples`, `apps/desktop/src-tauri/src`, `apps/desktop/src/workspace`, `packages/document`, `packages/scene-core`, `packages/viewer-runtime` |
| `import` | Importación, identidad y catálogo | `apps/desktop/src`, `apps/desktop/src/workspace`, `packages/scene-core` |
| `export` | Publicación, persistencia y entrega | `apps/desktop/src`, `apps/desktop/src/workspace`, `packages/document`, `packages/export-core`, `scripts` |
| `agent` | Agente de proyecto, herramientas y conexiones | `apps/desktop/src-tauri/src`, `apps/desktop/src/agent`, `packages/export-core` |
| `tooling` | Mapa del repositorio y puertas de PR | `scripts` |
<!-- docs-sync:domains:end -->

---

## 2. Native Rust Host & Binaries (`apps/desktop/src-tauri/`)

The Cargo package compiles four targets controlled by explicit feature gates:

| Binary | Feature Gate | Role |
| --- | --- | --- |
| `atelier-3d` | default | Main Tauri 2 desktop host: SQLite workspace persistence (`rusqlite`), serialized saves with independent recovery backups, file/asset import, Blender bridge, local preview server (`tiny_http`), Vulkan photo post-filter, and offline Ed25519 license verification. |
| `atelier-video` | default | Dedicated Windows Media Foundation H.264/AAC encoder bundled under `runtime/atelier-video.exe` (external FFmpeg also supported). |
| `atelier-agent` | `agent-extension` | Separately distributed optional companion speaking Chat Completions and MCP protocols. Translates proposals into validated atomic editor batches that require explicit user confirmation before applying. |
| `atelier-license-manager` | `license-issuer` | Owner-only local utility for issuing signed 30-day `.atelier-license` files using a Windows DPAPI-protected Ed25519 signing key (`%LOCALAPPDATA%\Atelier3D-LicenseManager\issuer-key.dpapi`). Never shipped in public installers. |

### Vulkan Compute Post-Filter (`vulkan_photo.rs`, `photo_filter.wgsl`)
- Uses `wgpu` 30.0 (`vulkan`, `wgsl`) to execute a two-pass edge-preserving bilateral filter on rendered RGBA8 photo buffers before PNG export.
- Runs independently of the WebGL2 path tracer; alpha channel and sharp edges are verified by unit tests and `photo_vulkan_bench`.

---

## 3. Standalone Embedded Viewer (`apps/viewer/`)

`npm run build` compiles `apps/viewer/` first via `vite.viewer.config.ts` and embeds the prebuilt assets into the desktop bundle (`scripts/embed-viewer.mjs`). Exporting a client web configurator copies the embedded runtime plus scene assets directly — no Vite, Node, or internet connection is required at export time.

---

## 4. Provenance & Third-Party Notices

- All third-party npm and Cargo dependencies are documented in [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt).
- Offline 3D catalog models carry explicit author, dimension, and license records in [`ASSET_LICENSES.md`](ASSET_LICENSES.md) and [`public/catalog/licenses/`](../public/catalog/licenses/).
- Earlier architectural decisions and historical delivery reports are preserved in [`DECISIONS.md`](DECISIONS.md), [`STATUS.md`](STATUS.md), and [`QA_REPORT.md`](QA_REPORT.md).
