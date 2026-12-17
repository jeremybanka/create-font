# Variable WOFF2 export

Run `font build manufab --format=woff2` for an installable variable OTF
and a webfont made from it. Serve `font.css` and `manufab.woff2` together.
The stylesheet uses the original family, style and axis ranges. Adding
`--hinting=auto` embeds the same CFF2 hints in both files.

## Download sizes

Measurements use Node 26.15.0 on macOS arm64. Sizes are bytes on disk.
Savings compare each webfont with its own OTF.

| Face            |     OTF |  WOFF2 | Saved | Hinted OTF | Hinted WOFF2 | Saved |
| --------------- | ------: | -----: | ----: | ---------: | -----------: | ----: |
| Manufab         |  19,596 | 10,568 | 46.1% |     21,544 |       11,404 | 47.1% |
| Segnavia        | 338,444 | 54,020 | 84.0% |    367,456 |       59,652 | 83.8% |
| Segnavia Italic | 344,548 | 58,844 | 82.9% |    362,760 |       63,700 | 82.4% |
| Theia           | 141,992 | 35,672 | 74.9% |    151,936 |       37,792 | 75.1% |

The serializer finishes the OTF first. A separate packaging step follows
[WOFF 2.0](https://www.w3.org/TR/WOFF2/) and compresses the unpadded table
bytes in a single Brotli stream. It sets bit 11 of the webfont’s `head.flags`
and drops any invalidated digital signature. The OTF stays untouched.
A compression error occurs before any output is replaced.

## Browser and decoder checks

Chromium 160.0.8195.19 loaded the generated `@font-face` rules on macOS.
Each webfont matched its companion desktop font in rendered pixels and
text advances. All three weights produced distinct images at each size.

- The four faces each contributed 18 rows, with and without hints, at 12,
  24 and 48 px. The weights were 10, 400 and 700 for Manufab, 100, 400
  and 700 for both Segnavias, and 100, 400 and 500 for Theia.
- A separate fixture contributed 13 rows. At 64 px, enabling kerning reduced
  the advance of `AV` from 128 to 122.890625 px. Enabling ligatures reduced
  `fi` from 128 to 64 px. Both formats agreed on all four measurements.
- FontTools independently decoded all nine files. All source tables matched
  byte for byte apart from the required flag in `head`. This covers CFF2,
  named instances, variation mappings, horizontal advances and layout.
- Repeated encodings were identical. The build tests inject a failed
  compression and compare all previous output files after the failure.

## Reproduce

After building the workspace, run the following commands at the repository
root. The proof writes to `artifacts/woff2/` and leaves package outputs alone.
The Python dependencies are only for independent verification.

```sh
node --conditions=development apps/create-font/scripts/woff2.ts
python3 -m venv artifacts/woff2/venv
artifacts/woff2/venv/bin/pip install -r scripts/woff2/requirements.txt
artifacts/woff2/venv/bin/playwright install chromium --only-shell
artifacts/woff2/venv/bin/python scripts/woff2/proof.py
```

To use an existing Chromium executable, set `CHROMIUM` to its absolute
path and skip the browser installation step.
