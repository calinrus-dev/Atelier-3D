### Added

- Live editing in VR and walk mode: rotate, move, refinish and swap furniture.
  Tested with an emulated headset, not yet on a physical one.
- Camera strip with keys 1 to 9, smooth transitions and guided tours, in the editor and in published projects.
- Physical glass and liquids, a sky that follows the sun position, exterior surroundings and several mirrors at once.

### Changed

- Version 1.5.0 was never published. This release includes its work.
- Procedural floors and walls use 1K color, normal and roughness maps, so existing projects look different.
- PNG and video exports are supersampled, with sharper shadows and mirrors.
- Walking, camera movement and project validation cost far less in large projects.

### Fixed

- Autosave no longer interrupts walking or dragging, or resets the camera.
- HD photo uses the same sky, exterior and light scale as the viewport.
- The sun in the sky matches the direction of the sunlight.
- Live edits keep the position and rotation of furniture inside imported models with other axes or units.
- A model that failed to load can be retried without restarting, and unused models are released from memory.
- A thumb swipe with bare hands in VR no longer undoes the last edit.
