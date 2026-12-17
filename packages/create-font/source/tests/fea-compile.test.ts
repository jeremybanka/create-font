import type { GsubLookup, OpenTypeLayout } from "@create-font/states"
import { describe, expect, test } from "vite-plus/test"

import { analyzeFeaProject } from "../src/fea.ts"

const NAMES = [
	".notdef",
	"a",
	"b",
	"c",
	"a.sc",
	"b.sc",
	"c.sc",
	"f",
	"i",
	"l",
	"f_i",
	"f_l",
	"acutecomb",
	"gravecomb",
	"idotless",
	"i.TRK",
	"a.alt",
	"a.ss01",
	"b.ss01",
] as const
const id = Object.fromEntries(
	NAMES.map((name, index) => [name, index]),
) as Record<(typeof NAMES)[number], number>

function compile(code: string): OpenTypeLayout {
	const analysis = analyzeFeaProject({
		entries: ["features/test.fea"],
		glyphs: NAMES.map((name, index) => ({ id: index, name })),
		sources: new Map([["features/test.fea", code]]),
	})
	expect(analysis.diagnostics).toEqual([])
	return analysis.layout
}

/** Feature tag to lookup indices, merged over language systems. */
function features(layout: OpenTypeLayout): Record<string, number[]> {
	const result: Record<string, number[]> = {}
	for (const { tag, lookups } of layout.gsub?.features ?? [])
		result[tag] = [...new Set([...(result[tag] ?? []), ...lookups])]
	return result
}

const lookups = (layout: OpenTypeLayout): readonly GsubLookup[] =>
	layout.gsub?.lookups ?? []

describe("Adobe feature compilation", () => {
	test("carries stylistic set names alongside substitutions", () => {
		const layout = compile(
			'feature ss01 { featureNames { name "Alternate 4"; }; sub a by a.ss01; } ss01;',
		)
		expect(layout.stylisticSetNames).toEqual({ ss01: "Alternate 4" })
		expect(features(layout)).toEqual({ ss01: [0] })
	})
	test("reports unsupported localized stylistic set labels", () => {
		const analysis = analyzeFeaProject({
			entries: ["a.fea"],
			glyphs: NAMES.map((name, index) => ({ id: index, name })),
			sources: new Map([
				[
					"a.fea",
					'feature ss02 { featureNames { name 3 1 1036 "Autre"; }; sub a by b; } ss02;',
				],
			]),
		})
		expect(
			analysis.diagnostics.some((d) => d.message.includes("English")),
		).toBe(true)
	})
	test("expands named, inline, and ranged classes into one lookup", () => {
		const layout = compile(
			"@lower = [a-c];\nfeature smcp { sub @lower by [a.sc-c.sc]; } smcp;",
		)
		expect(lookups(layout)).toEqual([
			{
				type: "single",
				flags: 0,
				mapping: [
					[id.a, id["a.sc"]],
					[id.b, id["b.sc"]],
					[id.c, id["c.sc"]],
				],
			},
		])
	})

	test("starts a lookup whenever the rule type or lookup flags change", () => {
		const layout = compile(
			[
				"feature liga {",
				"  sub f i by f_i;",
				"  sub a by a.alt;",
				"  lookupflag IgnoreMarks;",
				"  sub f l by f_l;",
				"} liga;",
			].join("\n"),
		)
		expect(lookups(layout).map(({ type, flags }) => [type, flags])).toEqual([
			["ligature", 0],
			["single", 0],
			["ligature", 8],
		])
		expect(features(layout)).toEqual({ liga: [0, 1, 2] })
	})

	test("shares a named lookup between the features that reference it", () => {
		const layout = compile(
			[
				"lookup ALT { sub a by a.alt; } ALT;",
				"feature salt { lookup ALT; } salt;",
				"feature ss01 { lookup ALT; sub b by b.ss01; } ss01;",
			].join("\n"),
		)
		expect(lookups(layout)).toHaveLength(2)
		expect(features(layout)).toEqual({ salt: [0], ss01: [0, 1] })
	})

	test("registers features under their scripts and languages", () => {
		const layout = compile(
			[
				"languagesystem DFLT dflt;",
				"languagesystem latn dflt;",
				"languagesystem latn TRK;",
				"feature locl {",
				"  script latn;",
				"  language TRK exclude_dflt;",
				"  sub i by i.TRK;",
				"} locl;",
				"feature smcp { sub a by a.sc; } smcp;",
			].join("\n"),
		)
		const tags = (index: number) => layout.gsub!.features[index]!.tag
		expect(
			layout
				.gsub!.languageSystems.toSorted((left, right) =>
					`${left.script}${left.language}` < `${right.script}${right.language}`
						? -1
						: 1,
				)
				.map(({ script, language, features }) => [
					script,
					language,
					features.map(tags).toSorted(),
				]),
		).toEqual([
			["DFLT", "dflt", ["smcp"]],
			["latn", "TRK ", ["locl", "smcp"]],
			["latn", "dflt", ["smcp"]],
		])
	})

	test("chains contextual rules through shared subsidiary lookups", () => {
		const layout = compile(
			[
				"@marks = [acutecomb gravecomb];",
				"feature ccmp {",
				"  lookupflag UseMarkFilteringSet @marks;",
				"  sub i' @marks by idotless;",
				"  sub i' b @marks by idotless;",
				"} ccmp;",
			].join("\n"),
		)
		expect(layout.markFilteringSets).toEqual([[id.acutecomb, id.gravecomb]])
		expect(lookups(layout)).toEqual([
			{
				type: "chain",
				flags: 0x10,
				markFilteringSet: 0,
				rules: [
					{
						backtrack: [],
						input: [[id.i]],
						lookahead: [[id.acutecomb, id.gravecomb]],
						lookups: [{ sequenceIndex: 0, lookupIndex: 1 }],
					},
					{
						backtrack: [],
						input: [[id.i]],
						lookahead: [[id.b], [id.acutecomb, id.gravecomb]],
						lookups: [{ sequenceIndex: 0, lookupIndex: 1 }],
					},
				],
			},
			{
				type: "single",
				flags: 0x10,
				markFilteringSet: 0,
				mapping: [[id.i, id.idotless]],
			},
		])
	})

	test("collects the alternates of referenced features into aalt", () => {
		const layout = compile(
			[
				"feature aalt { feature salt; feature ss01; } aalt;",
				"feature salt { sub a by a.alt; } salt;",
				"feature ss01 { sub [a b] by [a.ss01 b.ss01]; } ss01;",
			].join("\n"),
		)
		expect(lookups(layout)[0]).toEqual({
			type: "alternate",
			flags: 0,
			mapping: [
				[id.a, [id["a.alt"], id["a.ss01"]]],
				[id.b, [id["b.ss01"]]],
			],
		})
		expect(features(layout).aalt).toEqual([0])
	})

	test("reports unknown glyphs and lookups that mix rule types", () => {
		const analysis = analyzeFeaProject({
			entries: ["features/test.fea"],
			glyphs: NAMES.map((name, index) => ({ id: index, name })),
			sources: new Map([
				[
					"features/test.fea",
					"lookup MIXED { sub a by b; sub f i by f_i; } MIXED;\nfeature salt { sub a by zzz; } salt;",
				],
			]),
		})
		expect(analysis.ok).toBe(false)
		expect(analysis.diagnostics.map(({ code }) => code)).toEqual([
			"fea.semantic",
			"fea.unknown_glyph",
		])
	})
})
