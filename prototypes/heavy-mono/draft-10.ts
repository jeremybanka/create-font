import { drawDraft9, shapes9 } from "./draft-9.ts"
import type { Draft, Vertex } from "./geometry.ts"

const L = 30
const R = 970
const X = 864
const TOP = 1152
const BOTTOM = -280

const draft9 = drawDraft9({ ...shapes9, nick: 200 })

export interface Weights {
	/** Width of the stems of `t` and `f`; `i` and `j` have 360. */
	readonly stem: number
	/** Outer and inner cuts of the turns in `i`, `j` and `t`. */
	readonly outer: number
	readonly inner: number
	/** Left end and thickness of the tail of `j`. */
	readonly tail: readonly [left: number, thickness: number]
	/** Left end of the top, slot floor and slot start of the hook of `f`. */
	readonly hook: readonly [corner: number, floor: number, start: number]
}

export const options10 = {
	"Draft 9": {
		stem: 300,
		outer: 320,
		inner: 90,
		tail: [30, 230],
		hook: [578, 864, 590],
	},
	"Thicker diagonal": {
		stem: 300,
		outer: 320,
		inner: 170,
		tail: [130, 210],
		hook: [530, 864, 640],
	},
	"Thicker diagonal and stem": {
		stem: 340,
		outer: 280,
		inner: 160,
		tail: [130, 210],
		hook: [510, 820, 640],
	},
	Thickest: {
		stem: 360,
		outer: 240,
		inner: 180,
		tail: [130, 190],
		hook: [490, 800, 680],
	},
} as const satisfies Record<string, Weights>

/** Half a turn within the x-height. */
const turn = (vertices: readonly Vertex[]): Vertex[] =>
	vertices.map(([x, y, cut]): Vertex =>
		cut === undefined ? [1000 - x, X - y] : [1000 - x, X - y, cut],
	)

export const drawDraft10 = ({
	stem,
	outer,
	inner,
	tail,
	hook,
}: Weights): Draft => {
	const [left, right] = [440 - stem / 2, 440 + stem / 2]
	const [end, thickness] = tail
	const [corner, floor, start] = hook
	const ceiling = floor + 104
	return {
		...draft9,
		outlines: {
			...draft9.outlines,
			f: [
				[left, 0],
				[left, 624],
				[L, 624],
				[L, X],
				[corner - (TOP - X), X, 0],
				[corner, TOP, 0],
				[R, TOP],
				[R, ceiling],
				[start, ceiling],
				[start, floor],
				[R, floor],
				[R, floor - 224],
				[right, floor - 224],
				[right, 0],
			],
			i: [
				[L, X],
				[680, X],
				[680, 270, inner],
				[R, 270],
				[R, 0],
				[320, 0, outer],
				[320, 594],
				[L, 594],
			],
			j: [
				[130, X],
				[910, X],
				[910, BOTTOM, outer],
				[end, BOTTOM],
				[end, BOTTOM + thickness],
				[550, BOTTOM + thickness, inner],
				[550, 594],
				[130, 594],
			],
			t: [
				[left, 640],
				[L, 640],
				[L, X],
				[left, X],
				[left, 1040],
				[right, 1040],
				[right, X],
				[R, X],
				[R, 640],
				[right, 640],
				[right, 270, inner],
				[R, 270],
				[R, 0],
				[left, 0, outer],
			],
			// `n` upside down, as in Theia, so the notch falls beside the stem
			u: turn(draft9.outlines["n"]!),
			y: [
				[L, X],
				[390, X],
				[390, 304],
				[610, 304],
				[610, X],
				[R, X],
				[R, BOTTOM, 320],
				[L, BOTTOM],
				[L, -70],
				[610, -70],
				[610, 134],
				[574, 134, 0],
				[484, 44, 0],
				[L, 44],
			],
		},
	}
}

export const weights10: Weights = options10["Thicker diagonal and stem"]
export const draft10 = drawDraft10(weights10)
