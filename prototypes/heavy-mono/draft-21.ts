import { asterisk } from "./draft-19.ts"
import { draft20 } from "./draft-20.ts"
import type { Draft, Mark, Vertex } from "./geometry.ts"

const CAP = 1040
const TOP = 1152

type Moves = readonly (readonly [from: number, to: number])[]

/** Moves the edges of a character, by their position in draft 20. */
function move(character: string, xs: Moves, ys: Moves = []): Mark {
	const mark = draft20.marks![character]!
	const to = (moves: Moves, at: number) =>
		moves.find(([from]) => from === at)?.[1] ?? at
	const shift = (shapes: readonly (readonly Vertex[])[] = []) =>
		shapes.map((shape) =>
			shape.map(([x, y, cut]): Vertex =>
				cut === undefined
					? [to(xs, x), to(ys, y)]
					: [to(xs, x), to(ys, y), cut],
			),
		)
	return {
		parts: shift(mark.parts),
		holes: shift(mark.holes),
		islands: shift(mark.islands),
	}
}
const box = (
	[left, right]: readonly [number, number],
	[bottom, top]: readonly [number, number],
	cut?: number,
): Vertex[] =>
	(
		[
			[left, bottom],
			[left, top],
			[right, top],
			[right, bottom],
		] as const
	).map(([x, y]): Vertex => (cut === undefined ? [x, y] : [x, y, cut]))
const turn = (vertices: readonly Vertex[], height: number) =>
	vertices.map(([x, y, cut]): Vertex =>
		cut === undefined ? [1000 - x, height - y] : [1000 - x, height - y, cut],
	)

/** Single stems were 400 thick, and those of the small letters are 368. */
const stem: Moves = [
	[300, 316],
	[700, 684],
]
/** Ends the tall slot a little sooner. */
const slot: Moves = [
	[224, 250],
	[816, 790],
]
const arms: Moves = [
	[277, 268],
	[381, 386],
	[659, 654],
	[763, 772],
]

const notchN: Vertex[] = [
	[80, 0],
	[80, CAP],
	[350, CAP],
	[510, 670],
	[620, 670],
	[620, CAP],
]
const corner = (left: number, right: number): Vertex[] => [
	[left, TOP],
	[right, TOP],
	[right, 560],
	[right - 260, 560],
	[right - 260, 882],
	[left, 882],
]
const closing = [corner(20, 440), corner(520, 940)]

const capitals: Readonly<Record<string, Mark>> = {
	B: move("B", [
		[420, 400],
		[640, 660],
		[660, 680],
	]),
	C: move(
		"C",
		[],
		[
			[380, 360],
			[660, 680],
		],
	),
	D: move("D", [], slot),
	E: move("E", [[460, 430]], arms),
	F: move("F", [[480, 448]], [...arms, [350, 360]]),
	H: move(
		"H",
		[],
		[
			[690, 665],
			[350, 375],
		],
	),
	I: move("I", stem),
	// one straight right side, without the end of the slab beyond the stem
	J: {
		parts: [
			[
				[70, CAP],
				[920, CAP],
				[920, 0, 320],
				[70, 0],
				[70, 320],
				[552, 320, 90],
				[552, 720],
				[70, 720],
			],
		],
	},
	L: move("L", [
		[490, 458],
		[920, 940],
	]),
	M: move("M", [
		[40, 65],
		[960, 935],
		[316, 320],
		[684, 680],
		[420, 424],
		[580, 576],
	]),
	N: { parts: [[...notchN, ...turn(notchN, CAP)]] },
	O: move("O", [], slot),
	P: move("P", [[480, 448]]),
	Q: move("Q", [], slot),
	R: move(
		"R",
		[
			[420, 410],
			[620, 640],
		],
		[
			[600, 590],
			[760, 780],
			[80, 110],
			[220, 270],
		],
	),
	T: move("T", stem, [[700, 720]]),
	X: {
		parts: [
			[
				[30, 0],
				[30, 270],
				[260, 500],
				[260, 540],
				[30, 770],
				[30, CAP],
				[260, CAP],
				[480, 820],
				[520, 820],
				[740, CAP],
				[970, CAP],
				[970, 770],
				[740, 540],
				[740, 500],
				[970, 270],
				[970, 0],
				[740, 0],
				[520, 220],
				[480, 220],
				[260, 0],
			],
		],
	},
	Z: move(
		"Z",
		[
			[527, 497],
			[473, 503],
		],
		[
			[340, 310],
			[700, 730],
		],
	),
}

const digits: Readonly<Record<string, Mark>> = {
	0: move(
		"0",
		[
			[310, 336],
			[690, 664],
			[386, 402],
			[614, 598],
		],
		[
			[264, 300],
			[776, 740],
			[340, 366],
			[700, 674],
		],
	),
	1: move("1", [
		[80, 95],
		[90, 105],
		[320, 351],
		[330, 345],
		[720, 719],
		[940, 945],
	]),
	4: {
		parts: move("4", [
			[470, 490],
			[980, 970],
		]).parts,
		holes: [
			[
				[290, 490],
				[290, 520],
				[460, 690],
				[500, 690],
				[500, 490],
			],
		],
	},
}

const marks: Readonly<Record<string, Mark>> = {
	"(": move("(", [[550, 510]]),
	")": move(")", [[450, 490]]),
	"[": move("[", [[600, 568]]),
	"]": move("]", [[400, 432]]),
	"/": move("/", [
		[560, 590],
		[440, 410],
	]),
	"\\": move("\\", [
		[440, 410],
		[560, 590],
	]),
	"*": { parts: [asterisk(140)] },
	"=": { parts: [box([80, 920], [30, 350]), box([80, 920], [514, 834])] },
	_: { parts: [box([0, 1000], [-350, -40], 0)] },
	"…": {
		parts: [
			box([32, 300], [0, 300]),
			box([366, 634], [0, 300]),
			box([700, 968], [0, 300]),
		],
	},
	"•": { parts: [box([150, 850], [82, 782], 215)] },
	"“": { parts: closing.map((part) => turn(part, TOP + 560)) },
	"”": { parts: closing },
	"#": move("#", [
		[10, 30],
		[990, 970],
	]),
	"~": move("~", [
		[30, 60],
		[970, 940],
		[300, 320],
		[700, 680],
		[404, 410],
		[596, 590],
	]),
	"@": move(
		"@",
		[
			[256, 276],
			[724, 704],
		],
		[
			[146, 166],
			[844, 824],
		],
	),
	"%": {
		parts: [
			box([20, 500], [672, TOP], 140),
			box([500, 980], [-140, 340], 140),
			[
				[20, -58],
				[20, 322],
				[980, 1070],
				[980, 690],
			],
		],
		holes: [box([218, 302], [870, 954], 20), box([698, 782], [58, 142], 20)],
	},
}

/** Draft 20 with the weight and spacing of the small letters. */
export const draft21: Draft = {
	...draft20,
	marks: { ...draft20.marks, ...capitals, ...digits, ...marks },
}
