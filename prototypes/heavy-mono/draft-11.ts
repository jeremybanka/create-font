import { drawDraft10, options10 } from "./draft-10.ts"
import type { Draft } from "./geometry.ts"

const L = 30
const R = 970
const X = 864
const TOP = 1152
const BOTTOM = -280

/** Every stem in this group is 360 wide. */
const LEFT = 260
const RIGHT = 620
const OUTER = 240
const INNER = 180

const draft10 = drawDraft10(options10["Thickest"])

export interface Bars {
	/** Thickness of the serifs at the top of `i`, `j`, `l` and `r`. */
	readonly serif: number
	/** Thickness of the crossbars of `f` and `t`. */
	readonly crossbar: number
	/** Thickness of the feet of `i`, `l` and `t`. */
	readonly foot: number
}

export const options11 = {
	"Serifs 300, crossbars 270, feet 270": {
		serif: 300,
		crossbar: 270,
		foot: 270,
	},
	"Serifs 320, crossbars 290, feet 290": {
		serif: 320,
		crossbar: 290,
		foot: 290,
	},
	"Serifs 320, crossbars 320, feet 290": {
		serif: 320,
		crossbar: 320,
		foot: 290,
	},
	"Serifs, crossbars and feet 320": { serif: 320, crossbar: 320, foot: 320 },
} as const satisfies Record<string, Bars>

export const drawDraft11 = ({ serif, crossbar, foot }: Bars): Draft => {
	const flag = (top: number) =>
		[
			[L, top],
			[680, top],
			[680, foot, INNER],
			[R, foot],
			[R, 0],
			[320, 0, OUTER],
			[320, top - serif],
			[L, top - serif],
		] as const
	return {
		...draft10,
		outlines: {
			...draft10.outlines,
			f: [
				[LEFT, 0],
				[LEFT, X - crossbar],
				[L, X - crossbar],
				[L, X],
				[202, X, 0],
				[490, TOP, 0],
				[R, TOP],
				[R, 904],
				[680, 904],
				[680, 800],
				[R, 800],
				[R, X - crossbar],
				[RIGHT, X - crossbar],
				[RIGHT, 0],
			],
			i: flag(X),
			j: [
				[130, X],
				[910, X],
				[910, BOTTOM, OUTER],
				[130, BOTTOM],
				[130, BOTTOM + 190],
				[550, BOTTOM + 190, INNER],
				[550, X - serif],
				[130, X - serif],
			],
			l: flag(TOP),
			r: [
				[LEFT, 0],
				[LEFT, X - serif],
				[L, X - serif],
				[L, X],
				[RIGHT, X],
				[RIGHT, X - 100],
				[RIGHT + 66, X - 100, 0],
				[RIGHT + 166, X, 0],
				[R, X],
				[R, X - serif],
				[RIGHT, X - serif],
				[RIGHT, 0],
			],
			t: [
				[LEFT, X - crossbar],
				[L, X - crossbar],
				[L, X],
				[LEFT, X],
				[LEFT, 1040],
				[RIGHT, 1040],
				[RIGHT, X],
				[R, X],
				[R, X - crossbar],
				[RIGHT, X - crossbar],
				[RIGHT, foot, INNER],
				[R, foot],
				[R, 0],
				[LEFT, 0, OUTER],
			],
		},
	}
}

export const draft11 = drawDraft11(
	options11["Serifs 320, crossbars 320, feet 290"],
)
