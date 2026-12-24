import { accents, TOPS } from "./accents.ts"
import { connections } from "./connections.ts"
import { letters } from "./letters.ts"
import {
	BOTTOM,
	box,
	CAP,
	drawn,
	type Drawing,
	type Drawings,
	fit,
	together,
	TOP,
	use,
} from "./shapes.ts"
import { symbols } from "./symbols.ts"

const NAMES = "zero one two three four five six seven eight nine".split(" ")

/** Digits for fractions, with the numerators at the height of the ascenders. */
const DENOMINATOR = 750
const fractions: Drawings = {
	...Object.fromEntries(
		NAMES.flatMap((name, digit) => [
			[
				`${name}.dnom`,
				fit(
					drawn(String(digit)),
					[
						[0, 1000],
						[0, CAP],
					],
					[
						[60, 940],
						[0, DENOMINATOR],
					],
				),
			],
			[`${name}.numr`, use(`${name}.dnom`, 0, TOP - DENOMINATOR)],
		]),
	),
	fraction: {
		parts: [
			[
				[-180, BOTTOM],
				[770, TOP],
				[1180, TOP],
				[230, BOTTOM],
			],
		],
	},
	...Object.fromEntries(
		(
			[
				["onehalf", "one", "two"],
				["onequarter", "one", "four"],
				["threequarters", "three", "four"],
				["oneeighth", "one", "eight"],
				["threeeighths", "three", "eight"],
				["fiveeighths", "five", "eight"],
				["seveneighths", "seven", "eight"],
			] as const
		).map(([name, above, below]): [string, Drawing] => [
			name,
			{
				uses: [
					{ glyph: `${above}.numr` },
					{ glyph: "fraction", x: 1000 },
					{ glyph: `${below}.dnom`, x: 2000 },
				],
			},
		]),
	),
}

const DOTS = ["1", "2", "3", "4", "5", "6"]
const braille = (dots: string): Drawing =>
	together(
		...DOTS.filter((dot) => dots.includes(dot)).map((dot): Drawing => {
			const index = DOTS.indexOf(dot)
			const x = index < 3 ? 100 : 560
			const y = 872 - (index % 3) * 440
			return { parts: [box([x, x + 340], [y - 150, y + 130])] }
		}),
	)

const BELOW = new Set(["cedillacomb", "commaaccentcomb", "ogonekcomb"])

/** How far accents move up from the top of the small letters. */
export function lift(base: string): number {
	if (/^[A-Z]/.test(base)) return TOPS["capital"]! - TOPS["small"]!
	// the ear of `g` is as high as a capital
	if (base === "g") return TOPS["capital"]! - TOPS["small"]!
	if (/^[bdhkl]$/.test(base)) return TOPS["ascender"]! - TOPS["small"]!
	return 0
}

/** A letter and its accent, for the names that Theia composes that way. */
export function compose(base: string, mark: string): Drawing {
	const above = BELOW.has(mark) ? 0 : lift(base)
	const x = base !== "jdotless" ? 0 : mark === "circumflexcomb" ? 80 : 130
	return {
		uses: [{ glyph: base }, { glyph: mark, ...(x && { x }), y: above }],
	}
}
const special: Drawings = {
	gcommaaccent: compose("g", "commaturnedabovecomb"),
	Lcaron: {
		uses: [{ glyph: "L" }, { glyph: "caroncomb.alt", x: -90, y: -112 }],
	},
	lcaron: { uses: [{ glyph: "l" }, { glyph: "caroncomb.alt", x: 10 }] },
	tcaron: {
		uses: [{ glyph: "t" }, { glyph: "caroncomb.alt", x: -25, y: 208 }],
	},
	Ldot: { uses: [{ glyph: "L" }, { glyph: "periodcentered", x: 250, y: 220 }] },
	ldot: { uses: [{ glyph: "l" }, { glyph: "periodcentered", x: 290, y: 200 }] },
	iogonek: {
		uses: [
			{ glyph: "idotless" },
			{ glyph: "dotaccentcomb" },
			{ glyph: "ogonekcomb" },
		],
	},
	idotaccent: { uses: [{ glyph: "idotless" }, { glyph: "dotaccentcomb" }] },
	"jacute.loclNLD": compose("jdotless", "acutecomb"),
	iotatonos: { uses: [{ glyph: "iota" }, { glyph: "tonos" }] },
	Dcroat: use("Eth"),
}

/** Every drawing beyond draft 21, by glyph name. */
export const glyphs: Drawings = {
	...accents,
	...letters,
	...symbols,
	...connections,
	...fractions,
	...special,
	dots123Braille: braille("123"),
	dots124Braille: braille("124"),
	dots1234Braille: braille("1234"),
	dots1236Braille: braille("1236"),
	dots145Braille: braille("145"),
	dots1456Braille: braille("1456"),
	dots236Braille: braille("236"),
	dots3456Braille: braille("3456"),
	dots356Braille: braille("356"),
	dots456Braille: braille("456"),
}
