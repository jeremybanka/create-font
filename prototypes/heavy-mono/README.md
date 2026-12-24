# Heavy mono drafts

Drafts of the word "handgloves" for a heavy, blocky monospace. The letters
keep Theia's skeletons and 1000-unit cell. The styling comes from the Helghast
lettering in Killzone and from Crosley Display, Juju Stojanovic's typeface
after Cincinnati's Crosley Tower.

- **Draft 1** leans toward Crosley: octagonal outsides and punched round holes.
- **Draft 2** leans toward Helghast: square letters that fill the cell, with
  one big cut each except in o and v. It has two sets of closed counters, `round` and `cut`.

- **Draft 3** keeps the slotted counters and divides space by the rules below.

## How Helghast letters divide space

Measured on Bradley Stewart's Helghan Sans, as shares of the glyph:

- A letter with three bars splits its height 26/12/24/12/26. The bars are
  nearly equal, and a slot is half a bar.
- Horizontal and vertical slots have the same width.
- Slots cut about 76% of the way across, so the bars get the space and the
  spine keeps 24%.

Draft 3 applies these to `a`, `e` and `s`, and the slot width to `d`, `g` and
`o`. The sloped arm of Theia's `a` and the bar of its `e` become the big cut.
`study-a.png`, `study-l.png` and `study-family.png` show the options, printed
by `studies.ts`.

## Files

The `draft-*.ts` files hold the drawings, `geometry.ts` turns them into
contours, and `draw.ts` prints the contours as JSON. `check.py` measures how
much of Theia Thin falls inside each letter, then writes a TTF and an SVG. It
needs Python with fontTools, numpy and shapely. From the repository root:

```sh
node prototypes/heavy-mono/draw.ts 2 round |
	python3 prototypes/heavy-mono/check.py fonts/theia/glyphs /tmp/draft-2-round
```

`proof.html` lays out draft 2. Open it from a directory that also holds
`draft-2-round.ttf`, `draft-2-cut.ttf` and Theia's built `theia.ttf`.
