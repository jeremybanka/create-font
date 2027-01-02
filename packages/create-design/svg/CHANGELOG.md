# @create-design/svg

## 0.1.26

### Patch Changes

- @create-design/source@0.4.25
  - @create-design/model@0.2.26

## 0.1.25

### Patch Changes

- @create-design/model@0.2.25

## 0.1.24

### Patch Changes

- @create-design/source@0.4.24
  - @create-design/model@0.2.24

## 0.1.23

### Patch Changes

- @create-design/model@0.2.23
  - @create-design/source@0.4.23

## 0.1.22

### Patch Changes

- @create-design/source@0.4.22
  - @create-design/model@0.2.22

## 0.1.21

### Patch Changes

- @create-design/source@0.4.21
  - @create-design/model@0.2.21

## 0.1.20

### Patch Changes

- @create-design/source@0.4.20
  - @create-design/model@0.2.20

## 0.1.19

### Patch Changes

- 845d098: Choose Center, Inside, or Outside stroke alignment for closed shapes and glyph outlines. Inside and Outside follow compound paths and glyph counters, scale with transforms, and render consistently in the editor and exported artwork. Expand Text preserves aligned glyphs as one editable compound path.
- Updated dependencies [845d098]
  - @create-design/model@0.2.19
  - @create-design/source@0.4.19

## 0.1.18

### Patch Changes

- @create-design/source@0.4.18
  - @create-design/model@0.2.18

## 0.1.17

### Patch Changes

- @create-design/source@0.4.17
  - @create-design/model@0.2.17

## 0.1.16

### Patch Changes

- @create-design/source@0.4.16
  - @create-design/model@0.2.16

## 0.1.15

### Patch Changes

- @create-design/source@0.4.15
  - @create-design/model@0.2.15

## 0.1.14

### Patch Changes

- @create-design/source@0.4.14
  - @create-design/model@0.2.14

## 0.1.13

### Patch Changes

- @create-design/source@0.4.13
  - @create-design/model@0.2.13

## 0.1.12

### Patch Changes

- @create-design/source@0.4.12
  - @create-design/model@0.2.12

## 0.1.11

### Patch Changes

- @create-design/source@0.4.11
  - @create-design/model@0.2.11

## 0.1.10

### Patch Changes

- @create-design/source@0.4.10
  - @create-design/model@0.2.10

## 0.1.9

### Patch Changes

- @create-design/source@0.4.9
  - @create-design/model@0.2.9

## 0.1.8

### Patch Changes

- @create-design/source@0.4.8
  - @create-design/model@0.2.8

## 0.1.7

### Patch Changes

- ea25f19: Correct public TypeScript contracts for browser source formatting, request bodies, stroke diagnostic arrays, legacy design migration, and discriminated font outline commands.

  Design directory assembly now returns a missing-file diagnostic for a missing project manifest alongside inline text. Direct SVG export reports an actionable error when a linked artboard has not been expanded.
- Updated dependencies [ea25f19]
  - @create-design/source@0.4.7
  - @create-design/model@0.2.7

## 0.1.6

### Patch Changes

- @create-design/source@0.4.6
  - @create-design/model@0.2.6

## 0.1.5

### Patch Changes

- @create-design/source@0.4.5
  - @create-design/model@0.2.5

## 0.1.4

### Patch Changes

- @create-design/source@0.4.4
  - @create-design/model@0.2.4

## 0.1.3

### Patch Changes

- @create-design/source@0.4.3
  - @create-design/model@0.2.3

## 0.1.2

### Patch Changes

- @create-design/source@0.4.2
  - @create-design/model@0.2.2

## 0.1.1

### Patch Changes

- @create-design/source@0.4.1
  - @create-design/model@0.2.1

## 0.1.0

### Minor Changes

- db30f7b: Add the version-six first-class layer contract, migrate legacy singleton scenes,
  and preserve ordered layers throughout editing, SVG, and PNG projections.
- 17f9651: Add deterministic SVG import, artboard export, browser download and live preview, and CLI parity with structured unsupported-content diagnostics.

### Patch Changes

- 3275452: Add editable point and area text, canonical font shaping and outline projection,
  persistent source fonts, PDF text lowering, overset diagnostics, and undoable
  text expansion. Use ready browser faces in the native editing overlay and exact
  layout/ink bounds for text selection, transforms, whitespace hit testing, and
  dragging. Rehydrate installed font bytes before reload preflight, reject stale
  browser font loads, and let whitespace double-clicks enter text editing.
  Keep canonical glyph outlines visually authoritative while the accessible native
  surface owns caret, selection, composition, and input. Store authored text in
  stable adjacent raw UTF-8 `.txt` units with lossless inline-source migration and
  coherent source/version-control transactions.
  Absorb proportional Point and Area Text resizing into canonical typography and
  frame metrics, including mixed selections and repeated transforms, while
  preserving anchored world geometry. Keep the native editor's content width
  independent of its border and prevent Point Text from soft-wrapping so caret and
  selection insertion boundaries remain aligned with shaped glyph advances.

  Keep installed font inventories and binary files coherent across comparison and
  selective version-control commits.
- 6421beb: Add placed raster images and editable clipping masks across source projects, canvas rendering, and PDF/SVG export.
- 27a2793: Add configurable transparent artboard backgrounds, outside borders, canvas labels, and active Artboards tile styling with consistent SVG, PNG, and PDF export behavior.
- c80b294: Project layer visibility and locking through canvas interaction, selection, editing, snapping, and scoped SVG import without rewriting descendant object flags.
- 5c9197e: Preserve linked artboard paints, artboard backgrounds, live text and image resources, clipping, visibility and locking, and atomic selection across canvas and headless PDF, SVG, and PNG exports, with explicit diagnostics for unresolved and cyclic references.
- fa8a287: Share one effective layer projection across the canvas, previews, clipboard interchange, PDF, SVG, and PNG output.
- 3fb4abf: Preserve open create-design contours losslessly while deriving straight fill closure independently from open stroke topology, including Pathfinder and SVG/PDF/PNG output parity. Pen drafts now finish open on Enter, double-click, or a tool switch, retain same-frame Bézier handle drags when pointer capture ends before pointer-up reaches the canvas, and Direct Selection deletes nodes by splitting their surviving runs instead of deleting the complete object.
- Updated dependencies [3275452]
- Updated dependencies [1a9b87b]
- Updated dependencies [6421beb]
- Updated dependencies [48db2a7]
- Updated dependencies [e56860f]
- Updated dependencies [27a2793]
- Updated dependencies [c80b294]
- Updated dependencies [5c9197e]
- Updated dependencies [fa8a287]
- Updated dependencies [3d7e4d5]
- Updated dependencies [664804c]
- Updated dependencies [bbf22f4]
- Updated dependencies [62c9d01]
- Updated dependencies [3fb4abf]
- Updated dependencies [864121c]
- Updated dependencies [db30f7b]
- Updated dependencies [f0710f5]
  - @create-design/model@0.2.0
  - @create-design/source@0.4.0
