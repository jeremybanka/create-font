# @librefonts/manufab

## 0.1.3

### Patch Changes

- 9d8921e: Static OTFs now identify their style in STAT. Export horizontal ligature carets from named anchors and English stylistic set labels from feature code. Segnavia includes insertion points for fi, fj, ft, tt and !? and labels ss01 “Alternate 4”.

## 0.1.2

### Patch Changes

- 1a4fdc4: Automatic CFF and CFF2 hinting now recognizes straight strokes near the italic angle and switches active hints between contours when strokes compete. It also groups evenly spaced vertical stems for renderers that support counter hints. Unhinted exports are unchanged.

## 0.1.1

### Patch Changes

- 65e6967: Install individual named styles from `./static/<Family>-<Style>.otf` for desktop and print workflows. Each style includes classic CFF hints. The existing variable OTF, WOFF2 and stylesheet imports are unchanged.

## 0.1.0

### Minor Changes

- 8ee0f4e: Manufab ships nine weights from Razor to Bold as a hinted variable CFF2
  OpenType font and a matching WOFF2. Import `@librefonts/manufab/font.css`
  for the web or install `manufab.otf` on the desktop. The package includes
  typed font metadata and omits TrueType files.
