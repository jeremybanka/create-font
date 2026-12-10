import { existsSync, readFileSync } from "node:fs"

import type { EditorFontSource, GlyphId } from "@create-font/states"
import { describe, expect, it } from "vite-plus/test"

import {
	automaticFeatureGlyphs,
	generateGlyphsAlternatesFeature,
	generateGlyphsAutomaticFeatures,
	generateProjectAutomaticFeatures,
} from "../src/automatic-features.ts"
import { analyzeFeaProject, feaProjectDefinitions } from "@create-font/source"

import { importGlyphsSource } from "../src/index.ts"

/**
 * The parts of a source the generator reads: glyph names, export state,
 * categories, and Unicode values.
 */
function sourceOf(
	glyphs: readonly (
		| string
		| readonly [
				name: string,
				codePoint?: number | undefined,
				exported?: boolean,
		  ]
	)[],
): EditorFontSource {
	const entries = glyphs.map((glyph) =>
		typeof glyph === "string" ? ([glyph] as const) : glyph,
	)
	return {
		glyphs: entries.map(([name, , exported]) => ({
			id: `glyph:${name}` as GlyphId,
			name,
			export: exported ?? true,
			layers: [],
		})),
		cmap: entries.flatMap(([name, codePoint]) =>
			codePoint === undefined
				? []
				: [{ codePoint, glyphId: `glyph:${name}` as GlyphId }],
		),
	} as unknown as EditorFontSource
}

const generate = (source: EditorFontSource, uppercaseClass = true) =>
	Object.fromEntries(
		generateGlyphsAutomaticFeatures(automaticFeatureGlyphs(source), {
			uppercaseClass,
		}),
	)

describe("Glyphs automatic features", () => {
	it("substitutes suffixed alternates in their features", () => {
		const generated = generate(
			sourceOf([
				["A", 65],
				["a", 97],
				["one", 49],
				["period", 46],
				"period.case",
				"a.ss01",
				"a.ss02",
				"a.cv01",
				"a.sc",
				"one.zero",
				"one.subs",
				["onesuperior", 185],
				"one.tf",
				"one.osf",
				"one.tosf",
				["b", 98],
				["b.ss03", undefined, false],
			]),
		)
		expect(generated).toMatchObject({
			"feature:case": "sub period by period.case;\n",
			"feature:ss01": "sub a by a.ss01;\n",
			"feature:ss02": "sub a by a.ss02;\n",
			"feature:cv01": "sub a by a.cv01;\n",
			// `salt` repeats the first stylistic set.
			"feature:salt": "sub a by a.ss01;\n",
			"feature:smcp": "sub a by a.sc;\n",
			// Capitals map to the small capitals named after lowercase.
			"feature:c2sc": "sub A by a.sc;\n",
			"feature:zero": "sub one by one.zero;\n",
			// One set of inferiors serves both inferior features.
			"feature:subs": "sub one by one.subs;\n",
			"feature:sinf": "sub one by one.subs;\n",
			"feature:sups": "sub one by onesuperior;\n",
			"feature:tnum": "sub one by one.tf;\nsub one.osf by one.tosf;\n",
			"feature:onum": "sub one by one.osf;\nsub one.tf by one.tosf;\n",
		})
		// Glyphs that do not export make no rules.
		expect(generated["feature:ss03"]).toBeUndefined()
	})

	it("sorts ligatures into liga and dlig and builds fractions and ordinals", () => {
		const figures = [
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
		].map((name, index) => [name, 48 + index] as const)
		const generated = generate(
			sourceOf([
				["A", 65],
				["a", 97],
				["f", 102],
				["i", 105],
				["T", 84],
				["h", 104],
				["slash", 47],
				["fraction", 0x2044],
				["ordfeminine", 0xaa],
				...figures,
				...figures.flatMap(([name]) => [`${name}.numr`, `${name}.dnom`]),
				"f_i",
				"T_h",
				"f_f",
				"T_h.liga",
			]),
		)
		expect(generated["feature:liga"]).toBe(
			"lookupflag IgnoreMarks;\nsub f i by f_i;\nsub f f by f_f;\nsub T h by T_h.liga;\n",
		)
		expect(generated["feature:dlig"]).toBe(
			"lookupflag IgnoreMarks;\nsub T h by T_h;\n",
		)
		const all = figures.map(([name]) => name)
		const numr = `[${all.map((name) => `${name}.numr`).join(" ")}]`
		const dnom = `[${all.map((name) => `${name}.dnom`).join(" ")}]`
		expect(generated["feature:frac"]).toBe(
			[
				"lookup FRAC {\n\tsub slash by fraction;\n} FRAC;\n",
				`lookup UP {\n\tsub [${all.join(" ")}] by ${numr};\n} UP;\n`,
				`lookup DOWN {\n\tsub fraction ${numr}' by ${dnom};\n\tsub ${dnom} ${numr}' by ${dnom};\n} DOWN;\n`,
			].join(""),
		)
		expect(generated["feature:ordn"]).toBe(
			`sub [${all.join(" ")}] [A a]' by ordfeminine;\n`,
		)
	})

	it("localizes Turkic, Romanian, suffixed, Dutch, and Catalan forms", () => {
		const generated = generate(
			sourceOf([
				["i", 105],
				["idotaccent", 0x130],
				["Scedilla", 0x15e],
				["Scommaaccent", 0x218],
				["acutecomb", 0x301],
				"acutecomb.loclPLK",
				["iacute", 0xed],
				["j", 106],
				"iacute_j.loclNLD",
				["l", 108],
				["periodcentered", 0xb7],
				["ldot", 0x140],
			]),
		)
		expect(generated["feature:locl"]).toBe(
			[
				"script latn;\nlanguage AZE;\nlookup locl_latn_0 {\n\tsub i by idotaccent;\n} locl_latn_0;\n",
				"language CRT;\nlookup locl_latn_0;\nlanguage KAZ;\nlookup locl_latn_0;\n",
				"language TAT;\nlookup locl_latn_0;\nlanguage TRK;\nlookup locl_latn_0;\n",
				"\nscript latn;\nlanguage ROM;\nlookup locl_latn_1 {\n\tsub Scedilla by Scommaaccent;\n} locl_latn_1;\n",
				"language MOL;\nlookup locl_latn_1;\n",
				"\nscript latn;\nlanguage PLK;\nlookup locl_latn_2 {\n\tsub acutecomb by acutecomb.loclPLK;\n} locl_latn_2;\n",
				"\nscript latn;\nlanguage NLD;\nlookup locl_latn_3 {\n\tsub iacute j by iacute_j.loclNLD;\n} locl_latn_3;\n",
				"\nscript latn;\nlanguage CAT;\nlookup locl_latn_4 {\n\tsub  l' periodcentered' l by ldot;\n} locl_latn_4;\n",
			].join(""),
		)
		expect(generated["prefix:Languagesystems"]).toBe(
			[
				"languagesystem DFLT dflt;\n",
				"\nlanguagesystem latn dflt;\n",
				...[
					"AZE",
					"CRT",
					"KAZ",
					"TAT",
					"TRK",
					"ROM",
					"MOL",
					"PLK",
					"NLD",
					"CAT",
				].map((language) => `languagesystem latn ${language};\n`),
			].join(""),
		)
	})

	it("composes dotless i and j and case marks, and lists capitals", () => {
		const source = sourceOf([
			["A", 65],
			["Alpha", 0x391],
			"A.sc",
			"A.alt",
			["i", 105],
			["j", 106],
			["idotless", 0x131],
			["jdotless", 0x237],
			["gravecomb", 0x300],
			["acutecomb", 0x301],
			// Below and overlay marks are not top accents.
			["cedillacomb", 0x327],
			["strokeshortcomb", 0x335],
			["tonos", 0x384],
			"tonos.case",
		])
		const generated = generate(source)
		expect(generated["class:Uppercase"]).toBe("A Alpha A.alt")
		expect(generated["feature:ccmp"]).toBe(
			[
				"lookup ccmp_DFLT_1 {\n",
				"\t@CombiningTopAccents = [acutecomb gravecomb];\n",
				"\tlookupflag UseMarkFilteringSet @CombiningTopAccents;\n",
				"\tsub i' @CombiningTopAccents by idotless;\n",
				"\tsub j' @CombiningTopAccents by jdotless;\n",
				"} ccmp_DFLT_1;\n",
				"\nlookup ccmp_Other_1 {\n",
				"\tlookupflag 0;\n",
				"\t@Markscomb = [tonos];\n",
				"\t@MarkscombCase = [tonos.case];\n",
				"\tsub @Markscomb @Markscomb' by @MarkscombCase;\n",
				"\tsub @Uppercase @Markscomb' by @MarkscombCase;\n",
				"} ccmp_Other_1;\n",
				"\nlookup ccmp_Other_2 {\n",
				"\tlookupflag 0;\n",
				"\tsub @Markscomb' @MarkscombCase by @MarkscombCase;\n",
				"\tsub @MarkscombCase @Markscomb' by @MarkscombCase;\n",
				"} ccmp_Other_2;\n",
			].join(""),
		)
		// Without an Uppercase class, the capitals are written inline.
		expect(generate(source, false)["feature:ccmp"]).toContain(
			"sub [A Alpha A.alt] @Markscomb' by @MarkscombCase;",
		)
	})

	it("references features with one-to-one substitutions in aalt", () => {
		const source = sourceOf([
			["a", 97],
			["b", 98],
			"a.alt",
			"b.alt",
			["f", 102],
			["i", 105],
			"f_i",
		])
		const feature = (name: string, code: string) => ({
			kind: "feature" as const,
			name,
			code,
		})
		expect(
			generateGlyphsAlternatesFeature(automaticFeatureGlyphs(source), [
				{ kind: "class", name: "ab", code: "a b" },
				feature("aalt", "feature salt;\n"),
				feature("ccmp", "sub a' b by a.alt;\n"),
				feature("liga", "sub f i by f_i;\nsub f' a by f_i;\n"),
				feature("calt", "sub @ab' f by b.alt;\n"),
				feature("dlig", "sub f i by f_i;\n"),
				feature("salt", "sub a from [a.alt b.alt];\n"),
			]),
		).toBe("feature calt;\nfeature salt;\n")
	})
})

const theia = new URL("../../../../samples/theia/", import.meta.url)
const theiaFiles = ["Theia_Glyphs_3.glyphs", "Theia_Glyphs_4.glyphs"].filter(
	(name) => existsSync(new URL(name, theia)),
)

describe.skipIf(theiaFiles.length === 0)("Theia automatic features", () => {
	it.each(theiaFiles)(
		"generates the automatic code Glyphs wrote in %s",
		(name) => {
			const result = importGlyphsSource(
				readFileSync(new URL(name, theia), "utf8"),
			)
			if (!result.ok) throw new Error("import failed")
			const { source, interchange } = result.value
			const entries = interchange.font.features
			const sections = entries.map(({ kind, name, importedCode }) => ({
				kind,
				name,
				code: importedCode!,
			}))
			const generated = generateGlyphsAutomaticFeatures(
				automaticFeatureGlyphs(source),
				{
					uppercaseClass: true,
				},
			)
			generated.set(
				"feature:aalt",
				generateGlyphsAlternatesFeature(
					automaticFeatureGlyphs(source),
					sections,
				)!,
			)
			const automatic = entries.filter(
				(entry) =>
					(entry.properties as { automatic?: unknown }).automatic === 1,
			)
			expect(automatic).toHaveLength(10)
			for (const entry of automatic)
				expect([
					entry.name,
					generated.get(`${entry.kind}:${entry.name}`),
				]).toEqual([entry.name, entry.importedCode])
		},
		60_000,
	)
})

describe("automatic features for projects not imported from Glyphs", () => {
	const glyphs = [
		["A", 0x41],
		["a", 0x61],
		"a.ss01",
		"b.ss02",
		["b", 0x62],
		["f", 0x66],
		["i", 0x69],
		"f_i",
	] as const
	const generate = (code: string) => {
		const source = sourceOf(glyphs)
		const path = "features/own.fea"
		const own = analyzeFeaProject({
			entries: [path],
			glyphs: source.glyphs.map((glyph, id) => ({ id, name: glyph.name })),
			sources: new Map([[path, code]]),
		})
		return generateProjectAutomaticFeatures(
			automaticFeatureGlyphs(source),
			feaProjectDefinitions(own),
			own.layout,
		)
	}

	it("generates features from glyph names, in Glyphs' order", () => {
		expect(generate("")).toBe(
			[
				"# Generated from glyph names; a feature or class defined in the project replaces its generated version.",
				"languagesystem DFLT dflt;",
				"@Uppercase = [A];",
				"feature aalt {",
				"feature salt;",
				"feature ss01;",
				"feature ss02;",
				"} aalt;",
				"feature liga {",
				"lookupflag IgnoreMarks;",
				"sub f i by f_i;",
				"} liga;",
				"feature salt {",
				"sub a by a.ss01;",
				"} salt;",
				"feature ss01 {",
				"sub a by a.ss01;",
				"} ss01;",
				"feature ss02 {",
				"sub b by b.ss02;",
				"} ss02;",
				"",
			].join("\n"),
		)
	})

	it("leaves features, classes, and language systems to the project's own code", () => {
		const code = generate(`
			languagesystem DFLT dflt;
			languagesystem grek dflt;
			@Uppercase = [A a];
			feature ss01 { sub b by b.ss02; } ss01;
			feature liga {} liga;
		`)!
		expect(code).toContain("languagesystem grek dflt;")
		expect(code).not.toContain("@Uppercase =")
		expect(code).not.toContain("feature ss01 {")
		expect(code).not.toContain("feature liga {")
		// The project's own ss01 still belongs in aalt.
		expect(code).toContain("feature ss01;")
		expect(code).toContain("feature ss02 {")
	})

	it("generates nothing without glyphs that name features", () => {
		const source = sourceOf(["space", ["a", 0x61]])
		expect(
			generateProjectAutomaticFeatures(
				automaticFeatureGlyphs(source),
				{ features: new Set(), classes: new Set(), languageSystems: [] },
				{},
			),
		).toBeUndefined()
	})
})
