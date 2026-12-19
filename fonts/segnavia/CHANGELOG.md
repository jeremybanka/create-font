# @librefonts/segnavia

## 0.2.3

### Patch Changes

- 9d8921e: Static OTFs now identify their style in STAT. Export horizontal ligature carets from named anchors and English stylistic set labels from feature code. Segnavia includes insertion points for fi, fj, ft, tt and !? and labels ss01 “Alternate 4”.
- 396b81d: Align Segnavia vowel and consonant accents across upright and italic masters using shared anchors. Use a side caron on ť and fit the floating hook on ỉ to the stem in each face. Join the ring to the apex of Å and Ǻ, including small caps, while preserving the clearance on å and Ů. Give upright marks room above the letterforms, stack the acute above the ring in Ǻ and ǻ, and keep ogoneks and horns connected across weights. Reconnect the horns on Ơ and small-cap Ơ, fit the horn to the top of the stem on Ư, ư and small-cap Ư, and keep the inside of ơ clear across weights. Attach ogoneks to the feet and bowls of vowels, center the strokes in Ø and ø, and align dots below the italic letterforms. Keep the connected hook and circumflex in ể, give marks room above horned vowels, and fit wide accents over narrow letters. Restore base widths on the revised tildes, circumflexes, carons, breves and related forms. Fill the crossbar intersections in đ and ħ and give the dots in Maltese jħ and iħ more room.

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
