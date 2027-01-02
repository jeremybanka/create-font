import { draft18 } from "./draft-18.ts"
import type { Draft, Mark, Vertex } from "./geometry.ts"

const TOP = 1152
const X = 864
const BOTTOM = -280
/** The two lines the openings of the letters are on. */
const FLOOR = 350
const CEILING = 514
/** Bottom of `!` and `?`, one slot above their dots. */
const STEM = FLOOR + 104

const box = (
	[left, right]: readonly [number, number],
	[bottom, top]: readonly [number, number],
	cut?: number,
): Vertex[] =>
	[
		[left, bottom],
		[left, top],
		[right, top],
		[right, bottom],
	].map(([x, y]): Vertex => (cut === undefined ? [x!, y!] : [x!, y!, cut]))
const map = (
	vertices: readonly Vertex[],
	to: (x: number, y: number) => readonly [number, number],
): Vertex[] =>
	vertices.map(([x, y, cut]) =>
		cut === undefined ? to(x, y) : [...to(x, y), cut],
	)
const mirror = (vertices: readonly Vertex[]) =>
	map(vertices, (x, y) => [1000 - x, y])
const turn = (vertices: readonly Vertex[], height: number) =>
	map(vertices, (x, y) => [1000 - x, height - y])
/** Adds the bottom half to the top half of a shape, listed from top to middle. */
const reflect = (vertices: readonly Vertex[], height: number) => [
	...vertices,
	...map(vertices, (x, y) => [x, height - y]).toReversed(),
]

const DOT = [310, 690] as const
const low = box(DOT, [0, FLOOR])
const high = box(DOT, [CEILING, X])

/** The square corner that Theia uses for a comma and for closing quotes. */
const corner = (
	left: number,
	right: number,
	top: number,
	bottom: number,
	[stem, bar]: readonly [number, number],
): Vertex[] => [
	[left, top],
	[right, top],
	[right, bottom],
	[right - stem, bottom],
	[right - stem, top - bar],
	[left, top - bar],
]
const comma = corner(170, 740, FLOOR, BOTTOM, [370, 310])
const quote = corner(210, 790, TOP, 532, [370, 300])
const quotes = [
	corner(20, 460, TOP, 560, [270, 270]),
	corner(540, 980, TOP, 560, [270, 270]),
]

const less: Vertex[] = [
	[940, X],
	[452, X],
	[60, 472],
	[60, 392],
	[452, 0],
	[940, 0],
	[940, 70],
	[610, 400],
	[610, 464],
	[940, 794],
]
const slash: Vertex[] = [
	[20, BOTTOM],
	[560, TOP],
	[980, TOP],
	[440, BOTTOM],
]
const parenthesis: Vertex[] = [
	[900, TOP],
	[130, TOP, 400],
	[130, BOTTOM, 400],
	[900, BOTTOM],
	[900, 20],
	[550, 20, 160],
	[550, 852, 160],
	[900, 852],
]
const bracket: Vertex[] = [
	[880, TOP],
	[200, TOP],
	[200, BOTTOM],
	[880, BOTTOM],
	[880, 20],
	[600, 20],
	[600, 852],
	[880, 852],
]
const brace: Vertex[] = [
	...reflect(
		[
			[200, TOP, 160],
			[200, 896],
			[300, 796],
			[300, 746],
			[30, 476],
		],
		TOP + BOTTOM,
	),
	...reflect(
		[
			[930, TOP],
			[930, 872],
			[660, 872],
			[660, 612],
			[520, 472],
		],
		TOP + BOTTOM,
	).toReversed(),
]

/** Five equal arms, with a flat between each pair. */
export const asterisk = (half: number): Vertex[] => {
	const [cx, cy, reach] = [500, 620, 470]
	const at = (angle: number, along: number, across: number): Vertex => [
		Math.round(cx + along * Math.sin(angle) + across * Math.cos(angle)),
		Math.round(cy + along * Math.cos(angle) - across * Math.sin(angle)),
	]
	return [0, 1, 2, 3, 4].flatMap((arm) => {
		const angle = (arm * 2 * Math.PI) / 5
		return [
			at(angle, reach, -half),
			at(angle, reach, half),
			at(angle, half / Math.tan(Math.PI / 5), half),
		]
	})
}

const s = draft18.outlines["s"]!
/** `s` with a short stem above and below. */
const dollar: Mark = {
	parts: [
		s.flatMap((vertex, index): Vertex[] => {
			const next = s[(index + 1) % s.length]!
			const y = vertex[1]
			if (y !== next[1] || (y !== 0 && y !== X)) return [vertex]
			const [from, to] = vertex[0] < next[0] ? [330, 670] : [670, 330]
			const end = y === 0 ? -230 : X + 230
			return [vertex, [from, y], [from, end], [to, end], [to, y]]
		}),
	],
}

const marks: Readonly<Record<string, Mark>> = {
	".": { parts: [low] },
	",": { parts: [comma] },
	":": { parts: [low, high] },
	";": { parts: [comma, high] },
	"!": { parts: [low, box(DOT, [STEM, TOP])] },
	"?": {
		parts: [
			low,
			[
				[70, 850],
				[70, TOP],
				[940, TOP, 240],
				[940, STEM, 240],
				[310, STEM],
				[310, 746],
				[560, 746],
				[560, 850],
			],
		],
	},
	"'": { parts: [box(DOT, [560, TOP])] },
	'"': { parts: [box([100, 440], [560, TOP]), box([560, 900], [560, TOP])] },
	"‘": { parts: [turn(quote, TOP + 532)] },
	"’": { parts: [quote] },
	"“": { parts: quotes.map((part) => turn(part, TOP + 560)) },
	"”": { parts: quotes },
	"-": { parts: [box([90, 910], [272, 592])] },
	"–": { parts: [box([0, 1000], [272, 592], 0)] },
	"—": { parts: [box([0, 1000], [272, 592], 0)] },
	_: { parts: [box([0, 1000], [-320, -60], 0)] },
	"…": {
		parts: [
			[20, 300],
			[360, 640],
			[700, 980],
		].map(([left, right]) => box([left!, right!], [0, 300])),
	},
	"·": { parts: [box(DOT, [257, 607])] },
	"•": { parts: [box([110, 890], [42, 822], 240)] },
	"(": { parts: [parenthesis] },
	")": { parts: [mirror(parenthesis)] },
	"[": { parts: [bracket] },
	"]": { parts: [mirror(bracket)] },
	"{": { parts: [brace] },
	"}": { parts: [mirror(brace)] },
	"<": { parts: [less] },
	">": { parts: [mirror(less)] },
	"/": { parts: [slash] },
	"\\": { parts: [mirror(slash)] },
	"|": { parts: [box([330, 670], [BOTTOM, TOP])] },
	"+": {
		parts: [
			[
				[340, X],
				[660, X],
				[660, 592],
				[940, 592],
				[940, 272],
				[660, 272],
				[660, 0],
				[340, 0],
				[340, 272],
				[60, 272],
				[60, 592],
				[340, 592],
			],
		],
	},
	"=": { parts: [box([80, 920], [50, FLOOR]), box([80, 920], [CEILING, 814])] },
	"~": {
		parts: [
			[
				[30, 160],
				[30, 704, 160],
				[596, 704, 100],
				[596, 434],
				[700, 434],
				[700, 704],
				[970, 704],
				[970, 160, 160],
				[404, 160, 100],
				[404, 430],
				[300, 430],
				[300, 160],
			],
		],
	},
	"^": {
		parts: [
			[
				[370, TOP],
				[630, TOP],
				[980, 650],
				[980, 460],
				[680, 460],
				[540, 670],
				[460, 670],
				[320, 460],
				[20, 460],
				[20, 650],
			],
		],
	},
	"`": {
		parts: [
			[
				[130, TOP],
				[560, TOP],
				[870, 700],
				[440, 700],
			],
		],
	},
	"*": { parts: [asterisk(160)] },
	"#": {
		parts: [
			[
				[110, 1000],
				[430, 1000],
				[430, 760],
				[570, 760],
				[570, 1000],
				[890, 1000],
				[890, 760],
				[990, 760],
				[990, 520],
				[890, 520],
				[890, 400],
				[990, 400],
				[990, 160],
				[890, 160],
				[890, -80],
				[570, -80],
				[570, 160],
				[430, 160],
				[430, -80],
				[110, -80],
				[110, 160],
				[10, 160],
				[10, 400],
				[110, 400],
				[110, 520],
				[10, 520],
				[10, 760],
				[110, 760],
			],
		],
		holes: [box([430, 570], [400, 520])],
	},
	$: dollar,
	"%": {
		parts: [
			box([20, 500], [680, TOP], 140),
			box([500, 980], [-140, 332], 140),
			[
				[20, -43],
				[20, 307],
				[980, 1055],
				[980, 705],
			],
		],
		holes: [box([208, 312], [864, 968]), box([688, 792], [44, 148])],
	},
	"&": {
		parts: [
			[
				[90, 1100, 200],
				[700, 1100, 200],
				[700, 720],
				[590, 610],
				[590, 440],
				[694, 440],
				[694, 640],
				[970, 640],
				[970, 330],
				[890, 250],
				[890, 210],
				[970, 130],
				[970, 0],
				[20, 0, 200],
				[20, 470],
				[160, 610],
				[90, 680],
			],
		],
		holes: [box([290, 500], [790, 894]), box([250, 480], [230, 334])],
	},
	"@": {
		parts: [
			[
				[20, 1100],
				[980, 1100, 320],
				[980, -100, 160],
				[20, -100, 320],
				[20, 740, 200],
				[620, 740],
				[620, 250],
				[360, 250],
				[360, 500],
				[256, 500],
				[256, 146],
				[724, 146],
				[724, 844],
				[20, 844],
			],
		],
	},
}

/** Draft 18 with punctuation. */
export const draft19: Draft = { ...draft18, marks }
