# Automatic CFF and CFF2 hints at small sizes

Use `font build segnavia --format=cff2 --hinting=auto` to opt in. At 12 ppem
the tops of the repeated stems in regular Segnavia line up more crisply.
The forced runtime hinter gives more uniform vertical strokes in this example.
The embedded hints still leave some stems darker than their neighbors.
Renderer support and weight matter enough to keep an unhinted proof alongside it.

![Native sizes and 3× nearest-neighbor details of four FreeType comparisons](./hinting.png)

## Contour masks and counter hints

Automatic hinting is available for variable CFF2 and static CFF. The
default export and the live editor preview stay unhinted. The three
Libre Fonts packages explicitly opt in.

![Counter mask gains, a regression and three FreeType details at 12×](./hinting-details.png)

The left column isolates `cntrmask` in DirectWrite. The right compares
the merged hints at `65e6967d` with the new hints at `47dd1d1f` in
FreeType 2.13.2. A separate [native text sheet](./hinting-native.png)
shows all four regular faces. Open the PNG at 100% to judge native size.

### Repeated strokes

In Segnavia Regular, all three stems of `m` and both stems of `n` were
already hinted at 130 units. At 12 ppem the middle stem of `m` still
splits across two columns. The bottom row in FreeType has coverage
135 and 91 out of 255. DirectWrite gives 128 and 96 on the middle row.
The renderer decides how the hinted stem lands.

Counter masks improved the average spacing of the first `m` in
`minimum 520` in DirectWrite. The named regular cuts and variable
instances at 400 gave the same results. Smaller values mean more even
spacing. Peak darkness can still vary.

| Regular face | Mean error without | With counter | More even | Less even | Unchanged |
| ------------ | -----------------: | -----------: | --------: | --------: | --------: |
| Segnavia     |           0.158 px |     0.110 px |         5 |         1 |        10 |
| Manufab      |           0.124 px |     0.074 px |         8 |         1 |         7 |

For each size from 9 to 24, take the row at baseline minus a quarter em
rounded to the nearest pixel. In each half of the `counter-*-400-0.pgm`
sheet the baseline is 29 and the origin is 4. Crop to the rounded advance
of the first glyph (1416/1728 em in Segnavia and 1006/1000 in Manufab).
For each of its three runs of nonwhite pixels, compute the horizontal
center weighted by coverage (255 minus grayscale). Measure
`abs(right - 2 * middle + left)` and average over the 16 sizes.
Segnavia improved from 0.301 px to zero at 16 ppem and regressed from
0.094 to 0.276 at 19 ppem. Manufab regressed at 9 ppem.

An initial rule also grouped horizontal strokes. That compressed the
numerator in static Segnavia Book’s ⅜ at 20 ppem. The final rule requires
three vertical stems active together, a common straight span of at least
1/8 em at the default, and widths and gaps within a factor of 1.2 across
the design space. Only upright Segnavia and Manufab’s `m` qualified in
these fonts. The other faces serve as controls.

### What changed in the outlines’ rendering

The encoder can replace competing hints at contour boundaries with
`hintmask`. It rejects simultaneous stems that could touch between
masters. Long straight segments near the authored italic angle can now
contribute vertical hints. At 400, Segnavia Italic’s `H` gained two such
hints. Its `n` still has none. The detector does not follow curved stems.

In FreeType only eight of 1,472 text pairs changed against the previous
hinted fonts, all in Theia Regular at 20 and 22 ppem. Individual glyphs
show larger differences. At 10 ppem Theia’s fire trigram has a sharper
middle bar and Segnavia’s small-cap Ŭ has a darker breve. In static
Segnavia ExtraLight Italic at 9 ppem, the visible crossbar in ħ adds
17% ink. Manufab Razor’s ü lost 9.5% at 16 ppem in the variable font.

| Compared pair                           | FreeType changed | DirectWrite changed |
| --------------------------------------- | ---------------: | ------------------: |
| Plain vs automatic, native rendering    |    1,472 / 1,472 |       1,472 / 1,472 |
| Counter mask removed vs present         |        0 / 1,472 |         480 / 1,472 |
| Static vs variable at named coordinates |        960 / 960 |           953 / 960 |

Any pixel difference counts. The median absolute difference in total ink
relative to the variable instance was 0.67% in FreeType and 1.08% in
DirectWrite. The largest differences were Manufab Ultralight at 9 ppem
(8.52% in FreeType) and Theia Medium at 19 ppem (10.92% in DirectWrite).
Relative to the prior hinted builds the four variable OTFs added 8,020
bytes in total, the four WOFF2s added 3,028 and the 30 static OTFs added
30,008.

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
This can miss valid stems in mutually exclusive regions. Hint masks let different contours use different
sets of compatible hints. See the [OpenType CFF2 rules for blended stems](https://learn.microsoft.com/en-us/typography/opentype/spec/cff2#blended-stem-and-edge-hints)
and [Adobe's notes on variable hinting](https://github.com/adobe-type-tools/afdko/blob/develop/docs/otfautohint_Notes.md).

## Baseline before contour masks, FreeType 2.13.2 on macOS arm64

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

The output includes 16 variable and 30 static PNG sheets, `ink.csv`,
`static.csv` and HarfBuzz glyph
runs for Windows. The Hinting proofs workflow runs the same checks on
Linux and feeds the runs to [DirectWrite glyph run analysis](https://learn.microsoft.com/en-us/windows/win32/api/dwrite_2/nf-dwrite_2-idwritefactory2-createglyphrunanalysis)
on Windows with natural rendering and measurement, grayscale antialiasing
and grid fitting enabled. Each PGM contains sizes 9–24, one per 40-pixel
row. Each side is 212 pixels wide. Windows uses fractional origins.

- Ordinary sheets compare plain (left) with automatic hints (right).
  Samples 0 and 1 are `minimum 520` and `Segnavia 4:30`.
- The `counter-` sheets remove only counter masks on the left. Sample 1
  uses `B8 E3 Hm` to include repeated stems.
- The `match-` sheets compare the static cut (left) with its variable
  instance (right). Both use automatic hints.

The independent reader validates mask lengths, transitions, ghost edges
and active stems at named and benchmark weights. It checks the decoded
WOFF2 CFF2 table against the OTF. The proof compares hinted and plain
drawings, advances, layout tables and raw pixels. The build also checks
repeat serialization. TrueType instructions remain separate under #1117.
