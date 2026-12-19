# Roadmap

This roadmap summarizes the next engineering milestones following the **v1.3.0** release candidate (consolidated from [`ESTUDIO_1_3_ES.md`](ESTUDIO_1_3_ES.md) and [`EVOLUTION_PLAN_ES.md`](EVOLUTION_PLAN_ES.md)).

---

## 1. Radiance Cascades Path Guiding Calibration
- Measure bounce utilization and light-leak/probe-occlusion rates on real multi-room studio projects across integrated and discrete GPUs.
- Evaluate visibility-aware probe interpolation and adaptive BSDF/guiding mixture weights on mixed interiors, glossy surfaces, and asymmetric HDR exteriors.
- Gate automatic sampling selection strictly on measured linear-RGB RMSE and p99 error improvements over standard path tracing.

## 2. Vulkan Ray-Traced Reference Scene
- Port a reference interior scene (identical camera, materials, and emitters) from the WebGL2 path tracer to a native Vulkan renderer alongside the existing `wgpu` Vulkan denoiser.
- Compare linear-RGB convergence and memory footprint first; measure hardware ray-query acceleration on compatible GPUs afterwards.

## 3. Revision-Linked Studio Documentation
- Link studio notebook paragraphs directly to CAD dimensions, rooms, and saved camera views by UUID and document revision.
- Flag affected notebook sections automatically when geometry, finishes, or pricing proposals change, verified end-to-end across dimensioned plans and multiple commercial alternatives.

## 4. Expanded Associative CAD & Exterior Context
- Persistent topological anchors surviving major wall splits and remodels.
- Chained dimension runs, terrain elevation profiles, and instanced exterior vegetation.
- Track updated-plan latency, web publication payload size, and integrated-GPU frame budgets as acceptance criteria.

## 5. Multi-Platform Experience, Signing & Hardware XR/AR
- Obtain an Authenticode code-signing certificate for official Windows x64 installers (pipeline already prepared in [`.github/workflows/release.yml`](../.github/workflows/release.yml)).
- Complete physical-hardware validation for WebXR VR headsets and mobile AR placement/scaling.
- Evaluate native macOS/Linux desktop builds and multi-style studio UI profiles.
