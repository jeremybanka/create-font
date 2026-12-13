---
"@create-font/states": patch
"@create-font/glyphs-app": patch
---

A vendor ID shorter than four characters is padded with spaces only in the
OS/2 tag: the unique ID (name ID 3) and a Glyphs file's `vendorID` carry it
unpadded, as fontmake and Glyphs do, and a Glyphs import pads it again.
