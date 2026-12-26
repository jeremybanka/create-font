import {
	AXIS,
	bar,
	BOTTOM,
	box,
	DASH,
	drawn,
	type Drawing,
	type Drawings,
	fit,
	JOIN,
	LOWER,
	one,
	outline,
	several,
	type Shape,
	TOP,
	UPPER,
	use,
	widen,
	X,
	every,
} from "./shapes.ts"

/** Theia's joined operators, on the dash and the two bars of `=`. */
const START = -JOIN
const END = 1000 + JOIN
/** Centers the period, `!` and `?` on the operators. */
const FLOAT = AXIS - TOP / 2

const flipped = (glyph: string): Drawing => use(glyph, 1000, 0, { scaleX: -1 })
const dash = (left: number, right: number) => bar([left, right], DASH)
const bars = (left: number, right: number) => [
	bar([left, right], LOWER),
	bar([left, right], UPPER),
]
const three = (left: number, right: number) => [
	bar([left, right], [0, 220]),
	bar([left, right], [322, 542]),
	bar([left, right], [644, X]),
]

const slash = outline("/")
/** The right edge of the slash at a height. */
const rightOf = (y: number) => 410 + ((y - BOTTOM) * 570) / (TOP - BOTTOM)
const leftOf = (y: number) => rightOf(y) - 390
/** The center of the slash at a height. */
export const inSlash = (y: number) => Math.round((leftOf(y) + rightOf(y)) / 2)

const bangLeft = -190
const stub = 110

/** `=` that ends as an arrowhead. */
const doubleArrow: Shape = [
	[START, LOWER[0], 0],
	[START, LOWER[1], 0],
	[590, LOWER[1]],
	[660, 418],
	[660, 446],
	[590, UPPER[0]],
	[START, UPPER[0], 0],
	[START, UPPER[1], 0],
	[400, UPPER[1]],
	[290, 944],
	[290, 1032],
	[540, 1032],
	[980, 482],
	[980, 382],
	[540, -168],
	[290, -168],
	[290, -80],
	[400, LOWER[0]],
]
/** `-` that ends as an arrowhead. */
const singleArrow: Shape = [
	[START, DASH[0], 0],
	[START, DASH[1], 0],
	[450, DASH[1]],
	[240, 802],
	[240, 912],
	[540, 912],
	[980, 482],
	[980, 382],
	[540, -48],
	[240, -48],
	[240, 62],
	[450, DASH[0]],
]
/** `>` whose tip runs into a dash. */
const tail: Shape = [
	[END, DASH[0], 0],
	[END, DASH[1], 0],
	[820, DASH[1]],
	[548, X],
	[60, X],
	[60, 794],
	[390, 464],
	[390, 400],
	[60, 70],
	[60, 0],
	[548, 0],
	[820, DASH[0]],
]
/** `>` with the ends of `=` behind it. */
const chevron: Drawing = {
	parts: [
		[
			[20, 944],
			[390, 944],
			[780, 482],
			[780, 382],
			[390, -80],
			[20, -80],
			[20, 0],
			[330, 390],
			[330, 474],
			[20, X],
		],
		[
			[END, UPPER[0], 0],
			[890, UPPER[0]],
			[620, UPPER[1]],
			[END, UPPER[1], 0],
		],
		[
			[END, LOWER[1], 0],
			[890, LOWER[1]],
			[620, LOWER[0]],
			[END, LOWER[0], 0],
		],
	],
}

const less: Drawings = {
	// a triangle whose base is the bar in the next cell
	"less.lsbr": one([
		[1400, TOP, 0],
		[1060, TOP],
		[40, 490],
		[40, 382],
		[1060, BOTTOM],
		[1400, BOTTOM, 0],
		[1400, 60, 0],
		[1140, 60],
		[620, 400],
		[620, 472],
		[1140, 812],
		[1400, 812, 0],
	]),
	// half of a diamond
	"less.lsgr": one([
		[END, 1072, 0],
		[910, 1072],
		[30, 490],
		[30, 374],
		[910, -208],
		[END, -208, 0],
		[END, 130, 0],
		[550, 400],
		[550, 464],
		[END, 734, 0],
	]),
	"less.ineq": flipped("greater.uteq"),
	"less.lseq": use("less.ineq"),
	"less.uteq": flipped("greater.ineq"),
	"less.eqls": use("less.uteq"),
	"less.inhy": flipped("greater.uthy"),
	"less.lshy": use("less.inhy"),
	"less.uthy": flipped("greater.inhy"),
	"less.hyls": use("less.uthy"),
	"less.inls": use("less"),
	"less.mdls": use("less"),
	"less.utls": use("less"),
}
const greater: Drawings = {
	"greater.brgr": flipped("less.lsbr"),
	"greater.lsgr": flipped("less.lsgr"),
	"greater.uteq": one(doubleArrow),
	"greater.eqgr": use("greater.uteq"),
	"greater.ineq": chevron,
	"greater.greq": use("greater.ineq"),
	"greater.uthy": one(singleArrow),
	"greater.hygr": use("greater.uthy"),
	"greater.inhy": one(tail),
	"greater.grhy": use("greater.inhy"),
	"greater.ingr": use("greater"),
	"greater.mdgr": use("greater"),
	"greater.utgr": use("greater"),
}

const equals: Drawings = {
	"equal.ineq": several(...bars(80, END)),
	"equal.mdeq": several(...bars(START, END)),
	"equal.uteq": several(...bars(START, 920)),
	"equal.intq": several(...three(80, END)),
	"equal.mdtq": several(...three(START, END)),
	"equal.uttq": several(...three(START, 920)),
	"exclam.ineq": {
		uses: [{ glyph: "exclam.logi", x: bangLeft }],
		parts: bars(500 + stub, END),
	},
	"exclam.intq": {
		uses: [{ glyph: "exclam.logi", x: bangLeft }],
		parts: three(500 + stub, END),
	},
	"exclam.mdeq": {
		uses: [{ glyph: "exclam.logi" }],
		parts: [...bars(START, 206), ...bars(794, END)],
	},
	"colon.mdeq": several(
		...bars(START, END),
		box([330, 670], [938, 1212]),
		box([330, 670], [-348, -74]),
	),
	"question.ineq": {
		...several(
			...fit(
				drawn("?"),
				[
					[70, 940],
					[0, TOP],
				],
				[
					[20, 700],
					[FLOAT, TOP + FLOAT],
				],
			).parts!,
			...bars(800, END),
		),
	},
	"numbersign.ineq": {
		parts: [
			[
				[110, 1004],
				[430, 1004],
				[430, UPPER[1]],
				[570, UPPER[1]],
				[570, 1004],
				[890, 1004],
				[890, UPPER[1]],
				[END, UPPER[1], 0],
				[END, UPPER[0], 0],
				[890, UPPER[0]],
				[890, LOWER[1]],
				[END, LOWER[1], 0],
				[END, LOWER[0], 0],
				[890, LOWER[0]],
				[890, -140],
				[570, -140],
				[570, LOWER[0]],
				[430, LOWER[0]],
				[430, -140],
				[110, -140],
				[110, LOWER[0]],
				[30, LOWER[0]],
				[30, LOWER[1]],
				[110, LOWER[1]],
				[110, UPPER[0]],
				[30, UPPER[0]],
				[30, UPPER[1]],
				[110, UPPER[1]],
			],
		],
		holes: [box([430, 570], [LOWER[1], UPPER[0]])],
	},
	"slash.ineq": several(
		slash,
		box([inSlash(LOWER[1]), END], LOWER, 0),
		box([inSlash(UPPER[1]), END], UPPER, 0),
	),
	"slash.uteq": several(
		slash,
		box([START, inSlash(LOWER[0])], LOWER, 0),
		box([START, inSlash(UPPER[0])], UPPER, 0),
	),
	"slash.mdeq": several(
		slash,
		box([START, END], LOWER, 0),
		box([START, END], UPPER, 0),
	),
	"backslash.ineq": flipped("slash.uteq"),
	"backslash.uteq": flipped("slash.ineq"),
	"backslash.mdeq": flipped("slash.mdeq"),
	"bar.ineq": {
		uses: [{ glyph: "bar" }],
		parts: bars(500, END),
	},
	"bar.uteq": flipped("bar.ineq"),
	"brokenbar.ineq": {
		uses: [{ glyph: "brokenbar" }],
		parts: bars(500, END),
	},
	"brokenbar.uteq": flipped("brokenbar.ineq"),
	// the upper bar of `=` starts at the foot of the caret
	"asciicircum.ineq": several(
		[
			[370, TOP],
			[630, TOP],
			[852, UPPER[1]],
			[END, UPPER[1], 0],
			[END, UPPER[0], 0],
			[650, UPPER[0]],
			[540, 680],
			[460, 680],
			[350, UPPER[0]],
			[20, UPPER[0]],
			[20, 650],
		],
		bar([80, END], LOWER),
	),
	"asciicircum.uteq": flipped("asciicircum.ineq"),
	"asciitilde.ineq": several(
		[
			[60, 454],
			[60, 954, 140],
			[590, 954, 90],
			[590, 714],
			[680, 714],
			[680, UPPER[1]],
			[END, UPPER[1], 0],
			[END, UPPER[0], 0],
			[940, UPPER[0]],
			[880, 454],
			[410, 454, 90],
			[410, 694],
			[320, 694],
			[320, 454],
		],
		bar([80, END], LOWER),
	),
	"asciitilde.uteq": several(
		[
			[START, UPPER[0], 0],
			[START, UPPER[1], 0],
			[60, UPPER[1]],
			[180, 954],
			[590, 954, 90],
			[590, 714],
			[680, 714],
			[680, 954],
			[940, 954],
			[940, 454, 140],
			[410, 454, 90],
			[410, 694],
			[320, 694],
			[320, UPPER[0]],
		],
		bar([START, 920], LOWER),
	),
}

/** The tilde, from the left end and to the right end of a wave. */
const waveStart: Shape = [
	[410, 430],
	[320, 430],
	[320, 160],
	[60, 160],
	[60, 704, 160],
	[590, 704, 100],
	[590, 434],
]
const waveIn: Shape = [
	[410, 430],
	[320, 430],
	[320, DASH[0]],
	[START, DASH[0], 0],
	[START, DASH[1], 0],
	[40, DASH[1]],
	[152, 704],
	[590, 704, 100],
	[590, 434],
]
const waveOut: Shape = [
	[680, 434],
	[680, DASH[1]],
	[END, DASH[1], 0],
	[END, DASH[0], 0],
	[960, DASH[0]],
	[848, 160],
	[410, 160, 100],
]
const waveEnd: Shape = [
	[680, 434],
	[680, 704],
	[940, 704],
	[940, 160, 160],
	[410, 160, 100],
]
const tildes: Drawings = {
	"asciitilde.intl": one([...waveStart, ...waveOut]),
	"asciitilde.mdtl": one([...waveIn, ...waveOut]),
	"asciitilde.uttl": one([...waveIn, ...waveEnd]),
	"asciitilde.inhy": use("asciitilde"),
	"asciitilde.uthy": use("asciitilde"),
	"asciitilde.l": widen(drawn("~"), 24, 0),
	"asciitilde.r": widen(drawn("~"), 0, 24),
	"asciitilde.w": widen(drawn("~"), 24, 24),
}

const dashes: Drawings = {
	"hyphen.inhy": several(dash(90, END)),
	"hyphen.mdhy": several(dash(START, END)),
	"hyphen.uthy": several(dash(START, 910)),
	"hyphen.half": several(box([500, END], DASH, 0)),
	"plus.mdhy": { uses: [{ glyph: "plus" }], parts: [dash(START, END)] },
	"plus.inhy": { uses: [{ glyph: "plus" }], parts: [dash(500, END)] },
	"plus.uthy": flipped("plus.inhy"),
	"exclam.lshy": {
		uses: [{ glyph: "exclam.logi", x: bangLeft }],
		parts: [dash(500 + stub, END)],
	},
	"bar.inhy": { uses: [{ glyph: "bar" }, { glyph: "hyphen.half" }] },
	"bar.uthy": flipped("bar.inhy"),
	"slash.inhy": { uses: [{ glyph: "slash" }, { glyph: "hyphen.half" }] },
	"slash.uthy": several(slash, box([START, 500], DASH, 0)),
	"backslash.inhy": flipped("slash.uthy"),
	"backslash.uthy": flipped("slash.inhy"),
	"braceleft.inhy": { uses: [{ glyph: "braceleft" }], parts: [dash(764, END)] },
	"braceright.uthy": flipped("braceleft.inhy"),
}

const joined = (character: string): Drawing =>
	every(drawn(character), (shape) =>
		shape.map(([x, y, cut]) =>
			x >= 880 ? [END, y, 0] : cut === undefined ? [x, y] : [x, y, cut],
		),
	)
const pairs: Drawings = {
	"parenleft.plpr": joined("("),
	"parenright.plpr": flipped("parenleft.plpr"),
	"bracketleft.blbr": joined("["),
	"bracketright.blbr": flipped("bracketleft.blbr"),
	// `</` and `/>`
	"slash.lsgr": use("slash"),
	"slash.ingr": use("slash"),
	"slash.utls": use("slash"),
	"quotedbl.inqu": use("quotedbl", 40),
	"quotedbl.utqu": use("quotedbl", -40),
}

/** Corners made of a bar or a slash with an underscore or a macron. */
const OVER = [912, 1222] as const
const corners: Drawings = {
	"underscore.half": several(box([500, END], [-350, -40], 0)),
	"macron.half": several(box([500, END], OVER, 0)),
	"bar.inun": several([
		[330, -350],
		[330, TOP],
		[670, TOP],
		[670, -40],
		[END, -40, 0],
		[END, -350, 0],
	]),
	"bar.utun": flipped("bar.inun"),
	"bar.inma": several([
		[330, BOTTOM],
		[330, OVER[1]],
		[END, OVER[1], 0],
		[END, OVER[0], 0],
		[670, OVER[0]],
		[670, BOTTOM],
	]),
	"bar.utma": flipped("bar.inma"),
	"slash.inun": { uses: [{ glyph: "slash" }, { glyph: "underscore.half" }] },
	"slash.utma": {
		uses: [{ glyph: "slash" }, { glyph: "macron.half", x: 1000, scaleX: -1 }],
	},
	"backslash.inma": flipped("slash.utma"),
	"backslash.utun": flipped("slash.inun"),
}

/** Punctuation centered on the operators. */
const floating: Drawings = {
	"period.logi": use("period", 0, FLOAT),
	"comma.logi": use("comma", 0, FLOAT),
	"exclam.logi": use("exclam", 0, FLOAT),
	"question.logi": use("question", 0, FLOAT),
	"colon.logi": {
		uses: [
			{ glyph: "period.logi" },
			{ glyph: "period", y: 2 * AXIS - 350 - FLOAT },
		],
	},
	"semicolon.logi": {
		uses: [
			{ glyph: "comma.logi" },
			{ glyph: "period", y: 2 * AXIS - 350 - FLOAT },
		],
	},
	"period.case": use("periodcentered", 0, 88),
	"colon.num": use("colon", 0, 88),
	"semicolon.num": use("semicolon", 0, 88),
}

export const connections: Drawings = {
	...less,
	...greater,
	...equals,
	...tildes,
	...dashes,
	...pairs,
	...corners,
	...floating,
}
