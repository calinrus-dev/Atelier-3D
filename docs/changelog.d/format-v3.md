### Changed

- Projects are saved in document format version 3. Version 1.3.0 refuses to open them instead of silently dropping what it does not know, so update every computer that shares a project.
- The first save of a project from format 1 or 2 keeps its original file in `migration-backups`. Later saves never replace that copy.

### Fixed

- Opening and saving a project keeps the fields added by other versions of Atelier 3D. Moving the camera or editing a dimension or a wall opening keeps them too.
- Saving never replaces a project file that needs a newer version of Atelier 3D.
- Published projects leave out the fields that this version does not know, because they could be private.
