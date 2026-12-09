import {
	glyphsPlistValue,
	GlyphsPlistSyntaxError,
	parseGlyphsPlist,
	type GlyphsPlistNode,
} from "./glyphs-plist.ts"
import type {
	GlyphsSourceDictionary,
	GlyphsSourceDocument,
	GlyphsSourceParseResult,
	GlyphsSourceValue,
} from "./glyphs-source-types.ts"

function position(
	text: string,
	offset: number,
): { line: number; column: number } {
	let line = 1
	let lineStart = 0
	for (let index = 0; index < offset; index += 1) {
		if (text.charCodeAt(index) !== 10) continue
		line += 1
		lineStart = index + 1
	}
	return { line, column: offset - lineStart + 1 }
}

function exceedsUtf8ByteLength(text: string, limit: number): boolean {
	let bytes = 0
	for (let index = 0; index < text.length; index += 1) {
		const codeUnit = text.charCodeAt(index)
		if (codeUnit <= 0x7f) bytes += 1
		else if (codeUnit <= 0x7ff) bytes += 2
		else if (
			codeUnit >= 0xd800 &&
			codeUnit <= 0xdbff &&
			text.charCodeAt(index + 1) >= 0xdc00 &&
			text.charCodeAt(index + 1) <= 0xdfff
		) {
			bytes += 4
			index += 1
		} else bytes += 3
		if (bytes > limit) return true
	}
	return false
}

function dictionary(
	value: GlyphsSourceValue | undefined,
): GlyphsSourceDictionary | undefined {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as GlyphsSourceDictionary)
		: undefined
}

function string(value: GlyphsSourceValue | undefined): string | undefined {
	return typeof value === "string" ? value : undefined
}

function number(value: GlyphsSourceValue | undefined): number | undefined {
	const text = string(value)
	if (text === undefined || text.trim() === "") return undefined
	const parsed = Number(text)
	return Number.isFinite(parsed) ? parsed : undefined
}

/** Parse a bounded editable Glyphs 2, 3, or 4 text source without lowering it. */
export function parseGlyphsSource(text: string): GlyphsSourceParseResult {
	if (exceedsUtf8ByteLength(text, 33_554_432)) {
		return {
			ok: false,
			errors: [
				{
					severity: "error",
					code: "glyphs.resource_limit",
					path: "$",
					message: "Glyphs source exceeds the 32 MiB import limit.",
				},
			],
		}
	}
	if (text.startsWith("bplist00")) {
		return {
			ok: false,
			errors: [
				{
					severity: "error",
					code: "glyphs.parse",
					path: "$",
					message:
						"Binary property lists are not supported; save an editable text .glyphs file from Glyphs.app.",
				},
			],
		}
	}
	let tree: GlyphsPlistNode
	try {
		tree = parseGlyphsPlist(text)
	} catch (error) {
		const parseError =
			error instanceof GlyphsPlistSyntaxError ? error : undefined
		const location = position(text, parseError?.offset ?? 0)
		const resourceLimit =
			parseError === undefined
				? false
				: /limit|nesting depth/u.test(parseError.message)
		return {
			ok: false,
			errors: [
				{
					severity: "error",
					code: resourceLimit ? "glyphs.resource_limit" : "glyphs.parse",
					path: "$",
					message:
						parseError?.message ?? "The Glyphs source could not be parsed.",
					span: {
						start: parseError?.offset ?? 0,
						end: Math.min(text.length, (parseError?.offset ?? 0) + 1),
						...location,
					},
				},
			],
		}
	}
	const value: GlyphsSourceValue = glyphsPlistValue(tree)
	const root = dictionary(value)
	if (root === undefined || tree.kind !== "dictionary") {
		return {
			ok: false,
			errors: [
				{
					severity: "error",
					code: "glyphs.invalid_value",
					path: "$",
					message: "A Glyphs source must have a dictionary at its root.",
				},
			],
		}
	}
	const parsedFormatVersion =
		number(root[".formatVersion"] ?? root.formatVersion) ?? 2
	if (
		!Number.isInteger(parsedFormatVersion) ||
		parsedFormatVersion < 2 ||
		parsedFormatVersion > 4
	) {
		const declaredFormatVersion =
			string(root[".formatVersion"] ?? root.formatVersion) ??
			parsedFormatVersion
		return {
			ok: false,
			errors: [
				{
					severity: "error",
					code: "glyphs.unsupported_version",
					path: "$.formatVersion",
					message: `Glyphs format version ${JSON.stringify(declaredFormatVersion)} is not supported; expected version 2, 3, or 4.`,
				},
			],
		}
	}
	const document: GlyphsSourceDocument = {
		format: "glyphs.source",
		formatVersion: parsedFormatVersion as 2 | 3 | 4,
		root,
		tree,
		rawSource: text,
	}
	return { ok: true, value: document }
}
