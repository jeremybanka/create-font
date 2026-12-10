/**
 * PANOSE 2.0 classification, written to the OS/2 table's ten `panose` bytes.
 *
 * The first byte is the family kind, and it decides what the other nine
 * mean. Each family's digits are listed here by their names in the PANOSE
 * 2.0 specification (https://monotype.github.io/panose/), in byte order, and
 * each name's position in its list is the byte value. Every digit is
 * optional and defaults to "any" (0).
 */

const ANY_FIT = ["any", "noFit"] as const

const WEIGHT = [
	...ANY_FIT,
	"veryLight",
	"light",
	"thin",
	"book",
	"medium",
	"demi",
	"bold",
	"heavy",
	"black",
	"extraBlack",
] as const

const CONTRAST = [
	...ANY_FIT,
	"none",
	"veryLow",
	"low",
	"mediumLow",
	"medium",
	"mediumHigh",
	"high",
	"veryHigh",
] as const

const SERIF_STYLE = [
	...ANY_FIT,
	"cove",
	"obtuseCove",
	"squareCove",
	"obtuseSquareCove",
	"square",
	"thin",
	"oval",
	"exaggerated",
	"triangle",
	"normalSans",
	"obtuseSans",
	"perpendicularSans",
	"flared",
	"rounded",
] as const

const SPACING = [...ANY_FIT, "proportionalSpaced", "monospaced"] as const

const CHARACTER_ASPECT_RATIO = [
	...ANY_FIT,
	"noWidth",
	"exceptionallyWide",
	"superWide",
	"veryWide",
	"wide",
	"normal",
	"narrow",
	"veryNarrow",
] as const

/** The digits of each family kind after the first byte, in byte order. */
export const PANOSE_DIGITS = {
	latinText: {
		serifStyle: SERIF_STYLE,
		weight: WEIGHT,
		proportion: [
			...ANY_FIT,
			"oldStyle",
			"modern",
			"evenWidth",
			"extended",
			"condensed",
			"veryExtended",
			"veryCondensed",
			"monospaced",
		],
		contrast: CONTRAST,
		strokeVariation: [
			...ANY_FIT,
			"noVariation",
			"gradualDiagonal",
			"gradualTransitional",
			"gradualVertical",
			"gradualHorizontal",
			"rapidVertical",
			"rapidHorizontal",
			"instantVertical",
			"instantHorizontal",
		],
		armStyle: [
			...ANY_FIT,
			"straightArmsHorizontal",
			"straightArmsWedge",
			"straightArmsVertical",
			"straightArmsSingleSerif",
			"straightArmsDoubleSerif",
			"nonStraightHorizontal",
			"nonStraightWedge",
			"nonStraightVertical",
			"nonStraightSingleSerif",
			"nonStraightDoubleSerif",
		],
		letterform: [
			...ANY_FIT,
			"normalContact",
			"normalWeighted",
			"normalBoxed",
			"normalFlattened",
			"normalRounded",
			"normalOffCenter",
			"normalSquare",
			"obliqueContact",
			"obliqueWeighted",
			"obliqueBoxed",
			"obliqueFlattened",
			"obliqueRounded",
			"obliqueOffCenter",
			"obliqueSquare",
		],
		midline: [
			...ANY_FIT,
			"standardTrimmed",
			"standardPointed",
			"standardSerifed",
			"highTrimmed",
			"highPointed",
			"highSerifed",
			"constantTrimmed",
			"constantPointed",
			"constantSerifed",
			"lowTrimmed",
			"lowPointed",
			"lowSerifed",
		],
		xHeight: [
			...ANY_FIT,
			"constantSmall",
			"constantStandard",
			"constantLarge",
			"duckingSmall",
			"duckingStandard",
			"duckingLarge",
		],
	},
	latinHandWritten: {
		toolKind: [
			...ANY_FIT,
			"flatNib",
			"pressurePoint",
			"engraved",
			"ball",
			"brush",
			"rough",
			"feltPenBrushTip",
			"wildBrush",
		],
		weight: WEIGHT,
		spacing: SPACING,
		aspectRatio: [
			...ANY_FIT,
			"veryCondensed",
			"condensed",
			"normal",
			"expanded",
			"veryExpanded",
		],
		contrast: CONTRAST,
		topology: [
			...ANY_FIT,
			"romanDisconnected",
			"romanTrailing",
			"romanConnected",
			"cursiveDisconnected",
			"cursiveTrailing",
			"cursiveConnected",
			"blackletterDisconnected",
			"blackletterTrailing",
			"blackletterConnected",
		],
		form: [
			...ANY_FIT,
			"uprightNoWrapping",
			"uprightSomeWrapping",
			"uprightMoreWrapping",
			"uprightExtremeWrapping",
			"obliqueNoWrapping",
			"obliqueSomeWrapping",
			"obliqueMoreWrapping",
			"obliqueExtremeWrapping",
			"exaggeratedNoWrapping",
			"exaggeratedSomeWrapping",
			"exaggeratedMoreWrapping",
			"exaggeratedExtremeWrapping",
		],
		finials: [
			...ANY_FIT,
			"noneNoLoops",
			"noneClosedLoops",
			"noneOpenLoops",
			"sharpNoLoops",
			"sharpClosedLoops",
			"sharpOpenLoops",
			"taperedNoLoops",
			"taperedClosedLoops",
			"taperedOpenLoops",
			"roundNoLoops",
			"roundClosedLoops",
			"roundOpenLoops",
		],
		xAscent: [...ANY_FIT, "veryLow", "low", "medium", "high", "veryHigh"],
	},
	latinDecorative: {
		class: [
			...ANY_FIT,
			"derivative",
			"nonStandardTopology",
			"nonStandardElements",
			"nonStandardAspect",
			"initials",
			"cartoon",
			"pictureStems",
			"ornamented",
			"textAndBackground",
			"collage",
			"montage",
		],
		weight: WEIGHT,
		aspect: [
			...ANY_FIT,
			"superCondensed",
			"veryCondensed",
			"condensed",
			"normal",
			"extended",
			"veryExtended",
			"superExtended",
			"monospaced",
		],
		contrast: [
			...CONTRAST,
			"horizontalLow",
			"horizontalMedium",
			"horizontalHigh",
			"broken",
		],
		serifVariant: [...SERIF_STYLE, "script"],
		treatment: [
			...ANY_FIT,
			"noneStandardSolidFill",
			"whiteNoFill",
			"patternedFill",
			"complexFill",
			"shapedFill",
			"drawnDistressed",
		],
		lining: [
			...ANY_FIT,
			"none",
			"inline",
			"outline",
			"engraved",
			"shadow",
			"relief",
			"backdrop",
		],
		topology: [
			...ANY_FIT,
			"standard",
			"square",
			"multipleSegment",
			"decoWacoMidlines",
			"unevenWeighting",
			"diverseArms",
			"diverseForms",
			"lombardicForms",
			"upperCaseInLowerCase",
			"impliedTopology",
			"horseshoeEAndA",
			"cursive",
			"blackletter",
			"swashVariance",
		],
		rangeOfCharacters: [
			...ANY_FIT,
			"extendedCollection",
			"litterals",
			"noLowerCase",
			"smallCaps",
		],
	},
	latinSymbol: {
		kind: [
			...ANY_FIT,
			"montages",
			"pictures",
			"shapes",
			"scientific",
			"music",
			"expert",
			"patterns",
			"borders",
			"icons",
			"logos",
			"industrySpecific",
		],
		// The specification fixes these two at "noFit" for symbol fonts.
		weight: ["noFit"],
		spacing: SPACING,
		aspectRatioAndContrast: ["noFit"],
		aspectRatio94: CHARACTER_ASPECT_RATIO,
		aspectRatio119: CHARACTER_ASPECT_RATIO,
		aspectRatio157: CHARACTER_ASPECT_RATIO,
		aspectRatio163: CHARACTER_ASPECT_RATIO,
		aspectRatio211: CHARACTER_ASPECT_RATIO,
	},
} as const

/** Family kinds in byte order: "any" is 0 and "latinSymbol" is 5. */
export const PANOSE_FAMILY_KINDS = [
	"any",
	"noFit",
	"latinText",
	"latinHandWritten",
	"latinDecorative",
	"latinSymbol",
] as const

export type PanoseFamilyKind = (typeof PANOSE_FAMILY_KINDS)[number]
type Digits = typeof PANOSE_DIGITS
type DigitsOf<Kind extends keyof Digits> = {
	readonly [
		Digit in keyof Digits[Kind]
	]?: Digits[Kind][Digit] extends readonly (infer Name)[] ? Name : never
}

/** A PANOSE classification by name; omitted digits are "any". */
export type Panose =
	| { readonly familyKind: "any" | "noFit" }
	| ({ readonly familyKind: "latinText" } & DigitsOf<"latinText">)
	| ({ readonly familyKind: "latinHandWritten" } & DigitsOf<"latinHandWritten">)
	| ({ readonly familyKind: "latinDecorative" } & DigitsOf<"latinDecorative">)
	| ({ readonly familyKind: "latinSymbol" } & DigitsOf<"latinSymbol">)

/** The digit names allowed for a family kind, in byte order. */
export function panoseDigits(
	familyKind: PanoseFamilyKind,
): Readonly<Record<string, readonly string[]>> {
	return familyKind === "any" || familyKind === "noFit"
		? {}
		: PANOSE_DIGITS[familyKind]
}

/** The ten OS/2 bytes. An absent classification is all "any". */
export function panoseBytes(panose: Panose | undefined): readonly number[] {
	const bytes = Array.from({ length: 10 }, () => 0)
	if (panose === undefined) return bytes
	bytes[0] = PANOSE_FAMILY_KINDS.indexOf(panose.familyKind)
	const values = panose as Readonly<Record<string, string | undefined>>
	Object.entries(panoseDigits(panose.familyKind)).forEach(
		([digit, names], index) => {
			// A single-name digit is fixed by the specification.
			const value = values[digit] ?? (names.length === 1 ? names[0] : "any")
			// Lists start "any", "noFit", so a name's position is its byte.
			bytes[index + 1] = value === "noFit" ? 1 : names.indexOf(value ?? "any")
		},
	)
	return bytes
}

/** True when the classification says every glyph has the same width. */
export function panoseIsMonospaced(panose: Panose | undefined): boolean {
	switch (panose?.familyKind) {
		case "latinText":
			return panose.proportion === "monospaced"
		case "latinHandWritten":
		case "latinSymbol":
			return panose.spacing === "monospaced"
		case "latinDecorative":
			return panose.aspect === "monospaced"
		default:
			return false
	}
}

/**
 * Names the ten OS/2 bytes, or returns undefined when a byte isn't defined
 * by the specification. Digits that are "any" are left out.
 */
export function panoseFromBytes(bytes: readonly number[]): Panose | undefined {
	if (bytes.length !== 10) return undefined
	const familyKind = PANOSE_FAMILY_KINDS[bytes[0] ?? -1]
	if (familyKind === undefined) return undefined
	const panose: Record<string, string> = { familyKind }
	const digits = Object.entries(panoseDigits(familyKind))
	for (const [index, byte] of bytes.slice(1).entries()) {
		const [digit, names] = digits[index] ?? []
		if (digit === undefined || names === undefined) {
			if (byte !== 0) return undefined
			continue
		}
		if (names.length === 1) continue
		const name = names[byte]
		if (name === undefined) return undefined
		if (name !== "any") panose[digit] = name
	}
	return panose as Panose
}
