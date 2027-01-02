import { draft15a } from "./draft-15.ts"
import type { Draft, Vertex } from "./geometry.ts"

const X = 864

export interface Horizontals {
	/** Thickness of the arms of `c`. */
	readonly arm: number
	/** Thickness of the floor of `v`. */
	readonly floor: number
}

export const horizontals = {
	"c 310, v 280": { arm: 310, floor: 280 },
	"c 320, v 320": { arm: 320, floor: 320 },
	"c 350, v 360": { arm: 350, floor: 360 },
} as const satisfies Record<string, Horizontals>

export const drawDraft16 = ({ arm, floor }: Horizontals): Draft => {
	const opening = X - 2 * arm
	// a short flat always stays between the two cuts
	const cut = Math.min(90, (opening - 44) / 2)
	return {
		...draft15a,
		outlines: {
			...draft15a.outlines,
			c: [
				[940, 0],
				[30, 0, 320],
				[30, X, 320],
				[940, X],
				[940, X - arm],
				[420, X - arm, cut],
				[420, arm, cut],
				[940, arm],
			],
			v: draft15a.outlines["v"]!.map(([x, y, cut]): Vertex => {
				const to = y === 224 ? floor : y
				return cut === undefined ? [x, to] : [x, to, cut]
			}),
		},
	}
}

export const draft16 = drawDraft16(horizontals["c 320, v 320"])
