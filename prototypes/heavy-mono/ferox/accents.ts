import {
	box,
	type Drawing,
	type Drawings,
	flip,
	map,
	mirror,
	one,
	type Shape,
	shift,
	turn,
	use,
} from "./shapes.ts"

/** Accents begin one slot above the small letters, like the dot of `i`. */
const LOW = 968
const HIGH = 1240
const MIDDLE = (LOW + HIGH) / 2

const acute: Shape = [
	[250, LOW],
	[430, HIGH],
	[860, HIGH],
	[620, LOW],
]
const circumflex: Shape = [
	[90, LOW],
	[360, HIGH],
	[640, HIGH],
	[910, LOW],
	[600, LOW],
	[530, 1050],
	[470, 1050],
	[400, LOW],
]
const stroke: Shape = [
	[90, LOW],
	[230, HIGH],
	[520, HIGH],
	[370, LOW],
]
/** The square corner of a comma, below a letter. */
const comma: Shape = [
	[250, -70],
	[710, -70],
	[710, -430],
	[420, -430],
	[420, -270],
	[250, -270],
]

const cedilla: Shape = [
	[370, 20, 0],
	[370, -170],
	[530, -170],
	[530, -230],
	[230, -230],
	[230, -430],
	[810, -430, 120],
	[810, -70, 60],
	[640, -70],
	[640, 20, 0],
]
const ogonek: Shape = [
	[620, 20, 0],
	[620, -40],
	[490, -190],
	[490, -400],
	[960, -400],
	[960, -200],
	[770, -200],
	[770, -170],
	[900, -20],
	[900, 20, 0],
]
const tilde: Shape = [
	[90, LOW],
	[90, 1256, 90],
	[590, 1256, 60],
	[590, 1140],
	[670, 1140],
	[670, 1256],
	[910, 1256],
	[910, LOW, 90],
	[410, LOW, 60],
	[410, 1084],
	[330, 1084],
	[330, LOW],
]

const marks: Drawings = {
	acutecomb: one(acute),
	gravecomb: one(mirror(acute)),
	// Polish prefers a steeper acute
	"acutecomb.loclPLK": one([
		[330, LOW],
		[450, HIGH],
		[790, HIGH],
		[630, LOW],
	]),
	"tonos.case": one(acute),
	circumflexcomb: one(circumflex),
	caroncomb: one(flip(circumflex, MIDDLE)),
	"caroncomb.alt": one(box([750, 980], [760, 1152])),
	brevecomb: one([
		[140, HIGH],
		[140, LOW, 120],
		[860, LOW, 120],
		[860, HIGH],
		[590, HIGH],
		[590, 1130],
		[410, 1130],
		[410, HIGH],
	]),
	dieresiscomb: {
		parts: [box([130, 448], [LOW, HIGH]), box([552, 870], [LOW, HIGH])],
	},
	// the dot of `i` and `j` too: as high as the acute
	dotaccentcomb: one(box([320, 680], [LOW, HIGH])),
	hungarumlautcomb: { parts: [stroke, shift(stroke, 400)] },
	macroncomb: one(box([110, 890], [LOW, 1152])),
	ringcomb: one(
		box([270, 730], [LOW, 1304], 110),
		box([440, 560], [1084, 1188], 20),
	),
	tildecomb: one(tilde),
	cedillacomb: one(cedilla),
	commaaccentcomb: one(comma),
	commaturnedabovecomb: one(
		map(turn(comma, 0), (x, y) => [x - 20, y + LOW - 70]),
	),
	ogonekcomb: one(ogonek),
	strokeshortcomb: one(box([200, 800], [330, 534])),
	strokelongcomb: one(box([0, 1000], [330, 534])),
	slashshortcomb: one([
		[50, 220],
		[50, 440],
		[950, 650],
		[950, 430],
	]),
	slashlongcomb: use("slash"),
}

/** The spacing accents. The slot under them starts at the x-height. */
const spacing: Drawings = {
	acute: use("grave", 1000, 0, { scaleX: -1 }),
	breve: use("brevecomb"),
	caron: use("caroncomb"),
	circumflex: use("circumflexcomb"),
	dieresis: use("dieresiscomb"),
	dotaccent: use("dotaccentcomb"),
	hungarumlaut: use("hungarumlautcomb"),
	ogonek: use("ogonekcomb"),
	cedilla: use("cedillacomb"),
	ring: use("ringcomb"),
	tilde: use("tildecomb"),
	tonos: use("acutecomb"),
	// joins with its neighbors, like the underscore
	macron: one(box([0, 1000], [912, 1222], 0)),
}

export const accents: Drawings = { ...marks, ...spacing }

/** Where accents attach: the height of each kind of letter. */
export const TOPS: Readonly<Record<string, number>> = {
	capital: 1040,
	small: 864,
	ascender: 1152,
}
export type { Drawing }
