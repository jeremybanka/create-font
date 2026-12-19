# Static OpenType delivery

Use this build when a printer or desktop application needs one installable
file per style. From a workspace with the `font` CLI available, run

```sh
font build manufab --format=otf
font build segnavia-italic --format=otf --instance="Bold Italic" --hinting=auto
```

The first command writes all nine Manufab styles. The second writes only
`fonts/segnavia-italic/dist/static/Segnavia-BoldItalic.otf`. Use the exact
named style, including spaces. The CLI prints the generated paths. The
workspace API accepts the same options through
`POST /api/build?format=otf&instance=Bold%20Italic&hinting=auto`.

The exporter checks filenames and legacy menu entries across the project
before writing. Each file uses its PostScript name. Existing variable fonts,
CSS, package metadata and unselected styles stay in place. A build does
not clean up files left by renamed or deleted styles.

## How to check a delivery

The [proof workflow](../.github/workflows/static-otf.yml) builds a matching
variable CFF2 reference and hinted static batch for each project. Run its
commands in a disposable checkout because building the **references**
refreshes the variable package files. The comparison uses the Python
dependencies pinned in `scripts/hinting/requirements.txt`.

- FontTools checks style names, weight, style bits, CFF widths, hint data,
  glyph order and the absence of live variation data. Each cut has STAT
  values for its weight and slope. For Segnavia the proof also resolves
  the label of `ss01` and compares the five ligature caret positions to
  the variable instance. Manufab Regular is
  between the Razor and Bold masters. Its `m` must have one contour and its
  `O` must keep the counter. FontTools also instantiates the reference's
  layout tables independently and re-encodes both sides for a byte comparison
  of GDEF, GPOS and GSUB.
- HarfBuzz checks every advance and compares glyph IDs and positions in
  samples covering kerning, ligatures and combining marks.
- FreeType compares unhinted monochrome fills at 144 pixels per em. Each
  foreground pixel must have a corresponding pixel within one pixel in the
  other rendering. Each style must differ by less than 1% of the variable
  ink area. This allows rounding at intersections and tests the interior
  of counters. It does not measure small-text hinting quality.
- Open `artifacts/static-otf/static-otf.pdf` for grayscale specimens at
  64 pixels per em with hinting disabled on both sides.

For a desktop check, register the static files together without their
variable counterparts. Look for nine Manufab styles including Razor and
Bold, five Theia styles, and eight upright and eight italic styles grouped
under Segnavia. Older applications can split nonstandard weights into
separate families to preserve Regular, Italic, Bold and Bold Italic links.
