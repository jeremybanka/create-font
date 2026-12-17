import type {
	GlyphVariation,
	SimpleGlyph,
	VariableFont,
	VariationRegion,
} from "./model.ts"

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
	const regions: VariationRegion[] = []
	const indices = new Map<string, number>()
	for (const zone of [
		...(font.alignmentZones ?? []),
		...(font.stemWidths ?? []),
	])
		for (const { region } of zone.variations) {
			const key = JSON.stringify(region)
			if (!indices.has(key)) {
				indices.set(key, regions.length + 1)
				regions.push(region)
			}
		}
	const blues: Value[] = []
	const otherBlues: Value[] = []
	let maxDepth = 0
	// Bounds over all region scalars in [0,1], including between masters.
	const min = (row: Value) =>
		row.slice(1).reduce((a, d) => a + Math.min(0, d), row[0]!)
	const max = (row: Value) =>
		row.slice(1).reduce((a, d) => a + Math.max(0, d), row[0]!)
	if (!font.alignmentZones?.length) {
		// Bare targets without design guides retain automatic zones.
		const depth = Math.min(24, Math.max(1, Math.round(em / 72)))
		blues.push([-depth], [0])
		for (const y of [font.metrics.xHeight, font.metrics.capHeight].sort(
			(a, b) => a - b,
		))
			if (y >= blues.at(-1)![0]! + 3 && y + depth <= 32767)
				blues.push([y], [y + depth])
	} else {
		const pairs = font.alignmentZones
			.map((zone) => {
				const line = [zone.position, ...regions.map(() => 0)]
				const end = [zone.position + zone.overshoot, ...regions.map(() => 0)]
				for (const d of zone.variations) {
					const i = indices.get(JSON.stringify(d.region))!
					line[i] = line[i]! + d.position
					end[i] = end[i]! + d.position + d.overshoot
				}
				const bottom =
					zone.overshoot < 0 ||
					(zone.overshoot === 0 &&
						(zone.position === 0 || min(difference(end, line)) < 0))
				const low = bottom ? end : line
				const high = bottom ? line : end
				const width = difference(high, low)
				if (min(width) < 0 || min(low) < -32768 || max(high) > 32767)
					throw new RangeError(
						"CFF2 alignment zone inverts or exceeds the coordinate range.",
					)
				maxDepth = Math.max(maxDepth, max(width))
				return { low, high, bottom }
			})
			.sort((a, b) => a.low[0]! - b.low[0]!)
		let previous: (typeof pairs)[number] | undefined
		for (const pair of pairs) {
			const { low, high, bottom } = pair
			// A shared ascender and cap height describe one zone.
			if (
				previous &&
				previous.bottom === bottom &&
				low.every(
					(v, i) => v === previous!.low[i] && high[i] === previous!.high[i],
				)
			)
				continue
			if (previous && min(difference(low, previous.high)) < 3)
				throw new RangeError(
					"CFF2 alignment zones must stay at least three units apart across the design space.",
				)
			const rows = bottom && high[0] !== 0 ? otherBlues : blues
			if (rows === blues && bottom !== (rows.length === 0))
				throw new RangeError(
					"CFF2 alignment zones require a baseline at zero before top zones.",
				)
			rows.push(low, high)
			previous = pair
		}
		if (!blues.length || blues.length > 14 || otherBlues.length > 10)
			throw new RangeError(
				"CFF2 requires 1–7 BlueValues pairs and at most 5 OtherBlues pairs.",
			)
	}
	function widths(horizontal: boolean) {
		const rows: Value[] = []
		for (const stem of font.stemWidths ?? []) {
			if (stem.horizontal !== horizontal) continue
			const row = [stem.width, ...regions.map(() => 0)]
			for (const d of stem.variations) {
				const i = indices.get(JSON.stringify(d.region))!
				row[i] = row[i]! + d.width
			}
			if (min(row) < 0 || max(row) > 32767)
				throw new RangeError("CFF2 stem width outside the supported range.")
			// Keep the first authored width as the standard, even if another is narrower.
			if (!rows.some((other) => other[0] === row[0])) rows.push(row)
			if (rows.length === 12) break
		}
		const standard = rows.slice(0, 1)
		// CFF2 recommends no vertical snap array in italic faces.
		const snap =
			!horizontal && font.style.italic ? [] : rows.sort((a, b) => a[0]! - b[0]!)
		return { standard, snap }
	}
	return {
		em,
		regions,
		blues,
		otherBlues,
		maxDepth,
		horizontal: widths(true),
		vertical: widths(false),
	}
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
		const rows = a.leading
			? [...zones.blues.slice(0, 2), ...zones.otherBlues]
			: zones.blues.slice(2)
		const index = rows.findIndex(
			(v, k) => k % 2 === 0 && y >= v[0]! && y <= rows[k + 1]![0]!,
		)
		const zone = index < 0 ? -1 : index + Number(a.leading)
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
