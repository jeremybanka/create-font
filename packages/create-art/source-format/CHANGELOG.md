# @create-art/source-format

## 0.2.23

### Patch Changes

- c260f5b: Report dprint 0.67.2 as the reference CLI through `SOURCE_FORMAT_DPRINT_VERSION`. The supported peer range is unchanged.

## 0.2.22

### Patch Changes

- e55e581: Support dprint 0.67 as an optional peer and report 0.67.1 as the reference CLI through `SOURCE_FORMAT_DPRINT_VERSION`.

## 0.2.21

### Patch Changes

- f81b4e0: Canonical formatting keeps a package manifest's member order. Node and
  TypeScript take the first matching condition in `exports`, so sorting
  `default` ahead of `types` broke type resolution. Source units are formatted
  under their own paths, so the editor writes a font's `package.json` in the
  form `source-format check` accepts.
- d4cec13: Update `SOURCE_FORMAT_DPRINT_VERSION` to report dprint 0.66.3 as the reference CLI.

## 0.2.20

### Patch Changes

- 2e9c8da: Update the pinned JSON formatter to `@dprint/json` 0.28.3 and report the new version through `SOURCE_FORMAT_JSON_PLUGIN_VERSION`.
  
  Update `SOURCE_FORMAT_DPRINT_VERSION` to report dprint 0.66.2 as the reference CLI.

## 0.2.19

### Patch Changes

- c4c2954: Update `SOURCE_FORMAT_DPRINT_VERSION` to report the validated dprint 0.66.1
  reference CLI.

## 0.2.18

### Patch Changes

- 8305d8a: Support dprint 0.66 as an optional peer and report 0.66.0 as the workspace's
  reference CLI in exported compatibility metadata.

## 0.2.17

### Patch Changes

- f198ec4: Support dprint 0.65 as an optional peer and report 0.65.0 as the workspace's
  reference CLI in exported compatibility metadata.

## 0.2.16

### Patch Changes

- d1886b0: Update the pinned JSON formatter to `@dprint/json` 0.26.0, which advertises
  range-formatting support to dprint integrations. Report the matching version
  through `SOURCE_FORMAT_JSON_PLUGIN_VERSION` while preserving canonical
  source formatting output.

## 0.2.15

### Patch Changes

- ee495d0: Update `SOURCE_FORMAT_DPRINT_VERSION` to report the validated dprint 0.64.3
  reference CLI.

## 0.2.14

### Patch Changes

- 6e58f16: Support dprint 0.64 as an optional peer and report security-patched dprint 0.64.1 as the workspace's reference CLI in exported compatibility metadata.

## 0.2.13

### Patch Changes

- 6d7f6a7: Support dprint 0.62 and 0.63 as optional peers and report 0.63.0 as the workspace's
  reference CLI in exported compatibility metadata.

## 0.2.12

### Patch Changes

- a760670: Support dprint 0.61 as an optional peer and report 0.61.1 as the workspace's
  reference CLI in exported compatibility metadata.

## 0.2.11

### Patch Changes

- 0af0a7e: Update the pinned JSON formatter to `@dprint/json` 0.25.2, which preserves
  untouched `package.json` property order during range formatting. Report the
  matching version through `SOURCE_FORMAT_JSON_PLUGIN_VERSION`. Canonical
  whole-file source formatting remains unchanged.

## 0.2.10

### Patch Changes

- dec6f2b: Support dprint 0.59 and 0.60 as optional peers and report 0.60.1 as the workspace's
  reference CLI in exported compatibility metadata.

## 0.2.9

### Patch Changes

- 07fd260: Update the pinned JSON formatter to `@dprint/json` 0.25.1 and report the matching
  version through `SOURCE_FORMAT_JSON_PLUGIN_VERSION`.

## 0.2.8

### Patch Changes

- 1b29078: Support dprint 0.58 in the optional peer range and exported compatibility metadata.

## 0.2.7

### Patch Changes

- 5361432: Update the pinned JSON formatter to `@dprint/json` 0.25.0 and report the
  matching version through `SOURCE_FORMAT_JSON_PLUGIN_VERSION`. Canonical
  font and design JSON output remains unchanged.

## 0.2.6

### Patch Changes

- ea25f19: Correct public TypeScript contracts for browser source formatting, request bodies, stroke diagnostic arrays, legacy design migration, and discriminated font outline commands.
  
  Design directory assembly now returns a missing-file diagnostic for a missing project manifest alongside inline text. Direct SVG export reports an actionable error when a linked artboard has not been expanded.

## 0.2.5

### Patch Changes

- c4f9719: Upgrade the trusted JSON formatter to @dprint/json 0.24 and apply its package.json field-order conventions.

## 0.2.4

### Patch Changes

- 33c891f: Update the workspace's validated dprint reference to 0.57.4 without changing the compatible peer range or formatting contract.

## 0.2.3

### Patch Changes

- 0394bb1: Update the workspace's validated dprint reference to 0.57.1 without changing the compatible peer range or formatting contract.

## 0.2.2

### Patch Changes

- 31b7b49: Support dprint 0.57 while preserving the existing source-format byte contract.

## 0.2.1

### Patch Changes

- 20375fa: Update the workspace's validated dprint reference to 0.56.1 without changing the compatible peer range or formatting contract.

## 0.2.0

### Minor Changes

- 1032c7c: Accept dprint 0.55.2 and 0.56.x as an optional peer for the published lexical
  configuration while keeping canonical source formatting on contract version 1.

## 0.1.2

### Patch Changes

- c852f02: Declare the repository's MPL library boundary and AGPL application boundary, with explicit permissions for generated assets.
- Updated dependencies [c852f02]
  - dprint-plugin-fea@0.1.2

## 0.1.1

### Patch Changes

- 0d59cb3: Format canonical create-font and create-design source with the pinned,
  published dprint contract before hashing and persistence, and expose matching
  `create-source-format` fmt/check workflows for users, editors, and CI.
