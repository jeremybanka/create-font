/**
 * Lexical model, parser, and canonical writer for the OpenStep property-list
 * dialect that Glyphs.app writes.
 *
 * The semantic tree used by lowering ({@link GlyphsSourceValue}) collapses
 * every scalar to a string, which is enough to read a font but not to write
 * one back: Glyphs distinguishes `HH = 135;` from `HH = "135";`, writes some
 * arrays on one line, and escapes strings differently across format versions.
 * This module keeps exactly those distinctions so a parsed document can be
 * written back byte for byte, and so new values can be written the way
 * Glyphs itself writes them.
 */
import type {
	GlyphsSourceDictionary,
	GlyphsSourceValue,
} from "./glyphs-source-types.ts"

export interface GlyphsPlistString {
	readonly kind: "string"
	/** Decoded string value. */
	readonly value: string
	/** Whether the value was written between double quotes. */
	readonly quoted: boolean
	/**
	 * Exact text between the quotes as it appeared in the source. Writers use
	 * it while it still decodes to `value`, preserving the source's escaping.
	 */
	readonly raw?: string
}

interface GlyphsPlistData {
	readonly kind: "data"
	/** Complete `<…>` lexeme. */
	readonly raw: string
}

export interface GlyphsPlistArray {
	readonly kind: "array"
	readonly items: readonly GlyphsPlistNode[]
	/** Written as `(a,b,c)` on one line rather than one item per line. */
	readonly inline: boolean
}

export interface GlyphsPlistEntry {
	readonly key: string
	readonly keyQuoted: boolean
	readonly value: GlyphsPlistNode
}

export interface GlyphsPlistDictionary {
	readonly kind: "dictionary"
	/** Entries in source order. */
	readonly entries: readonly GlyphsPlistEntry[]
	/** Written as `{a = 1;b = 2;}` on one line. */
	readonly inline: boolean
}

export type GlyphsPlistNode =
	| GlyphsPlistString
	| GlyphsPlistData
	| GlyphsPlistArray
	| GlyphsPlistDictionary

export class GlyphsPlistSyntaxError extends Error {
	readonly offset: number

	constructor(message: string, offset: number) {
		super(message)
		this.offset = offset
	}
}

const SIMPLE_ESCAPES: Readonly<Record<string, string>> = {
	'"': '"',
	"\\": "\\",
	a: "\x07",
	b: "\b",
	e: "\x1b",
	f: "\f",
	n: "\n",
	r: "\r",
	t: "\t",
	v: "\v",
}

function isAtomTerminator(code: number): boolean {
	// whitespace, { } ( ) = ; , < > "
	return (
		code === 0x20 ||
		code === 0x0a ||
		code === 0x09 ||
		code === 0x0d ||
		code === 0x0c ||
		code === 0x0b ||
		code === 0x7b ||
		code === 0x7d ||
		code === 0x28 ||
		code === 0x29 ||
		code === 0x3d ||
		code === 0x3b ||
		code === 0x2c ||
		code === 0x3c ||
		code === 0x3e ||
		code === 0x22
	)
}

function isWhitespace(code: number): boolean {
	return (
		code === 0x20 ||
		code === 0x0a ||
		code === 0x09 ||
		code === 0x0d ||
		code === 0x0c ||
		code === 0x0b ||
		code === 0xa0 ||
		code === 0xfeff
	)
}

/** Decode the body of a quoted string. */
export function decodeGlyphsQuotedString(raw: string, offset = 0): string {
	let result = ""
	let index = 0
	while (index < raw.length) {
		const character = raw[index++] as string
		if (character !== "\\") {
			result += character
			continue
		}
		if (index >= raw.length)
			throw new GlyphsPlistSyntaxError(
				"Unterminated escape sequence.",
				offset + index,
			)
		const escape = raw[index++] as string
		const simple = SIMPLE_ESCAPES[escape]
		if (simple !== undefined) {
			result += simple
			continue
		}
		if (escape >= "0" && escape <= "7") {
			let octal = escape
			for (let count = 1; count < 3; count += 1) {
				const next = raw[index]
				if (next === undefined || next < "0" || next > "7") break
				octal += next
				index += 1
			}
			result += String.fromCharCode(Number.parseInt(octal, 8))
			continue
		}
		if (escape === "U") {
			const hexadecimal = raw.slice(index, index + 4)
			if (!/^[0-9A-Fa-f]{4}$/u.test(hexadecimal))
				throw new GlyphsPlistSyntaxError(
					"Expected four hexadecimal digits after \\U.",
					offset + index,
				)
			result += String.fromCharCode(Number.parseInt(hexadecimal, 16))
			index += 4
			continue
		}
		if (escape === "\n") continue
		// OpenStep accepts an escaped literal for otherwise ordinary characters.
		result += escape
	}
	return result
}

export interface GlyphsPlistParseLimits {
	readonly maxDepth: number
	readonly maxTokenLength: number
	readonly maxValues: number
}

const DEFAULT_LIMITS: GlyphsPlistParseLimits = {
	maxDepth: 256,
	maxTokenLength: 1_048_576,
	maxValues: 2_000_000,
}

class LexicalParser {
	readonly #text: string
	readonly #limits: GlyphsPlistParseLimits
	#index = 0
	#depth = 0
	#values = 0

	constructor(text: string, limits: GlyphsPlistParseLimits) {
		this.#text = text
		this.#limits = limits
		if (text.charCodeAt(0) === 0xfeff) this.#index = 1
	}

	parse(): GlyphsPlistNode {
		this.#skipTrivia()
		const value = this.#value()
		this.#skipTrivia()
		if (this.#index !== this.#text.length)
			throw new GlyphsPlistSyntaxError(
				"Unexpected content after the root value.",
				this.#index,
			)
		return value
	}

	#value(): GlyphsPlistNode {
		this.#values += 1
		if (this.#values > this.#limits.maxValues)
			throw new GlyphsPlistSyntaxError(
				`Property list exceeds the ${this.#limits.maxValues.toLocaleString("en-US")} value limit.`,
				this.#index,
			)
		this.#skipTrivia()
		const character = this.#text[this.#index]
		if (character === "{") return this.#dictionary()
		if (character === "(") return this.#array()
		if (character === '"') return this.#quotedString()
		if (character === "<") return this.#data()
		return { kind: "string", value: this.#atom(), quoted: false }
	}

	#dictionary(): GlyphsPlistDictionary {
		this.#enterCollection()
		this.#expect("{")
		const entries: GlyphsPlistEntry[] = []
		const seen = new Set<string>()
		let multiline = false
		for (;;) {
			multiline = this.#skipTrivia() || multiline
			if (this.#take("}")) {
				this.#depth -= 1
				return { kind: "dictionary", entries, inline: !multiline }
			}
			const keyOffset = this.#index
			const keyQuoted = this.#text[this.#index] === '"'
			const key = keyQuoted ? this.#quotedString().value : this.#atom()
			if (seen.has(key))
				throw new GlyphsPlistSyntaxError(
					`Duplicate property ${JSON.stringify(key)}.`,
					keyOffset,
				)
			seen.add(key)
			multiline = this.#skipTrivia() || multiline
			this.#expect("=")
			multiline = this.#skipTrivia() || multiline
			const value = this.#value()
			entries.push({ key, keyQuoted, value })
			multiline = this.#skipTrivia() || multiline
			this.#expect(";")
		}
	}

	#array(): GlyphsPlistArray {
		this.#enterCollection()
		this.#expect("(")
		const items: GlyphsPlistNode[] = []
		let multiline = false
		const finish = (): GlyphsPlistArray => {
			this.#depth -= 1
			return { kind: "array", items, inline: !multiline }
		}
		for (;;) {
			multiline = this.#skipTrivia() || multiline
			if (this.#take(")")) return finish()
			items.push(this.#value())
			multiline = this.#skipTrivia() || multiline
			if (this.#take(")")) return finish()
			this.#expect(",")
		}
	}

	#quotedString(): GlyphsPlistString {
		const start = this.#index
		this.#expect('"')
		const bodyStart = this.#index
		const text = this.#text
		let index = bodyStart
		for (;;) {
			if (index >= text.length)
				throw new GlyphsPlistSyntaxError("Unterminated quoted string.", start)
			const code = text.charCodeAt(index)
			if (code === 0x22) break
			index += code === 0x5c ? 2 : 1
			if (index - bodyStart > this.#limits.maxTokenLength)
				throw new GlyphsPlistSyntaxError(
					"String exceeds the 1 MiB token limit.",
					start,
				)
		}
		const raw = text.slice(bodyStart, index)
		this.#index = index + 1
		const value = raw.includes("\\")
			? decodeGlyphsQuotedString(raw, bodyStart)
			: raw
		return value === raw
			? { kind: "string", value, quoted: true }
			: { kind: "string", value, quoted: true, raw }
	}

	#data(): GlyphsPlistData {
		const start = this.#index
		this.#expect("<")
		while (this.#index < this.#text.length && this.#text[this.#index] !== ">") {
			this.#index += 1
			if (this.#index - start > this.#limits.maxTokenLength)
				throw new GlyphsPlistSyntaxError(
					"Data exceeds the 1 MiB token limit.",
					start,
				)
		}
		if (!this.#take(">"))
			throw new GlyphsPlistSyntaxError("Unterminated data value.", start)
		return { kind: "data", raw: this.#text.slice(start, this.#index) }
	}

	#atom(): string {
		const start = this.#index
		const text = this.#text
		let index = start
		while (index < text.length && !isAtomTerminator(text.charCodeAt(index))) {
			index += 1
			if (index - start > this.#limits.maxTokenLength)
				throw new GlyphsPlistSyntaxError(
					"Atom exceeds the 1 MiB token limit.",
					start,
				)
		}
		if (start === index)
			throw new GlyphsPlistSyntaxError(
				"Expected a property-list value.",
				this.#index,
			)
		this.#index = index
		return text.slice(start, index)
	}

	/** Skip whitespace and comments; returns whether a newline was skipped. */
	#skipTrivia(): boolean {
		const text = this.#text
		let newline = false
		for (;;) {
			while (this.#index < text.length) {
				const code = text.charCodeAt(this.#index)
				if (!isWhitespace(code)) break
				if (code === 0x0a) newline = true
				this.#index += 1
			}
			if (text.startsWith("//", this.#index)) {
				const end = text.indexOf("\n", this.#index + 2)
				this.#index = end < 0 ? text.length : end + 1
				newline = true
				continue
			}
			if (text.startsWith("/*", this.#index)) {
				const end = text.indexOf("*/", this.#index + 2)
				if (end < 0)
					throw new GlyphsPlistSyntaxError(
						"Unterminated block comment.",
						this.#index,
					)
				if (text.slice(this.#index, end).includes("\n")) newline = true
				this.#index = end + 2
				continue
			}
			return newline
		}
	}

	#expect(character: string): void {
		this.#skipTrivia()
		if (!this.#take(character))
			throw new GlyphsPlistSyntaxError(
				`Expected ${JSON.stringify(character)}.`,
				this.#index,
			)
	}

	#take(character: string): boolean {
		if (this.#text[this.#index] !== character) return false
		this.#index += 1
		return true
	}

	#enterCollection(): void {
		this.#depth += 1
		if (this.#depth > this.#limits.maxDepth)
			throw new GlyphsPlistSyntaxError(
				`Property list exceeds the maximum nesting depth of ${this.#limits.maxDepth}.`,
				this.#index,
			)
	}
}

/** Parse property-list text into a lexical tree. Throws {@link GlyphsPlistSyntaxError}. */
export function parseGlyphsPlist(
	text: string,
	limits: Partial<GlyphsPlistParseLimits> = {},
): GlyphsPlistNode {
	return new LexicalParser(text, { ...DEFAULT_LIMITS, ...limits }).parse()
}

/** Collapse a lexical tree to the semantic tree used by lowering. */
export function glyphsPlistValue(node: GlyphsPlistNode): GlyphsSourceValue {
	switch (node.kind) {
		case "string":
			return node.value
		case "data":
			return node.raw
		case "array":
			return node.items.map(glyphsPlistValue)
		case "dictionary": {
			const result: Record<string, GlyphsSourceValue> = Object.create(null)
			for (const entry of node.entries)
				result[entry.key] = glyphsPlistValue(entry.value)
			return result as GlyphsSourceDictionary
		}
	}
}

// ---------------------------------------------------------------------------
// Writing

export type GlyphsWriterFormat = 2 | 3 | 4

// Glyphs quotes any string containing characters outside this set (observed:
// `-`, `:`, `/`, spaces) and any string that would read as a number.
const BARE_PATTERN = /^[A-Za-z0-9_.]+$/u
const NUMBER_PATTERN = /^-?(?:\d+|\d*\.\d+)$/u

/** Whether an unquoted atom is a number Glyphs would write the same way. */
export function isCanonicalGlyphsNumber(atom: string): boolean {
	return NUMBER_PATTERN.test(atom) && String(Number(atom)) === atom
}

/** Whether Glyphs would write `value` without quotes. */
export function isBareGlyphsString(value: string): boolean {
	return BARE_PATTERN.test(value) && !NUMBER_PATTERN.test(value)
}

/** Encode a string body the way Glyphs writes the given format version. */
export function encodeGlyphsStringBody(
	value: string,
	format: GlyphsWriterFormat,
): string {
	let result = ""
	for (const character of value) {
		if (character === '"') result += '\\"'
		else if (character === "\\") result += "\\\\"
		// Format 2 escapes newlines as octal; both formats keep other
		// characters, including non-ASCII text and tabs, literal.
		else if (format === 2 && character === "\n") result += "\\012"
		else result += character
	}
	return result
}

/** Format a number the way Glyphs writes numeric atoms. */
function formatGlyphsNumber(value: number): string {
	if (!Number.isFinite(value))
		throw new TypeError(`Glyphs numbers must be finite: ${value}`)
	if (Number.isInteger(value)) return Object.is(value, -0) ? "0" : String(value)
	// Glyphs keeps at most five fractional digits; rounding here also absorbs
	// binary floating-point noise from relative/absolute conversions.
	const rounded = Number(value.toFixed(5))
	return Object.is(rounded, -0) ? "0" : String(rounded)
}

function writeString(
	node: GlyphsPlistString,
	format: GlyphsWriterFormat,
): string {
	if (!node.quoted) return node.value
	const body =
		node.raw !== undefined && decodeGlyphsQuotedString(node.raw) === node.value
			? node.raw
			: encodeGlyphsStringBody(node.value, format)
	return `"${body}"`
}

function writeKey(entry: GlyphsPlistEntry, format: GlyphsWriterFormat): string {
	return entry.keyQuoted
		? `"${encodeGlyphsStringBody(entry.key, format)}"`
		: entry.key
}

function writeNode(
	node: GlyphsPlistNode,
	format: GlyphsWriterFormat,
	out: string[],
): void {
	switch (node.kind) {
		case "string":
			out.push(writeString(node, format))
			return
		case "data":
			out.push(node.raw)
			return
		case "array": {
			if (node.inline) {
				out.push("(")
				node.items.forEach((item, index) => {
					if (index > 0) out.push(",")
					writeNode(item, format, out)
				})
				out.push(")")
				return
			}
			out.push("(\n")
			node.items.forEach((item, index) => {
				if (index > 0) out.push(",\n")
				writeNode(item, format, out)
			})
			out.push(node.items.length > 0 ? "\n)" : ")")
			return
		}
		case "dictionary": {
			if (node.inline) {
				out.push("{")
				for (const entry of node.entries) {
					out.push(writeKey(entry, format), " = ")
					writeNode(entry.value, format, out)
					out.push(";")
				}
				out.push("}")
				return
			}
			out.push("{\n")
			for (const entry of node.entries) {
				out.push(writeKey(entry, format), " = ")
				writeNode(entry.value, format, out)
				out.push(";\n")
			}
			out.push("}")
		}
	}
}

/** Write a lexical tree as a complete Glyphs property-list file. */
export function writeGlyphsPlist(
	node: GlyphsPlistNode,
	format: GlyphsWriterFormat,
): string {
	const out: string[] = []
	writeNode(node, format, out)
	out.push("\n")
	return out.join("")
}

// ---------------------------------------------------------------------------
// Construction helpers for writers that build trees from model data.

export function plistString(value: string): GlyphsPlistString {
	return { kind: "string", value, quoted: !isBareGlyphsString(value) }
}

export function plistNumber(value: number): GlyphsPlistString {
	return { kind: "string", value: formatGlyphsNumber(value), quoted: false }
}

export function plistTuple(
	items: readonly GlyphsPlistNode[],
): GlyphsPlistArray {
	return { kind: "array", items, inline: true }
}

export function plistList(items: readonly GlyphsPlistNode[]): GlyphsPlistArray {
	return { kind: "array", items, inline: false }
}

/** Build a multi-line dictionary with keys in Glyphs' (code-unit) order. */
export function plistDictionary(
	entries: Iterable<readonly [string, GlyphsPlistNode | undefined]>,
): GlyphsPlistDictionary {
	const result: GlyphsPlistEntry[] = []
	for (const [key, value] of entries)
		if (value !== undefined)
			result.push({ key, keyQuoted: !isBareGlyphsString(key), value })
	result.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
	return { kind: "dictionary", entries: result, inline: false }
}

export function plistEntry(
	node: GlyphsPlistDictionary,
	key: string,
): GlyphsPlistNode | undefined {
	return node.entries.find((entry) => entry.key === key)?.value
}
