# Variable export proof

Manufab contains both delicate curves and corners that change noticeably with weight. Use the same letters, figures and weights when comparing future exports. The [live proof](./variable-export-proof.html) uses the two binaries in `fonts/manufab/dist`. Run both commands at the repository root after building the CLI.

```sh
pnpm font build manufab
pnpm font build manufab --format=cff2
```

Each command refreshes the shared stylesheet and metadata. Both font binaries remain available. Open the HTML in a browser and confirm both faces load before comparing them. The reference image uses Chromium 160.0.8195.19 on macOS at a viewport width of 1280 CSS pixels and device scale factor 1.5.

![Manufab in TrueType and CFF2 at Razor, Regular and Bold](./variable-export-proof.png)

## Results

| Variable font    |  Bytes | Glyphs | Named weights |
| ---------------- | -----: | -----: | ------------: |
| Manufab TTF      | 40,620 |    107 |             9 |
| Manufab CFF2 OTF | 19,596 |    107 |             9 |

The uncompressed CFF2 file is 51.8% smaller for this source and these two encoders. The TrueType encoder uses uncompressed coordinates and full variation deltas. Compression ratios for web fonts and other families will differ. The two files have byte-identical `cmap`, `fvar`, `STAT`, `name`, `post`, `OS/2`, `GSUB`, `GPOS` and `GDEF` tables.

FontTools 4.69.1 read the following metrics from the CFF2 capital O, in font units. The two contours contain eight cubic segments. At each weight, all endpoints and controls agreed with the two authored layers to within 0.000001 units. For the intermediate comparison, interpolate the source with a Bold fraction of `(wght - 10) / 690`, adding each relative handle to its node. Compute the bearings from the actual ink bounds and advance.

| Weight      |  Advance | Left bearing | Right bearing |
| ----------- | -------: | -----------: | ------------: |
| Razor 10    |      920 |          110 |           110 |
| Regular 400 | 874.7826 |      67.6087 |       67.6087 |
| Bold 700    |      840 |           35 |            35 |

## Compatibility checks

- Chromium loaded both faces. Razor appears lighter in CFF2 at this size. At a canvas size of 1000 px the two faces agreed on the advance of O within 0.01 px at each weight.
- In the [HarfBuzz test](../packages/create-font/font-service/tests/cff2.test.ts) a pair of stems begins separated, overlaps by 20 units at the mapped midpoint and overlaps by 120 units at the last master. The test covers closing controls, ink bounds, kerning, variable space advances, multiple axes and intermediate support. In Chromium at 2048 px per em, the gap at (260, 200) filled at the midpoint and the intersecting area at (290, 200) stayed opaque.
- FontTools drew all glyphs of Manufab, Segnavia, Segnavia Italic and Theia at requested weights 10, 400 and 700, clamped to each family's range. It also instantiated Manufab at the three proof weights.
- Fontspector 1.9.3 reported four warnings and no failed checks for Manufab OTF. Its `overlaps_bit` check raised an error looking for `gvar`, a TrueType table. CFF2 expresses variations directly in CharStrings and uses nonzero winding for overlapping contours.

These checks cover the listed readers. Desktop design applications and other browser engines remain untested.
