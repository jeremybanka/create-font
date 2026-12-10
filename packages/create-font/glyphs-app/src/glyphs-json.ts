/**
 * A JSON encoding of Glyphs property-list data that stays readable in Git
 * while preserving every byte of the original serialization.
 *
 * Ordinary values map directly: dictionaries to objects, arrays to arrays,
 * numbers to numbers, and other scalars to strings. Lexical details that
 * Glyphs' own writing rules would not reproduce are recorded explicitly with
 * `$`-prefixed wrappers:
 *
 * - `{"$quoted": "x"}` a quoted string Glyphs would normally write bare;
 * - `{"$bare": "0041"}` an unquoted atom that is not a canonical number;
 * - `{"$raw": "a\\012b"}` a quoted string with non-canonical escapes;
 * - `{"$data": "<…>"}` a data literal;
 * - `{"$inline": [...]}` / `{"$multiline": [...]}` an array whose line
 *   layout differs from the default for its key;
 * - `{"$entries": [[key, keyQuoted, value], ...]}` a dictionary whose key
 *   order, key quoting, or layout differs from Glyphs' sorted form, or whose
 *   keys begin with `$`.
 */
import {
	decodeGlyphsQuotedString,
	encodeGlyphsStringBody,
	isBareGlyphsString,
	isCanonicalGlyphsNumber,
	type GlyphsPlistDictionary,
	type GlyphsPlistEntry,
	type GlyphsPlistNode,
	type GlyphsWriterFormat,
} from "./glyphs-plist.ts"

export type GlyphsJson =
	| number
	| string
	| readonly GlyphsJson[]
	| { readonly [key: string]: GlyphsJson }

/** Keys whose array values Glyphs 3 writes on one line. */
const INLINE_ARRAY_KEYS_V3: ReadonlySet<string> = new Set([
	"crop",
	"nodes[]",
	"origin",
	"place",
	"pos",
	"scale",
	"slant",
	"target",
])

function defaultInline(key: string, format: GlyphsWriterFormat): boolean {
	return format >= 3 && INLINE_ARRAY_KEYS_V3.has(key)
}

function isSorted(entries: readonly GlyphsPlistEntry[]): boolean {
	for (let index = 1; index < entries.length; index += 1)
		if (!(entries[index - 1]!.key < entries[index]!.key)) return false
	return true
}

function isPlainDictionary(node: GlyphsPlistDictionary): boolean {
	return (
		!node.inline &&
		isSorted(node.entries) &&
		node.entries.every(
			(entry) =>
				!entry.key.startsWith("$") &&
				entry.keyQuoted === !isBareGlyphsString(entry.key),
		)
	)
}

export function encodeGlyphsJson(
	node: GlyphsPlistNode,
	key: string,
	format: GlyphsWriterFormat,
): GlyphsJson {
	switch (node.kind) {
		case "string": {
			if (!node.quoted) {
				if (isCanonicalGlyphsNumber(node.value)) return Number(node.value)
				return isBareGlyphsString(node.value)
					? node.value
					: { $bare: node.value }
			}
			if (
				node.raw !== undefined &&
				node.raw !== encodeGlyphsStringBody(node.value, format)
			)
				return { $raw: node.raw }
			return isBareGlyphsString(node.value)
				? { $quoted: node.value }
				: node.value
		}
		case "data":
			return { $data: node.raw }
		case "array": {
			const items = node.items.map((item) =>
				encodeGlyphsJson(item, `${key}[]`, format),
			)
			if (node.inline === defaultInline(key, format)) return items
			return node.inline ? { $inline: items } : { $multiline: items }
		}
		case "dictionary": {
			if (isPlainDictionary(node)) {
				const result: Record<string, GlyphsJson> = {}
				for (const entry of node.entries)
					result[entry.key] = encodeGlyphsJson(entry.value, entry.key, format)
				return result
			}
			return {
				$entries: node.entries.map((entry) => [
					entry.key,
					entry.keyQuoted ? 1 : 0,
					encodeGlyphsJson(entry.value, entry.key, format),
				]),
				...(node.inline ? { $inline: 1 } : {}),
			}
		}
	}
}

function isRecord(value: GlyphsJson): value is { [key: string]: GlyphsJson } {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

class GlyphsJsonError extends Error {}

export function decodeGlyphsJson(
	json: GlyphsJson,
	key: string,
	format: GlyphsWriterFormat,
): GlyphsPlistNode {
	if (typeof json === "number") {
		if (!Number.isFinite(json))
			throw new GlyphsJsonError(`Non-finite number at ${key}.`)
		return { kind: "string", value: String(json), quoted: false }
	}
	if (typeof json === "string")
		return { kind: "string", value: json, quoted: !isBareGlyphsString(json) }
	if (Array.isArray(json))
		return {
			kind: "array",
			items: json.map((item) => decodeGlyphsJson(item, `${key}[]`, format)),
			inline: defaultInline(key, format),
		}
	if (!isRecord(json)) throw new GlyphsJsonError(`Invalid value at ${key}.`)
	if (Object.hasOwn(json, "$quoted")) {
		const value = json.$quoted
		if (typeof value !== "string")
			throw new GlyphsJsonError(`$quoted must be a string at ${key}.`)
		return { kind: "string", value, quoted: true }
	}
	if (Object.hasOwn(json, "$bare")) {
		const value = json.$bare
		if (typeof value !== "string")
			throw new GlyphsJsonError(`$bare must be a string at ${key}.`)
		return { kind: "string", value, quoted: false }
	}
	if (Object.hasOwn(json, "$raw")) {
		const raw = json.$raw
		if (typeof raw !== "string")
			throw new GlyphsJsonError(`$raw must be a string at ${key}.`)
		return {
			kind: "string",
			value: decodeGlyphsQuotedString(raw),
			quoted: true,
			raw,
		}
	}
	if (Object.hasOwn(json, "$data")) {
		const raw = json.$data
		if (typeof raw !== "string")
			throw new GlyphsJsonError(`$data must be a string at ${key}.`)
		return { kind: "data", raw }
	}
	for (const layout of ["$inline", "$multiline"] as const)
		if (Object.hasOwn(json, layout) && Array.isArray(json[layout]))
			return {
				kind: "array",
				items: (json[layout] as readonly GlyphsJson[]).map((item) =>
					decodeGlyphsJson(item, `${key}[]`, format),
				),
				inline: layout === "$inline",
			}
	if (Object.hasOwn(json, "$entries")) {
		const entries = json.$entries
		if (!Array.isArray(entries))
			throw new GlyphsJsonError(`$entries must be an array at ${key}.`)
		return {
			kind: "dictionary",
			inline: json.$inline === 1,
			entries: entries.map((entry) => {
				if (
					!Array.isArray(entry) ||
					entry.length !== 3 ||
					typeof entry[0] !== "string"
				)
					throw new GlyphsJsonError(`Invalid $entries item at ${key}.`)
				return {
					key: entry[0],
					keyQuoted: entry[1] === 1,
					value: decodeGlyphsJson(entry[2] as GlyphsJson, entry[0], format),
				}
			}),
		}
	}
	const entries = Object.keys(json)
		.toSorted((a, b) => (a < b ? -1 : a > b ? 1 : 0))
		.map((entryKey) => ({
			key: entryKey,
			keyQuoted: !isBareGlyphsString(entryKey),
			value: decodeGlyphsJson(json[entryKey]!, entryKey, format),
		}))
	return { kind: "dictionary", entries, inline: false }
}
