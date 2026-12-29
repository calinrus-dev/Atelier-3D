# Changelog fragments

Add one file per pull request that users will notice, so that parallel branches do not conflict in `CHANGELOG.md`. Name it `slug.md`, in lowercase letters, digits, dots and hyphens:

```markdown
### Added

- One entry per change, written for the person who uses Atelier 3D.
  Indent continuation lines by two spaces.

### Fixed

- Another entry.
```

The sections are `Breaking`, `Security`, `Added`, `Changed` and `Fixed`. Any other heading, loose text or file type stops the cut. Describe only what is already in the same branch.

To cut a release:

```bash
node scripts/release-cut.mjs X.Y.Z --dry-run
node scripts/release-cut.mjs X.Y.Z
```

The second command sets the version in every manifest, moves the entries to `CHANGELOG.md` and deletes the fragments. Pushing the tag `vX.Y.Z` builds a draft release with that section as its notes.
