import { BinaryWriter } from "./binary-writer.ts"
import { alignmentZones, hintPlan, type Alignment } from "./cff2-hints.ts"
import type {
	PointSource,
	SimpleGlyph,
	VariableFont,
	GlyphVariation,
	VariationRegion,
} from "./model.ts"

// OpenType CFF2, https://learn.microsoft.com/typography/opentype/spec/cff2
export function index(
	items: readonly Uint8Array[],
	classic = false,
): Uint8Array {
	const out = new BinaryWriter()
	if (classic) {
		if (items.length > 65535)
			throw new RangeError("CFF INDEX exceeds 65,535 entries.")
		out.u16(items.length)
	} else out.u32(items.length)
	if (items.length) {
		const last = items.reduce((offset, item) => offset + item.length, 1)
		if (last > 0xffffffff) throw new RangeError("CFF2 INDEX is too large.")
		const size = last <= 255 ? 1 : last <= 65535 ? 2 : last <= 0xffffff ? 3 : 4
		out.u8(size)
		const offset = (n: number) => {
			for (let i = size - 1; i >= 0; i--) out.u8(n >>> (i * 8))
		}
		let position = 1
		offset(position)
		for (const item of items) {
			position += item.length
			offset(position)
		}
		for (const item of items) out.bytes(item)
	}
	return out.toUint8Array()
}

export function operand(out: BinaryWriter, n: number) {
	if (!Number.isFinite(n) || n < -32768 || n >= 32768)
		throw new RangeError("CFF2 relative operand outside signed 16.16 range.")
	if (!Number.isInteger(n)) {
		out.u8(255)
		out.fixed(n)
	} else if (Math.abs(n) <= 107) out.u8(n + 139)
	else if (Math.abs(n) <= 1131) {
		const magnitude = Math.abs(n) - 108
		out.u8((n > 0 ? 247 : 251) + (magnitude >> 8))
		out.u8(magnitude)
	} else {
		out.u8(28)
		out.i16(n)
	}
}

// A blend replaces its default operands and per-operand deltas in place.
// Leave room for earlier results and the operand count on the 513-slot stack.
function draw(out: BinaryWriter, op: number, values: readonly number[][]) {
	for (let i = 0; i < values.length;) {
		const v = values[i]!
		if (v.slice(1).every((n) => n === 0)) {
			operand(out, v[0]!)
			i++
			continue
		}
		// A ghost edge's -20 or -21 width must remain a literal.
		const length =
			op === 1 || op === 3 || op === 18 || op === 23 ? 1 : values.length - i
		const count = Math.min(length, Math.floor((512 - i) / v.length))
		if (count === 0)
			throw new RangeError(
				"Too many active CFF2 regions for a drawing operator.",
			)
		const chunk = values.slice(i, i + count)
		for (const row of chunk) operand(out, row[0]!)
		for (const row of chunk)
			for (const delta of row.slice(1)) operand(out, delta)
		operand(out, count)
		out.u8(16) // blend
		i += count
	}
	out.u8(op)
}

// Reverse the whole glyph together, retaining the relative winding of counters
// and intersections. Reorder indices so controls and every master's deltas
// always travel together.
function clockwise(glyph: SimpleGlyph): boolean {
	// Integrate x dy - y dx on every segment, scaled by ten. Using the
	// control polygon can give the wrong sign for a tight curved counter.
	const cross = (a: PointSource, b: PointSource) => a.x * b.y - a.y * b.x
	let area = 0
	for (const contour of glyph.contours) {
		for (let i = 0; i < contour.length; i++) {
			const a = contour[i]!
			const b = contour[i + 1] ?? contour[0]
			if (b.onCurve) area += 10 * cross(a, b)
			else {
				const c = contour[i + 2]!
				const d = contour[i + 3] ?? contour[0]
				area +=
					6 * (cross(a, b) + cross(c, d)) +
					3 * (cross(a, c) + cross(b, c) + cross(b, d)) +
					cross(a, d)
				i += 2
			}
		}
	}
	return area < 0
}

export function charString(
	glyph: SimpleGlyph,
	variations: readonly GlyphVariation[],
	vsindex: number,
	zones?: Alignment,
	classic = false,
) {
	const out = new BinaryWriter()
	// CFF1 requires the width before the first stem, moveto or endchar.
	// The nominal and default widths are both zero.
	if (classic && glyph.advanceWidth) operand(out, glyph.advanceWidth)
	if (vsindex !== 0) {
		operand(out, vsindex)
		out.u8(15)
	}
	if (variations.length > 511)
		throw new RangeError("Too many active CFF2 regions in " + glyph.name + ".")
	const reverse = clockwise(glyph)
	const plan = zones
		? hintPlan(glyph, variations, reverse, zones, classic)
		: undefined
	if (plan) {
		const { horizontal, vertical, counter, masks } = plan
		if (horizontal.length) draw(out, masks.length ? 18 : 1, horizontal)
		if (vertical.length) draw(out, masks.length ? 23 : 3, vertical)
		if (counter) {
			out.u8(20)
			out.bytes(counter)
		}
	}
	const points = glyph.contours.flat()
	let previous: number | undefined
	const step = (i: number) => {
		const point = points[i]!
		const prior = previous === undefined ? undefined : points[previous]
		const x = [point.x - (prior?.x ?? 0)]
		const y = [point.y - (prior?.y ?? 0)]
		for (const { deltas } of variations) {
			const delta = deltas.points[i]!
			const from = previous === undefined ? undefined : deltas.points[previous]
			x.push(delta.x - (from?.x ?? 0))
			y.push(delta.y - (from?.y ?? 0))
		}
		previous = i
		return [x, y]
	}
	let first = 0
	for (const [index, contour] of glyph.contours.entries()) {
		const mask = plan?.masks[index]
		if (mask) {
			out.u8(19)
			out.bytes(mask)
		}
		const at = (i: number) =>
			first + (reverse && i !== 0 ? contour.length - i : i % contour.length)
		draw(out, 21, step(first)) // rmoveto
		for (let i = 1; i < contour.length;) {
			if (points[at(i)]!.onCurve) {
				draw(out, 5, step(at(i))) // rlineto
				i++
			} else {
				draw(out, 8, [...step(at(i)), ...step(at(i + 1)), ...step(at(i + 2))]) // rrcurveto
				i += 3
			}
		}
		// Implicit straight closure does not move the CharString current point.
		first += contour.length
	}
	if (classic) out.u8(14) // endchar
	if (out.length > 65535)
		throw new RangeError(
			"CharString exceeds 65,535 bytes for " + glyph.name + ".",
		)
	return out.toUint8Array()
}

// CFF2 keeps the deltas in CharStrings. HVAR uses the same normalized
// regions with a dense row of advance deltas for each glyph ID.
function variationStore(
	axisCount: number,
	regions: readonly number[][],
	sets: readonly number[][],
	rows?: readonly number[][],
) {
	if (regions.length > 0x7fff || sets.length > 0xffff)
		throw new RangeError("Too many variation regions or data sets.")
	const store = new BinaryWriter()
	store.u16(1)
	const listOffset = 8 + 4 * sets.length
	store.u32(listOffset)
	store.u16(sets.length)
	let offset = listOffset + 4 + 6 * axisCount * regions.length
	const blocks = sets.map((set) => {
		store.u32(offset)
		const data = new BinaryWriter()
		data.u16(rows?.length ?? 0)
		data.u16(rows ? set.length : 0)
		data.u16(set.length)
		for (const id of set) data.u16(id)
		if (rows)
			for (const row of rows)
				for (const delta of row) {
					if (delta < -32768 || delta > 32767)
						throw new RangeError("HVAR advance delta exceeds signed 16 bits.")
					data.i16(delta)
				}
		offset += data.length
		return data.toUint8Array()
	})
	store.u16(axisCount)
	store.u16(regions.length)
	for (const region of regions) for (const value of region) store.f2dot14(value)
	for (const block of blocks) store.bytes(block)
	return store.toUint8Array()
}

function support(region: VariationRegion) {
	return region.peak.flatMap((peak, i) =>
		region.kind === "intermediate"
			? [region.start[i]!, peak, region.end[i]!]
			: [Math.min(0, peak), peak, Math.max(0, peak)],
	)
}

class Registry {
	readonly values: number[][] = []
	readonly ids = new Map<string, number>()
	add(value: number[]) {
		const key = value.join(",")
		const found = this.ids.get(key)
		if (found !== undefined) return found
		const id = this.values.length
		this.ids.set(key, id)
		this.values.push(value)
		return id
	}
}

// DICT offsets always occupy five bytes, so computing their values cannot
// change the positions they point at.
export function dictOffset(out: BinaryWriter, value: number) {
	out.u8(29)
	out.u32(value)
}

export function dictReal(out: BinaryWriter, n: number) {
	const digits =
		n.toFixed(14).replace(/0+$/, "").replace(".", "a").replace("-", "e") + "ff"
	out.u8(30)
	for (let i = 0; i + 1 < digits.length; i += 2)
		out.u8(Number.parseInt(digits.slice(i, i + 2), 16))
}

function topDict(upem: number, fd: number, chars: number, store: number) {
	const out = new BinaryWriter()
	if (upem !== 1000) {
		// DICT reals use decimal nibbles with a terminator and optional padding.
		const scale = () => {
			dictReal(out, 1 / upem)
			out.bytes([139, 139])
		}
		scale()
		scale()
		out.bytes([12, 7])
	}
	dictOffset(out, fd)
	out.bytes([12, 36])
	dictOffset(out, chars)
	out.u8(17)
	if (store) {
		dictOffset(out, store)
		out.u8(24)
	}
	return out.toUint8Array()
}

export function hintDictionary(zones?: Alignment) {
	const privateDict = new BinaryWriter()
	if (zones) {
		// Private DICT blends use operator 23. Both the default and
		// every region encode successive differences in a deltaArray.
		const writeValues = (rows: number[][], op: number) => {
			if (!rows.length) return
			const values = rows.map((row, i) =>
				row.map((v, k) => v - (rows[i - 1]?.[k] ?? 0)),
			)
			const varying = values.some((row) => row.slice(1).some((n) => n !== 0))
			if (varying && rows.length * (zones.regions.length + 1) > 512)
				throw new RangeError("CFF2 hint blend exceeds the DICT stack.")
			for (const row of values) operand(privateDict, row[0]!)
			if (varying) {
				for (const row of values)
					for (const delta of row.slice(1)) operand(privateDict, delta)
				operand(privateDict, rows.length)
				privateDict.u8(23)
			}
			if (op > 255) privateDict.u8(12)
			privateDict.u8(op & 255)
		}
		writeValues(zones.blues, 6)
		writeValues(zones.otherBlues, 7)
		writeValues(zones.horizontal.standard, 10)
		writeValues(zones.vertical.standard, 11)
		writeValues(zones.horizontal.snap, 0x0c0c)
		writeValues(zones.vertical.snap, 0x0c0d)
		// Keep BlueScale * zone height below one even at the
		// widest master, without clipping authored overshoots.
		if (zones.maxDepth * 0.039625 >= 1) {
			dictReal(privateDict, 0.99 / zones.maxDepth)
			privateDict.bytes([12, 9])
		}
	}
	return privateDict
}

function assemble(
	upem: number,
	chars: Uint8Array,
	store: Uint8Array,
	zones?: Alignment,
) {
	const size = topDict(upem, 0, 0, store.length).length
	const storeOffset = 5 + size + 4
	const fdOffset = storeOffset + store.length
	// FDSelect defaults to Font DICT zero for every glyph.
	const privateDict = hintDictionary(zones)
	const fontDict = (offset: number) => {
		const dict = new BinaryWriter()
		operand(dict, privateDict.length)
		if (zones) dictOffset(dict, offset)
		else operand(dict, 0)
		dict.u8(18) // Private
		return index([dict.toUint8Array()])
	}
	const privateOffset = fdOffset + fontDict(0).length
	const fdArray = fontDict(privateOffset)
	const charOffset = privateOffset + privateDict.length
	const out = new BinaryWriter()
	out.bytes([2, 0, 5])
	out.u16(size)
	out.bytes(topDict(upem, fdOffset, charOffset, store.length ? storeOffset : 0))
	out.u32(0) // empty GlobalSubr INDEX
	out.bytes(store)
	out.bytes(fdArray)
	out.bytes(privateDict.toUint8Array())
	out.bytes(chars)
	return out.toUint8Array()
}

export function serializeCubicTables(font: VariableFont, hint: boolean) {
	const zones = hint ? alignmentZones(font) : undefined
	const regions = new Registry()
	const sets = new Registry()
	// Reserve vsindex zero for the Private DICT. Keep the outline
	// region order stable for HVAR, even when only zones vary.
	if (zones?.regions.length) {
		for (const glyph of font.glyphs)
			for (const v of glyph.variations) regions.add(support(v.region))
		sets.add(zones.regions.map((r) => regions.add(support(r))))
	}
	const widths: Map<number, number>[] = []
	const strings = font.glyphs.map((glyph) => {
		const advances = new Map<number, number>()
		const active: GlyphVariation[] = []
		const ids: number[] = []
		for (const variation of glyph.variations) {
			const id = regions.add(support(variation.region))
			const { points, phantom } = variation.deltas
			advances.set(id, (advances.get(id) ?? 0) + phantom.right - phantom.left)
			if (points.some((p) => p.x !== 0 || p.y !== 0)) {
				active.push(variation)
				ids.push(id)
			}
		}
		widths.push(advances)
		return charString(glyph, active, ids.length ? sets.add(ids) : 0, zones)
	})
	const store = new BinaryWriter()
	if (sets.values.length) {
		const data = variationStore(font.axes.length, regions.values, sets.values)
		if (data.length > 65535)
			throw new RangeError("CFF2 VariationStore exceeds 65,535 bytes.")
		store.u16(data.length)
		store.bytes(data)
	}
	const hvar = new BinaryWriter()
	hvar.u32(0x00010000)
	hvar.u32(20)
	// Implicit advance mapping (outer=0, inner=gid). Bearings follow ink.
	hvar.u32(0)
	hvar.u32(0)
	hvar.u32(0)
	if (font.glyphs.length * regions.values.length * 2 > 0xffffffff)
		throw new RangeError("HVAR exceeds the 32-bit offset address space.")
	const ids = regions.values.map((_, i) => i)
	hvar.bytes(
		variationStore(
			font.axes.length,
			regions.values,
			[ids],
			widths.map((row) => ids.map((id) => row.get(id) ?? 0)),
		),
	)
	return {
		cff2: assemble(
			font.metadata.unitsPerEm,
			index(strings),
			store.toUint8Array(),
			zones,
		),
		hvar: hvar.toUint8Array(),
	}
}
