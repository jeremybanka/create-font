# @create-font/server

## 0.3.3

### Patch Changes

- 1a4fdc4: Automatic CFF and CFF2 hinting now recognizes straight strokes near the italic angle and switches active hints between contours when strokes compete. It also groups evenly spaced vertical stems for renderers that support counter hints. Unhinted exports are unchanged.

## 0.3.2

### Patch Changes

- 7ab5337: Export all named styles as static OpenType/CFF fonts with `font build --format=otf`. Select one style with `--instance` or enable automatic CFF hints with `--hinting=auto`.

## 0.3.1

### Patch Changes

- 180c303: Add opt-in stem and alignment hints to variable CFF2 builds with `font build --format=cff2 --hinting=auto` or `POST /api/build?format=cff2&hinting=auto`. Default builds and the editor preview stay unhinted.
- e3bf292: Use `font build --format=woff2` or `POST /api/build?format=woff2` to generate a compressed variable webfont and its matching CFF2 OpenType file. The generated stylesheet loads the WOFF2 file. Both files honor the same hinting setting.
- 0106ba9: Build a variable OpenType font with `font build --format=cff2` or `POST /api/build?format=cff2`. The new cubic projection preserves Bézier handles through interpolation and exports an `.otf` with variable advances, named instances and OpenType layout. The default build still produces a variable TrueType font.

## 0.3.0

### Minor Changes

- 8d95d93: Glyphs imports now store what automatic feature generation reads about each glyph instead of fingerprints of the generated code, so a newer create-font that generates slightly different code keeps Glyphs' automatic code until the glyphs themselves change. The new `GET /api/source/features/compiled` route returns feature files as builds compile them, with automatic code regenerated, and the editor preview shapes text with it.
- 8d95d93: Projects not imported from Glyphs get Glyphs' automatic features. Builds, `check`, the feature language server, and the editor generate `liga`, `ss01`–`ss20`, `smcp`, `locl`, `frac`, `aalt`, and the rest from glyph names at every compile and compile them ahead of the project's own feature files. A feature or class the project defines itself replaces its generated version, as a manual feature does in Glyphs. Nothing is written to the project. Feature analysis accepts a `prelude` of files compiled before the entries, and `feaProjectDefinitions` lists what a project's feature files define.

### Patch Changes

- 1468f9a: The editor keeps source values exactly as they are written. The RPC client
  had been reviving JSON strings that look like dates, numbers or booleans, so
  a font family named "1984" arrived as a number and a date-like string as a
  `Date`; successful JSON responses are now parsed as written.

## 0.2.5

### Patch Changes

- Updated dependencies [ea25f19]
  - @create-art/source-rpc@0.1.4

## 0.2.4

### Patch Changes

- eed238c: Add an accessible workspace font selector with isolated project RPC routes,
  reloadable project URLs, guarded saving, and project-scoped recovery drafts.
- Updated dependencies [3275452]
- Updated dependencies [bbf22f4]
  - @create-art/source-rpc@0.1.3

## 0.2.3

### Patch Changes

- c852f02: Declare the repository's MPL library boundary and AGPL application boundary, with explicit permissions for generated assets.
- Updated dependencies [c852f02]
  - @create-art/source-rpc@0.1.2

## 0.2.2

### Patch Changes

- 05f8226: Generalize bounded source comparison and selective Git commits with adapter-defined semantic change groups, and enable design-aware version control.
- 76d6aa0: Add shared revisioned source RPC infrastructure and source-backed create-design workspaces with atomic persistence and reliable live editor synchronization, including active glyph restoration after external filesystem resets. Run both editors and their APIs from the root development command on a configurable four-port block, with the checked-in Workbench Poster as create-design's default development source.
- Updated dependencies [05f8226]
- Updated dependencies [05f8226]
- Updated dependencies [76d6aa0]
  - @create-art/source-rpc@0.1.1

## 0.2.1

### Patch Changes

- fbd5a2f: Run the workspace HTTP and WebSocket server under Node with Elysia's native runtime adapters.

## 0.2.0

### Minor Changes

- 475f2f7: Replace SharedWorker source coordination with server-authoritative ordered unit deltas, direct revision-guarded writes, snapshot recovery, and faster dirty-edit persistence.

## 0.1.1

### Patch Changes

- ed751e8: Add bounded Git snapshot comparison, visual diff review, and guided selective commits.

## 0.1.0

### Minor Changes

- f51bcf5: Add the revision-consistent `SourceProjectSnapshot` service contract and version
  4 bulk snapshot RPC. Switch the editor SharedWorker to load and refresh every
  validated source unit through one atomic snapshot request while preserving the
  legacy manifest and individual-unit endpoints.

  Add correlated browser, SharedWorker, and filesystem source-service startup
  instrumentation, a reproducible profiling workflow, and measured development
  and production baselines.

## 0.0.1

### Patch Changes

- 84cccb3: Serialize validated target-v1 fonts and make `font build` emit deterministic,
  atomic variable TrueType artifacts with structured diagnostics.
