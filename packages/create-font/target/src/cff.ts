import { BinaryWriter } from "./binary-writer.ts"
import { alignmentZones } from "./cff2-hints.ts"
import {
	charString,
	dictOffset,
	dictReal,
	hintDictionary,
	index,
	operand,
} from "./cff2.ts"
import type { Bounds } from "./lowering.ts"
import type { VariableFont } from "./model.ts"
import { postGlyphNames, STANDARD_MAC_GLYPH_NAMES } from "./post.ts"

// Adobe Technical Notes 5176 (CFF) and 5177 (Type 2). OpenType embeds
// one name-keyed font. GID zero is implicitly SID zero (.notdef).
export function classicCff(font: VariableFont, box: Bounds, hint: boolean) {
	const strings = new Map<string, number>()
	const sid = (s: string) => {
		if (!strings.has(s)) strings.set(s, 391 + strings.size)
		const id = strings.get(s)!
		if (id > 64999) throw new RangeError("CFF string ID limit exceeded.")
		return id
	}
	const names = postGlyphNames(font.glyphs)
	if (!names) throw new RangeError("Too many glyph names for classic CFF.")
	const charset = new BinaryWriter()
	charset.u8(0)
	for (const id of names.indices.slice(1)) {
		charset.u16(
			sid(STANDARD_MAC_GLYPH_NAMES[id] ?? names.customNames[id - 258]!),
		)
	}
	const zones = hint ? alignmentZones(font) : undefined
	const privateBytes = hintDictionary(zones).toUint8Array()
	const chars = index(
		font.glyphs.map((g) => charString(g, [], 0, zones, true)),
		true,
	)
	const encoder = new TextEncoder()
	const name = index([encoder.encode(font.names.postScriptName)], true)
	const matrix = 1 / font.metadata.unitsPerEm
	const top = (start: number) => {
		const d = new BinaryWriter()
		for (const [value, op] of [
			[font.names.fullName, 2],
			[font.names.typographicFamily, 3],
			[font.names.typographicSubfamily, 4],
		] as const) {
			if (!/^[ -~]+$/u.test(value)) continue
			dictOffset(d, sid(value))
			d.u8(op)
		}
		if (font.style.monospaced) d.bytes([140, 12, 1])
		if (font.style.italicAngle) {
			dictReal(d, font.style.italicAngle)
			d.bytes([12, 2])
		}
		for (const n of [box.xMin, box.yMin, box.xMax, box.yMax]) operand(d, n)
		d.u8(5)
		if (font.metadata.unitsPerEm !== 1000) {
			dictReal(d, matrix)
			d.bytes([139, 139])
			dictReal(d, matrix)
			d.bytes([139, 139, 12, 7])
		}
		dictOffset(d, start)
		d.u8(15) // charset
		dictOffset(d, start + charset.length)
		d.u8(17) // CharStrings
		dictOffset(d, privateBytes.length)
		dictOffset(d, start + charset.length + chars.length)
		d.u8(18) // Private
		return index([d.toUint8Array()], true)
	}
	const size = top(0).length
	const stringIndex = index(
		[...strings.keys()].map((s) => encoder.encode(s)),
		true,
	)
	const start = 4 + name.length + size + stringIndex.length + 2
	const out = new BinaryWriter()
	out.bytes([1, 0, 4, 4])
	out.bytes(name)
	out.bytes(top(start))
	out.bytes(stringIndex)
	out.u16(0) // Global Subrs
	out.bytes(charset.toUint8Array())
	out.bytes(chars)
	out.bytes(privateBytes)
	return out.toUint8Array()
}
