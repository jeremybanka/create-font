# Automatic CFF2 hints at small sizes

Use `font build segnavia --format=cff2 --hinting=auto` to opt in. At 12 ppem
the tops of the repeated stems in regular Segnavia line up more crisply.
The forced runtime hinter gives more uniform vertical strokes in this example.
The embedded hints still leave some stems darker than their neighbors.
Renderer support and weight matter enough to keep an unhinted proof alongside it.

![Native sizes and 3× nearest-neighbor details of four FreeType comparisons](./hinting.png)

## What changes

The serializer finds opposing straight edges and axis-aligned curve extrema on
the finished cubic outlines. It emits `hstem` and `vstem` positions and widths
using the glyph's variation regions. For unpaired horizontal edges it can emit
a single edge hint per alignment zone. The Private DICT uses the authored
design guides, with `BlueValues` for the baseline and top zones and
`OtherBlues` for additional bottom zones. Positions and depths follow the
outline variation model. For 30-unit zones the exporter sets `BlueScale` to
0.033 so the full overshoot fits. It estimates zones only when the design
has no overshoot data.

## Authored stem widths

Glyphs 2 and 3 imports retain each master’s horizontal and vertical widths.
The first active width in each direction sets `StdHW` or `StdVW`. The encoder
writes up to twelve distinct widths in ascending order to each snap array.
An unused zero slot stays in the source. Italic faces retain the primary
vertical width and omit `StemSnapV`, following the [CFF2 recommendations](https://learn.microsoft.com/en-us/typography/opentype/spec/cff2#stems).

Segnavia’s vertical standards are 30, 130 and 230 units. Theia’s are 30 and
140. Manufab’s are 10 and 144. They vary with the same regions as the outlines.
At Segnavia Regular 12 ppem the three stems of m are each 130 units wide,
but FreeType’s native CFF raster still spreads the middle stem across two
columns. These settings do not guarantee equal pixel coverage.

## Restored alignment zones

The matching master IDs in the original Brahmin Roman and Italic sources
identify the three Segnavia masters in each face. Both designs use 30-unit
overshoots. Their x-height moves from 768 to 840. The additional zone at
1044, caps at 1152 and ascenders at 1280 stay fixed. The descender guide
is −448, giving a lower band of −478 to −448. The typographic descender
remains −504 and the Windows descent remains 474.

Theia uses a 30-unit baseline overshoot and 30-unit upper zones. Manufab
uses a 20-unit baseline overshoot. Its x-height band moves from 480–495
to 520–540. Its shared cap and ascender band moves from 630–650 to 700–720.
The independent reader checks these endpoints and interpolated instances.

The encoder conservatively rejects widths or gaps that could vanish, even
between apparently safe masters. It sums the worst adverse region deltas.
This can miss valid stems in mutually exclusive regions. It also misses some
slanted and overlapping strokes. It uses no hint masks, counter hints or
per-instance corrections. See the [OpenType CFF2 rules for blended stems](https://learn.microsoft.com/en-us/typography/opentype/spec/cff2#blended-stem-and-edge-hints)
and [Adobe's notes on variable hinting](https://github.com/adobe-type-tools/afdko/blob/develop/docs/otfautohint_Notes.md).

## FreeType 2.13.2 on macOS arm64

Each face contributes 128 comparisons spanning 9–24 ppem, both strings
(`minimum 520` and `Segnavia 4:30`), and the minimum, 275, 400 and maximum
weights. Theia tops out at 500. Manufab starts at 10. The other endpoints
are 100 and 700. The table counts glyphs with at least one stem or edge
operator. Sizes are uncompressed bytes.

| Face            |     TTF |    CFF2 | Hinted CFF2 | Added | Glyphs with hints |
| --------------- | ------: | ------: | ----------: | ----: | ----------------: |
| Segnavia        | 640,152 | 338,444 |     367,456 |  8.6% |         758 / 813 |
| Segnavia Italic | 825,060 | 344,548 |     362,760 |  5.3% |         753 / 813 |
| Theia           | 285,184 | 141,992 |     151,936 |  7.0% |         456 / 610 |
| Manufab         |  40,620 |  19,596 |      21,544 |  9.9% |          98 / 107 |

HarfBuzz shapes each sample at design scale. FreeType draws grayscale
bitmaps with integer origins rounded from cumulative positions and no
embedded bitmaps. The [load flags](https://freetype.org/freetype2/docs/reference/ft2-glyph_retrieval.html#ft_load_xxx)
separate three cases. Raw disables hinting and the auto-hinter. Runtime
forces the auto-hinter on unhinted input. Native disables the auto-hinter
and compares plain and hinted CFF2 under otherwise identical settings.

- All 512 native pairs changed pixels. With hinting disabled every pair
  rendered identically. Ink is summed coverage divided by 255. More ink
  alone does not imply better legibility.
- At 12 ppem, Segnavia Regular's `minimum 520` went from 137.47 to 149.59
  pixels of ink (+8.8%). Forced runtime hinting gave 148.37.
- At 9 ppem on that line, the bold Segnavias gained 11.5% upright and
  11.7% italic. The earlier estimated zones lost about 4.6%. Manufab 400
  lost 3.5% on `Segnavia 4:30` at 12 ppem. At the lightest weights, fine
  strokes still fade. An earlier pass made isolated dark bars in Theia's
  `i` and `2` at 9 ppem. Skipping horizontal stems that could thin to
  1/64 em or less removed those spots.
- FontTools compared 9,372 glyph/weight pairs. Drawing operations and
  advances matched. Apart from CFF2 and the head checksum adjustment,
  font tables matched byte for byte, including axis mappings, named
  instances, kerning and substitutions.

## Why Chromium looks lighter

[Chromium's web font factory](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/platform/fonts/web_font_typeface_factory.cc)
routes ordinary variable TrueType fonts to the system manager on macOS.
CFF2 and fonts with version 2 of `avar` take the Fontations path.
That distinction explains most of the difference in the [original proof](./variable-export-proof.md).

For a control, re-save the unhinted TTF with FontTools, retaining its existing
axis segments and setting `avar.majorVersion = 2` without adding a variation
store. Use identity segments for Manufab. Check that `glyf` and `gvar` are
unchanged. This is a diagnostic fixture only. No exported font uses the trick.

The table shows ink relative to **plain CFF2 = 1** in Chromium headless shell
160.0.8195.19 on macOS at 1×. Each cell uses a 500 × 64 CSS pixel row,
black on white, `Hamburgefonts 4O` at 16 px and minimum weight,
`font-synthesis: none`, default smoothing. Sum 255 minus each grayscale
pixel and divide by the same sum for plain CFF2.

| Face            | Original TTF | Same outlines via avar v2 | Hinted CFF2 |
| --------------- | -----------: | ------------------------: | ----------: |
| Segnavia        |         3.59 |                      0.96 |        1.09 |
| Segnavia Italic |         3.56 |                      0.92 |        1.06 |
| Theia           |         3.57 |                      0.97 |        1.01 |
| Manufab         |         4.21 |                      0.90 |        1.01 |

With `-webkit-font-smoothing: antialiased`, the control TTF was within 4%
of plain CFF2 and the two CFF2 builds had equal ink. The original TTF
still drew 1.96–2.22× as much ink. This isolates the choice of rendering
path, without attributing all of the difference to a particular smoothing
algorithm. A global weight offset would also change output in renderers
where the two formats already agree.

## Reproduce

Run after workspace setup from the repository root. The proof script leaves
the package output alone. It compiles each hinted font twice and checks
determinism before writing the inputs to `artifacts/hinting/`.

```sh
node --conditions=development apps/create-font/scripts/hinting.ts
python3 -m venv artifacts/node_modules/proof
artifacts/node_modules/proof/bin/pip install -r scripts/hinting/requirements.txt
artifacts/node_modules/proof/bin/python scripts/hinting/proof.py
```

The output includes 16 native PNG sheets, `ink.csv` and HarfBuzz glyph
runs for Windows. The Hinting proofs workflow runs the same checks on
Linux and feeds the runs to [DirectWrite glyph run analysis](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_2/nf-dwrite_2-idwritefactory2-createglyphrunanalysis)
on Windows with natural rendering and measurement, grayscale antialiasing
and grid fitting enabled. Each PGM shows plain on the left and hinted on
the right at sizes 9–24. Suffix 0 denotes the first sample, 1 the second.
Windows uses fractional origins, so compare within each renderer.

This covers the CFF2 portion of #1105. TrueType instructions, static CFF
and WOFF2 round trips remain separate export work.
