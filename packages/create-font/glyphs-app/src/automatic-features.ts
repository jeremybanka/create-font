/**
 * Glyphs.app automatic feature code.
 *
 * Glyphs writes some classes, prefixes, and features for you from glyph
 * names: `a.ss01` makes `ss01`, `period.case` makes `case`, `f_f_i` makes a
 * `liga` rule, `acutecomb.loclPLK` makes Polish `locl`, and so on. Entries
 * flagged `automatic` are rewritten whenever the glyph set changes. This
 * module generates that code from a create-font source, in the form recent
 * Glyphs 3 versions write it, so a project imported from Glyphs keeps its
 * automatic features up to date as glyphs are added, renamed, or removed.
 */
import {
	analyzeFeaProject,
	type FeaProjectDefinitions,
} from "@create-font/source"
import type {
	EditorFontSource,
	GsubLookup,
	LayoutTable,
	OpenTypeLayout,
} from "@create-font/states"

export type AutomaticFeatureKind = "class" | "prefix" | "feature"

export interface AutomaticFeatureSection {
	readonly kind: AutomaticFeatureKind
	readonly name: string
	readonly code: string
}

/**
 * What the generator reads about one glyph, in glyph order. Storing this
 * list at import lets later builds ask whether the current glyphs generate
 * different code than the imported ones, whatever create-font version runs.
 */
export interface AutomaticFeatureGlyph {
	readonly name: string
	/** Unicode values, ascending; omitted when there are none. */
	readonly codePoints?: readonly number[]
	/** Set when the glyph does not export. */
	readonly unexported?: true
	/** Set when the glyph's category makes it a mark. */
	readonly mark?: true
}

/** The generator's inputs for a source. */
export function automaticFeatureGlyphs(
	source: EditorFontSource,
): AutomaticFeatureGlyph[] {
	const codePoints = new Map<string, number[]>()
	for (const entry of source.cmap) {
		const list = codePoints.get(entry.glyphId) ?? []
		list.push(entry.codePoint)
		codePoints.set(entry.glyphId, list)
	}
	return source.glyphs.map((glyph) => {
		const values = codePoints.get(glyph.id)?.toSorted((a, b) => a - b)
		return {
			name: glyph.name,
			...(values === undefined ? {} : { codePoints: values }),
			...(glyph.export ? {} : { unexported: true as const }),
			...(glyph.category === "mark" || glyph.category === "nonspacing-mark"
				? { mark: true as const }
				: {}),
		}
	})
}

/** Identity of a feature entry, as `kind:name`. */
export function automaticFeatureKey(
	kind: AutomaticFeatureKind,
	name: string,
): string {
	return `${kind}:${name}`
}

/** Glyphs' usual feature order, for placing newly generated features. */
export const GLYPHS_FEATURE_ORDER: readonly string[] = [
	"aalt",
	"ccmp",
	"locl",
	"subs",
	"sinf",
	"sups",
	"numr",
	"dnom",
	"frac",
	"ordn",
	"lnum",
	"pnum",
	"tnum",
	"onum",
	"case",
	"c2sc",
	"smcp",
	"c2pc",
	"pcap",
	"liga",
	"dlig",
	"hlig",
	"rlig",
	"calt",
	"salt",
	...Array.from(
		{ length: 20 },
		(_, index) => `ss${String(index + 1).padStart(2, "0")}`,
	),
	...Array.from(
		{ length: 99 },
		(_, index) => `cv${String(index + 1).padStart(2, "0")}`,
	),
	"swsh",
	"titl",
	"hist",
	"init",
	"medi",
	"fina",
	"isol",
	"zero",
	"fwid",
	"hwid",
	"ital",
]

const FIGURES = [
	"zero",
	"one",
	"two",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
	"nine",
] as const

/** Ligatures Glyphs puts in `liga`; every other ligature goes to `dlig`. */
const COMMON_LIGATURES = new Set([
	"f_f",
	"f_i",
	"f_l",
	"f_f_i",
	"f_f_l",
	"fi",
	"fl",
	"lu_lakkhangyao-thai",
	"ru_lakkhangyao-thai",
])

/** Precomposed ligatures whose names do not spell their components. */
const LEGACY_LIGATURES: Readonly<Record<string, readonly string[]>> = {
	ff: ["f", "f"],
	fi: ["f", "i"],
	fl: ["f", "l"],
	ffi: ["f", "f", "i"],
	ffl: ["f", "f", "l"],
}

/** Single substitution features named by a glyph-name suffix. */
const SUFFIX_FEATURES: Readonly<Record<string, string>> = {
	case: "case",
	c2sc: "c2sc",
	c2pc: "c2pc",
	sups: "sups",
	subs: "subs",
	sinf: "sinf",
	numr: "numr",
	dnom: "dnom",
	zero: "zero",
	osf: "onum",
	lf: "lnum",
	tf: "tnum",
	pf: "pnum",
	salt: "salt",
	swsh: "swsh",
	titl: "titl",
	hist: "hist",
	init: "init",
	medi: "medi",
	fina: "fina",
	isol: "isol",
	full: "fwid",
	fullwidth: "fwid",
	fwid: "fwid",
	half: "hwid",
	hwid: "hwid",
	italic: "ital",
}

/** Languages that share Glyphs' built-in Turkic dotted i. */
const TURKIC = ["AZE", "CRT", "KAZ", "TAT", "TRK"] as const
const ROMANIAN = ["ROM", "MOL"] as const
const ROMANIAN_PAIRS = [
	["Scedilla", "Scommaaccent"],
	["scedilla", "scommaaccent"],
	["Tcedilla", "Tcommaaccent"],
	["tcedilla", "tcommaaccent"],
] as const

const SCRIPT_TAGS: readonly (readonly [RegExp, string])[] = [
	[/\p{Script=Latin}/u, "latn"],
	[/\p{Script=Greek}/u, "grek"],
	[/\p{Script=Cyrillic}/u, "cyrl"],
	[/\p{Script=Armenian}/u, "armn"],
	[/\p{Script=Georgian}/u, "geor"],
	[/\p{Script=Hebrew}/u, "hebr"],
	[/\p{Script=Arabic}/u, "arab"],
	[/\p{Script=Thai}/u, "thai"],
]

const COMBINING_ABOVE = "̀"
const COMBINING_BELOW = "̖"

/**
 * Whether a code point is a combining mark of canonical combining class 230
 * (above). JavaScript exposes no combining classes, but canonical reordering
 * reveals them: a class-230 mark keeps its place beside U+0300 (230) and
 * moves ahead of U+0316 (220).
 */
function isTopMark(codePoint: number): boolean {
	const mark = String.fromCodePoint(codePoint)
	if (!/\p{M}/u.test(mark) || mark.normalize("NFD") !== mark) return false
	const stays = (text: string) => text.normalize("NFD") === text
	return (
		stays(COMBINING_ABOVE + mark) &&
		stays(mark + COMBINING_ABOVE) &&
		!stays(mark + COMBINING_BELOW)
	)
}

/** Exported glyphs, in order, with what their names and Unicode values say. */
class GlyphFacts {
	readonly names: readonly string[]
	readonly #names: ReadonlySet<string>
	readonly #codePoints = new Map<string, number>()
	readonly #byCodePoint = new Map<number, string>()
	readonly #marks = new Set<string>()

	constructor(glyphs: readonly AutomaticFeatureGlyph[]) {
		const exported = glyphs.filter((glyph) => glyph.unexported !== true)
		this.names = exported.map((glyph) => glyph.name)
		this.#names = new Set(this.names)
		for (const glyph of exported) {
			const [first] = glyph.codePoints ?? []
			if (first !== undefined) this.#codePoints.set(glyph.name, first)
			for (const codePoint of glyph.codePoints ?? [])
				if (!this.#byCodePoint.has(codePoint))
					this.#byCodePoint.set(codePoint, glyph.name)
			if (glyph.mark === true) this.#marks.add(glyph.name)
		}
	}

	has(name: string): boolean {
		return this.#names.has(name)
	}

	/** The glyph's own Unicode value, or that of the glyph its name extends. */
	codePoint(name: string): number | undefined {
		return (
			this.#codePoints.get(name) ??
			this.#codePoints.get(name.split(".")[0] ?? name)
		)
	}

	character(name: string): string | undefined {
		const codePoint = this.codePoint(name)
		return codePoint === undefined ? undefined : String.fromCodePoint(codePoint)
	}

	glyphFor(character: string): string | undefined {
		const codePoint = character.codePointAt(0)
		return codePoint === undefined || character.length > 2
			? undefined
			: this.#byCodePoint.get(codePoint)
	}

	isUppercase(name: string): boolean {
		const character = this.character(name)
		return character !== undefined && /[\p{Lu}\p{Lt}]/u.test(character)
	}

	isLowercase(name: string): boolean {
		const character = this.character(name)
		return character !== undefined && /\p{Ll}/u.test(character)
	}

	/** Combining marks and spacing modifier symbols such as `tonos`. */
	isMark(name: string): boolean {
		if (this.#marks.has(name)) return true
		const character = this.character(name)
		return character !== undefined && /[\p{M}\p{Sk}]/u.test(character)
	}

	isTopMark(name: string): boolean {
		const codePoint = this.#codePoints.get(name)
		return codePoint !== undefined && isTopMark(codePoint)
	}

	/** OpenType script of the glyph; marks and symbols default to Latin. */
	script(name: string): string {
		const character = this.character(name)
		if (character !== undefined)
			for (const [pattern, tag] of SCRIPT_TAGS)
				if (pattern.test(character)) return tag
		return "latn"
	}

	/** Components of a ligature name such as `f_f_i` or `lam_alef-ar`. */
	ligatureComponents(base: string): readonly string[] | undefined {
		const legacy = LEGACY_LIGATURES[base]
		if (legacy !== undefined)
			return legacy.every((name) => this.has(name)) ? legacy : undefined
		if (!base.includes("_") || base.startsWith("_")) return undefined
		const script = /-[^_-]+$/u.exec(base)?.[0] ?? ""
		const parts = base.split("_")
		const components = parts.map((part) => {
			if (this.has(part)) return part
			const scripted = part.endsWith(script) ? part : `${part}${script}`
			return this.has(scripted) ? scripted : undefined
		})
		return parts.length >= 2 &&
			components.every((name): name is string => name !== undefined)
			? components
			: undefined
	}
}

interface SingleRule {
	readonly from: string
	readonly to: string
}

/** Collects `sub a by b;` rules per feature in first-seen order. */
class SingleRules {
	readonly #features = new Map<string, Map<string, string>>()

	add(feature: string, from: string, to: string): void {
		const rules = this.#features.get(feature) ?? new Map<string, string>()
		if (!rules.has(from)) rules.set(from, to)
		this.#features.set(feature, rules)
	}

	rules(feature: string): readonly SingleRule[] {
		return [...(this.#features.get(feature) ?? [])].map(([from, to]) => ({
			from,
			to,
		}))
	}

	features(): readonly string[] {
		return [...this.#features.keys()]
	}
}

function singleCode(rules: readonly SingleRule[]): string {
	return rules.map(({ from, to }) => `sub ${from} by ${to};\n`).join("")
}

interface LocalizedLanguage {
	readonly script: string
	readonly language: string
	readonly rules: string[]
}

/**
 * Localized forms, in Glyphs' order: the built-in Turkic and Romanian
 * rules, then other `.loclXXX` glyphs, then Dutch and Catalan, which Glyphs
 * also knows built in.
 */
function localizedLanguages(facts: GlyphFacts): LocalizedLanguage[] {
	const languages = new Map<string, LocalizedLanguage>()
	const add = (script: string, language: string, rule: string) => {
		const key = `${script} ${language}`
		const entry = languages.get(key) ?? { script, language, rules: [] }
		if (!entry.rules.includes(rule)) entry.rules.push(rule)
		languages.set(key, entry)
	}

	const dottedI = ["idotaccent", "i.loclTRK", "i.TRK"].find((name) =>
		facts.has(name),
	)
	if (facts.has("i") && dottedI !== undefined)
		for (const language of TURKIC) add("latn", language, `sub i by ${dottedI};`)
	for (const [from, to] of ROMANIAN_PAIRS)
		if (facts.has(from) && facts.has(to))
			for (const language of ROMANIAN)
				add("latn", language, `sub ${from} by ${to};`)

	const localized = facts.names.flatMap((name) => {
		const match = /^(.+)\.locl([A-Z]{3}[A-Z ]?)$/u.exec(name)
		if (match === null || name === dottedI) return []
		const [, base, language] = match as unknown as [string, string, string]
		const components = facts.has(base) ? [base] : facts.ligatureComponents(base)
		return components === undefined
			? []
			: [{ name, language: language.trim(), components }]
	})
	for (const dutch of [false, true])
		for (const { name, language, components } of localized)
			if ((language === "NLD") === dutch)
				add(
					facts.script(components[0]!),
					language,
					`sub ${components.join(" ")} by ${name};`,
				)

	if (facts.has("periodcentered"))
		for (const [letter, ligature] of [
			["l", "ldot"],
			["L", "Ldot"],
		] as const)
			if (facts.has(letter) && facts.has(ligature))
				add(
					"latn",
					"CAT",
					`sub  ${letter}' periodcentered' ${letter} by ${ligature};`,
				)
	return [...languages.values()]
}

function localizedCode(languages: readonly LocalizedLanguage[]): string {
	// Languages with identical rules share one lookup.
	const groups: { script: string; rules: string; languages: string[] }[] = []
	for (const { script, language, rules } of languages) {
		const text = rules.join("\n")
		const group = groups.find(
			(candidate) => candidate.script === script && candidate.rules === text,
		)
		if (group === undefined)
			groups.push({ script, rules: text, languages: [language] })
		else group.languages.push(language)
	}
	const counts = new Map<string, number>()
	return groups
		.map(({ script, rules, languages: members }) => {
			const index = counts.get(script) ?? 0
			counts.set(script, index + 1)
			const name = `locl_${script}_${index}`
			const body = rules
				.split("\n")
				.map((rule) => `\t${rule}\n`)
				.join("")
			return [
				`script ${script};\n`,
				`language ${members[0]};\n`,
				`lookup ${name} {\n${body}} ${name};\n`,
				...members
					.slice(1)
					.map((language) => `language ${language};\nlookup ${name};\n`),
			].join("")
		})
		.join("\n")
}

function languageSystemsCode(languages: readonly LocalizedLanguage[]): string {
	const scripts = new Map<string, string[]>()
	for (const { script, language } of languages) {
		if (script === "DFLT") continue
		const list = scripts.get(script) ?? []
		if (!list.includes(language)) list.push(language)
		scripts.set(script, list)
	}
	const lines = [...scripts].map(([script, list]) =>
		[
			`languagesystem ${script} dflt;\n`,
			...list.map((language) => `languagesystem ${script} ${language};\n`),
		].join(""),
	)
	return ["languagesystem DFLT dflt;\n", ...lines].join("\n")
}

function lookupBlock(name: string, lines: readonly string[]): string {
	return `lookup ${name} {\n${lines.map((line) => `\t${line}\n`).join("")}} ${name};\n`
}

function compositionCode(
	facts: GlyphFacts,
	uppercase: string | undefined,
	markLigatures: readonly string[],
): string | undefined {
	const lookups: string[] = []
	const topAccents = facts.names
		.filter((name) => facts.isTopMark(name))
		.toSorted()
	const dotless = (["i", "j"] as const).filter(
		(letter) => facts.has(letter) && facts.has(`${letter}dotless`),
	)
	if (topAccents.length > 0 && dotless.length > 0)
		lookups.push(
			lookupBlock("ccmp_DFLT_1", [
				`@CombiningTopAccents = [${topAccents.join(" ")}];`,
				"lookupflag UseMarkFilteringSet @CombiningTopAccents;",
				...dotless.map(
					(letter) =>
						`sub ${letter}' @CombiningTopAccents by ${letter}dotless;`,
				),
			]),
		)

	let other = 0
	const caseMarks = facts.names.filter(
		(name) => facts.isMark(name) && facts.has(`${name}.case`),
	)
	if (caseMarks.length > 0) {
		other += 1
		lookups.push(
			lookupBlock(`ccmp_Other_${other}`, [
				"lookupflag 0;",
				`@Markscomb = [${caseMarks.join(" ")}];`,
				`@MarkscombCase = [${caseMarks.map((name) => `${name}.case`).join(" ")}];`,
				"sub @Markscomb @Markscomb' by @MarkscombCase;",
				...(uppercase === undefined
					? []
					: [`sub ${uppercase} @Markscomb' by @MarkscombCase;`]),
			]),
		)
		other += 1
		lookups.push(
			lookupBlock(`ccmp_Other_${other}`, [
				"lookupflag 0;",
				"sub @Markscomb' @MarkscombCase by @MarkscombCase;",
				"sub @MarkscombCase @Markscomb' by @MarkscombCase;",
			]),
		)
	}
	if (markLigatures.length > 0) {
		other += 1
		lookups.push(
			lookupBlock(`ccmp_Other_${other}`, ["lookupflag 0;", ...markLigatures]),
		)
	}
	return lookups.length === 0 ? undefined : lookups.join("\n")
}

function fractionCode(facts: GlyphFacts): string | undefined {
	const figures = FIGURES.filter(
		(figure) =>
			facts.has(figure) &&
			facts.has(`${figure}.numr`) &&
			facts.has(`${figure}.dnom`),
	)
	if (figures.length === 0 || !facts.has("fraction")) return undefined
	const plain = `[${figures.join(" ")}]`
	const numerators = `[${figures.map((figure) => `${figure}.numr`).join(" ")}]`
	const denominators = `[${figures.map((figure) => `${figure}.dnom`).join(" ")}]`
	return [
		...(facts.has("slash")
			? [lookupBlock("FRAC", ["sub slash by fraction;"])]
			: []),
		lookupBlock("UP", [`sub ${plain} by ${numerators};`]),
		lookupBlock("DOWN", [
			`sub fraction ${numerators}' by ${denominators};`,
			`sub ${denominators} ${numerators}' by ${denominators};`,
		]),
	].join("")
}

function ordinalCode(facts: GlyphFacts): string | undefined {
	const figures = FIGURES.filter((figure) => facts.has(figure))
	if (figures.length === 0) return undefined
	const lines = (
		[
			["ordfeminine", ["A", "a"]],
			["ordmasculine", ["O", "o"]],
		] as const
	).flatMap(([ordinal, letters]) => {
		const present = letters.filter((letter) => facts.has(letter))
		return facts.has(ordinal) && present.length > 0
			? [`sub [${figures.join(" ")}] [${present.join(" ")}]' by ${ordinal};\n`]
			: []
	})
	return lines.length === 0 ? undefined : lines.join("")
}

/**
 * Generated code for Glyphs' automatic classes, prefixes, and features,
 * keyed by {@link automaticFeatureKey}. `aalt` depends on the other
 * features' final code; see {@link generateGlyphsAlternatesFeature}.
 */
export function generateGlyphsAutomaticFeatures(
	glyphs: readonly AutomaticFeatureGlyph[],
	options: { readonly uppercaseClass: boolean },
): Map<string, string> {
	const facts = new GlyphFacts(glyphs)
	const generated = new Map<string, string>()
	const set = (
		kind: AutomaticFeatureKind,
		name: string,
		code: string | undefined,
	) => {
		if (code !== undefined && code !== "")
			generated.set(automaticFeatureKey(kind, name), code)
	}

	const uppercase = facts.names.filter(
		(name) =>
			facts.isUppercase(name) &&
			!name.includes("_") &&
			!/\.(sc|smcp|c2sc|pc|pcap|c2pc)(\.|$)/u.test(name),
	)
	set("class", "Uppercase", uppercase.join(" "))

	const languages = localizedLanguages(facts)
	set("prefix", "Languagesystems", languageSystemsCode(languages))
	set("feature", "locl", localizedCode(languages))

	// Ligatures, by feature.
	const ligatures = new Map<string, string[]>()
	const markLigatures: string[] = []
	for (const name of facts.names) {
		const [base, ...suffixes] = name.split(".")
		if (base === undefined || base === "") continue
		const components = facts.ligatureComponents(base)
		if (components === undefined) continue
		const rule = `sub ${components.join(" ")} by ${name};`
		if (
			suffixes.length === 0 &&
			components.every((component) => facts.isMark(component))
		) {
			markLigatures.push(rule)
			continue
		}
		const feature =
			suffixes.length === 0
				? COMMON_LIGATURES.has(base)
					? "liga"
					: "dlig"
				: suffixes.length === 1
					? {
							liga: "liga",
							dlig: "dlig",
							hlig: "hlig",
							hist: "hlig",
							rlig: "rlig",
						}[suffixes[0]!]
					: undefined
		if (feature === undefined) continue
		const list = ligatures.get(feature) ?? []
		list.push(rule)
		ligatures.set(feature, list)
	}
	for (const [feature, rules] of ligatures)
		set(
			"feature",
			feature,
			["lookupflag IgnoreMarks;\n", ...rules.map((rule) => `${rule}\n`)].join(
				"",
			),
		)

	set(
		"feature",
		"ccmp",
		compositionCode(
			facts,
			options.uppercaseClass
				? "@Uppercase"
				: uppercase.length === 0
					? undefined
					: `[${uppercase.join(" ")}]`,
			markLigatures,
		),
	)

	// Single substitutions named by suffix.
	const singles = new SingleRules()
	for (const name of facts.names) {
		const dot = name.lastIndexOf(".")
		if (dot <= 0) {
			const named = /^(.+)(superior|inferior)$/u.exec(name)
			if (named !== null && facts.has(named[1]!))
				singles.add(named[2] === "superior" ? "sups" : "subs", named[1]!, name)
			continue
		}
		const base = name.slice(0, dot)
		const suffix = name.slice(dot + 1)
		if (!facts.has(base)) continue
		if (/^(ss(0[1-9]|1\d|20)|cv(0[1-9]|[1-9]\d))$/u.test(suffix))
			singles.add(suffix, base, name)
		else if (
			suffix === "sc" ||
			suffix === "smcp" ||
			suffix === "pc" ||
			suffix === "pcap"
		) {
			const petite = suffix === "pc" || suffix === "pcap"
			if (facts.isUppercase(base))
				singles.add(petite ? "c2pc" : "c2sc", base, name)
			else {
				singles.add(petite ? "pcap" : "smcp", base, name)
				const character = facts.character(base)
				const upper =
					character === undefined
						? undefined
						: facts.glyphFor(character.toUpperCase())
				if (upper !== undefined && !facts.has(`${upper}.${suffix}`))
					singles.add(petite ? "c2pc" : "c2sc", upper, name)
			}
		} else if (suffix === "tosf") {
			if (facts.has(`${base}.tf`)) singles.add("onum", `${base}.tf`, name)
			if (facts.has(`${base}.osf`)) singles.add("tnum", `${base}.osf`, name)
		} else {
			const feature = SUFFIX_FEATURES[suffix]
			if (feature !== undefined) singles.add(feature, base, name)
		}
	}
	// One set of inferiors serves both `subs` and `sinf`; `salt` defaults to
	// the first stylistic set.
	const singleFeature = (feature: string): readonly SingleRule[] => {
		const own = singles.rules(feature)
		if (own.length > 0) return own
		if (feature === "subs") return singles.rules("sinf")
		if (feature === "sinf") return singles.rules("subs")
		if (feature === "salt") return singles.rules("ss01")
		return own
	}
	const singleFeatures = new Set(singles.features())
	if (singleFeatures.has("subs") || singleFeatures.has("sinf"))
		for (const feature of ["subs", "sinf"]) singleFeatures.add(feature)
	if (singleFeatures.has("ss01")) singleFeatures.add("salt")
	for (const feature of singleFeatures)
		set("feature", feature, singleCode(singleFeature(feature)))

	set("feature", "frac", fractionCode(facts))
	set("feature", "ordn", ordinalCode(facts))
	return generated
}

/** Whether compiled GSUB lookups make any one-to-one substitution. */
function substitutesSingles(
	table: LayoutTable<GsubLookup>,
	lookupIndices: readonly number[],
	seen = new Set<number>(),
): boolean {
	return lookupIndices.some((index) => {
		if (seen.has(index)) return false
		seen.add(index)
		const lookup = table.lookups[index]
		if (lookup === undefined) return false
		if (lookup.type === "single" || lookup.type === "alternate") return true
		return (
			lookup.type === "chain" &&
			substitutesSingles(
				table,
				lookup.rules.flatMap((rule) =>
					rule.lookups.map((reference) => reference.lookupIndex),
				),
				seen,
			)
		)
	})
}

/**
 * Fallback when feature code does not compile: whether any statement looks
 * like a one-to-one substitution (`sub a by b`, `sub a' c by b`,
 * `sub a from [b c]`).
 */
function looksLikeSingles(code: string): boolean {
	const statements = code
		.replaceAll(/#[^\n]*/gu, "")
		.split(";")
		.map((statement) => statement.trim().replaceAll(/\s+/gu, " "))
	return statements.some((statement) => {
		const match = /^(?:sub|substitute) (.+?) (by|from) (.+)$/u.exec(statement)
		if (match === null) return false
		if (match[2] === "from") return true
		const tokens = (text: string) =>
			text.match(/\[[^\]]*\]'?|[^\s[\]]+/gu) ?? []
		const input = tokens(match[1]!)
		const marked = input.filter((token) => token.endsWith("'"))
		const lookups = /\blookup\b/u.test(match[1]!)
		return (
			!lookups &&
			(marked.length > 0 ? marked.length : input.length) === 1 &&
			tokens(match[3]!).length === 1
		)
	})
}

/** Features `aalt` never references, whatever their rules. */
const NOT_ALTERNATES = new Set(["aalt", "ccmp", "liga", "dlig", "hlig", "rlig"])

/**
 * Glyphs' `aalt`: a `feature xxxx;` reference to every feature that makes
 * one-to-one substitutions, except composition and ligature features.
 */
export function generateGlyphsAlternatesFeature(
	glyphs: readonly AutomaticFeatureGlyph[],
	sections: readonly AutomaticFeatureSection[],
): string | undefined {
	const features = sections.filter(
		(section) =>
			section.kind === "feature" && !NOT_ALTERNATES.has(section.name),
	)
	if (features.length === 0) return undefined
	const path = "features/glyphs.fea"
	const text = sections
		.filter((section) => section.name !== "aalt")
		.map((section) =>
			section.kind === "class"
				? `@${section.name} = [${section.code}];\n`
				: section.kind === "prefix"
					? `${section.code}\n`
					: `feature ${section.name} {\n${section.code}\n} ${section.name};\n`,
		)
		.join("")
	const analysis = analyzeFeaProject({
		entries: [path],
		glyphs: glyphs.map((glyph, id) => ({
			export: glyph.unexported !== true,
			id,
			name: glyph.name,
		})),
		sources: new Map([[path, text]]),
	})
	const gsub = analysis.layout.gsub
	const referenced = features.filter((section) => {
		if (analysis.ok && gsub !== undefined)
			return substitutesSingles(
				gsub,
				gsub.features
					.filter((feature) => feature.tag === section.name)
					.flatMap((feature) => feature.lookups),
			)
		return looksLikeSingles(section.code)
	})
	return referenced.length === 0
		? undefined
		: referenced.map((section) => `feature ${section.name};\n`).join("")
}

/**
 * Automatic feature code for a project that was not imported from Glyphs,
 * generated from glyph names as Glyphs would, to compile ahead of the
 * project's own feature files. Features and classes the project defines
 * itself are left to it, as a manual feature replaces an automatic one in
 * Glyphs. `aalt` also references the project's own one-to-one features.
 * Undefined when there is nothing to generate.
 */
export function generateProjectAutomaticFeatures(
	glyphs: readonly AutomaticFeatureGlyph[],
	defined: FeaProjectDefinitions,
	/** The project's own compiled layout, to find its one-to-one features. */
	projectLayout: OpenTypeLayout,
): string | undefined {
	let generated = generateGlyphsAutomaticFeatures(glyphs, {
		uppercaseClass: true,
	})
	const uppercaseKey = automaticFeatureKey("class", "Uppercase")
	const hasUppercase =
		defined.classes.has("@Uppercase") || generated.has(uppercaseKey)
	if (!hasUppercase)
		generated = generateGlyphsAutomaticFeatures(glyphs, {
			uppercaseClass: false,
		})
	const sections: AutomaticFeatureSection[] = []
	for (const [key, code] of generated) {
		const [kind, name] = key.split(/:(.*)/su) as [AutomaticFeatureKind, string]
		if (kind === "class" && defined.classes.has(`@${name}`)) continue
		if (kind === "feature" && defined.features.has(name)) continue
		if (kind === "prefix") continue
		sections.push({ kind, name, code })
	}
	const rank = (name: string) => {
		const index = GLYPHS_FEATURE_ORDER.indexOf(name)
		return index < 0 ? GLYPHS_FEATURE_ORDER.length : index
	}
	const features = sections
		.filter((section) => section.kind === "feature")
		.toSorted((left, right) => rank(left.name) - rank(right.name))
	const classes = sections.filter((section) => section.kind === "class")

	const references: string[] = []
	if (!defined.features.has("aalt")) {
		const own = generateGlyphsAlternatesFeature(glyphs, [
			...classes,
			...features,
		])
		for (const match of (own ?? "").matchAll(/feature (\S+);/gu))
			references.push(match[1]!)
		const gsub = projectLayout.gsub
		if (gsub !== undefined)
			for (const tag of new Set(gsub.features.map((feature) => feature.tag)))
				if (
					!NOT_ALTERNATES.has(tag) &&
					!references.includes(tag) &&
					substitutesSingles(
						gsub,
						gsub.features
							.filter((feature) => feature.tag === tag)
							.flatMap((feature) => feature.lookups),
					)
				)
					references.push(tag)
	}
	if (features.length === 0 && classes.length === 0 && references.length === 0)
		return undefined

	// Language systems go first, merging the project's own with those the
	// generated `locl` needs, so every feature registers under all of them.
	const systems: string[] = ["DFLT dflt"]
	const prefix = generated.get(automaticFeatureKey("prefix", "Languagesystems"))
	for (const match of (prefix ?? "").matchAll(/languagesystem (\S+) (\S+);/gu))
		if (!systems.includes(`${match[1]} ${match[2]}`))
			systems.push(`${match[1]} ${match[2]}`)
	for (const system of defined.languageSystems)
		if (!systems.includes(system)) systems.push(system)

	return [
		"# Generated from glyph names; a feature or class defined in the project replaces its generated version.\n",
		...systems.map((system) => `languagesystem ${system};\n`),
		...classes.map((section) => `@${section.name} = [${section.code}];\n`),
		...(references.length === 0
			? []
			: [
					`feature aalt {\n${references.map((tag) => `feature ${tag};\n`).join("")}} aalt;\n`,
				]),
		...features.map(
			(section) =>
				`feature ${section.name} {\n${section.code.replace(/\n?$/u, "\n")}} ${section.name};\n`,
		),
	].join("")
}
