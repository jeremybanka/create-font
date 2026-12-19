# @librefonts/theia

## 0.5.3

### Patch Changes

- 9d8921e: Static OTFs now identify their style in STAT. Export horizontal ligature carets from named anchors and English stylistic set labels from feature code. Segnavia includes insertion points for fi, fj, ft, tt and !? and labels ss01 “Alternate 4”.

## 0.5.2

### Patch Changes

- 1a4fdc4: Automatic CFF and CFF2 hinting now recognizes straight strokes near the italic angle and switches active hints between contours when strokes compete. It also groups evenly spaced vertical stems for renderers that support counter hints. Unhinted exports are unchanged.

## 0.5.1

### Patch Changes

- 65e6967: Install individual named styles from `./static/<Family>-<Style>.otf` for desktop and print workflows. Each style includes classic CFF hints. The existing variable OTF, WOFF2 and stylesheet imports are unchanged.

## 0.5.0

### Minor Changes

- 5dc8458: Theia now ships a hinted variable CFF2 OpenType font and a matching WOFF2.
  The existing `font.css` import loads WOFF2. Replace direct imports of
  `@librefonts/theia/theia.ttf` with `@librefonts/theia/theia.otf` for desktop
  use or `@librefonts/theia/theia.woff2` for web use.

## 0.4.1

### Patch Changes

- 846b0a3: You can use Theia and Segnavia, including Segnavia Italic, under your choice
  of the Mozilla Public License 2.0 or the SIL Open Font License 1.1.
  Each package includes both license texts.
- 4a060cb: Font builds preserve optional copyright, designer, description and license
  metadata from `names.json` and Glyphs. Theia and both Segnavia styles now
  display this information in font viewers, including the choice of OFL 1.1
  or MPL 2.0.

## 0.4.0

### Minor Changes

- f81b4e0: Theia is published to npm. The package holds the variable TrueType font, a
  `font.css` stylesheet that declares the family over its weight range, and a
  typed description of the font, with its MPL-2.0 license.
- 54c13f2: Theia stops exporting its unfinished Greek, so 72 characters now fall back
  to another font. 45 of them were drawn and change how existing text looks:
  every capital (Α–Ω, with Ϊ Ϋ and the tonos capitals Ά Έ Ή Ί Ό Ύ Ώ), the nine
  lowercase letters α ε θ ι κ λ ρ ς ί, and the Greek question mark, ano
  teleia and tonos. The other 27 (such as β γ δ ω and the accented lowercase)
  mapped to empty glyphs and showed as blank space. π still exports. The Greek
  glyphs and their Unicode values stay in the source, and the automatic `ccmp`
  and `case` features drop their `tonos` rules as Glyphs regenerates them.
- 1468f9a: Theia drops ĳ (U+0133), which earlier versions drew as a double-width
  glyph: text using that character now falls back to another font. Theia is
  marked monospaced, with PANOSE proportion "monospaced" and
  `post.isFixedPitch` set. Its other double-width glyph is replaced: the Dutch íj
  ligature is now `iacute` followed by a one-cell `jacute.loclNLD`, swapped in
  by the same Dutch-only `locl` lookup.

### Patch Changes

- 3df23c7: Theia's package is renamed from `@create-font/theia` to `@librefonts/theia`,
  the name it will be published under.
- 4b81cae: Theia's accents sit at one height per kind of letter: 1084 over every
  capital (up from 1052), 960 over x-height letters (up from 900, and from
  860–864 on a, i, c and w), and 1164 over the ascenders b d f h k l (down
  from 1180, or 1280 on d, h and k), centred on the ascending stem instead of
  the letter, so ĥ, ĺ and combining marks such as ḃ ḋ ḱ sit over the stem. t's
  accents sit at 1052, below its ascender. Every precomposed accented
  letter moves with its anchor: á â ä ã å ć ŵ and the rest. The dots of i, į
  and j don't move.
- c5805bf: Combining accents now sit over every Theia letter. B F H J K M P Q V X and
  b f m p q v x had no mark anchors, so a combining mark typed after them
  landed beside the letter; they now have top and bottom anchors at the same
  heights as their neighbours. The contextual capitals that `calt` swaps in
  beside narrow letters (such as H.l in `EĤ`) carry their base letter's
  anchors too, shifted with the outline, so accents follow them.
- de2f0bc: Theia adds the other case of letters it had only in one: the capitals Ǎ Ǐ Ǒ
  Ǔ (Pinyin), Ĝ Ŝ (Esperanto), Ĵ and Catalan Ŀ, and the lowercase ɇ and ꞩ. The capitals
  reuse the base letters and accents of Â Î Ô Û and Š, with Ĵ's circumflex
  centred over the J's mass as on ĵ; Ŀ sets the middle dot in L's open
  counter; ɇ and ꞩ take ø's stroke.
- cd1dd28: Catalan `l·l` keeps a cell per character: it swaps only the middle dot for
  `periodcentered.loclCAT`, raised to the height `ldot` gives it, instead of
  merging `l·` into `ldot`. The ⇧⌥ ligature no longer exports, so `dlig` is
  empty and Theia has no ligatures that squeeze two characters into one cell.
- b26e025: Theia now covers Esperanto. Ĉ ĉ Ĥ ĥ Ŭ ŭ were missing, so those letters fell
  back to another font. They are built from the base letters and the existing
  circumflex and breve at the letters' anchors, so each matches the same letter
  with a combining mark and sits beside Ĝ ĝ Ĵ ĵ Ŝ ŝ. ĉ takes c's Medium shift,
  as ć and č do, and ĥ's circumflex sits over the ascender at ĺ's height.
- 4b81cae: Theia's line gap is folded into its ascender and descender, which now centre
  capitals in the line: 1796 / −752 with no gap, in both hhea and OS/2. The
  default line height stays 1.475 em, the ascender now clears every accented
  capital, and apps that place the line gap differently now agree. Text may
  shift by about a pixel at some sizes. The Windows ascent is 1756, enough for h or k
  with a combining grave, so renderers that clip to it don't cut accents off.
- 3d6fa41: Theia drops glyphs that no character or feature rule could reach: the
  unused paren pair `parenleft.plbc` and `parenright.bcpr`, the equals-medial
  `less.mdeq` and `greater.mdeq`, `i.li`, a stray copy of `^`
  (`asciicircum.001`), `less.slsh`, and `kcircumflex`, which no character maps
  to and which k followed by a combining circumflex renders the same.
  `asciitilde.uthy` stays in the source but no longer exports, and neither
  does `caroncomb.alt`, the vertical caron that Ľ ď ľ ť are built from and
  still show. Shaping is unchanged, and the Windows ascent still leaves room
  for k followed by a combining accent.
- cd1dd28: Theia's vendor ID is `LF`.
