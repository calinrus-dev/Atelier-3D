# Changelog

Published releases of Atelier 3D for Windows x64. Unreleased changes wait in [`docs/changelog.d`](docs/changelog.d/README.md).

Version 1.5.0 was planned but never published. Its work ships in the first release after 1.3.0.

## 1.5.1 - 2026-12-29

### Security

- Release files carry a build provenance attestation signed by GitHub.
  Check a download with `gh attestation verify FILE --repo calinrus-dev/Atelier-3D`.

### Added

- Live editing in VR and walk mode: rotate, move, refinish and swap furniture.
  Tested with an emulated headset, not yet on a physical one.
- Camera strip with keys 1 to 9, smooth transitions and guided tours, in the editor and in published projects.
- Physical glass and liquids, a sky that follows the sun position, exterior surroundings and several mirrors at once.

### Changed

- Projects are saved in document format version 3. Version 1.3.0 refuses to open them instead of silently dropping what it does not know, so update every computer that shares a project.
- The first save of a project from format 1 or 2 keeps its original file in `migration-backups`. Later saves never replace that copy.
- Version 1.5.0 was never published. This release includes its work.
- Procedural floors and walls use 1K color, normal and roughness maps, so existing projects look different.
- PNG and video exports are supersampled, with sharper shadows and mirrors.
- Walking, camera movement and project validation cost far less in large projects.

### Fixed

- Opening and saving a project keeps the fields added by other versions of Atelier 3D. Moving the camera or editing a dimension or a wall opening keeps them too.
- Saving never replaces a project file that needs a newer version of Atelier 3D.
- Published projects leave out the fields that this version does not know, because they could be private.
- Autosave no longer interrupts walking or dragging, or resets the camera.
- HD photo uses the same sky, exterior and light scale as the viewport.
- The sun in the sky matches the direction of the sunlight.
- Live edits keep the position and rotation of furniture inside imported models with other axes or units.
- A model that failed to load can be retried without restarting, and unused models are released from memory.
- A thumb swipe with bare hands in VR no longer undoes the last edit.

## 1.3.0 - 2026-12-22

### Added

- Associative dimensions in plan and 3D, linked to objects and architecture.
- Solar study by north, coordinates, date and time, with a shadow-receiving ground.
- Studio notebook with private notes, room-by-room comparison of alternatives and export to Word and PDF.
- Optional MCP project agent, distributed as `atelier-agent.exe`, with reviewable and undoable edits.
- Vulkan bilateral filter when saving an HD photo, and experimental radiance cascade guiding. Standard sampling stays the default.

### Changed

- HD photo reuses its acceleration structure when only the resolution changes.
