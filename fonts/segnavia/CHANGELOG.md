# @librefonts/segnavia

## 0.2.2

### Patch Changes

- 1a4fdc4: Automatic CFF and CFF2 hinting now recognizes straight strokes near the italic angle and switches active hints between contours when strokes compete. It also groups evenly spaced vertical stems for renderers that support counter hints. Unhinted exports are unchanged.

## 0.2.1

### Patch Changes

- 65e6967: Install individual named styles from `./static/<Family>-<Style>.otf` for desktop and print workflows. Each style includes classic CFF hints. The existing variable OTF, WOFF2 and stylesheet imports are unchanged.

## 0.2.0

### Minor Changes

- 5dc8458: Segnavia now ships hinted variable CFF2 OpenType and WOFF2 files for both
  styles. The existing `font.css` import loads WOFF2. Replace direct imports of
  `segnavia.ttf` and `segnavia-italic.ttf` with the same filenames ending in
  `.otf` for desktop use or `.woff2` for web use. Both editions of the field
  manual now use the CFF2 fonts.

## 0.1.0

### Minor Changes

- f4e7f56: Segnavia is available in upright and italic styles from Thin to Bold. The
  package includes both variable TrueType fonts, one stylesheet for
  the family and a typed description of each style.

  The [field manual](https://github.com/jeremybanka/create-font/tree/main/fonts/segnavia/field-manual)
  shows all 16 styles in a reading edition and a printable booklet.

### Patch Changes

- 846b0a3: You can use Theia and Segnavia, including Segnavia Italic, under your choice
  of the Mozilla Public License 2.0 or the SIL Open Font License 1.1.
  Each package includes both license texts.
- 4a060cb: Font builds preserve optional copyright, designer, description and license
  metadata from `names.json` and Glyphs. Theia and both Segnavia styles now
  display this information in font viewers, including the choice of OFL 1.1
  or MPL 2.0.
