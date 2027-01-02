# @create-design/text

## 0.0.27

### Patch Changes

- @create-design/source@0.4.25

## 0.0.26

### Patch Changes

- Updated dependencies [8352a64]
  - @create-art/vector-geometry@0.0.7
  - @create-font/font-service@0.0.3

## 0.0.25

### Patch Changes

- @create-font/font-service@0.0.3
  - @create-design/source@0.4.24

## 0.0.24

### Patch Changes

- Updated dependencies [8d95d93]
  - @create-art/vector-geometry@0.0.6
  - @create-font/font-service@0.0.3
  - @create-design/source@0.4.23

## 0.0.23

### Patch Changes

- @create-design/source@0.4.22

## 0.0.22

### Patch Changes

- @create-design/source@0.4.21

## 0.0.21

### Patch Changes

- @create-design/source@0.4.20

## 0.0.20

### Patch Changes

- 845d098: Choose Center, Inside, or Outside stroke alignment for closed shapes and glyph outlines. Inside and Outside follow compound paths and glyph counters, scale with transforms, and render consistently in the editor and exported artwork. Expand Text preserves aligned glyphs as one editable compound path.
- Updated dependencies [845d098]
  - @create-art/vector-geometry@0.0.5
  - @create-design/source@0.4.19

## 0.0.19

### Patch Changes

- @create-design/source@0.4.18

## 0.0.18

### Patch Changes

- @create-design/source@0.4.17

## 0.0.17

### Patch Changes

- @create-design/source@0.4.16

## 0.0.16

### Patch Changes

- @create-design/source@0.4.15

## 0.0.15

### Patch Changes

- @create-design/source@0.4.14

## 0.0.14

### Patch Changes

- @create-design/source@0.4.13

## 0.0.13

### Patch Changes

- @create-design/source@0.4.12

## 0.0.12

### Patch Changes

- @create-design/source@0.4.11

## 0.0.11

### Patch Changes

- @create-design/source@0.4.10

## 0.0.10

### Patch Changes

- @create-design/source@0.4.9

## 0.0.9

### Patch Changes

- @create-design/source@0.4.8

## 0.0.8

### Patch Changes

- Updated dependencies [ea25f19]
  - @create-art/vector-geometry@0.0.4
  - @create-design/source@0.4.7
  - @create-font/font-service@0.0.3

## 0.0.7

### Patch Changes

- @create-design/source@0.4.6

## 0.0.6

### Patch Changes

- @create-design/source@0.4.5

## 0.0.5

### Patch Changes

- @create-design/source@0.4.4

## 0.0.4

### Patch Changes

- @create-design/source@0.4.3

## 0.0.3

### Patch Changes

- @create-design/source@0.4.2

## 0.0.2

### Patch Changes

- @create-design/source@0.4.1

## 0.0.1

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
- Updated dependencies [3275452]
- Updated dependencies [1a9b87b]
- Updated dependencies [6421beb]
- Updated dependencies [e56860f]
- Updated dependencies [27a2793]
- Updated dependencies [5c9197e]
- Updated dependencies [8818c4f]
- Updated dependencies [fa8a287]
- Updated dependencies [3d7e4d5]
- Updated dependencies [bbf22f4]
- Updated dependencies [62c9d01]
- Updated dependencies [3fb4abf]
- Updated dependencies [f99d64d]
- Updated dependencies [db30f7b]
  - @create-design/source@0.4.0
  - @create-font/font-service@0.0.2
  - @create-art/vector-geometry@0.0.3
