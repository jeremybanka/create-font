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
- **Draft 5** adds `w` and `k`, makes `v` a cup, and lightens `l`.
- **Draft 6** adds the other 14 letters and completes the lowercase.
- **Draft 7** evens out the weight of `f`, `m`, `s`, `t` and `z`.
- **Draft 8** uses fewer and more deliberate long cuts, and gives `k`
  diagonal arms.
- **Draft 9** makes `x` and `k` heavier, sets `a` further apart from `e`, and
  notches the top of `m`.
- **Draft 10** shows the stems of `u` and `y`, thickens the turns of `i`, `j`
  and `t`, and fills out the top of `f`.
- **Draft 11** gives `f`, `i`, `j`, `l`, `r` and `t` the same stems, serifs
  and crossbars.
- **Draft 12** ends `i`, `j` and `l` in a diagonal tail instead of a flat foot.
- **Draft 13** goes back to flat feet, evened out, and narrows the letters with
  flat sides so the gaps between letters match better.
- **Draft 14** makes `a` and `e` narrower and darker.
- **Draft 15** gives the closed counters one shape. `15a` is the same with a
  square corner at the top right of `a`.
- **Draft 16** keeps the square `a` and thickens the horizontals of `c` and `v`.
- **Draft 17** makes `c` and `v` heavier again. `17a` moves the other letters
  onto the same two lines.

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

## Where draft 5 leaves Theia

- `v` and `w` are cups with one cut, 320 deep, at the lower right.
- `k` is a Helghast letter: a stem, a flat crossbar, then two bars on a spine.

`study-v.png` and `study-k.png` show the options. The `u` on the `v` sheet is
a stand-in to compare against, not a drawn letter.

## The rest of the lowercase

- `b` and `q` are half turns of each other, apart from the length of the stem.
  So are `d` and `p`.
- `m` keeps Theia's short middle, and `i`, `j`, `r` and `t` keep its flags and
  feet. `u` is square, so that the big cut belongs to `v`.
- Dots and the hook of `f` sit one slot above the x-height.
- `f`, `r` and `t` have thinner stems, because a bar crosses them.

`study-alphabet.png` shows the set and `study-options.png` the options for `u`,
`m`, `y` and `c`.

## Optical weight

`weight.py` sets each letter among `n`s, blurs the line and reports the darkest
spot. It also reports the widest circle that fits inside the ink. `l` has the
least ink in the x-height but was the darkest letter, because its ink sits in
one mass with no counter to break it up. Draft 5 gives it the stem width of
`n` and a flag and foot of 320. `study-weight.png` shows the options.

## In use

`scenes.py` paints a draft on concrete, wears it down and renders it in
perspective. Its scenes are `set`, `slow`, `bay`, `nogo`, `weld`, `notice` and `code`,
and you can give them other words. From the repository root:

```sh
node prototypes/heavy-mono/draw.ts 21 cut |
	python3 prototypes/heavy-mono/scenes.py bay /tmp/bay.png
```

To paint a built font instead:

```sh
python3 prototypes/heavy-mono/letters.py fonts/ferox/dist/ferox.ttf |
	python3 prototypes/heavy-mono/scenes.py bay /tmp/bay.png 1 hazard fuel jets
```

## Weight and angularity across the alphabet

`restyle.ts` moves the measurements all letters share, to compare whole
alphabets. `study-cuts.png`, `study-nips.png` and `study-heft.png` show long
cuts, nips, and slots with openings. All three stay as they were: a cut of 240,
a nip of 30, slots of 104 and openings of 220.

Most Helghast letters have no long cut. Nearly all of ours do, because Theia's
curves turn into cuts. `study-corners7.png` tries fewer or more:

- `o` needs all four. With two on the left it reads as `a`, and with none it
  turns into a box.
- `g` keeps the notch in its side. Without it, `g` starts to look like `d`.
- `r` stays square. A cut on such a short arm leaves a point.

`study-weight7.png` shows the letters that were too light or too dark. In draft
7, `s` has a thicker spine, `m` a deeper roof and a longer middle, and `z` a
thinner diagonal. `study-evened.png` compares drafts 6 and 7.

## Where draft 8 puts its long cuts

- Outer corners get a cut of 320: `o`, `c`, `v`, `w`, the lower left of `e`,
  `i`, `l` and `t`, the lower right of `j` and `y`, and the top of `a`. The one
  on `f` stops at 288, where it meets the crossbar.
- Corners partway up a letter get 160: the bowls of `a` and `g`, the bar of
  `e`, both shoulders of `s` and the cup of `y`.
- The shoulders of `b`, `d`, `h`, `m`, `n`, `p` and `q` have no long cut. The
  diagonal notch beside the stem stays. `study-joins.png` shows it squared off
  and removed.
- `k` keeps its flat crossbar, and its arms run at the angle of `x`.
  `study-k8.png` shows the options.

`study-mixed.png` compares drafts 7 and 8.

## What draft 9 refines

- The outer cut on `a` and `e` is 280 instead of 320.
- `a` has the diagonal notch of `d` and `q` at its foot, so its stem shows.
- `m` has the same notch, on both sides, in the middle of its top.
- `k` has a notch of 250 between its arms, with its middle corners cut by 160.
- The notches of `x` are 220 deep instead of 260.

`study-x9.png` and `study-ae9.png` show the options, `study-g9.png` some
simpler ears for `g`, and `study-nine.png` compares drafts 8 and 9.

## What draft 10 refines

- The notches of `x` are 200 deep instead of 220.
- `u` is `n` upside down, with its notch beside the stem. `y` has the same
  notch, and its bowl has square corners like those of `u`.
- The tail of `j` is shorter and thinner, and its diagonal is thicker.
- The diagonals of `i` and `t` are thicker, and so is the stem of `t`.
- The hook and stem of `f` are thicker, and its slot is shorter.

`study-turns10.png` shows the options, and `study-ten.png` compares drafts 9
and 10.

## What draft 11 shares

- The stems of `f`, `i`, `j`, `l`, `r` and `t` are 360 wide.
- The serifs of `i`, `j`, `l` and `r` and the crossbars of `f` and `t` are 320
  thick, so they line up along the bottom.
- The feet of `i`, `l` and `t` are 290 thick, which keeps the notch in `t` open.
- The turns of `i`, `j`, `l` and `t` are cut by 240 outside and 180 inside.

`study-bars11.png` shows the options, and `study-eleven.png` compares drafts 10
and 11.

## How draft 12 ends its tails

- The stems of `i`, `j` and `l` turn into a diagonal of the same thickness,
  which ends like a leg of `x`.
- `t` keeps a flat foot, because a diagonal one runs into its crossbar. The foot
  is 320 thick, like the crossbar, and its turn is as thick as the stem.

`study-tails12.png` shows the options, and `study-twelve.png` compares drafts 11
and 12.

## How draft 13 is spaced

Every letter has the same cell, so the space between letters comes from their
sidebearings. Up to draft 12 they were all 30, which left flat sides almost
touching and open letters far apart.

- `spacing.py` measures the white on each side of a letter.
- Flat sides, as in `n`, now have sidebearings of 80. The stems of `n` go from
  360 to 340 and its opening from 220 to 160.
- `a`, `e`, `g`, `k`, `m`, `s`, `t`, `v` and `w` move in by less, or on one
  side, and `j` moves left.
- `c`, `f`, `i`, `l`, `o`, `r`, `x` and `z` still fill the cell.

`study-spacing13.png` shows the options, and `study-thirteen.png` compares draft
12, with flat feet, and draft 13.

## How draft 14 darkens `a` and `e`

- Their sidebearings are 60 instead of 42.
- Their closed counters are 280 wide instead of about 375, and the openings at
  their sides are shorter to match.
- By `weight.py`, both are now as dark as the median letter.

`study-bowls14.png` shows the options, and `study-fourteen.png` compares drafts
13 and 14.

## How draft 15 shapes its counters

Up to draft 14 the counters of `o`, `g` and `b`, `d`, `p`, `q` had three widths
and two kinds of corner.

- Closed counters are square, with the usual nips, even inside a long outer cut.
  `a` and `e` already were.
- Open turns, as in `c`, `i`, `j`, `l`, `t` and `v`, are cut on the inside.
- The counters of `b`, `d`, `g`, `o`, `p` and `q` are 160 wide. All but that of
  `g` run from 224 to 640. That of `g` starts at 279, because of its tail.

`study-counters15.png` shows the options, `study-a15.png` compares the two forms
of `a`, and `study-fifteen.png` compares drafts 14, 15 and 15a.

## What draft 16 thickens

- The arms of `c` are 320 thick instead of 290, like the serifs and crossbars.
- The floor of `v` is 320 thick instead of 224, like that of `w`.

`study-cv16.png` shows the options, and `study-sixteen.png` compares drafts 15a
and 16.

## The two lines of draft 17

The arms of `c` and the floor of `v` are 350 thick, so everything below 350 and
above 514 is solid. The white between is 164 tall, about as tall as the closed
counters are wide.

- `17` changes only `c` and `v`.
- `17a` also moves the openings of `h`, `m`, `n`, `u`, `w` and `y`, the closed
  counters of `b`, `d`, `g`, `o`, `p` and `q`, and the serifs, crossbars and
  feet of `f`, `i`, `j`, `l`, `r` and `t`.
- `a`, `e` and `s` stay as they were, because they have two openings, one above
  the other. So do `k`, `x` and `z`.

`study-lines17.png` shows the stages in between, and `study-seventeen.png`
compares drafts 16, 17 and 17a.

Draft 18 is the second of those stages: `c`, `v`, `h`, `m`, `n`, `u`, `w` and
`y` are on the lines, and the closed counters, serifs and crossbars are as in
draft 16. `study-specimen18.png` shows it.

Draft 19 adds punctuation: the 32 ASCII marks, curly quotes, both dashes, the
ellipsis, the middle dot and the bullet. It follows Theia, so commas and quotes
are square corners, braces are zigzags and `@` is one spiral. The dots of `.`,
`:` and `;` end on the two lines of the letters. `study-marks19.png` shows every
mark over Theia Thin, and `study-code19.png` shows them among letters.

Draft 20 adds capitals and digits, 1040 tall like those of Theia. `I` and `J`
have slabs, `Q` has a tail, `2` has a spur, `7` has a lip and `0` has a block
inside. `V` and `W` are taller
versions of `v` and `w`, and `V` has a deeper cut to set it apart from `U`. `study-capitals20.png`
shows them over Theia Thin, and `study-text20.png` shows them in text.

Draft 21 evens out the capitals, digits and punctuation against the small
letters, which do not change. Single stems go from 400 to 368, the dark
crossings of `X`, `N` and `*` open up, `0`, `%` and `@` get heavier, and `M` gets
the side space of `m`. `J` loses the end of its slab beyond the stem. `appraise.py` prints the measurements, and
`study-appraisal21.png` shows both drafts.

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

## Ferox

Draft 21 became the font [Ferox](../../fonts/ferox/). `ferox/` draws the glyphs
that Theia has and draft 21 lacks, and `ferox/write.ts` writes the font's glyphs.
The dots of `i` and `j` have changed since: they are as high as Ferox's other accents.
Its `j` and `y` stand on the foot of `g`, mirrored. Its `z` is three bars on two
short spines, so the middle bar is its crossbar. `Z` is the same at the height of the
capitals.
`B`, `D`, `E`, `F`, `G`, `L`, `P` and `5` are the same shapes, moved by 10 or 15
units (`NUDGES` in `ferox/shapes.ts`) because they looked off center.

## Lighter masters

`masters.ts` draws the lowercase and the period at 100 and 650, and
`masters-capitals.ts` the capitals and numbers. Each corner belongs to a corner of
the black letter, so the three weights interpolate, and no edge turns on the way.
`study-lowercase.png` shows the letters next to Theia's and `study-blocks.png`
blocks of text. `study-skeletons.png` compares this with a middle master at 400.

- The skeletons are black's at every weight: `z` keeps its three bars, `j` and `y`
  the waist and square foot of `g`, `k` its crossbar, and `m` its divot. Only the
  ear of `g` changes. It is a wedge in black, and the right stem going up from 650.
- 650 is where the heavier strokes of black end, such as the horizontals of `c` and
  `v` and the stems of `i`, `l`, `t` and `f`. Strokes are 200 by 172 units there and
  32 at 100, which puts 400 close to Theia. Letters with little ink are 4% heavier,
  dense ones 5% lighter, and `m` and `w` have thinner strokes at 650.
- The dots of `i` and `j` and the period stay nearly as big as black's. From 650 down
  a hole opens in them, as in Theia (`study-dots.png`). In 650 and black it is two
  units wide, because a font tool may drop repeated points and break the interpolation.
  The dots of `i` and `j` are flush with the right side of the stem.
- At 100, sidebearings are close to Theia's, except where the skeletons differ: `v`
  and `y` are upright and narrower, and `j` and `x` are wider.

The capitals and numbers follow the same rules (`study-light-capitals.png`,
`study-light-numbers.png` and `study-light-text.png`):

- `N` has black's steep diagonal between a short bar at the top and one at the bottom,
  and `X` and `Y` have 45 degree diagonals that end in upright strokes.
- `Z` is `z` at the height of the capitals, with the same three bars.
- In black, the bar of `G` fills the corner under it and the flag of `1` has a flat
  underside. Both open up in the lighter weights.
- The dot of `0` opens like that of `i`.

`study-light1.png` and `study-weights1.png` are earlier sketches of "handgloves",
with a middle master at 400.

## The other glyphs at the lighter weights

`ferox/weights.ts` gives every glyph of Ferox its three weights:

- `ferox/lighten.ts` makes most of them from black. It moves each edge along its own
  normal until the strokes are as thick as at 100 or 650.
- `ferox/adjust.ts` has what single glyphs need for that, such as where the bars of
  `=` go, so that joined operators meet.
- `ferox/hand.ts` has the glyphs whose lighter weights are drawings of their own,
  because black fills in parts of the skeleton. These are most accents, `&`, `{`,
  `~`, `ß`, `Ø`, `™` and some arrows.
- `ª`, `º`, `×`, `␊` and the numbers of fractions are small copies of the letters
  and numbers.

Dots are hollow in the light weights, as in Theia. The solid shapes, box drawing and
pictures stay the same, and the walls of `□`, `○` and `◇` get as thin as Theia's.
`study-glyphs.png` shows a selection from 100 to 900.

## A lowercase in a square

`square.ts` is a separate draft, and no part of Ferox uses it. Every black
lowercase letter fills a box as wide and as tall as the x-height, 864 units.

- `b`, `d`, `h`, `p` and `q` keep a full-height stem next to a bowl or shoulder
  that is 640 tall.
- `f`, `g`, `t` and `y` have their bars closer together, and the dots of `i` and
  `j` are inside the box.
- `g` looks like `e` at small sizes. The file has three other shapes for it.

`study-square.png` compares it with Ferox and shows the options for `g`.
