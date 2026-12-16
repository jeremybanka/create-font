import type { GlyphVariation, SimpleGlyph, VariableFont } from "./model.ts"

// A coordinate followed by deltas in this CharString's vsindex order.
type Value = number[]
type Edge = {
	position: Value
	low: number
	high: number
	leading: boolean
}
export type Alignment = ReturnType<typeof alignmentZones>

export function alignmentZones(font: VariableFont) {
	const em = font.metadata.unitsPerEm
	// Keep overshoots below 1 / default BlueScale, with the required
	// 2 * BlueFuzz + 1 gap even if x-height and cap height coincide.
	const overshoot = Math.min(24, Math.max(1, Math.round(em / 72)))
	const blues = [-overshoot, 0]
	for (const y of [font.metrics.xHeight, font.metrics.capHeight].sort(
		(a, b) => a - b,
	)) {
		if (y >= blues.at(-1)! + 3 && y + overshoot <= 32767)
			blues.push(y, y + overshoot)
	}
	return { em, blues }
}

function difference(a: Value, b: Value) {
	return a.map((v, i) => v - b[i]!)
}

// Every region scalar is in [0, 1]. Even if all adverse deltas peak
// together, a retained width or gap must stay positive. This deliberately
// discards some safe pairs when regions are mutually exclusive.
function positive(v: Value, minimum = 1 / 64) {
	return (
		v.slice(1).reduce((n, delta) => n + Math.min(0, delta), v[0]!) > minimum
	)
}

function edges(
	glyph: SimpleGlyph,
	variations: readonly GlyphVariation[],
	reverse: boolean,
	axis: "x" | "y",
) {
	const along = axis === "x" ? "y" : "x"
	const result: Edge[] = []
	let start = 0
	for (const contour of glyph.contours) {
		const at = (i: number) => (i + contour.length) % contour.length
		const coordinate = (i: number) => [
			contour[i]![axis],
			...variations.map((v) => v.deltas.points[start + i]![axis]),
		]
		for (const [i, p] of contour.entries()) {
			if (!p.onCurve) continue
			const next = at(i + 1)
			const prev = at(i - 1)
			const q = contour[next]!
			const r = contour[prev]!
			const position = coordinate(i)
			const aligned = (j: number) =>
				coordinate(j).every((v, k) => v === position[k])
			// Accept a straight segment or an on-curve extremum whose
			// tangent stays axis-aligned through interpolation.
			if (!aligned(next)) continue
			if (
				!q.onCurve &&
				(r.onCurve ||
					!aligned(prev) ||
					(q[along] - p[along]) * (p[along] - r[along]) <= 0)
			)
				continue
			if (p[along] === q[along]) continue
			const end = q.onCurve ? q[along] : p[along]
			// Counterclockwise outer paths have ink to the left.
			const forward = q[along] > p[along] !== reverse
			result.push({
				position,
				low: Math.min(p[along], end),
				high: Math.max(p[along], end),
				leading: axis === "y" ? forward : !forward,
			})
		}
		start += contour.length
	}
	return result.sort((a, b) => a.position[0]! - b.position[0]!)
}

// Pair adjacent opposing edges with a common span. Keep at most 48
// hints per direction (96 total). Never activate conflicting stems.
export function stemHints(
	glyph: SimpleGlyph,
	variations: readonly GlyphVariation[],
	reverse: boolean,
	axis: "x" | "y",
	zones: Alignment,
) {
	const candidates = edges(glyph, variations, reverse, axis)
	const values: Value[] = []
	const usedZones = new Set<number>()
	let last: Value | undefined
	let previous = Array<number>(variations.length + 1).fill(0)
	for (let i = 0; i < candidates.length && values.length < 96; i++) {
		const a = candidates[i]!
		const b = candidates[i + 1]
		if (last && !positive(difference(a.position, last))) continue
		const offset = difference(a.position, previous)
		if (
			a.leading &&
			b &&
			!b.leading &&
			Math.max(a.low, b.low) <= Math.min(a.high, b.high) + zones.em / 40
		) {
			const width = difference(b.position, a.position)
			// Snapping hairline crossbars to full pixels creates dark
			// spots. Keep only the alignment edge in that case.
			if (
				width[0]! <= zones.em / 4 &&
				positive(width, axis === "y" ? zones.em / 64 : 1 / 64)
			) {
				values.push(offset, width)
				previous = last = b.position
				i++
				continue
			}
		}
		// A baseline or top with no matching stem can still snap to
		// a blue zone. The -21/-20 edge markers must never be blended.
		if (axis !== "y") continue
		const y = a.position[0]!
		const zone = zones.blues.findIndex(
			(v, k) =>
				k % 2 === 0 &&
				(k === 0) === a.leading &&
				y >= v &&
				y <= zones.blues[k + 1]!,
		)
		if (zone < 0 || usedZones.has(zone)) continue
		usedZones.add(zone)
		last = a.position
		previous = [...last]
		if (a.leading) offset[0] = offset[0]! + 21
		else previous[0] = previous[0]! - 20
		const marker = Array<number>(offset.length).fill(0)
		marker[0] = a.leading ? -21 : -20
		values.push(offset, marker)
	}
	return values
}
