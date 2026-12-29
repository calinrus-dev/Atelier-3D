# Changelog

Published releases of Atelier 3D for Windows x64. Unreleased changes wait in [`docs/changelog.d`](docs/changelog.d/README.md).

Version 1.5.0 was planned but never published. Its work ships in the first release after 1.3.0.

## 1.3.0 - 2026-12-22

### Added

- Associative dimensions in plan and 3D, linked to objects and architecture.
- Solar study by north, coordinates, date and time, with a shadow-receiving ground.
- Studio notebook with private notes, room-by-room comparison of alternatives and export to Word and PDF.
- Optional MCP project agent, distributed as `atelier-agent.exe`, with reviewable and undoable edits.
- Vulkan bilateral filter when saving an HD photo, and experimental radiance cascade guiding. Standard sampling stays the default.

### Changed

- HD photo reuses its acceleration structure when only the resolution changes.
