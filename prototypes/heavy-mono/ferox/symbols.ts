import type { Vertex } from "../geometry.ts"
import {
	AXIS,
	BOTTOM,
	box,
	CAP,
	drawn,
	type Drawing,
	type Drawings,
	fit,
	flip,
	map,
	mirror,
	one,
	outline,
	type Pair,
	several,
	type Shape,
	shift,
	together,
	TOP,
	use,
	X,
} from "./shapes.ts"

const currency: Drawings = {
	cent: one(
		outline("c").flatMap((vertex): Vertex[] => {
			const [x, y] = vertex
			if (x !== 940 || (y !== 0 && y !== X)) return [vertex]
			const end = y === 0 ? -230 : X + 230
			const stem: Vertex[] = [
				[440, y],
				[440, end],
				[760, end],
				[760, y],
			]
			return y === 0 ? [vertex, ...stem.toReversed()] : [...stem, vertex]
		}),
	),
	euro: one([
		[960, CAP],
		[160, CAP, 280],
		[160, 700],
		[10, 700],
		[10, 565],
		[160, 565],
		[160, 475],
		[10, 475],
		[10, 340],
		[160, 340],
		[160, 0, 280],
		[960, 0],
		[960, 250],
		[530, 250],
		[530, 340],
		[850, 340],
		[850, 475],
		[530, 475],
		[530, 565],
		[850, 565],
		[850, 700],
		[530, 700],
		[530, 790],
		[960, 790],
	]),
	sterling: one([
		[930, CAP],
		[180, CAP, 280],
		[180, 670],
		[40, 670],
		[40, 440],
		[180, 440],
		[180, 336],
		[40, 336],
		[40, 0],
		[960, 0],
		[960, 336],
		[560, 336],
		[560, 440],
		[830, 440],
		[830, 670],
		[560, 670],
		[560, 774],
		[930, 774],
	]),
	yen: one([
		[20, CAP],
		[20, 880],
		[240, 660],
		[60, 660],
		[60, 480],
		[300, 480],
		[300, 380],
		[60, 380],
		[60, 200],
		[300, 200],
		[300, 0],
		[700, 0],
		[700, 200],
		[940, 200],
		[940, 380],
		[700, 380],
		[700, 480],
		[940, 480],
		[940, 660],
		[760, 660],
		[980, 880],
		[980, CAP],
		[660, CAP],
		[660, 900],
		[520, 760],
		[480, 760],
		[340, 900],
		[340, CAP],
	]),
}

const smallC: Shape = [
	[704, 290],
	[246, 290, 130],
	[246, 750, 130],
	[704, 750],
	[704, 588],
	[480, 588],
	[480, 452],
	[704, 452],
]
const ring = box([0, 1000], [20, 1020], 290)
const inside = box([150, 850], [170, 870], 220)

const text: Drawings = {
	section: one(
		[
			[920, TOP],
			[80, TOP, 200],
			[80, 52],
			[590, 52],
			[590, -52],
			[80, -52],
			[80, BOTTOM],
			[920, BOTTOM, 200],
			[920, 820],
			[410, 820],
			[410, 924],
			[920, 924],
		],
		box([380, 620], [384, 488]),
	),
	paragraph: one([
		[960, CAP],
		[20, CAP, 300],
		[20, 400, 220],
		[330, 400],
		[330, 0],
		[592, 0],
		[592, 780],
		[696, 780],
		[696, 0],
		[960, 0],
	]),
	copyright: { parts: [ring], holes: [inside], islands: [smallC] },
	registered: {
		parts: [ring],
		holes: [inside, box([426, 536], [566, 650], 16)],
		islands: [
			[
				[256, 290],
				[256, 750],
				[700, 750, 100],
				[700, 530],
				[650, 480],
				[650, 460],
				[710, 400],
				[710, 290],
				[540, 290],
				[540, 340],
				[490, 390],
				[430, 390],
				[430, 290],
			],
		],
	},
	trademark: {
		parts: [
			[
				[10, CAP],
				[440, CAP],
				[440, 880],
				[312, 880],
				[312, 520],
				[138, 520],
				[138, 880],
				[10, 880],
			],
			[
				[490, 520],
				[490, CAP],
				[610, CAP],
				[720, 930],
				[760, 930],
				[870, CAP],
				[990, CAP],
				[990, 520],
				[850, 520],
				[850, 790],
				[790, 790],
				[790, 640],
				[690, 640],
				[690, 790],
				[630, 790],
				[630, 520],
			],
		],
		nip: 22,
	},
	ordfeminine: together(
		fit(
			drawn("a"),
			[
				[0, 1000],
				[0, X],
			],
			[
				[60, 940],
				[440, TOP],
			],
		),
		one(box([110, 890], [110, 336])),
	),
	ordmasculine: together(
		fit(
			drawn("o"),
			[
				[0, 1000],
				[0, X],
			],
			[
				[60, 940],
				[440, TOP],
			],
		),
		one(box([110, 890], [110, 336])),
	),
	degree: one(
		box([230, 770], [612, TOP], 160),
		box([440, 560], [822, 942], 20),
	),
	dagger: one([
		[340, TOP],
		[660, TOP],
		[660, 890],
		[940, 890],
		[940, 610],
		[660, 610],
		[660, -120],
		[340, -120],
		[340, 610],
		[60, 610],
		[60, 890],
		[340, 890],
	]),
	daggerdbl: one([
		[340, TOP],
		[660, TOP],
		[660, 930],
		[940, 930],
		[940, 680],
		[660, 680],
		[660, 352],
		[940, 352],
		[940, 102],
		[660, 102],
		[660, -120],
		[340, -120],
		[340, 102],
		[60, 102],
		[60, 352],
		[340, 352],
		[340, 680],
		[60, 680],
		[60, 930],
		[340, 930],
	]),
	lozenge: one(
		[
			[420, 1060],
			[580, 1060],
			[990, 570],
			[990, 450],
			[580, -40],
			[420, -40],
			[10, 450],
			[10, 570],
		],
		[
			[470, 680],
			[530, 680],
			[660, 530],
			[660, 490],
			[530, 340],
			[470, 340],
			[340, 490],
			[340, 530],
		],
	),
	brokenbar: several(
		box([330, 670], [BOTTOM, 358]),
		box([330, 670], [514, TOP]),
	),
	parallel: several(
		box([110, 440], [BOTTOM, TOP]),
		box([560, 890], [BOTTOM, TOP]),
	),
	leftDoubleParen: {
		parts: [0, 480].map((x) =>
			shift(
				[
					[480, TOP],
					[30, TOP, 280],
					[30, BOTTOM, 280],
					[480, BOTTOM],
					[480, -50],
					[310, -50, 90],
					[310, 922, 90],
					[480, 922],
				],
				x,
			),
		),
	},
	"parenleft.full.vert": one([
		[10, 60],
		[10, 560, 330],
		[990, 560, 330],
		[990, 60],
		[720, 60],
		[720, 220, 110],
		[280, 220, 110],
		[280, 60],
	]),
	guilsinglleft: one([
		[800, 820],
		[480, 820],
		[180, 490],
		[180, 374],
		[480, 44],
		[800, 44],
		[800, 130],
		[540, 404],
		[540, 460],
		[800, 734],
	]),
	guillemetleft: {
		parts: [0, 480].map((x) =>
			shift(
				[
					[490, 820],
					[260, 820],
					[20, 490],
					[20, 374],
					[260, 44],
					[490, 44],
					[490, 130],
					[300, 400],
					[300, 464],
					[490, 734],
				],
				x,
			),
		),
	},
}

const math: Drawings = {
	multiply: fit(
		{ parts: [outline("x")] },
		[
			[30, 970],
			[0, X],
		],
		[
			[90, 910],
			[32, 832],
		],
	),
	divide: several(
		box([60, 940], [312, 552]),
		box([325, 675], [656, 900]),
		box([325, 675], [-36, 208]),
	),
	minus: use("hyphen"),
	plusminus: several(
		[
			[340, 1020],
			[660, 1020],
			[660, 790],
			[940, 790],
			[940, 524],
			[660, 524],
			[660, 304],
			[340, 304],
			[340, 524],
			[60, 524],
			[60, 790],
			[340, 790],
		],
		box([60, 940], [-40, 200]),
	),
	notequal: {
		uses: [{ glyph: "equal" }],
		parts: [
			[
				[170, -180],
				[530, 1044],
				[830, 1044],
				[470, -180],
			],
		],
	},
	greaterequal: several(
		[
			[60, 1060],
			[400, 1060],
			[940, 760],
			[940, 604],
			[400, 304],
			[60, 304],
			[60, 440],
			[460, 660],
			[460, 704],
			[60, 924],
		],
		box([60, 940], [-40, 200]),
	),
}

/** A shaft and a chevron with flat ends. */
const arrow: Shape = [
	[20, 272],
	[20, 592],
	[450, 592],
	[240, 802],
	[240, 912],
	[540, 912],
	[980, 482],
	[980, 382],
	[540, -48],
	[240, -48],
	[240, 62],
	[450, 272],
]
const upright = (shape: Shape): Vertex[] =>
	map(shape, (x, y) => [500 - (y - AXIS), AXIS + (x - 500)])
const both: Shape = [
	[460, 582],
	[540, 582],
	[540, 862],
	[630, 862],
	[990, 482],
	[990, 382],
	[630, 2],
	[540, 2],
	[540, 282],
	[460, 282],
	[460, 2],
	[370, 2],
	[10, 382],
	[10, 482],
	[370, 862],
	[460, 862],
]

const upWhite: Shape = [
	[410, 1100],
	[590, 1100],
	[1000, 640],
	[1000, 440],
	[790, 440],
	[790, -80],
	[210, -80],
	[210, 440],
	[0, 440],
	[0, 640],
]
const upHole: Shape = [
	[430, 130],
	[430, 630],
	[370, 630],
	[470, 770],
	[530, 770],
	[630, 630],
	[570, 630],
	[570, 130],
]
const option: Drawing = several(
	[
		[10, CAP],
		[430, CAP],
		[750, 330],
		[990, 330],
		[990, 0],
		[530, 0],
		[210, 710],
		[10, 710],
	],
	box([640, 990], [710, CAP]),
)

const arrows: Drawings = {
	rightArrow: one(arrow),
	leftArrow: use("rightArrow", 1000, 0, { scaleX: -1 }),
	upArrow: one(upright(arrow)),
	downArrow: use("upArrow", 0, 2 * AXIS, { scaleY: -1 }),
	leftRightArrow: one(both),
	upDownArrow: one(upright(both)),
	southEastArrow: one([
		[70, 0],
		[70, 330],
		[390, 330],
		[70, 650],
		[70, X],
		[284, X],
		[600, 548],
		[600, X],
		[930, X],
		[930, 0],
	]),
	southWestArrow: use("southEastArrow", 1000, 0, { scaleX: -1 }),
	northEastArrow: use("southEastArrow", 0, X, { scaleY: -1 }),
	northWestArrow: use("southEastArrow", 1000, X, { angle: 180 }),
	upWhiteArrow: one(upWhite, upHole),
	pencil: use("upWhiteArrow"),
	optionKey: option,
	upWhiteArrow_optionKey: together(
		fit(
			one(upWhite, upHole),
			[
				[0, 1000],
				[-80, 1100],
			],
			[
				[60, 940],
				[460, 1280],
			],
		),
		fit(
			option,
			[
				[0, 1000],
				[0, CAP],
			],
			[
				[60, 940],
				[-320, 360],
			],
		),
	),
	blackNib: use("upWhiteArrow_optionKey"),
}

/** Round shapes are octagons here. */
const C = 264
const BOX = [-18, 882] as const
const disc = box([50, 950], BOX, C)
const HOLE: Pair = [182, 682]
const hollow = box([250, 750], HOLE, 146)
/** The left part of an octagon, up to `edge`. */
const arc: Shape = [
	[50, AXIS],
	[250, AXIS],
	[250, 182, 146],
	[750, 182, 146],
	[750, AXIS],
	[950, AXIS],
	[950, -18, C],
	[50, -18, C],
]
const quarter: Shape = [
	[50, AXIS],
	[250, AXIS],
	[250, 182, 146],
	[500, 182, 0],
	[500, -18, 0],
	[50, -18, C],
]
const half = box([50, 500], BOX, [C, C, 0, 0])
const triangle: Shape = [
	[0, -18],
	[0, 120],
	[400, 882],
	[600, 882],
	[1000, 120],
	[1000, -18],
]
const sideways: Shape = [
	[900, -68],
	[770, -68],
	[50, 340],
	[50, 524],
	[770, 932],
	[900, 932],
]

const shapes: Drawings = {
	blackCircle: one(disc),
	whiteCircle: one(disc, hollow),
	bullseye: {
		parts: [box([0, 1000], [-68, 932], 293)],
		holes: [box([150, 850], [82, 782], 205), box([445, 555], [377, 487], 20)],
		islands: [box([254, 746], [186, 678], 144)],
	},
	leftHalfBlackCircle: one(half),
	rightHalfBlackCircle: one(mirror(half)),
	leftHalfBlackWhiteCircle: one(disc, box([500, 750], HOLE, [0, 0, 146, 146])),
	rightHalfBlackWhiteCircle: one(disc, box([250, 500], HOLE, [146, 146, 0, 0])),
	lowerHalfBlackWhiteCircle: one(
		disc,
		box([250, 750], [AXIS, 682], [0, 146, 146, 0]),
	),
	upperHalfBlackWhiteCircle: one(
		disc,
		box([250, 750], [182, AXIS], [146, 0, 0, 146]),
	),
	upperRightBlackCircle: one(disc, [
		[250, 182, 146],
		[250, 682, 146],
		[500, 682, 0],
		[500, AXIS, 0],
		[750, AXIS, 0],
		[750, 182, 146],
	]),
	upperLeftWhiteCircle: one(disc, box([250, 500], [AXIS, 682], [0, 146, 0, 0])),
	lowerHalfArc: one(arc),
	upperHalfArc: one(flip(arc)),
	lowerLeftArc: one(quarter),
	lowerRightArc: one(mirror(quarter)),
	upperLeftArc: one(flip(quarter)),
	upperRightArc: one(mirror(flip(quarter))),
	whiteSquare: one(box([50, 950], BOX), box([260, 740], [192, 672])),
	whiteDiamond: one(
		[
			[430, 952],
			[570, 952],
			[1020, 502],
			[1020, 362],
			[570, -88],
			[430, -88],
			[-20, 362],
			[-20, 502],
		],
		[
			[472, 642],
			[528, 642],
			[710, 460],
			[710, 404],
			[528, 222],
			[472, 222],
			[290, 404],
			[290, 460],
		],
	),
	upBlackTriangle: one(triangle),
	upWhiteTriangle: one(triangle, [
		[330, 190],
		[330, 230],
		[466, 500],
		[534, 500],
		[670, 230],
		[670, 190],
	]),
	leftBlackTriangle: one(sideways),
	rightBlackTriangle: one(mirror(sideways)),
}

const small = (character: string, height: number, y: Pair): Drawing =>
	fit(
		drawn(character),
		[
			[0, 1000],
			[0, height],
		],
		[[60, 940], y],
	)
const stacked = (upper: Drawing, lower: Drawing) => together(upper, lower)
const L = [540, 1212] as const
const N = [-260, 420] as const

const node = (x: number, y: number): Drawing =>
	one(
		box([x, x + 400], [y, y + 400], 110),
		box([x + 145, x + 255], [y + 145, y + 255], 20),
	)
const icons: Drawings = {
	alternativekeysymbol: together(
		several(box([90, 310], [60, 860], 0), [
			[300, -60],
			[300, 190],
			[650, 380],
			[650, 540, 0],
			[890, 540, 0],
			[890, 240],
		]),
		node(0, 800),
		node(0, -280),
		node(570, 500),
	),
	uni16A0: use("alternativekeysymbol"),
	lnSquare: stacked(small("l", TOP, L), small("n", X, N)),
	uniE0A1: use("lnSquare"),
	lineFeedControl: stacked(small("l", TOP, L), small("f", TOP, N)),
	newlineControl: stacked(small("n", X, L), small("l", TOP, N)),
	lock: {
		parts: [
			box([40, 960], [-160, 610]),
			[
				[170, 560, 0],
				[170, TOP, 220],
				[830, TOP, 220],
				[830, 560, 0],
				[570, 560, 0],
				[570, 890],
				[430, 890],
				[430, 560, 0],
			],
		],
		holes: [
			[
				[440, 30],
				[440, 210],
				[400, 250],
				[400, 420],
				[600, 420],
				[600, 250],
				[560, 210],
				[560, 30],
			],
		],
	},
	uniE0A2: use("lock"),
	keyboard: {
		parts: [box([0, 1000], [-116, X + 116])],
		holes: [
			...[90, 390, 690].map((x) => box([x, x + 220], [660, 860], 20)),
			...[90, 390, 690].map((x) => box([x, x + 220], [360, 560], 20)),
			box([200, 800], [20, 240], 20),
		],
	},
	blackFlag: one([
		[60, BOTTOM],
		[60, TOP],
		[330, TOP],
		[980, 830],
		[980, 670],
		[330, 350],
		[330, BOTTOM],
	]),
	U1F37A: {
		parts: [
			// the glass, its handle and the foam
			box([60, 740], [-300, 640], 40),
			[
				[700, 560],
				[1080, 560, 120],
				[1080, -160, 120],
				[700, -160],
				[700, 20],
				[900, 20, 50],
				[900, 380, 50],
				[700, 380],
			],
			[
				[-60, 600],
				[-60, 980, 110],
				[120, 980],
				[120, 1240, 110],
				[580, 1240, 110],
				[580, 1080],
				[860, 1080, 110],
				[860, 600],
			],
		],
		holes: [box([240, 340], [-120, 460], 16), box([460, 560], [-120, 460], 16)],
	},
	".notdef": one(
		box([60, 940], [0, CAP]),
		fit(
			{ parts: [outline("X")] },
			[
				[30, 970],
				[0, CAP],
			],
			[
				[230, 770],
				[200, 840],
			],
		).parts![0]!,
	),
}

export const symbols: Drawings = {
	...currency,
	...text,
	...math,
	...arrows,
	...shapes,
	...icons,
	lessequal: use("greaterequal", 1000, 0, { scaleX: -1 }),
	guilsinglright: use("guilsinglleft", 1000, 0, { scaleX: -1 }),
	guillemetright: use("guillemetleft", 1000, 0, { scaleX: -1 }),
	rightDoubleParen: use("leftDoubleParen", 1000, 0, { scaleX: -1 }),
	"parenright.full": use("parenright"),
	exclamdown: use("exclam", 1000, X, { angle: 180 }),
	questiondown: use("question", 1000, X, { angle: 180 }),
	quotesinglbase: use("quoteright", 0, -812),
	quotedblbase: use("quotedblright", 0, -840),
	questiongreek: use("semicolon"),
	anoteleia: use("periodcentered"),
	"periodcentered.loclCAT": use("periodcentered", 0, 88),
}
