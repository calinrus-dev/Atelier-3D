# Dependencias verificadas

Node 24.17.0; Rust/Cargo 1.96.0; Windows x64; Visual Studio 2022. Versiones directas exactas en package.json, Cargo.toml y lockfiles.

- @gltf-transform/core 4.5.1 — MIT
- @gltf-transform/extensions 4.5.1 — MIT
- @pdf-lib/fontkit 1.1.1 — MIT
- @playwright/test 1.63.0 — Apache-2.0 (desarrollo)
- @radix-ui/react-dialog 1.1.23 — MIT
- @react-three/drei 10.7.9 — MIT
- @react-three/fiber 9.8.2 — MIT
- @tauri-apps/api 2.11.1 — Apache-2.0 OR MIT
- @tauri-apps/cli 2.12.0 — Apache-2.0 OR MIT (desarrollo)
- @types/node 26.6.2 — MIT (desarrollo)
- @types/qrcode 1.5.6 — MIT (desarrollo)
- @types/react 19.3.0 — MIT (desarrollo)
- @types/react-dom 19.3.0 — MIT (desarrollo)
- @types/three 0.186.0 — MIT (desarrollo)
- @vitejs/plugin-react 6.1.1 — MIT (desarrollo)
- eslint 10.11.0 — MIT (desarrollo)
- fflate 0.6.11 — MIT
- fflate 0.8.3 — MIT
- gltf-validator 2.0.0-dev.3.10 — Apache-2.0 (desarrollo)
- immer 11.1.18 — MIT
- iwer 2.9.2 — MIT (desarrollo, emulación WebXR en pruebas)
- lightmap-baker 1.0.0 — MIT
- pdf-lib 1.17.1 — MIT
- pdfjs-dist 6.3.289 — Apache-2.0
- prettier 3.9.9 — MIT (desarrollo)
- qrcode 1.5.4 — MIT
- react 19.3.0 — MIT
- react-dom 19.3.0 — MIT
- regenerator-runtime 0.14.1 — MIT
- three 0.170.0 — MIT
- three 0.186.1 — MIT
- three-gpu-pathtracer 0.0.24 — MIT
- three-mesh-bvh 0.8.3 — MIT
- three-mesh-bvh 0.9.15 — MIT
- three-stdlib 2.36.1 — MIT
- tsx 4.23.15 — MIT (desarrollo)
- typescript 6.0.3 — Apache-2.0 (desarrollo)
- typescript-eslint 8.70.1 — MIT (desarrollo)
- vite 8.3.1 — MIT (desarrollo)
- vitest 5.0.2 — MIT (desarrollo)
- web-ifc 0.0.78 — MPL-2.0
- yaml 2.9.1 — ISC (desarrollo)
- zod 4.6.5 — MIT
- zustand 4.5.7 — MIT
- zustand 5.0.15 — MIT

Rust: Tauri 2.11.6, tauri-build 2.6.3 (MIT/Apache-2.0), rusqlite 0.40.2 (MIT), rfd 0.17.2 (MIT), serde 1.0.229 (MIT/Apache-2.0), serde_json 1.0.151 (MIT/Apache-2.0), sha2 0.10.9 (MIT/Apache-2.0), base64 0.22.1 (MIT/Apache-2.0), uuid 1.26.1 (MIT/Apache-2.0), tiny_http 0.12.0 (MIT/Apache-2.0), fs2 0.4.3 (MIT/Apache-2.0), zip 4.6.1 (MIT), percent-encoding 2.3.2 (MIT/Apache-2.0), tempfile 3.27.0 (MIT/Apache-2.0, pruebas).

Compatibilidad: Fiber 9.8.2 declara React >=19 <19.4; Drei 10.7.9 declara React ^19 y Fiber ^9. Vite 8.3.1 admite Node >=22.12.0. TypeScript 6.0.3 se selecciona porque typescript-eslint 8.70.1 admite <6.1; no se usa TypeScript 7 sin soporte de lint. `three-gpu-pathtracer` permanece fijado a 0.0.24 porque `packages/viewer-runtime/guiding-shader.ts` valida sus anclas GLSL exactas.

FFmpeg externo detectado: 2025-06-28-git-cfd1f81e7d-full_build-www.gyan.dev, --enable-gpl --enable-version3 --enable-libx264. FFprobe del mismo build. Encoder libx264 probado y clip validado. No se incluye este binario en el ejecutable; puede elegirse una instalación local desde Exportar.

Avisos y textos de licencias: THIRD_PARTY_NOTICES.txt. Comprobación npm audit: 0 vulnerabilidades reportadas el 25/09/2026 tras actualizar tsx/esbuild. Eso no constituye una auditoría de seguridad completa.
