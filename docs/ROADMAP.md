# Roadmap: v1.3 -> v1.5

<!-- docs-sync:status:start -->
Current version: **1.3.0** (2026-12-22). Changes made after it wait in [`docs/changelog.d`](changelog.d/README.md).
<!-- docs-sync:status:end -->

**v1.3.0** closes the core studio loop on `main`: associative CAD dimensions, geographic solar studies, Word/PDF studio notebooks, itemized budgets, BVH-reused HD photography with the `wgpu` Vulkan denoiser, optional MCP project agent, and clean-runner Windows distribution verification.

**v1.5.0** shifts focus to the live interactive experience—walkthrough feel, live furniture and material editing inside VR/walk mode, one-click camera switching, and optical/exterior realism.

---

## Release Gate: v1.3 Maintenance & Public Release

- Keep `main` green under `npm run check` (typecheck, ESLint, domain context, tooling tests, unit tests, catalog validation, viewer/desktop builds, production leak check) and Windows CI (`rustfmt`, `clippy -D warnings`, Cargo tests, H.264/AAC encode/decode, agent MCP verification).
- Publish the verified `v1.3.0` Windows x64 installer and optional `atelier-agent.exe` with `SHA256SUMS.txt` on GitHub Releases.
- Publish a static web demo of the Serena living room (`apps/viewer`) so evaluators can inspect navigation, camera views, and material variants directly in a browser without Windows or a license.

---

## v1.5.0: Interactive Walkthrough, Live VR Editing & Optical Realism

> Sections 1 and 2 are implemented on `feat/1.5` and verified in a browser with an emulated headset. Audit, measurements and limits: [EXPERIENCIA_1_5_ES.md](EXPERIENCIA_1_5_ES.md). Physical headset acceptance is still open.

### 1. Live Editing Inside VR & Walkthrough Mode (`packages/viewer-runtime`, `packages/scene-core`)
- Extend the diegetic 3D panel (`xr-panel.ts`) and walkthrough interaction layer beyond pre-authored `doc.options` variants so visitors/designers can act directly on any selectable piece in-session:
  - **Live swap:** replace a sofa or furniture item in place from compatible catalog entries while preserving room attachment, floor contact, and orientation.
  - **Live transform:** rotate (stepped 15°/45° or continuous) and reposition items on their support surface with collision feedback and undoable atomic transactions (`packages/scene-core/automation.ts`).
  - **Live material swap:** pick finishes/fabrics/woods directly on the selected mesh with immediate visual update in both WebXR and desktop walkthrough.
- Keep visitor session edits isolated from author persistence unless explicitly committed back into the project.

### 2. Multi-Camera Switching & Walkthrough Feel (`CameraControls.tsx`, `WalkControls.tsx`, `navigation.ts`)
- **One-click camera rail & hotkeys:** switch cleanly between saved room/detail/exterior cameras (`1`–`9`, HUD strip, and VR quick-menu) with smooth, interruptible eased transitions respecting `prefers-reduced-motion`.
- **Camera feel & ergonomics:** unified damping curves, eye-height/head-bob tuning, gentle wall/furniture sliding, and instant return from first-person walk to orbit or saved framing without losing selection.
- **Guided tours:** chain saved cameras into single-click walkthrough sequences that work identically in desktop, published web configurators, and VR.

### 3. Optical Materials: Glass, Reflections, Liquids & Surface Response (`physical-material.ts`, `mirrors.ts`, `lighting.ts`)
- **Architectural glass & windows:** physically based transmission, Fresnel grazing reflectance, IOR, tint/attenuation, and proper exterior sky reflection without black-frame artifacts in WebGL2.
- **Reflections beyond single-mirror cap:** lift the current `targets.slice(0, 1)` planar reflector cap with budgeted multi-surface planar reflections and localized environment probes for glossy floors, ceramics, metals, and mirrors.
- **Liquids & water surfaces:** reusable physical water/liquid preset (normal ripple animation, refraction/transmission, depth attenuation, Fresnel reflection) for pools, sinks, and decorative elements.
- **Shadows & lighting coherence:** contact/soft shadow tuning, cleaner bias/cascade behavior for interior-to-exterior sun shafts through window openings, and consistent exposure between raster preview, walkthrough, and HD photo.

### 4. Exterior Environments & Window Sightlines (`environment.ts`, `environment-texture.ts`, `sunlight.ts`)
- Replace the 256×256 two-stop gradient fallback (`backdropTexture`) with a physically parameterized atmospheric sky (sun disc, horizon scattering, Rayleigh/Mie presets synced to `sunAzimuth`, `sunElevation`, and `sunKelvin`) feeding real-time PMREM IBL.
- Add configurable exterior context layers visible through windows (horizon terrain, courtyard ground plane, framing vegetation/context silhouettes) budgeted for integrated GPUs and lightweight web exports.

---

## Deferred Beyond v1.5 (Tracked Separately)

- **Radiance Cascades Path Guiding (RCPG) calibration:** kept opt-in until linear-RGB RMSE beats standard path tracing across mixed interiors and asymmetric HDR windows.
- **Native Vulkan ray-traced renderer:** reference interior parity prototype alongside the existing `wgpu` denoiser.
- **Revision-linked studio notebooks & persistent CAD topology:** UUID-tracked paragraph invalidation and wall-remodel anchors.
- **Code signing & cross-platform native host:** Authenticode signing for Windows releases; `#[cfg(windows)]`/`#[cfg(unix)]` native host split for Linux/macOS desktop builds.
