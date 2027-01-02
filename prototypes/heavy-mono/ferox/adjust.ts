import { masters } from "../masters.ts"
import { inSlash as slashAt } from "./connections.ts"
import type { Light, Lines } from "./lighten.ts"
import { LOWER, UPPER } from "./shapes.ts"

/** What a glyph needs to look right in the lighter weights, beyond the defaults. */
export interface Adjust {
	/** For both of them. */
	readonly all?: Partial<Light>
	/** For 100 and 650. */
	readonly each?: readonly [Partial<Light>, Partial<Light>]
	/** How far each component moves at 100 and 650. */
	readonly uses?: readonly (readonly [Move, Move])[]
	/** Pictures and blocks are the same at every weight. */
	readonly same?: true
	/** The parts are the same shape side by side, and don't know of each other. */
	readonly alone?: true
	/** Parts that are dots, which stay big and open up. */
	readonly dots?: readonly number[]
}
type Move = readonly [x: number, y: number]

/** The bars of `-`, `=` and `===`, wherever they are part of a glyph. */
const BARS: readonly [Lines, Lines] = [
	{
		...{ 272: 416, 592: 448 },
		...{ 30: 182, 350: 214, 514: 650, 834: 682 },
		...{ 0: 114, 220: 146, 322: 416, 542: 448, 644: 718, 864: 750 },
	},
	{
		...{ 272: 346, 592: 518 },
		...{ 30: 102, 350: 274, 514: 590, 834: 762 },
		...{ 0: 20, 220: 192, 322: 346, 542: 518, 644: 672, 864: 844 },
	},
]
/** The same, where vertical edges go to another place at 100 and at 650. */
const starting = (
	edges: Readonly<Record<number, readonly [number, number]>>,
	y: readonly [Lines, Lines] = BARS,
): Adjust => {
	const x = ([0, 1] as const).map((index) =>
		Object.fromEntries(
			Object.entries(edges).map(([at, to]) => [at, to[index]]),
		),
	)
	return {
		each: [
			{ x: x[0]!, y: y[0] },
			{ x: x[1]!, y: y[1] },
		],
	}
}
/** Bars start in the center of the slash, where it is at their height. */
const inSlash = (...heights: readonly number[]) =>
	Object.fromEntries(
		heights.map((y) => [
			slashAt(y),
			[slashAt(BARS[0][y]!), slashAt(BARS[1][y]!)] as const,
		]),
	)
/** `_` and the macron, wherever they are part of a glyph. */
const corner = (edges: Readonly<Record<number, readonly [number, number]>>) =>
	starting(edges, [
		{ [-350]: -312, [-40]: -280, 912: 1190, 1222: 1222 },
		{ [-350]: -340, [-40]: -168, 912: 1050, 1222: 1222 },
	])
const bars: Adjust = { each: [{ y: BARS[0] }, { y: BARS[1] }] }
const same: Adjust = { same: true }
const walls: Adjust = {
	all: { sides: [0, 0, 0, 0], solid: 240 },
	each: [
		{ stem: 92, bar: 92 },
		{ stem: 150, bar: 150 },
	],
}

/** The dots of `i` and `j` are flush with the right side of the stem. */
const dot = (character: "i" | "j"): readonly [Move, Move] => {
	const centers = masters(character).parts[1]!.map((points) => {
		const xs = points.map(([x]) => x)
		return (Math.min(...xs) + Math.max(...xs)) / 2
	})
	const move = (index: 0 | 1): Move => [
		Math.round(centers[index]! - centers[2]!),
		0,
	]
	return [move(0), move(1)]
}
const still: Move = [0, 0]
const none = [still, still] as const

const named = (names: string, adjust: Adjust) =>
	Object.fromEntries(names.split(" ").map((name) => [name, adjust]))

export const ADJUST: Readonly<Record<string, Adjust>> = {
	...named("i idotaccent iogonek", { uses: [none, dot("i")] }),
	j: { uses: [none, dot("j")] },

	// ASCII
	exclam: { dots: [0] },
	question: { dots: [0] },
	colon: { dots: [0, 1] },
	semicolon: { dots: [1] },
	quotedbl: {
		each: [
			{ x: { 100: 294, 440: 326, 560: 674, 900: 706 } },
			{ x: { 100: 160, 440: 360, 560: 640, 900: 840 } },
		],
	},
	percent: { all: { sides: [20, 20, 0, 0] } },
	...named("equal hyphen plus endash emdash", bars),
	underscore: corner({}),

	// Braille
	...named("dots123Braille dots124Braille dots145Braille", { dots: [0, 1, 2] }),
	...named("dots236Braille dots356Braille dots456Braille", { dots: [0, 1, 2] }),
	...named("dots1234Braille dots1236Braille", { dots: [0, 1, 2, 3] }),
	...named("dots1456Braille dots3456Braille", { dots: [0, 1, 2, 3] }),

	// Accents
	brevecomb: { all: { solid: 271 } },
	...named("commaaccentcomb commaturnedabovecomb caroncomb.alt", {
		all: { solid: 330 },
	}),
	dieresiscomb: { dots: [0, 1] },
	ringcomb: { all: { sides: [0, 0, 0, 0] } },
	alternativekeysymbol: {
		all: { sides: [0, 0, 0, 0] },
		each: [{ x: { 300: 372 }, y: { 60: 104, 860: 814, 540: 518 } }, {}],
		alone: true,
	},
	macron: corner({}),

	// Punctuation
	...named("periodcentered", { dots: [0] }),
	ellipsis: { dots: [0, 1, 2] },
	divide: { dots: [1, 2] },
	bullet: same,
	...named("quotedblleft quotedblright", {
		all: { solid: 320, sides: [16, 16, 0, 0] },
		alone: true,
	}),
	...named("leftDoubleParen guillemetleft", {
		each: [{ sides: [40, 40, 0, 0] }, { sides: [16, 16, 0, 0] }],
		alone: true,
	}),
	...named("AE ae", {
		each: [{ x: { 390: 494, 690: 526 } }, { x: { 390: 440, 690: 620 } }],
	}),
	...named("OE oe", {
		each: [{ x: { 420: 494, 720: 526 } }, { x: { 420: 460, 720: 640 } }],
	}),
	parallel: {
		each: [
			{ x: { 110: 350, 440: 382, 560: 618, 890: 650 } },
			{ x: { 110: 190, 440: 390, 560: 610, 890: 810 } },
		],
	},
	degree: { each: [{ sides: [40, 40, 40, 40] }, { sides: [16, 16, 16, 16] }] },
	greaterequal: { each: [{ x: { 940: 880 } }, { x: { 940: 910 } }] },
	pi: {
		each: [
			{ x: { 550: 690, 870: 722, 970: 860 } },
			{ x: { 550: 590, 870: 790, 970: 924 } },
		],
	},
	yen: {
		each: [
			{ y: { 480: 676, 660: 708, 200: 450, 380: 482 } },
			{ y: { 480: 488, 660: 640, 200: 196, 380: 348 } },
		],
	},
	optionKey: { all: { solid: 345 } },

	// Operators
	...named(
		"equal.ineq equal.mdeq equal.uteq equal.intq equal.mdtq equal.uttq",
		bars,
	),
	...named(
		"numbersign.ineq hyphen.inhy hyphen.mdhy hyphen.uthy plus.mdhy",
		bars,
	),
	"colon.mdeq": { ...bars, dots: [2, 3] },
	"question.ineq": { ...starting({ 800: [770, 780] }), dots: [0] },
	...named(
		"exclam.ineq exclam.intq exclam.lshy",
		starting({ 610: [630, 616] }),
	),
	"exclam.mdeq": starting({ 206: [230, 210], 794: [770, 790] }),
	...named(
		"bar.ineq brokenbar.ineq hyphen.half plus.inhy",
		starting({ 500: [500, 500] }),
	),
	"braceleft.inhy": starting({ 764: [690, 736] }),
	"slash.ineq": { ...starting(inSlash(LOWER[1], UPPER[1])), alone: true },
	"slash.uteq": { ...starting(inSlash(LOWER[0], UPPER[0])), alone: true },
	"slash.mdeq": { ...bars, alone: true },
	"slash.uthy": { ...starting({ 500: [500, 500] }), alone: true },
	"underscore.half": corner({ 500: [500, 500] }),
	"macron.half": corner({ 500: [500, 500] }),
	...named("bar.inun bar.inma", corner({ 330: [484, 400], 670: [516, 600] })),

	// Pictures: solid ones stay, and the walls of the others get as thin as Theia's
	...named(
		"blackCircle leftHalfBlackCircle rightHalfBlackCircle upBlackTriangle",
		same,
	),
	...named("leftBlackTriangle rightBlackTriangle keyboard lock U1F37A", same),
	".notdef": same,
	...named("whiteCircle bullseye whiteSquare upWhiteTriangle", walls),
	...named("whiteDiamond lozenge", {
		...walls,
		all: { ...walls.all, solid: 330 },
	}),
	...named(
		"leftHalfBlackWhiteCircle rightHalfBlackWhiteCircle lowerHalfBlackWhiteCircle",
		walls,
	),
	...named(
		"upperHalfBlackWhiteCircle upperRightBlackCircle upperLeftWhiteCircle",
		walls,
	),
	...named(
		"lowerHalfArc upperHalfArc lowerLeftArc lowerRightArc upperLeftArc upperRightArc",
		walls,
	),
}
