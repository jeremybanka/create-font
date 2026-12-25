/**
 * A hairline master for Ferox, corner for corner with the black one.
 *
 * Every vertex here belongs to the vertex at the same place in the black letter.
 * Where black has a nip, light has two points that can open into a whole
 * diagonal, so the weights interpolate and a slot unfolds into a counter.
 *
 *     node prototypes/heavy-mono/light.ts [stroke] [square] > light.json
 */
import { corner, cuts, type Point, type Vertex } from "./geometry.ts"
import { drawn } from "./ferox/shapes.ts"

/** A corner with its cut, or both points of the corner. */
type Light = Vertex | readonly [Point, Point]
type Letter = Readonly<{
	parts: readonly (readonly Light[])[]
	holes?: readonly (readonly Light[])[]
}>

const X = 864
const TOP = 1152
const NIP = 30
/** Round corners, and the joins and turns inside a letter. */
const ROUND = 250
const TURN = 160

export function light(
	t: number,
	foot: "angled" | "square" = "angled",
): Record<string, Letter> {
	/** What a diagonal stroke covers of a horizontal or vertical line. */
	const across = Math.round(t * Math.SQRT2)
	/** The cut inside a corner whose outside has this cut. */
	const inside = (cut: number) => cut - 2 * t + across
	/** The cut under a stroke that leaves a stem on a diagonal. */
	const JOIN = TURN + across - t
	/** The bar in the middle, on the center of black's. */
	const [low, high] = [432 - t / 2, 432 + t / 2]

	const arch = (top: number): readonly Light[] => [
		[150, 0],
		[150, top],
		[150 + t, top],
		[150 + t, X - TURN],
		[150 + t, X - TURN, 0],
		[150 + t + TURN, X, 0],
		[850, X],
		[850, 0],
		[850 - t, 0],
		[850 - t, X - t],
		[150 + t, X - t, JOIN],
		[150 + t, 0],
	]
	/** The link of `g` runs in to the waist and out to the foot, which is angled or square. */
	const g = { left: 110, right: 890, waist: 196, bar: 130, in: 40, foot: -280 }
	const step = g.waist - g.left
	const bend = across - t
	const elbow = g.in - step

	return {
		a: {
			parts: [
				[
					[840, 0],
					[840 - t, 0],
					[840 - t, TURN],
					[840 - t, TURN, 0],
					[840 - t - TURN, 0, 0],
					[110, 0],
					[110, high, TURN],
					[840 - t, high],
					[840 - t, X - t],
					[140, X - t],
					[140, X],
					[840, X],
				],
			],
			holes: [
				[
					[110 + t, t],
					[110 + t, low, inside(TURN)],
					[840 - t, low],
					[840 - t, t, JOIN],
				],
			],
		},
		d: {
			parts: [
				[
					[850, 0],
					[850, TOP],
					[850 - t, TOP],
					[850 - t, X - TURN],
					[850 - t, X - TURN, 0],
					[850 - t - TURN, X, 0],
					[110, X],
					[110, 0],
				],
			],
			holes: [
				[
					[110 + t, t],
					[110 + t, X - t],
					[850 - t, X - t, JOIN],
					[850 - t, t],
				],
			],
		},
		e: {
			parts: [
				[
					[100, X],
					[900, X],
					[900, low, TURN],
					[100 + t, low],
					[100 + t, t, inside(ROUND)],
					[870, t],
					[870, 0],
					[100, 0, ROUND],
				],
			],
			holes: [
				[
					[100 + t, high],
					[100 + t, X - t],
					[900 - t, X - t],
					[900 - t, high, inside(TURN)],
				],
			],
		},
		g: {
			parts: [
				[
					[g.left, X],
					[g.right - t - 176, X, 0],
					[g.right - t, 1040],
					[g.right, 1040],
					[g.right, g.bar, TURN],
					[
						[g.waist + t, g.bar],
						[g.waist + t, g.in - bend],
					],
					[
						...((foot === "angled"
							? [
									[g.left + across, elbow],
									[g.left + across + elbow - g.foot - t, g.foot + t],
								]
							: [
									[g.left + t, elbow - bend],
									[g.left + t, g.foot + t],
								]) as [Point, Point]),
					],
					[g.right, g.foot + t],
					[g.right, g.foot],
					foot === "angled"
						? [
								[g.left + elbow - g.foot, g.foot],
								[g.left, elbow],
							]
						: [g.left, g.foot],
					[g.left, elbow, 0],
					[g.waist, g.in, 0],
					[g.waist, g.bar + t / 2, 0],
					[g.left, g.bar + t / 2 + step, 0],
				],
			],
			holes: [
				[
					[g.left + t, g.bar + t, step + across - (3 * t) / 2],
					[g.left + t, X - t],
					[
						[g.right - t - 176 + across - t, X - t],
						[g.right - t, 1040 - across],
					],
					[g.right - t, g.bar + t, inside(TURN)],
				],
			],
		},
		h: { parts: [arch(TOP)] },
		l: {
			parts: [
				[
					[70, TOP],
					[500 + t / 2, TOP],
					[500 + t / 2, t, inside(ROUND)],
					[930, t],
					[930, 0],
					[500 - t / 2, 0, ROUND],
					[500 - t / 2, TOP - t],
					[70, TOP - t],
				],
			],
		},
		n: { parts: [arch(X)] },
		o: {
			parts: [
				[
					[90, 0, ROUND],
					[90, X, ROUND],
					[910, X, ROUND],
					[910, 0, ROUND],
				],
			],
			holes: [
				[
					[90 + t, t, inside(ROUND)],
					[90 + t, X - t, inside(ROUND)],
					[910 - t, X - t, inside(ROUND)],
					[910 - t, t, inside(ROUND)],
				],
			],
		},
		s: {
			parts: [
				[
					[130, 0],
					[890, 0],
					[890, high, TURN],
					[110 + t, high, inside(TURN)],
					[110 + t, X - t],
					[870, X - t],
					[870, X],
					[110, X],
					[110, low, TURN],
					[890 - t, low, inside(TURN)],
					[890 - t, t],
					[130, t],
				],
			],
		},
		// a long diagonal, half as high as the letter, tells it from `u`
		v: {
			parts: [
				[
					[110, 0],
					[110, X],
					[110 + t, X],
					[110 + t, t],
					[890 - t, t, inside(X / 2)],
					[890 - t, X],
					[890, X],
					[890, 0, X / 2],
				],
			],
		},
	}
}

/** The points of both weights, one for one. */
export function pair(character: string, letter: Letter) {
	const black = drawn(character)
	const both = (heavy: readonly Vertex[], thin: readonly Light[]) => {
		if (heavy.length !== thin.length) {
			throw new Error(
				`"${character}" has ${heavy.length} corners, not ${thin.length}`,
			)
		}
		const heavyCuts = cuts(heavy, NIP)
		// a corner given as two points has its last one next to the corner after it
		const near = (index: number, side: 0 | 1): Point => {
			const at = thin.at(index % thin.length)!
			return typeof at[0] === "number"
				? [at[0], at[1] as number]
				: (at as readonly [Point, Point])[side]
		}
		return heavy.flatMap(([x, y], index): [Point, Point][] => {
			const cut = heavyCuts[index]!
			const at = thin[index]!
			if (cut === 0) return [[[x, y], near(index, 0)]]
			const from = corner(heavy, index, cut)
			const to =
				typeof at[0] === "number"
					? corner(
							[near(index - 1, 1), at as Vertex, near(index + 1, 0)],
							1,
							(at as Vertex)[2] ?? 0,
						)
					: (at as readonly [Point, Point])
			return [
				[from[0], to[0]],
				[from[1], to[1]],
			]
		})
	}
	const holes = black.holes ?? []
	return {
		parts: black.parts!.map((part, index) => both(part, letter.parts[index]!)),
		holes: holes.map((hole, index) => both(hole, letter.holes![index]!)),
	}
}

if (import.meta.main) {
	const letters = light(
		Number(process.argv[2] ?? 32),
		process.argv[3] === "square" ? "square" : "angled",
	)
	console.log(
		JSON.stringify(
			Object.fromEntries(
				Object.entries(letters).map(([character, letter]) => [
					character,
					pair(character, letter),
				]),
			),
		),
	)
}
