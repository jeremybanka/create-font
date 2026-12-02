# @create-art/vector-geometry

## 0.0.5

### Patch Changes

- 845d098: Choose Center, Inside, or Outside stroke alignment for closed shapes and glyph outlines. Inside and Outside follow compound paths and glyph counters, scale with transforms, and render consistently in the editor and exported artwork. Expand Text preserves aligned glyphs as one editable compound path.

## 0.0.4

### Patch Changes

- ea25f19: Correct public TypeScript contracts for browser source formatting, request bodies, stroke diagnostic arrays, legacy design migration, and discriminated font outline commands.

  Design directory assembly now returns a missing-file diagnostic for a missing project manifest alongside inline text. Direct SVG export reports an actionable error when a linked artboard has not been expanded.

## 0.0.3

### Patch Changes

- e56860f: Add durable circular and squircle corner profiles with shared inset controls,
  deterministic lowering, safe adjacent-corner clamping, accessible numeric
  editing, undoable multi-master font edits, and output/compiler parity.
- 8818c4f: Share curvature-comb geometry and compact controls, then add selected-object comb diagnostics to create-design with object fill-topology-aware exterior normals.
- f99d64d: Infer conservative same-contour overlap-built corners from geometry and show authored overflow spans as subdued editor guides without changing ordinary overlapping contours.

## 0.0.2

### Patch Changes

- 8ed890a: Add deterministic Pathfinder Intersect and Exclude operations.
- c852f02: Declare the repository's MPL library boundary and AGPL application boundary, with explicit permissions for generated assets.
- 151d54a: Expand visible strokes into deterministic compact cubic fill contours with complete cap, join, miter, dash, transform, and atomic undo support.
- 3cbad6c: Add deterministic Pathfinder Unite and Subtract Front over editable filled regions.
- 7471aca: Add authored-fill resolution and deterministic coverage-aware contour partitioning with progress and cancellation.

## 0.0.1

### Patch Changes

- d607691: Add a deterministic application-neutral vector geometry kernel with explicit
  tolerances, canonical contour normalization, adaptive cubic flattening,
  intersections, winding, bounds, and polyline offsets.
