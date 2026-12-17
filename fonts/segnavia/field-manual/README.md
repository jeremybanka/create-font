# Segnavia / Tipografia per l’orientamento

A 16-page pocket specimen, set in the upright and italic Segnavia CFF2 fonts.
Run these commands from the repository root after installing the workspace.

```sh
pnpm --filter @librefonts/segnavia build
pnpm --filter @librefonts/segnavia field-manual
pnpm --filter @librefonts/segnavia test
```

The [reading edition](./Segnavia.pdf) opens with the cover on the right.
The six stops in the contents link to their sections. The timetable is fictitious.

Print the [US Letter edition](./Segnavia-Letter.pdf) at actual size, double-sided on two
portrait US Letter sheets. Flip on the long edge. Leave booklet mode off.
Cut each sheet horizontally in half. Fold each resulting half across the
middle, with the odd-numbered page on the right facing out. Nest the folded
leaves from the cover inward in order of their front pages, 1, 3, 5, 7.
A borderless printer carries the colour all the way to the edges.

`book.ts` contains the text, lettering sizes and vector drawings.
`press.ts` resolves the package's public `segnavia.otf` and
`segnavia-italic.otf` exports. It shapes each weight with the font service,
then uses the mondrian.pdf object builder to embed the resulting glyphs
as Type 3 subsets with Unicode maps. The reader and print editions use
the same page descriptions. The proof renders both with PDFium and compares
each print quadrant to its reading page. The test command also compares every
rendered page with the checked-in PDFs at 96 dpi. Regenerate and review the
two PDFs when you change the typeface or the manual.
