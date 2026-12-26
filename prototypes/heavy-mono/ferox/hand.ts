/**
 * Lighter weights that are drawings of their own, for glyphs whose black fills in
 * parts of the skeleton. Each corner belongs to the corner of black with the same
 * number. Some of black's corners are there twice, for an edge that only the lighter
 * weights have.
 */
import type { Point, Vertex } from "../geometry.ts"
import { draw, follow, type Light, WEIGHTS } from "../masters.ts"
import { connections } from "./connections.ts"
import { letters } from "./letters.ts"
import { apart } from "./lighten.ts"
import {
	AXIS,
	BOTTOM,
	box,
	CAP,
	DASH,
	JOIN,
	outline,
	TOP,
	UPPER,
	X,
} from "./shapes.ts"

type Outlines = readonly (readonly Light[])[]
interface Pen {
	readonly light: boolean
	readonly v: number
	readonly h: number
	readonly nip: number
	/** What a diagonal covers of a horizontal line, and what that is more than a stem. */
	readonly across: number
	readonly bend: number
	/** The cut inside a corner whose outside has this cut. */
	readonly inside: (cut: number) => number
	/** The first for 100, the second for 650. */
	readonly at: (light: number, middle: number) => number
}
interface Hand {
	readonly black: readonly (readonly Vertex[])[]
	readonly holes?: readonly (readonly Vertex[])[]
	/** Black's nip, if it isn't 30. */
	readonly nip?: number
	readonly draw: (pen: Pen) => {
		readonly parts: Outlines
		readonly holes?: Outlines
	}
}

const DENSE = 0.95
function pen(which: 0 | 1, bar?: number, heft: Point = [1, 1]): Pen {
	const weight = WEIGHTS[which === 0 ? 100 : 650]
	const heavy = which === 0 ? 1 : DENSE
	const v = 2 * Math.round((weight.stem * heavy * heft[0]) / 2)
	const h = Math.min(
		bar ?? v,
		2 * Math.round((weight.bar * heavy * heft[1]) / 2),
	)
	const across = Math.round(((v + h) / 2) * Math.SQRT2)
	return {
		light: which === 0,
		v,
		h,
		nip: weight.nip,
		across,
		bend: across - v,
		inside: (cut) => Math.max(0, cut + across - v - h),
		at: (light, middle) => (which === 0 ? light : middle),
	}
}

/** A wave with a short stem at both ends and one in the middle. */
const wave = (
	{ v, h, inside }: Pen,
	[l, r]: readonly [number, number],
	[b, t]: readonly [number, number],
	outer: number,
	inner: number,
): Light[] => {
	const [from, to] = [500 - v / 2, 500 + v / 2]
	return [
		[l, b],
		[l, t, outer],
		[to, t, inner],
		[to, b + h, inside(inner)],
		[r - v, b + h, inside(outer)],
		[r - v, t],
		[r, t],
		[r, b, outer],
		[from, b, inner],
		[from, t - h, inside(inner)],
		[l + v, t - h, inside(outer)],
		[l + v, b],
	]
}
/** The right part of a wave that goes up to a bar, from the bar in the middle. */
const out = (
	{ h, across }: Pen,
	[low, high]: readonly [number, number],
	b: number,
): Light[] => {
	const foot = 986 - (low - b)
	const inner = foot + h - across
	return [
		[inner, b + h, 0],
		[inner, b + h, 0],
		[inner + high - b - h, high, 0],
		[1000 + JOIN, high],
		[1000 + JOIN, low],
		[foot + low - b, low],
		[foot, b],
	]
}
/** The left part of a wave that comes from a bar and goes up. */
const into = (
	{ h, across }: Pen,
	[low, high]: readonly [number, number],
	t: number,
): Light[] => {
	const top = 14 + t - high
	const inner = top - h + across
	return [
		[inner, t - h, 0],
		[inner, t - h, 0],
		[inner - (t - h - low), low, 0],
		[-JOIN, low],
		[-JOIN, high],
		[top - (t - high), high],
		[top, t],
	]
}

const START = -JOIN
const END = 1000 + JOIN
const [LOW, HIGH] = DASH
const dash = ({ at }: Pen) =>
	[at(416, 346), at(448, 518)] as const satisfies readonly number[]
const upper = ({ at }: Pen) =>
	[at(650, 590), at(682, 762)] as const satisfies readonly number[]
const lower = ({ at }: Pen) =>
	[at(182, 102), at(214, 274)] as const satisfies readonly number[]

/** Black's waves. */
const start: Vertex[] = [
	[410, 430],
	[320, 430],
	[320, 160],
	[60, 160],
	[60, 704, 160],
	[590, 704, 100],
	[590, 434],
]
const joinIn: Vertex[] = [
	[410, 430],
	[320, 430],
	[320, LOW + 30, 0],
	[290, LOW, 0],
	[START, LOW, 0],
	[START, HIGH, 0],
	[40, HIGH],
	[152, 704],
	[590, 704, 100],
	[590, 434],
]
const joinOut: Vertex[] = [
	[680, 434],
	[680, HIGH - 30, 0],
	[710, HIGH, 0],
	[END, HIGH, 0],
	[END, LOW, 0],
	[960, LOW],
	[848, 160],
	[410, 160, 100],
]
const end: Vertex[] = [
	[680, 434],
	[680, 704],
	[940, 704],
	[940, 160, 160],
	[410, 160, 100],
]
const tilde: Vertex[] = [...start.slice(3), ...end, ...start.slice(0, 3)]
const CUT = 160
const range = ({ at }: Pen) => [at(200, 180), at(664, 684)] as const
const ends = ({ at }: Pen) => [at(96, 78), at(904, 922)] as const

/** The middle of a wave: its left side down from the top, and its right side up. */
const middle = ({ v, h, inside }: Pen, b: number, t: number) => {
	const [from, to] = [500 - v / 2, 500 + v / 2]
	const down: Light[] = [
		[to, t, CUT],
		[to, b + h, inside(CUT)],
	]
	const foot: Light = [from, b, CUT]
	const head: Light = [from, t - h, inside(CUT)]
	return { down, foot, head }
}
function joined(pen: Pen, left: boolean, right: boolean): Light[] {
	const [b, t] = range(pen)
	const { down, foot, head } = middle(pen, b, t)
	const full = wave(pen, ends(pen), [b, t], CUT, CUT)
	return [
		head,
		...(left
			? into(pen, dash(pen), t)
			: [full[10]!, full[11]!, full[0]!, full[1]!]),
		...down,
		...(right ? out(pen, dash(pen), b) : full.slice(4, 8)),
		foot,
	]
}

const bar = (
	from: number,
	to: number,
	[low, high]: readonly [number, number],
) =>
	[
		[from, low],
		[from, high],
		[to, high],
		[to, low],
	] as const
const blackBar = (from: number, to: number): Vertex[] => {
	const l = from < 0 ? 0 : 30
	const r = to > 1000 ? 0 : 30
	return [
		[from, 30, l],
		[from, 350, l],
		[to, 350, r],
		[to, 30, r],
	]
}

/** The upper half of a brace, from the end of its bar to its tip and back. */
const MIDDLE = (TOP + BOTTOM) / 2
const half = {
	outer: [
		[930, TOP],
		[200, TOP, 160],
		[200, 896],
		[300, 796],
		[300, 746],
		[30, 476],
	] as Vertex[],
	inner: [
		[520, 472],
		[660, 612],
		[660, 842, 0],
		[660, 842, 0],
		[660, 872],
		[930, 872],
	] as Vertex[],
}
const flipY = <At extends Light>(at: At): At => {
	const [x, y, ...cut] = at as Vertex
	return [x, 2 * MIDDLE - y, ...cut] as unknown as At
}
const whole = <At extends Light>(
	outer: readonly At[],
	inner: readonly At[],
) => [
	...outer,
	...outer.toReversed().map(flipY),
	...inner.toReversed().map(flipY),
	...inner,
]

/** An accent's slanted stroke, by its centers at the bottom and the top. */
const slanted = (black: readonly Vertex[], x = 0): Hand => ({
	black: x === 0 ? [black] : [black, black.map(([at, y]) => [at + x, y])],
	draw: ({ v, h, at }) => {
		const width =
			Math.round(((v + h) / 4) * 1.2) * Math.sign(black[3]![0] - black[0]![0])
		const [bottom, top] = [
			(black[0]![0] + black[3]![0]) / 2,
			(black[1]![0] + black[2]![0]) / 2,
		]
		const stroke = (to: number): Light[] => [
			[bottom + to - width, LOWEST],
			[top + to - width, HIGHEST],
			[top + to + width, HIGHEST],
			[bottom + to + width, LOWEST],
		]
		return {
			parts:
				x === 0 ? [stroke(0)] : [stroke(at(80, 25)), stroke(x - at(20, -5))],
		}
	},
})
/** Accents are this high. */
const [LOWEST, HIGHEST] = [968, 1240]
const roof: Vertex[] = [
	[90, LOWEST],
	[360, HIGHEST],
	[640, HIGHEST],
	[910, LOWEST],
	[600, LOWEST],
	[530, 1050],
	[470, 1050],
	[400, LOWEST],
]
const roofed = (turn: (at: Light) => Light): Hand => ({
	black: [roof.map((at) => turn(at) as Vertex)],
	draw: ({ across, at }) => {
		const flat = at(24, 100)
		const span = flat + HIGHEST - LOWEST
		const inner = at(4, 24)
		const under = LOWEST + span - across - inner
		const outline: Light[] = [
			[500 - span, LOWEST],
			[500 - flat, HIGHEST],
			[500 + flat, HIGHEST],
			[500 + span, LOWEST],
			[500 + span - across, LOWEST],
			[500 + inner, under],
			[500 - inner, under],
			[500 - span + across, LOWEST],
		]
		return { parts: [outline.map(turn)] }
	},
})
const mirrorX = (shape: readonly Vertex[]) =>
	shape.map(([x, y]): Vertex => [1000 - x, y])
const acute: Vertex[] = [
	[250, LOWEST],
	[430, HIGHEST],
	[860, HIGHEST],
	[620, LOWEST],
]

/** The sides of a stroke that leans on a point with a flat tip, by height. */
function leaning({ v }: Pen, tip: number, flat: number, slope: number) {
	const reach = v * Math.hypot(1, 1 / slope)
	const outer = (y: number) =>
		Math.round(tip - Math.max(0, Math.abs(y - AXIS) - flat) / slope)
	const inner = (y: number) => Math.round(outer(y) - reach)
	return { outer, inner, reach }
}
/** The corners of the ends of `>`, from the inside of the lower one. */
function arms(at: Pen, tip: number, flat: number, slope: number, high: number) {
	const { outer, inner } = leaning(at, tip, flat, slope)
	const trim = at.at(0, 60)
	const left = outer(high) - trim
	const inside = Math.round(AXIS + flat + (inner(AXIS) - left) * slope)
	const upper: Light[] = [
		[left, inside],
		[left, high],
		[left + trim, high],
	]
	return { upper, lower: mirrored(upper) }
}
const mirrored = (half: readonly Light[]) =>
	half
		.toReversed()
		.map(([x, y]): Light => [x as number, 2 * AXIS - (y as number)])

/** `↔`, whose two heads are solid in black. */
function doubled(turn: (at: Point) => Point): Hand {
	const black: Vertex[] = [
		[540, 582],
		[540, 832, 0],
		[540, 832, 0],
		[570, 862, 0],
		[630, 862],
		[990, 482],
	]
	const around = <At extends Light>(half: readonly At[]) => {
		const place = (sx: number, sy: number) => (at: At) => {
			const [x, y, ...cut] = at as Vertex
			const to = turn([500 + sx * (x - 500), 432 + sy * (y - 432)])
			return [...to, ...cut] as unknown as At
		}
		return [
			...half.map(place(1, 1)),
			...half.toReversed().map(place(1, -1)),
			...half.map(place(-1, -1)),
			...half.toReversed().map(place(-1, 1)),
		]
	}
	return {
		black: [around(black)],
		draw: ({ at }) => {
			const across = at(45, 210)
			const [tip, flat] = [at(970, 985), at(8, 40)]
			const [bar, top] = [at(16, 60), at(730, 700)]
			const outer = tip - (top - 432 - flat)
			const inner = tip - across - (bar - flat)
			return {
				parts: [
					around([
						[inner, 432 + bar],
						[inner, 432 + bar],
						[outer - across, top],
						[outer - across, top],
						[outer, top],
						[tip, 432 + flat],
					]),
				],
			}
		},
	}
}

/** A round letter with a slash, in two halves of its counter and two nubs. */
function slashed(letter: "O" | "o", height: number): Hand {
	const middle = height / 2
	const around = <At extends Light>(half: readonly At[]) =>
		half.map((at) =>
			typeof at[0] === "number"
				? [1000 - at[0], height - (at[1] as number), ...at.slice(2)]
				: (at as readonly [Point, Point]).map(([x, y]) => [
						1000 - x,
						height - y,
					]),
		) as unknown as At[]
	const {
		parts: [ring, nub],
		holes: [half],
	} = letters[letter === "O" ? "Oslash" : "oslash"] as {
		parts: Vertex[][]
		holes: Vertex[][]
	}
	return {
		black: [ring!, nub!, around(nub!)],
		holes: [half!, around(half!)],
		draw: ({ light, v, h, across, at }) => {
			const own = draw(WEIGHTS[light ? 100 : 650])[letter]!
			const round = WEIGHTS[light ? 100 : 650].round
			const left = Math.min(
				...own.parts[0]!.map((vertex) => vertex[0] as number),
			)
			const inside = round + across - v - h
			// the slash is as steep as in black, and thinner than the other strokes
			const slope = 1.7
			const wide = at(v, 100) * 1.16
			const slash = (y: number, side: number) =>
				Math.round(500 + (y - middle) / slope + (side * wide) / 2)
			/** Where the left of the slash meets a line on which x + y is the same. */
			const meets = (sum: number): Point => {
				const y = (sum - 500 + middle / slope + wide / 2) / (1 + 1 / slope)
				return [Math.round(sum - y), Math.round(y)]
			}
			const low = meets(left + v + h + inside)
			const high = meets(1000 - left - v + height - h - inside)
			const [from, to] = [high[1] + h / 4, height + 130]
			const nubs: Light[] = [
				[slash(from, -1), from],
				[slash(to, -1), to],
				[slash(to, 1), to],
				[slash(to, 1), to],
				[slash(from, 1), from],
			]
			const halves: Light[] = [
				[low, [left + v, h + inside]],
				[
					[left + v, height - h - inside],
					[left + v + inside, height - h],
				],
				[[1000 - left - v - inside, height - h], high],
				high,
				low,
			]
			return {
				parts: [
					box([left, 1000 - left], [0, height], round),
					nubs,
					around(nubs),
				],
				holes: [halves, around(halves)],
			}
		},
	}
}

const brace: Hand = {
	black: [whole(half.outer, half.inner)],
	draw: ({ v, h, across, bend, inside, at }) => {
		const l = at(216, 204)
		const flat = at(14, 28)
		const tip = MIDDLE + flat - 646 + l
		const outer: Light[] = [
			[at(880, 905), TOP],
			[l, TOP, 160],
			[l, 896],
			[l + 100, 796],
			[l + 100, 746],
			[tip, MIDDLE + flat],
		]
		const inner: Light[] = [
			[tip + across, MIDDLE + flat],
			[l + 100 + v, 746 - bend],
			[l + 100 + v, 796 + bend],
			[l + v, 896 + bend],
			[l + v, TOP - h, Math.min(inside(160), TOP - h - 896 - bend)],
			[at(880, 905), TOP - h],
		]
		return { parts: [whole(outer, inner)] }
	},
}

/** A hand drawing the other way around. */
function mirror(hand: Hand): Hand {
	const turn = <At extends Light>(outline: readonly At[]) =>
		outline.map((at) =>
			typeof at[0] === "number"
				? [1000 - at[0], ...at.slice(1)]
				: (at as readonly [Point, Point]).map(([x, y]) => [1000 - x, y]),
		) as unknown as At[]
	return {
		black: hand.black.map(turn),
		draw: (own) => ({ parts: hand.draw(own).parts.map(turn) }),
	}
}

export const HAND: Readonly<Record<string, Hand>> = {
	acutecomb: slanted(acute),
	gravecomb: slanted(mirrorX(acute)),
	"tonos.case": slanted(acute),
	"acutecomb.loclPLK": slanted([
		[330, LOWEST],
		[450, HIGHEST],
		[790, HIGHEST],
		[630, LOWEST],
	]),
	hungarumlautcomb: slanted(
		[
			[90, LOWEST],
			[230, HIGHEST],
			[520, HIGHEST],
			[370, LOWEST],
		],
		400,
	),
	circumflexcomb: roofed((at) => at),
	caroncomb: roofed(([x, y]) => [
		x as number,
		LOWEST + HIGHEST - (y as number),
	]),
	asciitilde: {
		black: [tilde],
		draw: (pen) => ({
			parts: [wave(pen, ends(pen), range(pen), CUT, CUT)],
		}),
	},
	"asciitilde.intl": {
		black: [[...start, ...joinOut]],
		draw: (pen) => ({ parts: [joined(pen, false, true)] }),
	},
	"asciitilde.mdtl": {
		black: [[...joinIn, ...joinOut]],
		draw: (pen) => ({ parts: [joined(pen, true, true)] }),
	},
	"asciitilde.uttl": {
		black: [[...joinIn, ...end]],
		draw: (pen) => ({ parts: [joined(pen, true, false)] }),
	},
	"asciitilde.ineq": {
		black: [
			[
				[60, 454],
				[60, 954, 140],
				[590, 954, 90],
				[590, 714],
				[680, 714],
				[680, UPPER[1] - 30, 0],
				[710, UPPER[1], 0],
				[END, UPPER[1], 0],
				[END, UPPER[0], 0],
				[940, UPPER[0]],
				[880, 454],
				[410, 454, 90],
				[410, 694],
				[320, 694],
				[320, 454],
			],
			blackBar(80, END),
		],
		draw: (pen) => {
			const [b, t] = [pen.at(454, 424), pen.at(918, 928)]
			const { down, foot, head } = middle(pen, b, t)
			const full = wave(pen, ends(pen), [b, t], CUT, CUT)
			return {
				parts: [
					[
						full[0]!,
						full[1]!,
						...down,
						...out(pen, upper(pen), b),
						foot,
						head,
						full[10]!,
						full[11]!,
					],
					bar(pen.at(130, 105), END, lower(pen)),
				],
			}
		},
	},
	"asciitilde.uteq": {
		black: [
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
				[320, UPPER[0] + 30, 0],
				[290, UPPER[0], 0],
			],
			blackBar(START, 920),
		],
		draw: (pen) => {
			const [b, t] = [pen.at(414, 424), pen.at(878, 928)]
			const { down, foot, head } = middle(pen, b, t)
			const full = wave(pen, ends(pen), [b, t], CUT, CUT)
			const left = into(pen, upper(pen), t)
			return {
				parts: [
					[
						...left.slice(3),
						...down,
						...full.slice(4, 8),
						foot,
						head,
						...left.slice(0, 3),
					],
					bar(START, pen.at(870, 895), lower(pen)),
				],
			}
		},
	},
	tildecomb: {
		black: [
			[
				[90, 968],
				[90, 1256, 90],
				[590, 1256, 60],
				[590, 1140],
				[670, 1140],
				[670, 1256],
				[910, 1256],
				[910, 968, 90],
				[410, 968, 60],
				[410, 1084],
				[330, 1084],
				[330, 968],
			],
		],
		draw: (pen) => ({
			parts: [
				wave(
					pen.light ? pen : { ...pen, v: 160, h: 110, inside: () => 40 },
					[pen.at(120, 100), pen.at(880, 900)],
					[968, pen.at(1200, 1236)],
					pen.at(100, 90),
					pen.at(100, 70),
				),
			],
		}),
	},
	braceleft: brace,
	braceright: mirror(brace),
	cent: {
		black: [
			[
				[940, 0],
				[760, 0],
				[760, -230],
				[440, -230],
				[440, 0],
				...outline("c").slice(1, 3),
				[440, X],
				[440, X + 230],
				[760, X + 230],
				[760, X],
				...outline("c").slice(3),
			],
		],
		draw: ({ light, v }) => {
			const c = draw(WEIGHTS[light ? 100 : 650])["c"]!.parts[0]!
			const [from, to] = [560 - v / 2, 560 + v / 2]
			return {
				parts: [
					[
						c[0]!,
						[to, 0],
						[to, -210],
						[from, -210],
						[from, 0],
						...c.slice(1, 3),
						[from, X],
						[from, X + 210],
						[to, X + 210],
						[to, X],
						...c.slice(3),
					],
				],
			}
		},
	},
	southEastArrow: {
		black: [
			[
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
			],
		],
		draw: ({ v, h, across, at }) => {
			const [l, r] = [at(120, 96), at(880, 904)]
			const low = r - v + h - Math.round(across / 2)
			const high = low + across
			const trim = at(0, 60)
			return {
				parts: [
					[
						[l, 0],
						[l, h],
						[low - h, h],
						[l, low - l],
						[l, high - l - trim],
						[l + trim, high - l - trim],
						[r - v, high - r + v],
						[r - v, X],
						[r, X],
						[r, 0],
					],
				],
			}
		},
	},
	"less.lsbr": {
		black: connections["less.lsbr"]!.parts!,
		draw: (own) => {
			const { h, at } = own
			const flat = at(16, 40)
			const { outer, inner } = leaning(own, at(890, 930), flat, 0.65)
			const x = (from: number) => 1000 - from
			const upper: Light[] = [
				[1500, TOP],
				[x(outer(TOP)), TOP],
				[x(outer(AXIS)), AXIS + flat],
			]
			const inside: Light[] = [
				[x(inner(AXIS)), AXIS + flat],
				[x(inner(TOP - h)), TOP - h],
				[1500, TOP - h],
			]
			return {
				parts: [[...upper, ...mirrored(upper), ...mirrored(inside), ...inside]],
			}
		},
	},
	"less.lsgr": {
		black: connections["less.lsgr"]!.parts!,
		draw: (own) => {
			const flat = own.at(16, 40)
			const tip = own.at(100, 66)
			const slope = 0.64
			const { reach } = leaning(own, tip, flat, slope)
			const y = (from: number) => Math.round(AXIS + flat + (END - from) * slope)
			const upper: Light[] = [
				[END, y(tip)],
				[END, y(tip)],
				[tip, AXIS + flat],
			]
			const inside: Light[] = [
				[Math.round(tip + reach), AXIS + flat],
				[END, y(tip + reach)],
			]
			return {
				parts: [[...upper, ...mirrored(upper), ...mirrored(inside), ...inside]],
			}
		},
	},
	"greater.uteq": {
		black: connections["greater.uteq"]!.parts!,
		draw: (own) => {
			const { at } = own
			const [tip, flat, slope] = [at(890, 960), at(16, 40), 1.15]
			const { outer, inner } = leaning(own, tip, flat, slope)
			const [low, high] = [lower(own), upper(own)]
			const { upper: top, lower: bottom } = arms(
				own,
				tip,
				flat,
				slope,
				at(980, 1012),
			)
			return {
				parts: [
					[
						[START, low[0]!],
						[START, low[1]!],
						[inner(low[1]!), low[1]!],
						[inner(AXIS), AXIS - flat],
						[inner(AXIS), AXIS + flat],
						[inner(high[0]!), high[0]!],
						[START, high[0]!],
						[START, high[1]!],
						[inner(high[1]!), high[1]!],
						...top,
						[outer(AXIS), AXIS + flat],
						[outer(AXIS), AXIS - flat],
						...bottom,
						[inner(low[0]!), low[0]!],
					],
				],
			}
		},
	},
	"greater.ineq": {
		black: connections["greater.ineq"]!.parts!,
		draw: (own) => {
			const { at } = own
			const [tip, flat, slope] = [at(690, 744), at(16, 40), 1.2]
			const { outer, inner } = leaning(own, tip, flat, slope)
			const [low, high] = [lower(own), upper(own)]
			const { upper: top, lower: bottom } = arms(
				own,
				tip,
				flat,
				slope,
				at(900, 924),
			)
			const gap = at(130, 124)
			const after = (y: number) => outer(y) + gap
			return {
				parts: [
					[
						...top.slice(1),
						[outer(AXIS), AXIS + flat],
						[outer(AXIS), AXIS - flat],
						...bottom,
						[inner(AXIS), AXIS - flat],
						[inner(AXIS), AXIS + flat],
						top[0]!,
					],
					[
						[END, high[0]!],
						[after(high[0]!), high[0]!],
						[after(high[1]!), high[1]!],
						[END, high[1]!],
					],
					[
						[END, low[1]!],
						[after(low[1]!), low[1]!],
						[after(low[0]!), low[0]!],
						[END, low[0]!],
					],
				],
			}
		},
	},
	"asciicircum.ineq": {
		black: connections["asciicircum.ineq"]!.parts!,
		draw: (own) => {
			const { v, at } = own
			const slope = 1.43
			const [flat, inside] = [at(14, 60), at(4, 24)]
			const [low, high] = [lower(own), upper(own)]
			const reach = v * Math.hypot(1, 1 / slope)
			const outer = (y: number) => Math.round(500 + flat + (TOP - y) / slope)
			const inner = (y: number) => Math.round(outer(y) - reach)
			const apex = Math.round(TOP - slope * (reach + inside - flat))
			return {
				parts: [
					[
						[500 - flat, TOP],
						[500 + flat, TOP],
						[outer(high[1]!), high[1]!],
						[END, high[1]!],
						[END, high[0]!],
						[inner(high[0]!), high[0]!],
						[500 + inside, apex],
						[500 - inside, apex],
						[1000 - inner(high[0]!), high[0]!],
						[1000 - outer(high[0]!), high[0]!],
						[1000 - outer(high[0]!), high[0]!],
					],
					[
						[at(140, 110), low[0]!],
						[at(140, 110), low[1]!],
						[END, low[1]!],
						[END, low[0]!],
					],
				],
			}
		},
	},
	leftRightArrow: doubled(([x, y]) => [x, y]),
	upDownArrow: doubled(([x, y]) => [932 - y, x - 68]),
	dcaron: {
		black: letters["dcaron"]!.parts!,
		holes: letters["dcaron"]!.holes!,
		draw: ({ v, h, across, at }) => {
			const [l, r] = [at(84, 44), at(660, 704)]
			const join = at(160, 110)
			const half = at(16, 84)
			return {
				parts: [
					[
						[r, 0],
						[r, TOP],
						[r - v, TOP],
						[r - v, X - join, 0],
						[r - v, X - join, 0],
						[r - v - join, X, 0],
						[l, X],
						[l, 0],
					],
					box([890 - half, 890 + half], [760, TOP]).map(([x, y]): Light => [
						x,
						y,
					]),
				],
				holes: [
					[
						[l + v, h],
						[l + v, X - h],
						[r - v, X - h, Math.min(join + across - h, r - l - 2 * v - 40)],
						[r - v, h],
					],
				],
			}
		},
	},
	Oslash: slashed("O", CAP),
	oslash: slashed("o", X),
	thorn: {
		black: [
			[
				[80, TOP],
				[80, BOTTOM],
				[420, BOTTOM],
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
		],
		holes: [
			[
				[420, 224],
				[420, 640],
				[580, 640],
				[580, 224],
			],
		],
		draw: ({ v, h, across, at }) => {
			const [l, r] = [at(150, 120), at(878, 898)]
			const join = at(160, 125)
			const under = join + across - h
			return {
				parts: [
					[
						[l, TOP],
						[l, BOTTOM],
						[l + v, BOTTOM],
						[l + v, join, 0],
						[l + v, join, 0],
						[l + v + join, 0, 0],
						[r, 0],
						[r, X],
						[l + v + join, X, 0],
						[l + v, X - join, 0],
						[l + v, X - join, 0],
						[l + v, TOP],
					],
				],
				holes: [
					[
						[l + v, h, under],
						[l + v, X - h, under],
						[r - v, X - h],
						[r - v, h],
					],
				],
			}
		},
	},
	upWhiteArrow: {
		black: [
			[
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
			],
		],
		holes: [
			[
				[430, 130],
				[430, 630],
				[370, 630],
				[470, 770],
				[530, 770],
				[630, 630],
				[570, 630],
				[570, 130],
			],
		],
		draw: ({ v, h, at }) => {
			const side = at(24, 10)
			const flat = at(14, 60)
			const tip = at(1080, 1096)
			const wing = 440 + at(30, 120)
			const slope = (tip - wing) / (500 - flat - side)
			const reach = v * Math.hypot(1, 1 / slope)
			const stem = at(244, 216)
			const inner = at(6, 20)
			const top = wing + slope * (500 - inner - side - reach)
			const near = side + (440 + h - wing) / slope + reach
			const left: Light[] = [
				[stem, -80],
				[stem, 440],
				[side, 440],
				[side, wing],
				[500 - flat, tip],
			]
			const hole: Light[] = [
				[stem + v, -80 + h],
				[stem + v, 440 + h],
				[Math.round(near), 440 + h],
				[500 - inner, Math.round(top)],
			]
			const other = (half: readonly Light[]) =>
				half
					.toReversed()
					.map(([x, y]): Light => [1000 - (x as number), y as number])
			return {
				parts: [[left[4]!, ...other(left), ...left.slice(0, 4)]],
				holes: [[...hole, ...other(hole)]],
			}
		},
	},
	trademark: {
		nip: 22,
		black: [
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
		draw: ({ at }) => {
			const v = at(32, 96)
			const [l, r] = [at(520, 494), at(960, 986)]
			const across = Math.round(v * Math.SQRT2)
			const leg = at(16, 42)
			const flat = at(0, 8)
			const dip = CAP - (740 - flat - l - v)
			const near = CAP - across
			const under = CAP - (r - v - 740 - leg) - across
			return {
				parts: [
					[
						[at(30, 14), CAP],
						[at(420, 436), CAP],
						[at(420, 436), CAP - v],
						[225 + v / 2, CAP - v],
						[225 + v / 2, 520],
						[225 - v / 2, 520],
						[225 - v / 2, CAP - v],
						[at(30, 14), CAP - v],
					],
					[
						[l, 520],
						[l, CAP],
						[l + v, CAP],
						[740 - flat, dip],
						[740 + flat, dip],
						[r - v, CAP],
						[r, CAP],
						[r, 520],
						[r - v, 520],
						[
							[r - v, near],
							[740 + leg, under],
						],
						[
							[740 + leg, under],
							[740 + leg, under],
						],
						[740 + leg, 640],
						[740 - leg, 640],
						[
							[740 - leg, under],
							[740 - leg, under],
						],
						[
							[740 - leg, under],
							[l + v, near],
						],
						[l + v, 520],
					],
				],
			}
		},
	},
	ampersand: {
		black: [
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
				[890, 210, 0],
				[890, 210],
				[970, 130],
				[970, 0],
				[20, 0, 200],
				[20, 470],
				[160, 610],
				[90, 680],
			],
		],
		holes: [
			[
				[290, 790],
				[290, 894],
				[500, 894],
				[500, 790],
			],
			[
				[250, 230],
				[250, 334],
				[480, 334],
				[480, 230],
			],
		],
		draw: ({ v, h, bend, inside, at }) => {
			const [l, left, waist] = [at(90, 56), at(150, 116), at(220, 186)]
			const right = at(660, 680)
			const slot = right - 110
			const arm = at(800, 850)
			const foot = at(890, 940)
			const bottom = at(520, 372)
			const top = bottom + h
			const center = bottom + h / 2
			const elbow = at(top, 610)
			const width = right - left - 2 * v
			const lean = Math.round(waist - left + bend - h / 2)
			return {
				parts: [
					[
						[left, 1100, 200],
						[right, 1100, 200],
						[right, elbow + 110],
						[slot, elbow],
						[slot, top],
						[arm - v, top],
						[arm - v, at(720, 670)],
						[arm, at(720, 670)],
						[arm, h],
						[arm, h],
						[arm, h],
						[foot, h],
						[foot, h],
						[foot, 0],
						[l, 0, 200],
						[l, center - (waist - l)],
						[waist, center],
						[left, center + waist - left],
					],
				],
				holes: [
					[
						[left + v, top, lean],
						[left + v, 1100 - h, inside(200) * at(1, 0.8)],
						[right - v, 1100 - h, inside(200) * at(1, 0.8)],
						[
							right - v,
							top,
							Math.min(110 + elbow - top + bend, width - lean - 30),
						],
					],
					[
						[l + v, h, inside(200) * at(1, 0.4)],
						[
							l + v,
							bottom,
							Math.min(waist - l + bend - h / 2, bottom - h - 90),
						],
						[arm - v, bottom],
						[arm - v, h],
					],
				],
			}
		},
	},
	cedillacomb: {
		black: [
			[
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
			],
		],
		draw: (own) => {
			const { v, h, inside, at } = own.light ? own : pen(1, 124)
			const [l, r] = [at(270, 250), at(760, 780)]
			const stem = 500 - v / 2
			return {
				parts: [
					[
						[stem, 20],
						[stem, -70 - h],
						[r - v, -70 - h, at(inside(60), 20)],
						[r - v, -430 + h, at(inside(120), 40)],
						[l, -430 + h],
						[l, -430],
						[r, -430, 120],
						[r, -70, 60],
						[stem + v, -70],
						[stem + v, 20],
					],
				],
			}
		},
	},
	ogonekcomb: {
		black: [
			[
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
			],
		],
		draw: ({ v, h, at }) => {
			const stem = at(744, 676)
			const drop = Math.round(v * 0.37)
			const bar = at(h, 126)
			return {
				parts: [
					[
						[stem, 20],
						[stem, -40],
						[stem - 130, -190],
						[stem - 130, -400],
						[at(920, 940), -400],
						[at(920, 940), -400 + bar],
						[stem - 130 + v, -400 + bar],
						[stem - 130 + v, Math.max(-400 + bar + at(0, 24), -190 - drop), 0],
						[stem + v, -40 - drop],
						[stem + v, 20],
					],
				],
			}
		},
	},
	eng: {
		black: [
			[
				[80, 0],
				[80, X],
				[420, X],
				[420, 764],
				[486, 764, 0],
				[586, X, 0],
				[920, X],
				[920, BOTTOM, 240],
				[440, BOTTOM],
				[440, -50],
				[580, -50],
				[580, 514],
				[420, 514],
				[420, 0],
			],
		],
		draw: ({ v, h, across, inside, at }) => {
			const [l, r] = [at(150, 120), at(850, 880)]
			const join = at(160, 125)
			return {
				parts: [
					[
						[l, 0],
						[l, X],
						[l + v, X],
						[l + v, X - join, 0],
						[l + v, X - join, 0],
						[l + v + join, X, 0],
						[r, X],
						[r, BOTTOM, 240],
						[at(440, 440), BOTTOM],
						[at(440, 440), BOTTOM + h],
						[r - v, BOTTOM + h, inside(240)],
						[r - v, X - h],
						[l + v, X - h, join + across - h],
						[l + v, 0],
					],
				],
			}
		},
	},
	Eng: {
		black: [
			[
				[80, 0],
				[80, CAP],
				[350, CAP],
				[510, 670],
				[620, 670],
				[620, CAP],
				[920, CAP],
				[920, BOTTOM, 240],
				[440, BOTTOM],
				[440, -50],
				[620, -50],
				[620, 70],
				[490, 370],
				[380, 370],
				[380, 0],
			],
		],
		draw: ({ v, h, inside, at }) => {
			const [l, r] = [at(140, 112), at(860, 888)]
			// as steep as black's diagonal
			const slope = 160 / 370
			const reach = v * 1.09
			const low = at(60, 420)
			const from = r - v - (CAP - low) * slope
			const under = from - reach + h * slope
			const [x, y] =
				under >= l + v
					? [under, CAP - h]
					: [l + v, CAP - (l + v - from + reach) / slope]
			return {
				parts: [
					[
						[l, 0],
						[l, CAP],
						[Math.round(from), CAP],
						[r - v, low, 0],
						[r - v, low, 0],
						[r - v, CAP],
						[r, CAP],
						[r, BOTTOM, 240],
						[440, BOTTOM],
						[440, BOTTOM + h],
						[r - v, BOTTOM + h, at(inside(240), 40)],
						[r - v, Math.round(low - reach / slope), 0],
						[Math.round(x), Math.round(y), 0],
						[l + v, Math.round(y), 0],
						[l + v, 0],
					],
				],
			}
		},
	},
	germandbls: {
		black: [
			[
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
			],
		],
		draw: ({ v, h, bend, inside, at }) => {
			const l = at(140, 112)
			const upper = at(830, 866)
			const lower = at(886, 918)
			const waist = upper - 80
			const end = at(440, 470)
			const [low, high] = [608 - h / 2, 608 + h / 2]
			return {
				parts: [
					[
						[l, 0],
						[l, TOP, 280],
						[upper, TOP, 200],
						[upper, 700],
						[waist, 620],
						[waist, 590],
						[lower, 590 - (lower - waist)],
						[lower, 0, 200],
						[end, 0],
						[end, h],
						[lower - v, h, inside(200)],
						[lower - v, low, low - 590 + (lower - waist) + bend],
						[end, low],
						[end, high],
						[upper - v, high, 700 + bend - high],
						[upper - v, TOP - h, inside(200)],
						[l + v, TOP - h, inside(280)],
						[l + v, 0],
					],
				],
			}
		},
	},
	Germandbls: {
		black: [
			[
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
			],
		],
		draw: ({ v, h, across, bend, inside, at }) => {
			const l = at(140, 112)
			const upper = at(830, 866)
			const lower = at(886, 918)
			const bar = at(620, 616)
			const elbow = bar + 180
			const end = upper - 180 - across
			return {
				parts: [
					[
						[l, 0],
						[l, CAP],
						[upper, CAP],
						[upper, elbow],
						[upper - 180, bar],
						[lower, bar, 160],
						[lower, 0, 200],
						[end, 0],
						[end, h],
						[lower - v, h, inside(200)],
						[lower - v, bar - h, inside(160)],
						[end, bar - h],
						[end, bar],
						[upper - v, elbow + bend],
						[upper - v, CAP - h],
						[l + v, CAP - h],
						[l + v, 0],
					],
				],
			}
		},
	},
}

/** The points of a glyph drawn by hand: every outline at 100, 650 and 900. */
export function byHand(
	name: string,
	/** What its strokes are times those of other glyphs at 100 and 650. */
	hefts?: readonly [Point, Point],
) {
	const hand = HAND[name]
	if (hand === undefined) return undefined
	const lighter = ([0, 1] as const).map((which) => {
		const own = pen(which, undefined, hefts?.[which])
		return [own.nip, hand.draw(own)] as const
	})
	const { nip: own = 30 } = hand
	const every = (
		black: readonly (readonly Vertex[])[],
		kind: "parts" | "holes",
	) =>
		black.map((outline, index) => [
			...lighter.map(([nip, drawing]) =>
				apart(follow(outline, drawing[kind]![index]!, (nip * own) / 30, own)),
			),
			apart(follow(outline, outline, own, own)),
		])
	return {
		parts: every(hand.black, "parts"),
		holes: every(hand.holes ?? [], "holes"),
	}
}
