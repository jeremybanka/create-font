# @librefonts/manufab

## 0.1.1

### Patch Changes

- 65e6967: Install individual named styles from `./static/<Family>-<Style>.otf` for desktop and print workflows. Each style includes classic CFF hints. The existing variable OTF, WOFF2 and stylesheet imports are unchanged.

## 0.1.0

### Minor Changes

- 8ee0f4e: Manufab ships nine weights from Razor to Bold as a hinted variable CFF2
  OpenType font and a matching WOFF2. Import `@librefonts/manufab/font.css`
  for the web or install `manufab.otf` on the desktop. The package includes
  typed font metadata and omits TrueType files.
