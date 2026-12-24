# Heavy mono drafts

Drafts of the word "handgloves" for a heavy, blocky monospace. The letters
keep Theia's skeletons and 1000-unit cell. The styling comes from the Helghast
lettering in Killzone and from Crosley Display, Juju Stojanovic's typeface
after Cincinnati's Crosley Tower.

- **Draft 1** leans toward Crosley: octagonal outsides and punched round holes.
- **Draft 2** leans toward Helghast: square letters that fill the cell, with
  one big cut each except in o and v. It has two sets of closed counters, `round` and `cut`.

- **Draft 3** keeps the slotted counters and divides space by the rules below.
- **Draft 4** opens up the two-stem letters and follows the corner rules below.

## How Helghast letters divide space

Measured on Bradley Stewart's Helghan Sans, as shares of the glyph:

- A letter with three bars splits its height 26/12/24/12/26. The bars are
  nearly equal, and a slot is half a bar.
- Horizontal and vertical slots have the same width.
- Slots cut about 76% of the way across, so the bars get the space and the
  spine keeps 24%.

Draft 3 applies these to `a`, `e` and `s`, and the slot width to `d`, `g` and
`o`. The sloped arm of Theia's `a` and the bar of its `e` become the big cut.
`study-a.png` and `study-l.png` show the options. `studies.ts` prints every
study sheet.

## How Helghast letters turn corners

- There are two kinds of corner: one small nip, used on every square corner,
  and one long diagonal cut. Nothing sits between them.
- A wide opening answers the outside cut with a parallel cut inside. A narrow
  slot doesn't. It ends in two even nips and never comes to a point.
- A notch ends in a short flat, not a crease.
- Two-stem letters have thin stems and wide openings, so they carry less ink
  than letters with three bars.

Draft 4 uses a nip of 30, a cut of 240 and an inside echo of 60. `h`, `n`,
`d`, `g` and `o` share one opening, 220 wide. `study-opening.png`,
`study-o.png`, `study-g.png` and `study-corners.png` show the options.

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
