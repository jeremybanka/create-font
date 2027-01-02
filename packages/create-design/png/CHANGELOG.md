# @create-design/png

## 0.1.26

### Patch Changes

- @create-design/source@0.4.25
  - @create-design/model@0.2.26
  - @create-design/svg@0.1.26

## 0.1.25

### Patch Changes

- @create-design/model@0.2.25
  - @create-design/svg@0.1.25

## 0.1.24

### Patch Changes

- @create-design/source@0.4.24
  - @create-design/model@0.2.24
  - @create-design/svg@0.1.24

## 0.1.23

### Patch Changes

- @create-design/model@0.2.23
  - @create-design/source@0.4.23
  - @create-design/svg@0.1.23

## 0.1.22

### Patch Changes

- @create-design/source@0.4.22
  - @create-design/model@0.2.22
  - @create-design/svg@0.1.22

## 0.1.21

### Patch Changes

- @create-design/source@0.4.21
  - @create-design/model@0.2.21
  - @create-design/svg@0.1.21

## 0.1.20

### Patch Changes

- @create-design/source@0.4.20
  - @create-design/model@0.2.20
  - @create-design/svg@0.1.20

## 0.1.19

### Patch Changes

- 845d098: Choose Center, Inside, or Outside stroke alignment for closed shapes and glyph outlines. Inside and Outside follow compound paths and glyph counters, scale with transforms, and render consistently in the editor and exported artwork. Expand Text preserves aligned glyphs as one editable compound path.
- Updated dependencies [845d098]
  - @create-design/model@0.2.19
  - @create-design/source@0.4.19
  - @create-design/svg@0.1.19

## 0.1.18

### Patch Changes

- @create-design/source@0.4.18
  - @create-design/model@0.2.18
  - @create-design/svg@0.1.18

## 0.1.17

### Patch Changes

- @create-design/source@0.4.17
  - @create-design/model@0.2.17
  - @create-design/svg@0.1.17

## 0.1.16

### Patch Changes

- @create-design/source@0.4.16
  - @create-design/model@0.2.16
  - @create-design/svg@0.1.16

## 0.1.15

### Patch Changes

- @create-design/source@0.4.15
  - @create-design/model@0.2.15
  - @create-design/svg@0.1.15

## 0.1.14

### Patch Changes

- @create-design/source@0.4.14
  - @create-design/model@0.2.14
  - @create-design/svg@0.1.14

## 0.1.13

### Patch Changes

- @create-design/source@0.4.13
  - @create-design/model@0.2.13
  - @create-design/svg@0.1.13

## 0.1.12

### Patch Changes

- @create-design/source@0.4.12
  - @create-design/model@0.2.12
  - @create-design/svg@0.1.12

## 0.1.11

### Patch Changes

- @create-design/source@0.4.11
  - @create-design/model@0.2.11
  - @create-design/svg@0.1.11

## 0.1.10

### Patch Changes

- @create-design/source@0.4.10
  - @create-design/model@0.2.10
  - @create-design/svg@0.1.10

## 0.1.9

### Patch Changes

- @create-design/source@0.4.9
  - @create-design/model@0.2.9
  - @create-design/svg@0.1.9

## 0.1.8

### Patch Changes

- @create-design/source@0.4.8
  - @create-design/model@0.2.8
  - @create-design/svg@0.1.8

## 0.1.7

### Patch Changes

- Updated dependencies [ea25f19]
  - @create-design/source@0.4.7
  - @create-design/svg@0.1.7
  - @create-design/model@0.2.7

## 0.1.6

### Patch Changes

- @create-design/source@0.4.6
  - @create-design/model@0.2.6
  - @create-design/svg@0.1.6

## 0.1.5

### Patch Changes

- @create-design/source@0.4.5
  - @create-design/model@0.2.5
  - @create-design/svg@0.1.5

## 0.1.4

### Patch Changes

- @create-design/source@0.4.4
  - @create-design/model@0.2.4
  - @create-design/svg@0.1.4

## 0.1.3

### Patch Changes

- @create-design/source@0.4.3
  - @create-design/model@0.2.3
  - @create-design/svg@0.1.3

## 0.1.2

### Patch Changes

- @create-design/source@0.4.2
  - @create-design/model@0.2.2
  - @create-design/svg@0.1.2

## 0.1.1

### Patch Changes

- @create-design/source@0.4.1
  - @create-design/model@0.2.1
  - @create-design/svg@0.1.1

## 0.1.0

### Minor Changes

- db30f7b: Add the version-six first-class layer contract, migrate legacy singleton scenes,
  and preserve ordered layers throughout editing, SVG, and PNG projections.

### Patch Changes

- 27a2793: Add configurable transparent artboard backgrounds, outside borders, canvas labels, and active Artboards tile styling with consistent SVG, PNG, and PDF export behavior.
- 8a6aee9: Add deterministic PNG export, browser worker downloads and live preview, and CLI batch parity.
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
- Updated dependencies [17f9651]
- Updated dependencies [f0710f5]
  - @create-design/model@0.2.0
  - @create-design/source@0.4.0
  - @create-design/svg@0.1.0
