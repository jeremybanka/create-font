import {
	box,
	CAP,
	drawn,
	type Drawing,
	type Drawings,
	every,
	map,
	one,
	outline,
	type Shape,
	TOP,
	turn,
	use,
	type Pair,
	widen,
	X,
} from "./shapes.ts"
import type { Vertex } from "../geometry.ts"

/** The three arms of `E` and the slots between them. */
interface Arms {
	readonly height: number
	readonly low: Pair
	readonly high: Pair
}
const capital: Arms = { height: CAP, low: [268, 386], high: [654, 772] }
/** Theia's `æ` and `œ` are small capitals. */
const small: Arms = { height: X, low: [220, 322], high: [542, 644] }

const arms = (stem: number, { height, low, high }: Arms): Vertex[] => [
	[970, height],
	[970, high[1]],
	[stem, high[1]],
	[stem, high[0]],
	[940, high[0]],
	[940, low[1]],
	[stem, low[1]],
	[stem, low[0]],
	[970, low[0]],
	[970, 0],
]
const ae = (at: Arms): Drawing =>
	one(
		[
			[20, 0],
			[20, at.height, 280],
			...arms(690, at),
			[390, 0],
			[390, at.height * 0.2],
			[286, at.height * 0.2],
			[286, 0],
		],
		box([286, 390], [at.height * 0.45, at.height * 0.7]),
	)
const oe = (at: Arms): Drawing =>
	one(
		[[20, 0, 280], [20, at.height, 280], ...arms(720, at)],
		box([310, 420], [at.low[0], at.high[1]]),
	)

/** An `O` whose slot is cut by a slash that also shows at two corners. */
function slashed(height: number): Drawing {
	const h = height / CAP
	const middle = height / 2
	const nub: Shape = [
		[650, height - 60],
		[800, height + 140],
		[1000, height + 140],
		[1000, height + 70],
		[850, height - 130],
	]
	const half: Shape = [
		[340, middle - 80 * h],
		[340, height - 250 * h],
		[570, height - 250 * h],
		[570, height - 294 * h],
		[390, middle - 80 * h],
	]
	return {
		parts: [box([30, 970], [0, height], 320), nub, turn(nub, middle)],
		holes: [half, turn(half, middle)],
	}
}

const crossed = (y: Pair, x: Pair = [330, 1000]): Shape => box(x, y)
/** A slash through a letter, to beyond its top and bottom. */
const across = (height: number): Shape => [
	[160, -140],
	[620, height + 140],
	[890, height + 140],
	[430, -140],
]

/** `d` with room for the caron on its right. */
const narrowD = every(
	{ parts: [outline("d")], holes: [box([420, 580], [224, 640])] },
	(shape) =>
		map(shape, (x, y) => [
			x <= 420
				? 20 + ((x - 80) * 300) / 340
				: x < 580
					? 320 + ((x - 420) * 110) / 160
					: 430 + ((x - 580) * 300) / 340,
			y,
		]),
)
export const caron: Shape = box([800, 990], [760, TOP])

const latin: Drawings = {
	AE: ae(capital),
	OE: oe(capital),
	ae: ae(small),
	oe: oe(small),
	Oslash: slashed(CAP),
	oslash: slashed(X),
	Eng: one([
		[80, 0],
		[80, CAP],
		[350, CAP],
		[510, 670],
		[620, 670],
		[620, CAP],
		[920, CAP],
		[920, -280, 240],
		[440, -280],
		[440, -50],
		[620, -50],
		[620, 70],
		[490, 370],
		[380, 370],
		[380, 0],
	]),
	eng: one([
		[80, 0],
		[80, X],
		[420, X],
		[420, 764],
		[486, 764, 0],
		[586, X, 0],
		[920, X],
		[920, -280, 240],
		[440, -280],
		[440, -50],
		[580, -50],
		[580, 514],
		[420, 514],
		[420, 0],
	]),
	Hbar: one(
		[
			[80, 0],
			[80, CAP],
			[420, CAP],
			[420, 834],
			[580, 834],
			[580, CAP],
			[920, CAP],
			[920, 0],
			[580, 0],
			[580, 206],
			[420, 206],
			[420, 0],
		],
		box([420, 580], [468, 572]),
	),
	hbar: {
		uses: [{ glyph: "h" }],
		parts: [crossed([940, 1070], [0, 720])],
	},
	dcroat: {
		uses: [{ glyph: "d" }],
		parts: [crossed([940, 1070], [270, 1000])],
	},
	eth: use("dcroat"),
	Eth: one(
		[
			[170, 0],
			[170, 410],
			[10, 410],
			[10, 630],
			[170, 630],
			[170, CAP],
			[970, CAP, 320],
			[970, 0, 320],
		],
		[
			[480, 250],
			[480, 410],
			[570, 410],
			[570, 630],
			[480, 630],
			[480, 790],
			[670, 790],
			[670, 250],
		],
	),
	Tbar: { uses: [{ glyph: "T" }], parts: [box([120, 880], [330, 580])] },
	tbar: one([
		[260, 336],
		[60, 336],
		[60, 536],
		[260, 536],
		[260, 640],
		[30, 640],
		[30, X],
		[260, X],
		[260, CAP],
		[620, CAP],
		[620, X],
		[947, X],
		[947, 640],
		[620, 640],
		[620, 536],
		[900, 536],
		[900, 336],
		[620, 336],
		[620, 236],
		[947, 236],
		[947, 0],
		[260, 0, 200],
	]),
	Estroke: { uses: [{ glyph: "E" }], parts: [across(CAP)] },
	estroke: { uses: [{ glyph: "e" }], parts: [across(X)] },
	Sobliquestroke: { uses: [{ glyph: "S" }], parts: [across(CAP)] },
	sobliquestroke: { uses: [{ glyph: "s" }], parts: [across(X)] },
	Lslash: {
		parts: [
			[
				[190, 0],
				[190, CAP],
				[550, CAP],
				[550, 350],
				[960, 350],
				[960, 0],
			],
			[
				[20, 390],
				[20, 610],
				[800, 850],
				[800, 630],
			],
		],
	},
	lslash: {
		uses: [{ glyph: "l" }],
		parts: [
			[
				[50, 420],
				[50, 640],
				[950, 850],
				[950, 630],
			],
		],
	},
	Thorn: one(
		[
			[80, 0],
			[80, CAP],
			[448, CAP],
			[448, 880],
			[950, 880, 240],
			[950, 160, 240],
			[448, 160],
			[448, 0],
		],
		box([448, 600], [410, 630]),
	),
	thorn: one(
		[
			[80, TOP],
			[80, -280],
			[420, -280],
			[420, 100],
			[486, 100, 0],
			[586, 0, 0],
			[920, 0],
			[920, X],
			[586, X, 0],
			[486, 764, 0],
			[420, 764],
			[420, TOP],
		],
		box([420, 580], [224, 640]),
	),
	germandbls: one([
		[80, 0],
		[80, TOP, 280],
		[900, TOP, 200],
		[900, 700],
		[820, 620],
		[820, 590],
		[950, 460],
		[950, 0, 200],
		[484, 0],
		[484, 224],
		[600, 224],
		[600, 380],
		[484, 380],
		[484, 730],
		[570, 730],
		[570, 870],
		[380, 870],
		[380, 0],
	]),
	Germandbls: one([
		[80, 0],
		[80, CAP],
		[900, CAP],
		[900, 830],
		[720, 650],
		[950, 650, 160],
		[950, 0, 200],
		[484, 0],
		[484, 224],
		[600, 224],
		[600, 400],
		[484, 400],
		[484, 620],
		[580, 716],
		[580, 772],
		[380, 772],
		[380, 0],
	]),
	longs: one([
		[260, 0],
		[260, X, 0],
		[548, TOP, 0],
		[960, TOP],
		[960, 870],
		[620, 870],
		[620, 0],
	]),
	idotless: { parts: [outline("i")] },
	// `j` and `y` stand on the foot of `g`, mirrored
	jdotless: one([
		[95, 864],
		[875, 864],
		[875, 220, 0],
		[789, 134, 0],
		[789, 98, 0],
		[945, -58, 0],
		[945, -280],
		[95, -280],
		[95, -50],
		[515, -50, 70],
		[515, 544],
		[95, 544],
	]),
	y: one([
		[80, 864],
		[420, 864],
		[420, 350],
		[585, 350, 90],
		[585, 864],
		[945, 864],
		[945, 220, 0],
		[859, 134, 0],
		[859, 98, 0],
		[945, 12, 0],
		[945, -280],
		[80, -280],
		[80, -50],
		[620, -50],
		[620, 54],
		[80, 54],
	]),
	i: { uses: [{ glyph: "idotless" }, { glyph: "dotaccentcomb" }] },
	j: { uses: [{ glyph: "jdotless" }, { glyph: "dotaccentcomb", x: 195 }] },
	dcaron: { ...narrowD, parts: [...narrowD.parts!, caron] },
}

const greek: Drawings = {
	Gamma: one([
		[90, 0],
		[90, CAP],
		[930, CAP],
		[930, 720],
		[458, 720],
		[458, 0],
	]),
	Delta: one(
		[
			[20, 0],
			[20, 250],
			[320, CAP],
			[680, CAP],
			[980, 250],
			[980, 0],
		],
		[
			[370, 250],
			[370, 330],
			[470, 610],
			[530, 610],
			[630, 330],
			[630, 250],
		],
	),
	Theta: one(
		box([30, 970], [0, CAP], 320),
		box([350, 650], [676, 790]),
		box([350, 650], [250, 364]),
	),
	Lambda: one([
		[60, 0],
		[60, CAP, 320],
		[940, CAP, 320],
		[940, 0],
		[580, 0],
		[580, 700],
		[420, 700],
		[420, 0],
	]),
	Xi: {
		parts: [
			box([60, 940], [0, 277]),
			box([130, 870], [381, 659]),
			box([60, 940], [763, CAP]),
		],
	},
	Pi: one([
		[80, 0],
		[80, CAP],
		[920, CAP],
		[920, 0],
		[580, 0],
		[580, 700],
		[420, 700],
		[420, 0],
	]),
	Sigma: one([
		[50, CAP],
		[940, CAP],
		[940, 772],
		[560, 772],
		[700, 560],
		[700, 480],
		[560, 268],
		[940, 268],
		[940, 0],
		[50, 0],
		[50, 260],
		[290, 500],
		[290, 540],
		[50, 780],
	]),
	Phi: one(
		[
			[340, 0],
			[340, 110],
			[20, 110, 240],
			[20, 930, 240],
			[340, 930],
			[340, CAP],
			[660, CAP],
			[660, 930],
			[980, 930, 240],
			[980, 110, 240],
			[660, 110],
			[660, 0],
		],
		box([256, 350], [350, 690]),
		box([650, 744], [350, 690]),
	),
	Psi: one([
		[30, CAP],
		[30, 240, 260],
		[330, 240],
		[330, 0],
		[670, 0],
		[670, 240],
		[970, 240, 260],
		[970, CAP],
		[734, CAP],
		[734, 540],
		[642, 540],
		[642, CAP],
		[358, CAP],
		[358, 540],
		[266, 540],
		[266, CAP],
	]),
	Omega: one([
		[40, 0],
		[40, 240],
		[190, 240],
		[190, 310],
		[40, 460],
		[40, CAP, 320],
		[960, CAP, 320],
		[960, 460],
		[810, 310],
		[810, 240],
		[960, 240],
		[960, 0],
		[552, 0],
		[552, 400],
		[590, 438],
		[590, 770],
		[410, 770],
		[410, 438],
		[448, 400],
		[448, 0],
	]),
	alpha: one(
		[
			[30, 0, 240],
			[30, X, 240],
			[380, X, 0],
			[480, 764, 0],
			[546, 764],
			[546, X],
			[880, X],
			[880, 224],
			[970, 224],
			[970, 0],
			[600, 0],
			[600, 60],
			[560, 100, 0],
			[480, 100, 0],
			[380, 0, 0],
		],
		box([370, 530], [224, 640]),
	),
	epsilon: one([
		[930, X],
		[50, X, 200],
		[50, 520],
		[120, 450],
		[120, 414],
		[50, 344],
		[50, 0, 200],
		[940, 0],
		[940, 224],
		[410, 224],
		[410, 328],
		[800, 328],
		[800, 536],
		[410, 536],
		[410, 640],
		[930, 640],
	]),
	theta: one(
		box([50, 950], [0, TOP], 280),
		box([400, 600], [240, 464]),
		box([400, 600], [688, 912]),
	),
	iota: use("idotless"),
	kappa: one(map(outline("k"), (x, y) => [x, Math.min(y, X)])),
	lambda: one([
		[50, TOP],
		[430, TOP],
		[970, 230],
		[970, 0],
		[690, 0],
		[490, 380],
		[340, 0],
		[20, 0],
		[20, 70],
		[310, 720],
		[210, 890],
		[50, 890],
	]),
	pi: one([
		[30, X],
		[970, X],
		[970, 600],
		[870, 600],
		[870, 240],
		[970, 240],
		[970, 0],
		[550, 0, 160],
		[550, 600],
		[446, 600],
		[446, 0],
		[110, 0],
		[110, 600],
		[30, 600],
	]),
	rho: one(
		[
			[70, X, 280],
			[70, -280],
			[430, -280],
			[430, 0],
			[950, 0, 280],
			[950, X, 280],
		],
		box([430, 590], [224, 640]),
	),
	sigmafinal: one([
		[940, X],
		[50, X, 320],
		[50, 0, 200],
		[570, 0],
		[570, -60],
		[370, -60],
		[370, -280],
		[950, -280, 200],
		[950, 240, 200],
		[420, 240],
		[420, 600],
		[940, 600],
	]),
}

/** The wide capitals, with more room on the side of a narrow neighbor. */
const EXTRA = 24
const wide = Object.fromEntries(
	["A", "C", "D", "G", "H", "M", "N", "O", "Q", "W"].flatMap((letter) => [
		[`${letter}.l`, widen(drawn(letter), EXTRA, 0)],
		[`${letter}.r`, widen(drawn(letter), 0, EXTRA)],
		[`${letter}.w`, widen(drawn(letter), EXTRA, EXTRA)],
	]),
)

/** Theia's unfinished `www`, joined at the tops of the stems. */
const w = outline("w")
const joinRight = (shape: Shape): Vertex[] =>
	shape.flatMap((vertex): Vertex[] =>
		vertex[0] === 970 && vertex[1] === X
			? [
					[1010, X, 0],
					[1010, 600, 0],
					[970, 600],
				]
			: [vertex],
	)
const joinLeft = (shape: Shape): Vertex[] =>
	shape.flatMap((vertex): Vertex[] =>
		vertex[0] === 65 && vertex[1] === X
			? [
					[65, 600],
					[-10, 600, 0],
					[-10, X, 0],
				]
			: [vertex],
	)

export const letters: Drawings = {
	...latin,
	...greek,
	...wide,
	"n.w": use("n"),
	"w.inw": one(joinRight(w)),
	"w.mdw": one(joinLeft(joinRight(w))),
	"w.utw": one(joinLeft(w)),
}
