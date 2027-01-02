import { draft14 } from "./draft-14.ts"
import type { Counter, Draft, Vertex } from "./geometry.ts"

export interface Counters {
	readonly width: number
	/** Cut on corners that sit inside a long outer cut. */
	readonly echoed: number
	/** Cut on the other corners. */
	readonly plain: number
	/** Cut on the inner corners of `c`, which is open. */
	readonly open: number
}

export const systems = {
	"All rectangles": { width: 160, echoed: 30, plain: 30, open: 30 },
	"All octagons": { width: 160, echoed: 60, plain: 60, open: 60 },
	"Corners follow the outside": { width: 160, echoed: 64, plain: 30, open: 64 },
	"Slits, like a and e": { width: 104, echoed: 30, plain: 30, open: 30 },
	"Closed square, open cut": { width: 160, echoed: 30, plain: 30, open: 90 },
} as const satisfies Record<string, Counters>

const LOW = 224
const HIGH = 640

export const drawDraft15 = (
	{ width, echoed, plain, open }: Counters,
	squareA = false,
): Draft => {
	const slot = (
		center: number,
		bottom: number,
		echoes: readonly [
			bottomLeft: boolean,
			topLeft: boolean,
			topRight: boolean,
			bottomRight: boolean,
		],
	): Counter => {
		const [left, right] = [center - width / 2, center + width / 2]
		const cut = echoes.map((echo) => (echo ? echoed : plain))
		return {
			slot: [
				[left, bottom, cut[0]!],
				[left, HIGH, cut[1]!],
				[right, HIGH, cut[2]!],
				[right, bottom, cut[3]!],
			],
		}
	}
	const bowl = slot(500, LOW, [false, false, false, false])
	const a = draft14.outlines["a"]!
	const c = draft14.outlines["c"]!
	return {
		...draft14,
		outlines: {
			...draft14.outlines,
			// the opening reaches as far right as the counter below it
			a: squareA
				? a.map(([x, y, cut]): Vertex =>
						x === 590
							? [640, y]
							: x === 940
								? [x, y]
								: cut === undefined
									? [x, y]
									: [x, y, cut],
					)
				: a,
			c: c.map(([x, y, cut]): Vertex =>
				x === 420 ? [x, y, open] : cut === undefined ? [x, y] : [x, y, cut],
			),
		},
		counters: {
			...draft14.counters,
			cut: {
				...draft14.counters["cut"],
				b: bowl,
				d: bowl,
				p: bowl,
				q: bowl,
				g: slot(506, 279, [false, false, false, true]),
				o: slot(500, LOW, [true, true, true, true]),
			},
		},
	}
}

export const draft15 = drawDraft15(systems["Closed square, open cut"])
/** Draft 15 with a square corner at the top right of `a`. */
export const draft15a = drawDraft15(systems["Closed square, open cut"], true)
