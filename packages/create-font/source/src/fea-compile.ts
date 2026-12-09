/**
 * Compiles Adobe feature syntax (as parsed by fea-rs) into resolved OpenType
 * layout: GSUB and GPOS lookups registered per language system.
 *
 * Lookup boundaries, language-system registration and `aalt` follow
 * fontTools feaLib, so feature files compile the way Glyphs, fontmake and
 * makeotf users expect. Glyph classes are global from their definition on,
 * as in makeotf (Glyphs' generated `ccmp` defines classes inside one lookup
 * and uses them in the next).
 */

import type {
	GposLookup,
	GsubLookup,
	LayoutAnchor,
	LayoutLanguageSystem,
	LayoutTable,
	LayoutValuePair,
	LayoutValueRecord,
	OpenTypeLayout,
} from "@create-font/states"

import type {
	FeaSourceRange,
	FeaSyntaxDocument,
	FeaSyntaxElement,
	FeaSyntaxNode,
	FeaSyntaxRange,
	FeaSyntaxToken,
	FeatureSubstitutionIr,
} from "./fea-core.ts"

export interface FeaCompileDocument {
	readonly syntax: FeaSyntaxDocument
	readonly toRange: (range: FeaSyntaxRange) => FeaSourceRange
}

export interface FeaCompileInput {
	/** Normalized entry paths, compiled in order as if concatenated. */
	readonly entries: readonly string[]
	readonly documents: ReadonlyMap<string, FeaCompileDocument>
	/** Resolves an `include(...)` path written in `fromPath`. */
	readonly resolveInclude: (
		fromPath: string,
		includePath: string,
	) => string | undefined
	/** Exported glyph names to compiled glyph IDs. */
	readonly glyphs: ReadonlyMap<string, number>
	readonly unexportedGlyphs: ReadonlySet<string>
}

interface FeaCompileDiagnostic {
	readonly code: string
	readonly message: string
	readonly path: string
	readonly range: FeaSourceRange
	readonly severity: "error" | "warning"
}

export interface FeaLayoutCompilation {
	readonly layout: OpenTypeLayout
	/** Literal substitutions, for the editor's preview shaper. */
	readonly ir: readonly FeatureSubstitutionIr[]
	readonly diagnostics: readonly FeaCompileDiagnostic[]
}

interface BuilderBase {
	readonly flags: number
	readonly markFilteringSet: number | undefined
	index: number
}

type Builder = BuilderBase &
	(
		| { readonly kind: "single"; readonly mapping: Map<number, number> }
		| { readonly kind: "multiple"; readonly mapping: Map<number, number[]> }
		| { readonly kind: "alternate"; readonly mapping: Map<number, number[]> }
		| {
				readonly kind: "ligature"
				readonly ligatures: Map<string, { components: number[]; glyph: number }>
		  }
		| { readonly kind: "chain"; readonly rules: ChainRule[] }
		| {
				readonly kind: "singlePos"
				readonly values: Map<number, LayoutValueRecord>
		  }
		| {
				readonly kind: "pairPos"
				/** Glyph pairs win over class pairs, and earlier pairs over later ones. */
				readonly glyphPairs: Map<string, LayoutValuePair>
				readonly classPairs: Map<string, LayoutValuePair>
		  }
		| {
				readonly kind: "cursive"
				readonly entries: Map<
					number,
					{ entry: LayoutAnchor | null; exit: LayoutAnchor | null }
				>
		  }
		| (MarkAttachmentBuilder & {
				readonly kind: "markBase" | "markMark"
				readonly bases: Map<number, (LayoutAnchor | null)[]>
		  })
		| (MarkAttachmentBuilder & {
				readonly kind: "markLigature"
				readonly ligatures: Map<number, (LayoutAnchor | null)[][]>
		  })
		| { readonly kind: "chainPos"; readonly rules: ChainRule[] }
	)

interface MarkAttachmentBuilder {
	/** Mark class names in order of first use; the index is the class. */
	readonly classes: string[]
	readonly marks: Map<number, { markClass: number; anchor: LayoutAnchor }>
}

type BuilderKind = Builder["kind"]

const GPOS_KINDS: ReadonlySet<BuilderKind> = new Set([
	"singlePos",
	"pairPos",
	"cursive",
	"markBase",
	"markMark",
	"markLigature",
	"chainPos",
])

function tableOf(lookup: Builder): "GSUB" | "GPOS" {
	return GPOS_KINDS.has(lookup.kind) ? "GPOS" : "GSUB"
}

interface MarkClass {
	/** Members in definition order with their anchors. */
	readonly glyphs: Map<number, LayoutAnchor>
	used: boolean
}

/** Features whose bare-number value records adjust the vertical advance. */
const VERTICAL_FEATURES = new Set(["vkrn", "vpal", "vhal", "valt"])

interface ChainRule {
	readonly backtrack: number[][]
	readonly input: number[][]
	readonly lookahead: number[][]
	/** Lookups to apply at each input position. */
	readonly lookups: (readonly Builder[])[]
}

interface FeatureEntry {
	readonly script: string
	readonly language: string
	readonly feature: string
	lookups: Builder[]
}

/** A glyph or class operand: glyph IDs in written order. */
interface Operand {
	readonly glyphs: number[]
	readonly isClass: boolean
	readonly isNull?: boolean
	readonly node: FeaSyntaxElement
}

const triviaKinds = new Set(["Comment", "Whitespace"])
const flagKeywords = new Map([
	["RightToLeftKw", 1],
	["IgnoreBaseGlyphsKw", 2],
	["IgnoreLigaturesKw", 4],
	["IgnoreMarksKw", 8],
])
const MAX_PREVIEW_EXPANSION = 64

function isNode(element: FeaSyntaxElement): element is FeaSyntaxNode {
	return element.type === "node"
}

function childNodes(node: FeaSyntaxNode): FeaSyntaxNode[] {
	return node.children.filter(isNode)
}

function childTokens(node: FeaSyntaxNode): FeaSyntaxToken[] {
	return node.children.filter(
		(child): child is FeaSyntaxToken =>
			child.type === "token" && !triviaKinds.has(child.kind),
	)
}

function child(node: FeaSyntaxNode, kind: string): FeaSyntaxNode | undefined {
	return childNodes(node).find((candidate) => candidate.kind === kind)
}

/** Pads a script or language tag to four characters; `dflt` stays as is. */
function normalizeTag(tag: string): string {
	return tag.padEnd(4, " ")
}

function featureKey(script: string, language: string, feature: string): string {
	return `${script}\0${language}\0${feature}`
}

function cartesian(sets: readonly (readonly number[])[]): number[][] {
	let result: number[][] = [[]]
	for (const set of sets)
		result = result.flatMap((prefix) => set.map((glyph) => [...prefix, glyph]))
	return result
}

function unique(glyphs: readonly number[]): number[] {
	return [...new Set(glyphs)]
}

function sameValue(left: LayoutValueRecord, right: LayoutValueRecord): boolean {
	return (
		(left.xPlacement ?? 0) === (right.xPlacement ?? 0) &&
		(left.yPlacement ?? 0) === (right.yPlacement ?? 0) &&
		(left.xAdvance ?? 0) === (right.xAdvance ?? 0) &&
		(left.yAdvance ?? 0) === (right.yAdvance ?? 0)
	)
}

function samePair(left: LayoutValuePair, right: LayoutValuePair): boolean {
	return (
		sameValue(left.first ?? {}, right.first ?? {}) &&
		sameValue(left.second ?? {}, right.second ?? {})
	)
}

class FeaCompiler {
	readonly diagnostics: FeaCompileDiagnostic[] = []
	readonly ir: FeatureSubstitutionIr[] = []
	readonly #input: FeaCompileInput
	readonly #classes = new Map<string, number[]>()
	readonly #declaredSystems: LayoutLanguageSystem[] = []
	readonly #lookups: Builder[] = []
	readonly #named = new Map<string, Builder | null>()
	readonly #features = new Map<string, FeatureEntry>()
	readonly #markSets: number[][] = []
	readonly #markSetKeys: string[] = []
	readonly #aaltFeatures: string[] = []
	#aaltSystems: LayoutLanguageSystem[] | undefined
	readonly #activeIncludes: string[] = []
	readonly #markClasses = new Map<string, MarkClass>()
	readonly #anchors = new Map<string, LayoutAnchor>()
	readonly #values = new Map<string, LayoutValueRecord | null>()

	// Current block state.
	#path = ""
	#document: FeaCompileDocument | undefined
	#feature: string | undefined
	#lookupName: string | undefined
	#script = "DFLT"
	#systems: LayoutLanguageSystem[] = []
	#flags = 0
	#markSet: number | undefined
	#current: Builder | undefined

	constructor(input: FeaCompileInput) {
		this.#input = input
	}

	compile(): OpenTypeLayout {
		for (const entry of this.#input.entries) this.#compileDocument(entry)
		return this.#build()
	}

	// -- Diagnostics -----------------------------------------------------

	#sourceRange(element: FeaSyntaxElement): FeaSourceRange {
		return this.#document!.toRange(element.range)
	}

	#error(
		element: FeaSyntaxElement,
		message: string,
		code = "fea.semantic",
	): void {
		this.diagnostics.push({
			code,
			message,
			path: this.#path,
			range: this.#sourceRange(element),
			severity: "error",
		})
	}

	#warning(
		element: FeaSyntaxElement,
		message: string,
		code = "fea.semantic",
	): void {
		this.diagnostics.push({
			code,
			message,
			path: this.#path,
			range: this.#sourceRange(element),
			severity: "warning",
		})
	}

	#unsupported(node: FeaSyntaxNode): void {
		this.#error(
			node,
			`Unsupported create-font Adobe feature semantics in ${node.kind}.`,
			"fea.unsupported",
		)
	}

	// -- Documents and blocks --------------------------------------------

	#compileDocument(path: string): void {
		const document = this.#input.documents.get(path)
		if (document === undefined || this.#activeIncludes.includes(path)) return
		const previous = { path: this.#path, document: this.#document }
		this.#activeIncludes.push(path)
		this.#path = path
		this.#document = document
		this.#statements(document.syntax.root, "top")
		this.#activeIncludes.pop()
		this.#path = previous.path
		this.#document = previous.document
	}

	#include(node: FeaSyntaxNode): void {
		const target = childTokens(node).find((token) => token.kind === "Path")
		if (target === undefined) return
		const resolved = this.#input.resolveInclude(this.#path, target.text)
		if (resolved !== undefined) this.#compileDocument(resolved)
	}

	#statements(
		block: FeaSyntaxNode,
		context: "top" | "feature" | "lookup",
	): void {
		for (const node of childNodes(block)) {
			switch (node.kind) {
				case "IncludeNode":
					this.#include(node)
					break
				case "GlyphClassDefNode":
					this.#classDefinition(node)
					break
				case "LanguageSystemNode":
					if (context === "top") this.#languageSystem(node)
					else this.#unsupported(node)
					break
				case "FeatureNode":
					if (context === "top") this.#featureBlock(node)
					else this.#unsupported(node)
					break
				case "LookupBlockNode":
					if (context === "lookup") this.#unsupported(node)
					else this.#lookupBlock(node)
					break
				case "LookupRefNode":
					if (context === "feature") this.#lookupReference(node)
					else this.#unsupported(node)
					break
				case "ScriptNode":
					if (context === "feature") this.#scriptStatement(node)
					else this.#unsupported(node)
					break
				case "LanguageNode":
					if (context === "feature") this.#languageStatement(node)
					else this.#unsupported(node)
					break
				case "LookupFlagNode":
					if (context === "top") this.#unsupported(node)
					else this.#lookupFlag(node)
					break
				case "SubtableNode":
					break
				case "AaltFeatureNode":
					if (this.#feature === "aalt") this.#aaltReference(node)
					else this.#unsupported(node)
					break
				case "GsubType1":
				case "GsubType2":
				case "GsubType3":
				case "GsubType4":
				case "GsubType5":
				case "GsubType6":
				case "GsubIgnore":
					if (context === "top") this.#unsupported(node)
					else this.#substitution(node)
					break
				case "MarkClassNode":
					this.#markClass(node)
					break
				case "AnchorDefNode":
					this.#anchorDefinition(node)
					break
				case "ValueRecordDefNode":
					this.#valueDefinition(node)
					break
				case "GposType1":
				case "GposType2":
				case "GposType3":
				case "GposType4":
				case "GposType5":
				case "GposType6":
				case "GposType7":
				case "GposType8":
				case "GposIgnore":
					if (context === "top") this.#unsupported(node)
					else this.#positioning(node)
					break
				default:
					this.#unsupported(node)
			}
		}
	}

	#languageSystem(node: FeaSyntaxNode): void {
		const tags = childTokens(node).filter((token) => token.kind === "Tag")
		if (tags.length !== 2)
			return this.#error(node, "Expected a script and a language tag.")
		const system = {
			script: normalizeTag(tags[0]!.text),
			language: tags[1]!.text === "dflt" ? "dflt" : normalizeTag(tags[1]!.text),
		}
		if (
			!this.#declaredSystems.some(
				(declared) =>
					declared.script === system.script &&
					declared.language === system.language,
			)
		)
			this.#declaredSystems.push(system)
	}

	#defaultSystems(): LayoutLanguageSystem[] {
		return this.#declaredSystems.length > 0
			? [...this.#declaredSystems]
			: [{ script: "DFLT", language: "dflt" }]
	}

	#featureBlock(node: FeaSyntaxNode): void {
		const tags = childTokens(node).filter((token) => token.kind === "Tag")
		if (tags.length !== 2 || tags[0]!.text !== tags[1]!.text)
			return this.#error(
				node,
				"Expected matching opening and closing feature tags.",
			)
		const tag = tags[0]!.text
		this.#feature = tag
		this.#systems = this.#defaultSystems()
		this.#script = "DFLT"
		this.#current = undefined
		this.#flags = 0
		this.#markSet = undefined
		if (tag === "aalt") this.#aaltSystems ??= [...this.#systems]
		this.#statements(node, "feature")
		this.#feature = undefined
		this.#systems = []
		this.#current = undefined
		this.#flags = 0
		this.#markSet = undefined
	}

	#lookupBlock(node: FeaSyntaxNode): void {
		const labels = childTokens(node).filter((token) => token.kind === "Label")
		const name = labels[0]?.text
		if (name === undefined || labels[1]?.text !== name)
			return this.#error(
				node,
				"Expected matching opening and closing lookup names.",
			)
		if (this.#named.has(name))
			return this.#error(node, `Lookup ${name} is already defined.`)
		this.#lookupName = name
		this.#named.set(name, null)
		this.#current = undefined
		if (this.#feature === undefined) {
			this.#flags = 0
			this.#markSet = undefined
		}
		this.#statements(node, "lookup")
		this.#lookupName = undefined
		this.#current = undefined
		if (this.#feature === undefined) {
			this.#flags = 0
			this.#markSet = undefined
		}
	}

	#lookupReference(node: FeaSyntaxNode): void {
		const name = childTokens(node).find((token) => token.kind === "Ident")?.text
		this.#current = undefined
		if (name === undefined || !this.#named.has(name))
			return this.#error(node, `Unknown lookup ${name ?? ""}.`)
		const lookup = this.#named.get(name)
		if (lookup !== null && lookup !== undefined) this.#addToFeature(lookup)
	}

	#scriptStatement(node: FeaSyntaxNode): void {
		const tag = childTokens(node).find((token) => token.kind === "Tag")?.text
		if (tag === undefined) return
		if (this.#feature === "aalt")
			return this.#error(node, "Script statements are not allowed in aalt.")
		this.#current = undefined
		this.#script = normalizeTag(tag)
		this.#flags = 0
		this.#markSet = undefined
		this.#setLanguage("dflt", true)
	}

	#languageStatement(node: FeaSyntaxNode): void {
		const tokens = childTokens(node)
		const tag = tokens.find((token) => token.kind === "Tag")?.text
		if (tag === undefined) return
		if (this.#feature === "aalt")
			return this.#error(node, "Language statements are not allowed in aalt.")
		if (tokens.some((token) => token.kind === "RequiredKw"))
			this.#warning(
				node,
				"Required features are compiled as ordinary features.",
				"fea.required_feature",
			)
		this.#setLanguage(
			tag === "dflt" ? "dflt" : normalizeTag(tag),
			!tokens.some((token) => token.kind === "ExcludeDfltKw"),
		)
	}

	#setLanguage(language: string, includeDefault: boolean): void {
		this.#current = undefined
		const feature = this.#feature!
		const defaults = this.#features.get(
			featureKey(this.#script, "dflt", feature),
		)?.lookups
		const entry = this.#entry(this.#script, language, feature)
		if (
			(language === "dflt" || includeDefault) &&
			defaults !== undefined &&
			defaults.length > 0
		)
			entry.lookups = [...defaults]
		else if (defaults !== undefined)
			entry.lookups = entry.lookups.filter(
				(lookup) => !defaults.includes(lookup),
			)
		this.#systems = [{ script: this.#script, language }]
	}

	#entry(script: string, language: string, feature: string): FeatureEntry {
		const key = featureKey(script, language, feature)
		let entry = this.#features.get(key)
		if (entry === undefined) {
			entry = { script, language, feature, lookups: [] }
			this.#features.set(key, entry)
		}
		return entry
	}

	#addToFeature(lookup: Builder): void {
		for (const system of this.#systems)
			this.#entry(system.script, system.language, this.#feature!).lookups.push(
				lookup,
			)
	}

	#aaltReference(node: FeaSyntaxNode): void {
		const tag = childTokens(node).find((token) => token.kind === "Tag")?.text
		if (tag !== undefined && !this.#aaltFeatures.includes(tag))
			this.#aaltFeatures.push(tag)
	}

	#lookupFlag(node: FeaSyntaxNode): void {
		let flags = 0
		let markSet: number | undefined
		const items = node.children.filter(
			(element) => !(element.type === "token" && triviaKinds.has(element.kind)),
		)
		for (let index = 0; index < items.length; index += 1) {
			const item = items[index]!
			if (item.type !== "token") continue
			if (item.kind === "Number") flags = Number(item.text)
			else if (flagKeywords.has(item.kind))
				flags |= flagKeywords.get(item.kind)!
			else if (item.kind === "UseMarkFilteringSetKw") {
				const operand = items[index + 1]
				index += 1
				const resolved =
					operand === undefined ? undefined : this.#resolveAll([operand], node)
				if (resolved === undefined) return
				flags |= 0x10
				markSet = this.#markFilteringSet(resolved[0]!.glyphs)
			} else if (item.kind === "MarkAttachmentTypeKw")
				return this.#unsupported(node)
		}
		if (!Number.isInteger(flags) || flags < 0 || flags > 0xffff)
			return this.#error(node, `Invalid lookup flag ${flags}.`)
		if ((flags & 0x10) !== 0 && markSet === undefined)
			return this.#error(
				node,
				"Numeric lookup flags cannot select a mark filtering set.",
			)
		this.#flags = flags
		this.#markSet = markSet
	}

	#markFilteringSet(glyphs: readonly number[]): number {
		const key = unique(glyphs)
			.sort((left, right) => left - right)
			.join(",")
		const existing = this.#markSetKeys.indexOf(key)
		if (existing >= 0) return existing
		this.#markSets.push(unique(glyphs))
		this.#markSetKeys.push(key)
		return this.#markSets.length - 1
	}

	// -- Glyphs and classes ----------------------------------------------

	#classDefinition(node: FeaSyntaxNode): void {
		const name = childTokens(node).find(
			(token) => token.kind === "NamedGlyphClass",
		)
		const value = node.children.filter(
			(element) =>
				(isNode(element) && element.kind === "GlyphClass") ||
				(element.type === "token" &&
					element.kind === "NamedGlyphClass" &&
					element !== name),
		)[0]
		if (name === undefined || value === undefined)
			return this.#error(node, "Expected a glyph class definition.")
		const resolved = this.#resolveAll([value], node)
		if (resolved === undefined) return
		this.#classes.set(name.text, resolved[0]!.glyphs)
	}

	/**
	 * Resolves operands for one statement, reporting every missing glyph in
	 * one diagnostic. Returns undefined when any operand fails.
	 */
	#resolveAll(
		elements: readonly FeaSyntaxElement[],
		statement: FeaSyntaxNode,
	): Operand[] | undefined {
		const missing: string[] = []
		let failed = false
		const operands: Operand[] = []
		for (const element of elements) {
			const operand = this.#resolve(element, missing)
			if (operand === undefined) failed = true
			else operands.push(operand)
		}
		if (missing.length > 0) {
			const list = [...new Set(missing)]
			const unexported = list.every((glyph) =>
				this.#input.unexportedGlyphs.has(glyph),
			)
			this.#error(
				statement,
				unexported
					? `Unexported glyph${list.length === 1 ? "" : "s"}: ${list.join(", ")}.`
					: `Unknown glyph${list.length === 1 ? "" : "s"}: ${list.join(", ")}.`,
				unexported ? "fea.unexported_glyph" : "fea.unknown_glyph",
			)
			return undefined
		}
		return failed ? undefined : operands
	}

	#glyph(name: string, missing: string[]): number | undefined {
		const glyph = this.#input.glyphs.get(name)
		if (glyph === undefined) missing.push(name)
		return glyph
	}

	#knownName(name: string): boolean {
		return (
			this.#input.glyphs.has(name) || this.#input.unexportedGlyphs.has(name)
		)
	}

	#resolve(
		element: FeaSyntaxElement,
		missing: string[] = [],
	): Operand | undefined {
		if (element.type === "token") {
			switch (element.kind) {
				case "GlyphName": {
					const glyph = this.#glyph(element.text, missing)
					return glyph === undefined
						? { glyphs: [], isClass: false, node: element }
						: { glyphs: [glyph], isClass: false, node: element }
				}
				case "GlyphNameOrRange": {
					const names = this.#nameOrRange(element)
					if (names === undefined) return undefined
					const glyphs = names.flatMap((name) => {
						const glyph = this.#glyph(name, missing)
						return glyph === undefined ? [] : [glyph]
					})
					return { glyphs, isClass: names.length > 1, node: element }
				}
				case "NamedGlyphClass": {
					const glyphs =
						this.#classes.get(element.text) ??
						(this.#markClasses.has(element.text)
							? [...this.#markClasses.get(element.text)!.glyphs.keys()]
							: undefined)
					if (glyphs === undefined) {
						this.#error(element, `Unknown glyph class ${element.text}.`)
						return undefined
					}
					return { glyphs: [...glyphs], isClass: true, node: element }
				}
				case "NullKw":
					return { glyphs: [], isClass: false, isNull: true, node: element }
				default:
					this.#error(
						element,
						`Unsupported glyph reference ${element.text}.`,
						"fea.unsupported",
					)
					return undefined
			}
		}
		if (element.kind === "GlyphClass") {
			const glyphs: number[] = []
			for (const member of element.children) {
				if (
					member.type === "token" &&
					(triviaKinds.has(member.kind) ||
						["LSquare", "RSquare", "Backslash"].includes(member.kind))
				)
					continue
				if (isNode(member) && member.kind === "GlyphRange") {
					const ends = childTokens(member).filter(
						(token) => token.kind !== "Hyphen" && token.kind !== "Backslash",
					)
					const names =
						ends.length === 2
							? this.#glyphRange(member, ends[0]!.text, ends[1]!.text)
							: undefined
					if (names === undefined) return undefined
					for (const name of names) {
						const glyph = this.#glyph(name, missing)
						if (glyph !== undefined) glyphs.push(glyph)
					}
					continue
				}
				const operand = this.#resolve(member, missing)
				if (operand === undefined) return undefined
				glyphs.push(...operand.glyphs)
			}
			return { glyphs, isClass: true, node: element }
		}
		this.#unsupported(element)
		return undefined
	}

	#nameOrRange(token: FeaSyntaxToken): string[] | undefined {
		if (this.#knownName(token.text)) return [token.text]
		const splits: [string, string][] = []
		for (
			let index = token.text.indexOf("-");
			index > 0;
			index = token.text.indexOf("-", index + 1)
		) {
			const start = token.text.slice(0, index)
			const end = token.text.slice(index + 1)
			if (this.#knownName(start) && this.#knownName(end))
				splits.push([start, end])
		}
		if (splits.length === 0) return [token.text]
		if (splits.length > 1) {
			this.#error(token, `Ambiguous glyph range ${token.text}.`)
			return undefined
		}
		return this.#glyphRange(token, splits[0]![0], splits[0]![1])
	}

	/** Expands `a.sc-d.sc` or `a01-a05` the way feaLib does. */
	#glyphRange(
		element: FeaSyntaxElement,
		start: string,
		end: string,
	): string[] | undefined {
		const fail = () => {
			this.#error(element, `Bad glyph range ${start}-${end}.`)
			return undefined
		}
		if (start.length !== end.length) return fail()
		let prefix = 0
		while (prefix < start.length && start[prefix] === end[prefix]) prefix += 1
		let suffix = 0
		while (
			suffix < start.length - prefix &&
			start[start.length - 1 - suffix] === end[end.length - 1 - suffix]
		)
			suffix += 1
		const head = start.slice(0, prefix)
		const tail = start.slice(start.length - suffix)
		const from = start.slice(prefix, start.length - suffix)
		const to = end.slice(prefix, end.length - suffix)
		if (from >= to) return fail()
		if (
			(/^[A-Z]$/u.test(from) && /^[A-Z]$/u.test(to)) ||
			(/^[a-z]$/u.test(from) && /^[a-z]$/u.test(to))
		) {
			const names: string[] = []
			for (let code = from.charCodeAt(0); code <= to.charCodeAt(0); code += 1)
				names.push(`${head}${String.fromCharCode(code)}${tail}`)
			return names
		}
		if (/^[0-9]{1,3}$/u.test(from) && /^[0-9]{1,3}$/u.test(to)) {
			const names: string[] = []
			for (let number = Number(from); number <= Number(to); number += 1)
				names.push(`${head}${String(number).padStart(from.length, "0")}${tail}`)
			return names
		}
		return fail()
	}

	// -- Substitution rules ----------------------------------------------

	#getLookup(kind: BuilderKind, node: FeaSyntaxNode): Builder | undefined {
		const current = this.#current
		if (
			current !== undefined &&
			current.kind === kind &&
			current.flags === this.#flags &&
			current.markFilteringSet === this.#markSet
		)
			return current
		if (this.#lookupName !== undefined && current !== undefined) {
			this.#error(
				node,
				"Within a named lookup block, all rules must be of the same lookup type and flag.",
			)
			return undefined
		}
		const lookup = this.#newBuilder(kind)
		if (this.#lookupName !== undefined)
			this.#named.set(this.#lookupName, lookup)
		if (this.#feature !== undefined) this.#addToFeature(lookup)
		this.#current = lookup
		return lookup
	}

	#newBuilder(kind: BuilderKind): Builder {
		const base = {
			flags: this.#flags,
			markFilteringSet: this.#markSet,
			index: -1,
		}
		let lookup: Builder
		switch (kind) {
			case "single":
				lookup = { ...base, kind, mapping: new Map() }
				break
			case "multiple":
			case "alternate":
				lookup = { ...base, kind, mapping: new Map() }
				break
			case "ligature":
				lookup = { ...base, kind, ligatures: new Map() }
				break
			case "chain":
			case "chainPos":
				lookup = { ...base, kind, rules: [] }
				break
			case "singlePos":
				lookup = { ...base, kind, values: new Map() }
				break
			case "pairPos":
				lookup = { ...base, kind, glyphPairs: new Map(), classPairs: new Map() }
				break
			case "cursive":
				lookup = { ...base, kind, entries: new Map() }
				break
			case "markBase":
			case "markMark":
				lookup = {
					...base,
					kind,
					classes: [],
					marks: new Map(),
					bases: new Map(),
				}
				break
			case "markLigature":
				lookup = {
					...base,
					kind,
					classes: [],
					marks: new Map(),
					ligatures: new Map(),
				}
				break
		}
		this.#lookups.push(lookup)
		return lookup
	}

	#substitution(node: FeaSyntaxNode): void {
		switch (node.kind) {
			case "GsubType5":
			case "GsubType6":
				return this.#contextual(node)
			case "GsubIgnore":
				return this.#ignore(node)
		}
		const elements = node.children.filter(
			(element) =>
				(isNode(element) && element.kind === "GlyphClass") ||
				(element.type === "token" &&
					[
						"GlyphName",
						"GlyphNameOrRange",
						"NamedGlyphClass",
						"NullKw",
					].includes(element.kind)),
		)
		const separator = node.children.findIndex(
			(element) =>
				element.type === "token" &&
				(element.kind === "ByKw" || element.kind === "FromKw"),
		)
		const before = elements.filter(
			(element) => node.children.indexOf(element) < separator,
		)
		const after = elements.filter(
			(element) => node.children.indexOf(element) > separator,
		)
		const operands = this.#resolveAll([...before, ...after], node)
		if (operands === undefined) return
		const input = operands.slice(0, before.length)
		const output = operands.slice(before.length)
		switch (node.kind) {
			case "GsubType1":
				if (output[0]?.isNull === true) return this.#multiple(node, input, [])
				return this.#single(node, input, output)
			case "GsubType2":
				return this.#multiple(node, input, output)
			case "GsubType3":
				return this.#alternate(node, input, output)
			case "GsubType4":
				return this.#ligature(node, input, output)
		}
	}

	#singleMapping(
		node: FeaSyntaxNode,
		input: readonly Operand[],
		output: readonly Operand[],
	): [number, number][] | undefined {
		const from = input[0]
		const to = output[0]
		if (
			input.length !== 1 ||
			output.length !== 1 ||
			from === undefined ||
			to === undefined
		) {
			this.#error(
				node,
				"A single substitution replaces one glyph or class with one glyph or class.",
			)
			return undefined
		}
		if (to.glyphs.length === 1)
			return from.glyphs.map((glyph) => [glyph, to.glyphs[0]!])
		if (from.glyphs.length === to.glyphs.length)
			return from.glyphs.map((glyph, index) => [glyph, to.glyphs[index]!])
		this.#error(
			node,
			`The replacement class has ${to.glyphs.length} glyphs but the input has ${from.glyphs.length}.`,
		)
		return undefined
	}

	#single(
		node: FeaSyntaxNode,
		input: readonly Operand[],
		output: readonly Operand[],
	): void {
		const mapping = this.#singleMapping(node, input, output)
		if (mapping === undefined) return
		const lookup = this.#getLookup("single", node)
		if (lookup?.kind !== "single") return
		for (const [from, to] of mapping) {
			const existing = lookup.mapping.get(from)
			if (existing !== undefined && existing !== to)
				return this.#error(
					node,
					"This glyph already has a different single substitution in this lookup.",
				)
			lookup.mapping.set(from, to)
		}
		this.#preview(
			node,
			mapping.map(([from, to]) => ({ from: [from], to })),
		)
	}

	#multiple(
		node: FeaSyntaxNode,
		input: readonly Operand[],
		output: readonly Operand[],
	): void {
		if (input.length !== 1 || input[0]!.glyphs.length === 0)
			return this.#error(node, "A multiple substitution replaces one glyph.")
		const replacement = output.flatMap((operand) => {
			if (operand.isClass)
				this.#error(node, "Multiple substitution outputs must be glyphs.")
			return operand.glyphs
		})
		if (output.some((operand) => operand.isClass)) return
		const lookup = this.#getLookup("multiple", node)
		if (lookup?.kind !== "multiple") return
		for (const glyph of input[0]!.glyphs) {
			const existing = lookup.mapping.get(glyph)
			if (
				existing !== undefined &&
				existing.join(",") !== replacement.join(",")
			)
				return this.#error(
					node,
					"This glyph already has a different multiple substitution in this lookup.",
				)
			lookup.mapping.set(glyph, replacement)
		}
	}

	#alternate(
		node: FeaSyntaxNode,
		input: readonly Operand[],
		output: readonly Operand[],
	): void {
		if (
			input.length !== 1 ||
			input[0]!.glyphs.length !== 1 ||
			output.length !== 1
		)
			return this.#error(
				node,
				"An alternate substitution maps one glyph to a class.",
			)
		const lookup = this.#getLookup("alternate", node)
		if (lookup?.kind !== "alternate") return
		const glyph = input[0]!.glyphs[0]!
		if (lookup.mapping.has(glyph))
			return this.#error(
				node,
				"This glyph already has alternates in this lookup.",
			)
		lookup.mapping.set(glyph, [...output[0]!.glyphs])
	}

	#ligature(
		node: FeaSyntaxNode,
		input: readonly Operand[],
		output: readonly Operand[],
	): void {
		if (
			input.length < 2 ||
			output.length !== 1 ||
			output[0]!.glyphs.length !== 1
		)
			return this.#error(
				node,
				"A ligature substitution replaces a glyph sequence with one glyph.",
			)
		const lookup = this.#getLookup("ligature", node)
		if (lookup?.kind !== "ligature") return
		const glyph = output[0]!.glyphs[0]!
		const sequences = cartesian(input.map((operand) => operand.glyphs))
		for (const components of sequences) {
			const key = components.join(",")
			const existing = lookup.ligatures.get(key)
			if (existing !== undefined && existing.glyph !== glyph)
				return this.#error(
					node,
					"This sequence already has a different ligature in this lookup.",
				)
			lookup.ligatures.set(key, { components, glyph })
		}
		this.#preview(
			node,
			sequences.map((from) => ({ from, to: glyph })),
		)
	}

	/** Splits a contextual rule into backtrack, marked input and lookahead operands. */
	#contextParts(node: FeaSyntaxNode):
		| {
				readonly backtrack: number[][]
				readonly input: number[][]
				readonly lookahead: number[][]
				readonly references: (readonly string[])[]
		  }
		| undefined {
		const sequence = (name: string) =>
			(child(node, name)?.children ?? []).filter(
				(element) =>
					!(element.type === "token" && triviaKinds.has(element.kind)),
			)
		const backtrack = sequence("BacktrackSequence")
		const lookahead = sequence("LookaheadSequence")
		const marked = sequence("ContextSequence").filter(
			(element): element is FeaSyntaxNode =>
				isNode(element) && element.kind === "ContextGlyphNode",
		)
		const markedOperands = marked.map((glyphNode) =>
			glyphNode.children.find(
				(element) =>
					(isNode(element) && element.kind === "GlyphClass") ||
					(element.type === "token" &&
						["GlyphName", "GlyphNameOrRange", "NamedGlyphClass"].includes(
							element.kind,
						)),
			)!,
		)
		const references = marked.map((glyphNode) =>
			childNodes(glyphNode)
				.filter((reference) => reference.kind === "LookupRefNode")
				.map(
					(reference) =>
						childTokens(reference).find((token) => token.kind === "Ident")
							?.text ?? "",
				),
		)
		const operands = this.#resolveAll(
			[...backtrack, ...markedOperands, ...lookahead],
			node,
		)
		if (operands === undefined) return undefined
		const sets = operands.map((operand) => unique(operand.glyphs))
		if (marked.length === 0) {
			this.#error(node, "A contextual rule needs at least one marked glyph.")
			return undefined
		}
		return {
			backtrack: sets.slice(0, backtrack.length),
			input: sets.slice(backtrack.length, backtrack.length + marked.length),
			lookahead: sets.slice(backtrack.length + marked.length),
			references,
		}
	}

	#contextual(node: FeaSyntaxNode): void {
		const parts = this.#contextParts(node)
		if (parts === undefined) return
		const inline = child(node, "InlineSubNode")
		const hasReferences = parts.references.some((list) => list.length > 0)
		if (inline !== undefined && hasReferences)
			return this.#error(
				node,
				"A contextual rule cannot both reference lookups and substitute inline.",
			)
		if (inline === undefined && !hasReferences)
			return this.#error(
				node,
				"A contextual substitution needs `by` or lookup references.",
			)
		let lookups: (readonly Builder[])[]
		let preview: { from: number[]; to: number; contextIndex: number }[] = []
		const chain = this.#getLookup("chain", node)
		if (chain?.kind !== "chain") return
		if (inline === undefined) {
			const resolved = this.#referencedLookups(node, parts.references, "GSUB")
			if (resolved === undefined) return
			lookups = resolved
		} else {
			const replacementElements = inline.children.filter(
				(element) =>
					(isNode(element) && element.kind === "GlyphClass") ||
					(element.type === "token" &&
						[
							"GlyphName",
							"GlyphNameOrRange",
							"NamedGlyphClass",
							"NullKw",
						].includes(element.kind)),
			)
			const replacement = this.#resolveAll(replacementElements, node)
			if (replacement === undefined) return
			const markedOperands: Operand[] = parts.input.map((glyphs) => ({
				glyphs,
				isClass: glyphs.length !== 1,
				node,
			}))
			let sub: Builder | undefined
			if (
				parts.input.length === 1 &&
				replacement.length === 1 &&
				replacement[0]!.isNull !== true
			) {
				// Single substitution in context; class order matters, so re-read the marked operand.
				const writtenInput = this.#markedWritten(node)
				if (writtenInput === undefined) return
				const mapping = this.#singleMapping(node, [writtenInput], replacement)
				if (mapping === undefined) return
				sub =
					this.#chainableSingle(chain, mapping) ?? this.#newBuilder("single")
				if (sub.kind !== "single") return
				for (const [from, to] of mapping) sub.mapping.set(from, to)
				if (parts.input[0]!.length === 1 && replacement[0]!.glyphs.length === 1)
					preview = this.#contextPreview(parts, replacement[0]!.glyphs[0]!)
			} else if (parts.input.length === 1) {
				const outputs = replacement.flatMap((operand) => operand.glyphs)
				if (replacement.some((operand) => operand.isClass))
					return this.#error(
						node,
						"Multiple substitution outputs must be glyphs.",
					)
				sub =
					this.#chainableSequence(chain, parts.input[0]!, outputs) ??
					this.#newBuilder("multiple")
				if (sub.kind !== "multiple") return
				for (const glyph of parts.input[0]!) sub.mapping.set(glyph, outputs)
			} else {
				if (replacement.length !== 1 || replacement[0]!.glyphs.length !== 1)
					return this.#error(
						node,
						"A contextual ligature substitution needs one replacement glyph.",
					)
				const glyph = replacement[0]!.glyphs[0]!
				const sequences = cartesian(
					markedOperands.map((operand) => operand.glyphs),
				)
				sub =
					this.#chainableLigature(chain, sequences, glyph) ??
					this.#newBuilder("ligature")
				if (sub.kind !== "ligature") return
				for (const components of sequences)
					sub.ligatures.set(components.join(","), { components, glyph })
			}
			lookups = parts.input.map((_, index) => (index === 0 ? [sub!] : []))
		}
		chain.rules.push({
			backtrack: parts.backtrack,
			input: parts.input,
			lookahead: parts.lookahead,
			lookups,
		})
		this.#preview(node, preview)
	}

	/** The single marked operand of a contextual rule, in written order. */
	#markedWritten(node: FeaSyntaxNode): Operand | undefined {
		const marked = childNodes(child(node, "ContextSequence")!).find(
			(glyphNode) => glyphNode.kind === "ContextGlyphNode",
		)!
		const element = marked.children.find(
			(candidate) =>
				(isNode(candidate) && candidate.kind === "GlyphClass") ||
				(candidate.type === "token" &&
					["GlyphName", "GlyphNameOrRange", "NamedGlyphClass"].includes(
						candidate.kind,
					)),
		)!
		return this.#resolve(element)
	}

	#subsidiaries(chain: Builder & { kind: "chain" | "chainPos" }): Builder[] {
		const result: Builder[] = []
		for (const rule of chain.rules.toReversed())
			for (const lookups of rule.lookups) result.push(...lookups)
		return result
	}

	#chainableSingle(
		chain: Builder & { kind: "chain" },
		mapping: readonly [number, number][],
	): Builder | undefined {
		let found: Builder | undefined
		for (const sub of this.#subsidiaries(chain))
			if (
				sub.kind === "single" &&
				!this.#named.has(this.#nameOf(sub)) &&
				mapping.every(([from, to]) => (sub.mapping.get(from) ?? to) === to)
			)
				found = sub
		return found
	}

	#chainableSequence(
		chain: Builder & { kind: "chain" },
		input: readonly number[],
		outputs: readonly number[],
	): Builder | undefined {
		let found: Builder | undefined
		const key = outputs.join(",")
		for (const sub of this.#subsidiaries(chain))
			if (
				sub.kind === "multiple" &&
				input.every(
					(glyph) => (sub.mapping.get(glyph)?.join(",") ?? key) === key,
				)
			)
				found = sub
		return found
	}

	#chainableLigature(
		chain: Builder & { kind: "chain" },
		sequences: readonly number[][],
		glyph: number,
	): Builder | undefined {
		let found: Builder | undefined
		for (const sub of this.#subsidiaries(chain))
			if (
				sub.kind === "ligature" &&
				sequences.every(
					(components) =>
						(sub.ligatures.get(components.join(","))?.glyph ?? glyph) === glyph,
				)
			)
				found = sub
		return found
	}

	/** Named lookups referenced from rules must not absorb inline substitutions. */
	#nameOf(lookup: Builder): string {
		for (const [name, named] of this.#named) if (named === lookup) return name
		return "\0anonymous"
	}

	/** Lookups named at each marked position; they must belong to `table`. */
	#referencedLookups(
		node: FeaSyntaxNode,
		references: readonly (readonly string[])[],
		table: "GSUB" | "GPOS",
	): Builder[][] | undefined {
		const lookups: Builder[][] = []
		for (const names of references) {
			const resolved: Builder[] = []
			for (const name of names) {
				if (!this.#named.has(name)) {
					this.#error(node, `Unknown lookup ${name}.`)
					return undefined
				}
				const lookup = this.#named.get(name)
				if (lookup === null || lookup === undefined) continue
				if (tableOf(lookup) !== table) {
					this.#error(
						node,
						table === "GSUB"
							? `Lookup ${name} positions glyphs, so a substitution rule cannot apply it.`
							: `Lookup ${name} substitutes glyphs, so a positioning rule cannot apply it.`,
					)
					return undefined
				}
				resolved.push(lookup)
			}
			lookups.push(resolved)
		}
		return lookups
	}

	#ignore(node: FeaSyntaxNode, kind: "chain" | "chainPos" = "chain"): void {
		const chain = this.#getLookup(kind, node)
		if (chain?.kind !== "chain" && chain?.kind !== "chainPos") return
		for (const rule of childNodes(node).filter(
			(candidate) => candidate.kind === "IgnoreRuleStatementNode",
		)) {
			const parts = this.#contextParts(rule)
			if (parts === undefined) return
			chain.rules.push({
				backtrack: parts.backtrack,
				input: parts.input,
				lookahead: parts.lookahead,
				lookups: parts.input.map(() => []),
			})
		}
	}

	// -- Anchors, value records and mark classes -----------------------

	#number(token: FeaSyntaxToken): number | undefined {
		const value = Number(token.text)
		if (!Number.isInteger(value) || value < -0x8000 || value > 0x7fff) {
			this.#error(token, `${token.text} is not a 16-bit integer.`)
			return undefined
		}
		return value
	}

	/** Reads `<anchor x y>`, `<anchor NULL>` or `<anchor NAME>`; null means NULL. */
	#anchor(node: FeaSyntaxNode): LayoutAnchor | null | undefined {
		if (
			childNodes(node).length > 0 ||
			childTokens(node).some((token) => token.kind === "ContourpointKw")
		) {
			this.#error(
				node,
				"Contour-point, device and variable anchors are not supported; use plain coordinates.",
				"fea.unsupported",
			)
			return undefined
		}
		const tokens = childTokens(node)
		if (tokens.some((token) => token.kind === "NullKw")) return null
		const name = tokens.find((token) => token.kind === "Ident")
		if (name !== undefined) {
			const anchor = this.#anchors.get(name.text)
			if (anchor === undefined)
				this.#error(node, `Unknown anchor ${name.text}.`)
			return anchor
		}
		const numbers = tokens.filter((token) => token.kind === "Number")
		if (numbers.length !== 2) {
			this.#error(node, "An anchor needs an x and a y coordinate.")
			return undefined
		}
		const x = this.#number(numbers[0]!)
		const y = this.#number(numbers[1]!)
		return x === undefined || y === undefined ? undefined : { x, y }
	}

	/** Reads a value record; null is `<NULL>`, which adjusts nothing. */
	#valueRecord(node: FeaSyntaxNode): LayoutValueRecord | null | undefined {
		if (childNodes(node).length > 0) {
			this.#error(
				node,
				"Device tables and variable values are not supported in value records.",
				"fea.unsupported",
			)
			return undefined
		}
		const tokens = childTokens(node)
		if (tokens.some((token) => token.kind === "NullKw")) return null
		const name = tokens.find((token) => token.kind === "Ident")
		if (name !== undefined) {
			if (!this.#values.has(name.text)) {
				this.#error(node, `Unknown value record ${name.text}.`)
				return undefined
			}
			return this.#values.get(name.text)
		}
		const numbers: number[] = []
		for (const token of tokens.filter((token) => token.kind === "Number")) {
			const value = this.#number(token)
			if (value === undefined) return undefined
			numbers.push(value)
		}
		if (numbers.length === 1)
			return this.#feature !== undefined && VERTICAL_FEATURES.has(this.#feature)
				? { yAdvance: numbers[0]! }
				: { xAdvance: numbers[0]! }
		if (numbers.length === 4) {
			const [xPlacement, yPlacement, xAdvance, yAdvance] = numbers as [
				number,
				number,
				number,
				number,
			]
			return { xPlacement, yPlacement, xAdvance, yAdvance }
		}
		this.#error(node, "A value record has one or four numbers.")
		return undefined
	}

	#anchorDefinition(node: FeaSyntaxNode): void {
		const name = childTokens(node).find((token) => token.kind === "Ident")
		const anchorNode = child(node, "AnchorNode")
		if (name === undefined || anchorNode === undefined)
			return this.#error(node, "Expected an anchor definition.")
		const anchor = this.#anchor(anchorNode)
		if (anchor === undefined) return
		if (anchor === null)
			return this.#error(node, "An anchor definition needs coordinates.")
		this.#anchors.set(name.text, anchor)
	}

	#valueDefinition(node: FeaSyntaxNode): void {
		const name = childTokens(node).find((token) => token.kind === "Ident")
		const valueNode = child(node, "ValueRecordNode")
		if (name === undefined || valueNode === undefined)
			return this.#error(node, "Expected a value record definition.")
		const value = this.#valueRecord(valueNode)
		if (value !== undefined) this.#values.set(name.text, value)
	}

	#markClass(node: FeaSyntaxNode): void {
		const tokens = childTokens(node)
		const names = tokens.filter((token) => token.kind === "NamedGlyphClass")
		const name = names.at(-1)
		const anchorNode = child(node, "AnchorNode")
		const glyphElement = node.children.find(
			(element) =>
				element !== name &&
				((isNode(element) && element.kind === "GlyphClass") ||
					(element.type === "token" &&
						["GlyphName", "GlyphNameOrRange", "NamedGlyphClass"].includes(
							element.kind,
						))),
		)
		if (
			name === undefined ||
			anchorNode === undefined ||
			glyphElement === undefined
		)
			return this.#error(node, "Expected `markClass <glyphs> <anchor> @name;`.")
		if (this.#classes.has(name.text))
			return this.#error(
				node,
				`${name.text} is already a glyph class, so it cannot be a mark class.`,
			)
		const anchor = this.#anchor(anchorNode)
		if (anchor === undefined) return
		if (anchor === null)
			return this.#error(node, "A mark class anchor needs coordinates.")
		const resolved = this.#resolveAll([glyphElement], node)
		if (resolved === undefined) return
		let markClass = this.#markClasses.get(name.text)
		if (markClass === undefined) {
			markClass = { glyphs: new Map(), used: false }
			this.#markClasses.set(name.text, markClass)
		} else if (markClass.used)
			return this.#error(
				node,
				`Mark class ${name.text} is extended after a rule used it; define all of its marks first.`,
			)
		for (const glyph of resolved[0]!.glyphs) {
			const existing = markClass.glyphs.get(glyph)
			if (
				existing !== undefined &&
				(existing.x !== anchor.x || existing.y !== anchor.y)
			)
				return this.#error(
					node,
					`A glyph is already in ${name.text} with a different anchor.`,
				)
			markClass.glyphs.set(glyph, anchor)
		}
	}

	// -- Positioning rules -------------------------------------------------

	#positioning(node: FeaSyntaxNode): void {
		switch (node.kind) {
			case "GposType1":
				return this.#singlePosition(node)
			case "GposType2":
				return this.#pairPosition(node)
			case "GposType3":
				return this.#cursive(node)
			case "GposType4":
				return this.#markAttachment(node, "markBase")
			case "GposType5":
				return this.#ligatureAttachment(node)
			case "GposType6":
				return this.#markAttachment(node, "markMark")
			case "GposType8":
				return this.#contextualPosition(node)
			case "GposIgnore":
				return this.#ignore(node, "chainPos")
			default:
				return this.#unsupported(node)
		}
	}

	/** Glyph operands of a statement, in written order. */
	#operandElements(node: FeaSyntaxNode): FeaSyntaxElement[] {
		return node.children.filter(
			(element) =>
				(isNode(element) && element.kind === "GlyphClass") ||
				(element.type === "token" &&
					["GlyphName", "GlyphNameOrRange", "NamedGlyphClass"].includes(
						element.kind,
					)),
		)
	}

	#setSingleValues(
		node: FeaSyntaxNode,
		lookup: Builder & { kind: "singlePos" },
		glyphs: readonly number[],
		value: LayoutValueRecord,
	): boolean {
		for (const glyph of glyphs) {
			const existing = lookup.values.get(glyph)
			if (existing !== undefined && !sameValue(existing, value)) {
				this.#error(
					node,
					"This glyph already has a different single position in this lookup.",
				)
				return false
			}
			lookup.values.set(glyph, value)
		}
		return true
	}

	#singlePosition(node: FeaSyntaxNode): void {
		const elements = this.#operandElements(node)
		const valueNode = child(node, "ValueRecordNode")
		if (elements.length !== 1 || valueNode === undefined)
			return this.#error(node, "A single position adjusts one glyph or class.")
		const operands = this.#resolveAll(elements, node)
		const value = this.#valueRecord(valueNode)
		if (operands === undefined || value === undefined) return
		const lookup = this.#getLookup("singlePos", node)
		if (lookup?.kind !== "singlePos") return
		this.#setSingleValues(node, lookup, operands[0]!.glyphs, value ?? {})
	}

	#pairPosition(node: FeaSyntaxNode): void {
		const elements = this.#operandElements(node)
		if (elements.length !== 2)
			return this.#error(node, "A pair position names two glyphs or classes.")
		const secondAt = node.children.indexOf(elements[1]!)
		let first: LayoutValueRecord | null | undefined
		let second: LayoutValueRecord | null | undefined
		const values = childNodes(node).filter(
			(candidate) => candidate.kind === "ValueRecordNode",
		)
		for (const valueNode of values) {
			const value = this.#valueRecord(valueNode)
			if (value === undefined) return
			if (node.children.indexOf(valueNode) < secondAt || first === undefined)
				first = value
			else second = value
		}
		if (values.length === 0 || values.length > 2)
			return this.#error(
				node,
				"A pair position needs one or two value records.",
			)
		const operands = this.#resolveAll(elements, node)
		if (operands === undefined) return
		const lookup = this.#getLookup("pairPos", node)
		if (lookup?.kind !== "pairPos") return
		const enumerated = childTokens(node).some(
			(token) => token.kind === "EnumKw",
		)
		const specific =
			enumerated || (!operands[0]!.isClass && !operands[1]!.isClass)
		const target = specific ? lookup.glyphPairs : lookup.classPairs
		for (const left of operands[0]!.glyphs)
			for (const right of operands[1]!.glyphs) {
				const key = `${left},${right}`
				const pair: LayoutValuePair = {
					left,
					right,
					...(first === null || first === undefined ? {} : { first }),
					...(second === null || second === undefined ? {} : { second }),
				}
				const existing = target.get(key)
				if (existing === undefined) target.set(key, pair)
				else if (specific && !samePair(existing, pair))
					this.#warning(
						node,
						"This pair is already positioned in this lookup; the first rule wins.",
						"fea.duplicate_pair",
					)
			}
	}

	#cursive(node: FeaSyntaxNode): void {
		const elements = this.#operandElements(node)
		const anchorNodes = childNodes(node).filter(
			(candidate) => candidate.kind === "AnchorNode",
		)
		if (elements.length !== 1 || anchorNodes.length !== 2)
			return this.#error(
				node,
				"A cursive position names glyphs, an entry anchor and an exit anchor.",
			)
		const operands = this.#resolveAll(elements, node)
		const entry = this.#anchor(anchorNodes[0]!)
		const exit = this.#anchor(anchorNodes[1]!)
		if (operands === undefined || entry === undefined || exit === undefined)
			return
		const lookup = this.#getLookup("cursive", node)
		if (lookup?.kind !== "cursive") return
		for (const glyph of operands[0]!.glyphs) {
			if (lookup.entries.has(glyph))
				return this.#error(
					node,
					"This glyph already has cursive anchors in this lookup.",
				)
			lookup.entries.set(glyph, { entry, exit })
		}
	}

	/**
	 * Reads `<anchor> mark @CLASS` pairs, registering each class with the
	 * lookup. Returns slots by lookup class index; undefined on error.
	 */
	#anchorMarks(
		node: FeaSyntaxNode,
		lookup: Builder & MarkAttachmentBuilder,
		anchorMarkNodes: readonly FeaSyntaxNode[],
	): (LayoutAnchor | null)[] | undefined {
		const slots: (LayoutAnchor | null)[] = []
		for (const anchorMark of anchorMarkNodes) {
			const anchorNode = child(anchorMark, "AnchorNode")
			const className = childTokens(anchorMark).find(
				(token) => token.kind === "NamedGlyphClass",
			)?.text
			if (anchorNode === undefined) {
				this.#error(node, "Expected an anchor.")
				return undefined
			}
			const anchor = this.#anchor(anchorNode)
			if (anchor === undefined) return undefined
			if (className === undefined) {
				if (anchor !== null) {
					this.#error(node, "An attachment anchor needs `mark @class`.")
					return undefined
				}
				continue
			}
			const markClass = this.#markClasses.get(className)
			if (markClass === undefined) {
				this.#error(node, `Unknown mark class ${className}.`)
				return undefined
			}
			markClass.used = true
			let index = lookup.classes.indexOf(className)
			if (index < 0) {
				index = lookup.classes.length
				lookup.classes.push(className)
				for (const [glyph, markAnchor] of markClass.glyphs) {
					const existing = lookup.marks.get(glyph)
					if (existing !== undefined && existing.markClass !== index) {
						this.#error(
							node,
							`A mark in ${className} is also in ${lookup.classes[existing.markClass]}, and one lookup can give a mark only one class.`,
						)
						return undefined
					}
					lookup.marks.set(glyph, { markClass: index, anchor: markAnchor })
				}
			}
			slots[index] = anchor
		}
		return slots
	}

	#mergeSlots(
		node: FeaSyntaxNode,
		existing: (LayoutAnchor | null)[],
		slots: readonly (LayoutAnchor | null)[],
	): boolean {
		for (const [index, anchor] of slots.entries()) {
			if (anchor === undefined) continue
			const previous = existing[index]
			if (
				previous !== undefined &&
				previous !== null &&
				anchor !== null &&
				(previous.x !== anchor.x || previous.y !== anchor.y)
			) {
				this.#error(
					node,
					"This glyph already has a different anchor for that mark class in this lookup.",
				)
				return false
			}
			existing[index] = anchor
		}
		return true
	}

	#markAttachment(node: FeaSyntaxNode, kind: "markBase" | "markMark"): void {
		const elements = this.#operandElements(node)
		if (elements.length !== 1)
			return this.#error(node, "Expected the glyphs that marks attach to.")
		const operands = this.#resolveAll(elements, node)
		if (operands === undefined) return
		const lookup = this.#getLookup(kind, node)
		if (lookup?.kind !== kind) return
		const slots = this.#anchorMarks(
			node,
			lookup,
			childNodes(node).filter(
				(candidate) => candidate.kind === "AnchorMarkNode",
			),
		)
		if (slots === undefined) return
		for (const glyph of operands[0]!.glyphs) {
			const anchors = lookup.bases.get(glyph) ?? []
			if (!this.#mergeSlots(node, anchors, slots)) return
			lookup.bases.set(glyph, anchors)
		}
	}

	#ligatureAttachment(node: FeaSyntaxNode): void {
		const elements = this.#operandElements(node)
		if (elements.length !== 1)
			return this.#error(node, "Expected the ligatures that marks attach to.")
		const operands = this.#resolveAll(elements, node)
		if (operands === undefined) return
		const lookup = this.#getLookup("markLigature", node)
		if (lookup?.kind !== "markLigature") return
		const components: (LayoutAnchor | null)[][] = []
		for (const component of childNodes(node).filter(
			(candidate) => candidate.kind === "LigatureComponentNode",
		)) {
			const slots = this.#anchorMarks(
				node,
				lookup,
				childNodes(component).filter(
					(candidate) => candidate.kind === "AnchorMarkNode",
				),
			)
			if (slots === undefined) return
			components.push(slots)
		}
		if (components.length === 0)
			return this.#error(node, "A ligature attachment needs components.")
		for (const glyph of operands[0]!.glyphs) {
			const existing = lookup.ligatures.get(glyph)
			if (existing === undefined) {
				lookup.ligatures.set(
					glyph,
					components.map((slots) => [...slots]),
				)
				continue
			}
			if (existing.length !== components.length)
				return this.#error(
					node,
					"This ligature already has a different number of components in this lookup.",
				)
			for (const [index, slots] of components.entries())
				if (!this.#mergeSlots(node, existing[index]!, slots)) return
		}
	}

	#contextualPosition(node: FeaSyntaxNode): void {
		const parts = this.#contextParts(node)
		if (parts === undefined) return
		const marked = childNodes(child(node, "ContextSequence")!).filter(
			(candidate) => candidate.kind === "ContextGlyphNode",
		)
		const inline = marked.map((glyphNode) =>
			child(glyphNode, "ValueRecordNode"),
		)
		if (
			inline.some(
				(valueNode, index) =>
					valueNode !== undefined && parts.references[index]!.length > 0,
			)
		)
			return this.#error(
				node,
				"A marked glyph cannot both reference lookups and have a value record.",
			)
		const references = this.#referencedLookups(node, parts.references, "GPOS")
		if (references === undefined) return
		const values: (LayoutValueRecord | null | undefined)[] = []
		for (const valueNode of inline) {
			if (valueNode === undefined) {
				values.push(undefined)
				continue
			}
			const value = this.#valueRecord(valueNode)
			if (value === undefined) return
			values.push(value)
		}
		const chain = this.#getLookup("chainPos", node)
		if (chain?.kind !== "chainPos") return
		const lookups = references.map((resolved, index) => {
			const value = values[index]
			if (value === undefined) return resolved
			const glyphs = parts.input[index]!
			const record = value ?? {}
			const sub =
				this.#chainableSinglePosition(chain, glyphs, record) ??
				this.#newBuilder("singlePos")
			if (sub.kind === "singlePos")
				for (const glyph of glyphs) sub.values.set(glyph, record)
			return [sub]
		})
		chain.rules.push({
			backtrack: parts.backtrack,
			input: parts.input,
			lookahead: parts.lookahead,
			lookups,
		})
	}

	/** An inline single position of this chain that can also take these glyphs. */
	#chainableSinglePosition(
		chain: Builder & { kind: "chainPos" },
		glyphs: readonly number[],
		value: LayoutValueRecord,
	): Builder | undefined {
		let found: Builder | undefined
		for (const sub of this.#subsidiaries(chain))
			if (
				sub.kind === "singlePos" &&
				!this.#named.has(this.#nameOf(sub)) &&
				glyphs.every((glyph) => {
					const existing = sub.values.get(glyph)
					return existing === undefined || sameValue(existing, value)
				})
			)
				found = sub
		return found
	}

	// -- Editor preview ----------------------------------------------------

	#contextPreview(
		parts: {
			readonly backtrack: number[][]
			readonly input: number[][]
			readonly lookahead: number[][]
		},
		to: number,
	): { from: number[]; to: number; contextIndex: number }[] {
		const sets = [...parts.backtrack, ...parts.input, ...parts.lookahead]
		const count = sets.reduce((total, set) => total * set.length, 1)
		if (count === 0 || count > MAX_PREVIEW_EXPANSION) return []
		return cartesian(sets).map((from) => ({
			from,
			to,
			contextIndex: parts.backtrack.length,
		}))
	}

	#preview(
		node: FeaSyntaxNode,
		rules: readonly {
			readonly from: number[]
			readonly to: number
			readonly contextIndex?: number
		}[],
	): void {
		if (this.#feature === undefined || this.#lookupName !== undefined) return
		if (rules.length > MAX_PREVIEW_EXPANSION) return
		const range = this.#sourceRange(node)
		for (const rule of rules)
			this.ir.push({ feature: this.#feature, ...rule, range })
	}

	// -- Output ------------------------------------------------------------

	/**
	 * Single and alternate substitutions a lookup can make. Contextual rules
	 * contribute in rule order, limited to the glyphs each rule matches, so
	 * alternates follow the order they were written in (as in makeotf).
	 */
	#alternatesOf(
		lookup: Builder,
		only?: ReadonlySet<number>,
	): [number, number[]][] {
		switch (lookup.kind) {
			case "single":
				return [...lookup.mapping]
					.filter(([from]) => only === undefined || only.has(from))
					.map(([from, to]) => [from, [to]])
			case "alternate":
				return [...lookup.mapping].filter(
					([from]) => only === undefined || only.has(from),
				)
			case "chain":
				return lookup.rules.flatMap((rule) =>
					rule.lookups.flatMap((subs, sequenceIndex) =>
						subs.flatMap((sub) =>
							this.#alternatesOf(sub, new Set(rule.input[sequenceIndex])),
						),
					),
				)
			default:
				return []
		}
	}

	/** Builds `aalt` like makeotf and Glyphs: one alternate lookup. */
	#buildAalt(): Builder | undefined {
		if (this.#aaltSystems === undefined) return undefined
		const alternates = new Map<number, number[]>()
		for (const name of [...this.#aaltFeatures, "aalt"])
			for (const entry of this.#features.values())
				if (entry.feature === name)
					for (const lookup of entry.lookups)
						for (const [glyph, glyphAlternates] of this.#alternatesOf(lookup)) {
							const list = alternates.get(glyph) ?? []
							for (const alternate of glyphAlternates)
								if (!list.includes(alternate)) list.push(alternate)
							alternates.set(glyph, list)
						}
		for (const [key, entry] of this.#features)
			if (entry.feature === "aalt") this.#features.delete(key)
		if (alternates.size === 0) return undefined
		const lookup: Builder = {
			kind: "alternate",
			flags: 0,
			markFilteringSet: undefined,
			index: -1,
			mapping: alternates,
		}
		for (const system of this.#aaltSystems)
			this.#entry(system.script, system.language, "aalt").lookups.push(lookup)
		return lookup
	}

	#flagsIr(lookup: Builder) {
		return {
			flags: lookup.flags,
			...(lookup.markFilteringSet === undefined
				? {}
				: { markFilteringSet: lookup.markFilteringSet }),
		}
	}

	#chainRulesIr(rules: readonly ChainRule[]) {
		return rules.map((rule) => ({
			backtrack: rule.backtrack,
			input: rule.input,
			lookahead: rule.lookahead,
			lookups: rule.lookups.flatMap((subs, sequenceIndex) =>
				subs.map((sub) => ({ sequenceIndex, lookupIndex: sub.index })),
			),
		}))
	}

	#gsubIr(lookup: Builder): GsubLookup {
		const flags = this.#flagsIr(lookup)
		switch (lookup.kind) {
			case "single":
				return { ...flags, type: "single", mapping: [...lookup.mapping] }
			case "multiple":
				return { ...flags, type: "multiple", mapping: [...lookup.mapping] }
			case "alternate":
				return { ...flags, type: "alternate", mapping: [...lookup.mapping] }
			case "ligature":
				return {
					...flags,
					type: "ligature",
					ligatures: [...lookup.ligatures.values()].toSorted(
						(left, right) => right.components.length - left.components.length,
					),
				}
			case "chain":
				return {
					...flags,
					type: "chain",
					rules: this.#chainRulesIr(lookup.rules),
				}
			default:
				throw new TypeError(`${lookup.kind} is not a substitution lookup.`)
		}
	}

	#gposIr(lookup: Builder): GposLookup {
		const flags = this.#flagsIr(lookup)
		const marks = (builder: MarkAttachmentBuilder) =>
			[...builder.marks].map(([glyph, mark]) => ({ glyph, ...mark }))
		const slots = (anchors: readonly (LayoutAnchor | null)[], count: number) =>
			Array.from({ length: count }, (_, index) => anchors[index] ?? null)
		switch (lookup.kind) {
			case "singlePos":
				return {
					...flags,
					type: "single",
					values: [...lookup.values].map(([glyph, value]) => ({
						glyph,
						value,
					})),
				}
			case "pairPos":
				return {
					...flags,
					type: "pairValues",
					pairs: [...lookup.glyphPairs.values(), ...lookup.classPairs.values()],
				}
			case "cursive":
				return {
					...flags,
					type: "cursive",
					entries: [...lookup.entries].map(([glyph, anchors]) => ({
						glyph,
						...anchors,
					})),
				}
			case "markBase":
			case "markMark":
				return {
					...flags,
					type: lookup.kind === "markBase" ? "markToBase" : "markToMark",
					classCount: lookup.classes.length,
					marks: marks(lookup),
					bases: [...lookup.bases].map(([glyph, anchors]) => ({
						glyph,
						anchors: slots(anchors, lookup.classes.length),
					})),
				}
			case "markLigature":
				return {
					...flags,
					type: "markToLigature",
					classCount: lookup.classes.length,
					marks: marks(lookup),
					ligatures: [...lookup.ligatures].map(([glyph, components]) => ({
						glyph,
						components: components.map((anchors) =>
							slots(anchors, lookup.classes.length),
						),
					})),
				}
			case "chainPos":
				return {
					...flags,
					type: "chain",
					rules: this.#chainRulesIr(lookup.rules),
				}
			default:
				throw new TypeError(`${lookup.kind} is not a positioning lookup.`)
		}
	}

	#table<Lookup>(
		lookups: readonly Builder[],
		toIr: (lookup: Builder) => Lookup,
	): LayoutTable<Lookup> | undefined {
		if (lookups.length === 0) return undefined
		lookups.forEach((lookup, index) => {
			lookup.index = index
		})
		const members = new Set(lookups)
		const features: { tag: string; lookups: number[] }[] = []
		const featureIndex = new Map<string, number>()
		const systems = new Map<
			string,
			LayoutLanguageSystem & { features: number[] }
		>()
		for (const entry of this.#features.values()) {
			const indices = unique(
				entry.lookups
					.filter((lookup) => members.has(lookup))
					.map((lookup) => lookup.index),
			)
			if (indices.length === 0) continue
			const key = `${entry.feature}\0${indices.join(",")}`
			let index = featureIndex.get(key)
			if (index === undefined) {
				index = features.length
				features.push({ tag: entry.feature, lookups: indices })
				featureIndex.set(key, index)
			}
			const systemKey = `${entry.script}\0${entry.language}`
			let system = systems.get(systemKey)
			if (system === undefined) {
				system = {
					script: entry.script,
					language: entry.language,
					features: [],
				}
				systems.set(systemKey, system)
			}
			if (!system.features.includes(index)) system.features.push(index)
		}
		return {
			lookups: lookups.map(toIr),
			features,
			languageSystems: [...systems.values()],
		}
	}

	#build(): OpenTypeLayout {
		const aalt = this.#buildAalt()
		const substitutions = this.#lookups.filter(
			(lookup) => tableOf(lookup) === "GSUB",
		)
		// Index both tables before converting, since chains refer to indices.
		const gsubLookups =
			aalt === undefined ? substitutions : [aalt, ...substitutions]
		const gposLookups = this.#lookups.filter(
			(lookup) => tableOf(lookup) === "GPOS",
		)
		gsubLookups.forEach((lookup, index) => {
			lookup.index = index
		})
		gposLookups.forEach((lookup, index) => {
			lookup.index = index
		})
		const gsub = this.#table(gsubLookups, (lookup) => this.#gsubIr(lookup))
		const gpos = this.#table(gposLookups, (lookup) => this.#gposIr(lookup))
		return {
			...(gsub === undefined ? {} : { gsub }),
			...(gpos === undefined ? {} : { gpos }),
			languageSystems: this.#defaultSystems(),
			...(this.#markSets.length === 0
				? {}
				: { markFilteringSets: this.#markSets }),
		}
	}
}

export function compileFeaLayout(input: FeaCompileInput): FeaLayoutCompilation {
	const compiler = new FeaCompiler(input)
	const layout = compiler.compile()
	return { layout, ir: compiler.ir, diagnostics: compiler.diagnostics }
}
