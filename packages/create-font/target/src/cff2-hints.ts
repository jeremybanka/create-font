import type {
	GlyphVariation,
	SimpleGlyph,
	VariableFont,
	VariationRegion,
} from "./model.ts"

// A coordinate followed by deltas in this CharString's vsindex order.
type Value = number[]
type Edge = {
	contour: number
	slanted: boolean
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
	const corners = scalarCorners(regions)
	const blend = (row: Value, scalars: readonly number[]) =>
		row.slice(1).reduce((a, d, i) => a + d * scalars[i]!, row[0]!)
	// Bounds over the design space, including between masters. With more than
	// one axis they cover every combination of region scalars in [0,1].
	const min = (row: Value) =>
		corners
			? Math.min(...corners.map((scalars) => blend(row, scalars)))
			: row.slice(1).reduce((a, d) => a + Math.min(0, d), row[0]!)
	const max = (row: Value) =>
		corners
			? Math.max(...corners.map((scalars) => blend(row, scalars)))
			: row.slice(1).reduce((a, d) => a + Math.max(0, d), row[0]!)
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
		slope: font.style.italic
			? Math.tan((-Number(font.style.italicAngle) * Math.PI) / 180)
			: 0,
		regions,
		blues,
		otherBlues,
		maxDepth,
		horizontal: widths(true),
		vertical: widths(false),
	}
}

/**
 * The region scalars wherever one of them bends along a single axis. A blended
 * value is linear between those places, so its extremes are at them. Regions
 * that share more than one axis have no such list.
 */
function scalarCorners(
	regions: readonly VariationRegion[],
): readonly (readonly number[])[] | undefined {
	const axes = new Set(
		regions.flatMap(({ peak }) =>
			peak.flatMap((position, axis) => (position === 0 ? [] : [axis])),
		),
	)
	if (axes.size > 1) return undefined
	const [axis = 0] = axes
	const tents = regions.map((region) => {
		const top = region.peak[axis] ?? 0
		return region.kind === "intermediate"
			? { start: region.start[axis] ?? 0, top, end: region.end[axis] ?? 0 }
			: { start: Math.min(0, top), top, end: Math.max(0, top) }
	})
	const places = new Set([
		0,
		...tents.flatMap(({ start, top, end }) => [start, top, end]),
	])
	return [...places].map((at) =>
		tents.map(({ start, top, end }) => {
			if (at === top) return 1
			if (at <= start || at >= end) return 0
			return at < top ? (at - start) / (top - start) : (end - at) / (end - top)
		}),
	)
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
	zones: Alignment,
) {
	const slope = zones.slope
	const along = axis === "x" ? "y" : "x"
	const result: Edge[] = []
	let start = 0
	for (const [index, contour] of glyph.contours.entries()) {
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
			const position: Value = coordinate(i)
			const aligned = (j: number) =>
				coordinate(j).every((v, k) => v === position[k])
			// Accept a straight segment or an on-curve extremum whose
			// tangent stays axis-aligned through interpolation.
			const slanted = !aligned(next)
			if (slanted) {
				if (axis !== "x" || !q.onCurve || !slope) continue
				// Test the entire blended edge against a cone around the design slope.
				// Keep the midline sample linear in the CharString variation deltas.
				const x = coordinate(next)
				const direction = Math.sign(q.y - p.y)
				const dy = [
					q.y - p.y,
					...variations.map(
						(v) =>
							v.deltas.points[start + next]!.y - v.deltas.points[start + i]!.y,
					),
				].map((n) => n * direction)
				const dx = difference(x, position).map((n) => n * direction)
				if (
					!positive(dy, zones.em / 8) ||
					!positive(
						difference(
							dx,
							dy.map((y) => y * (slope - 0.055)),
						),
					) ||
					!positive(
						difference(
							dy.map((y) => y * (slope + 0.055)),
							dx,
						),
					)
				)
					continue
				for (const [k, n] of x.entries()) position[k] = (position[k]! + n) / 2
			}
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
				contour: index,
				slanted,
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

type Stem = {
	low: Value
	high: Value
	// Ghost stems mark a single alignment edge.
	ghost?: -20 | -21
}

function pairs(
	candidates: Edge[],
	axis: "x" | "y",
	zones: Alignment,
	scope: "glyph" | "contour",
) {
	const result: Stem[] = []
	const usedZones = new Set<number>()
	for (let i = 0; i < candidates.length; i++) {
		const a = candidates[i]!,
			b = candidates[i + 1]
		if (
			a.leading &&
			b &&
			!b.leading &&
			a.slanted === b.slanted &&
			Math.max(a.low, b.low) <= Math.min(a.high, b.high) + zones.em / 40
		) {
			const width = difference(b.position, a.position)
			// Do not mistake the full outer diameter of a hollow dot for ink.
			// Additional contour-local hints need sustained edges on both sides.
			const span = Math.min(a.high, b.high) - Math.max(a.low, b.low)
			const dominant = (axis === "y" ? zones.horizontal : zones.vertical)
				.standard[0]?.[0]
			if (
				scope === "contour" &&
				(span < zones.em / 16 || (dominant && width[0]! > dominant * 1.45))
			)
				continue
			// A snapped hairline can create a dark spot instead of a crossbar.
			if (
				width[0]! <= zones.em / 4 &&
				positive(width, axis === "y" ? zones.em / 64 : 1 / 64)
			) {
				result.push({
					low: a.position,
					high: b.position,
				})
				i++
				continue
			}
		}
		if (scope === "contour" || axis !== "y") continue
		const y = a.position[0]!
		const rows = a.leading
			? [...zones.blues.slice(0, 2), ...zones.otherBlues]
			: zones.blues
		const index = rows.findIndex(
			(v, k) =>
				k % 2 === 0 &&
				(a.leading || k >= 2) &&
				y >= v[0]! &&
				y <= rows[k + 1]![0]!,
		)
		if (index < 0) continue
		const zone = index + Number(a.leading)
		if (usedZones.has(zone)) continue
		usedZones.add(zone)
		result.push({
			low: a.position,
			high: a.position,
			ghost: a.leading ? -21 : -20,
		})
	}
	return result
}

function operands(stems: Stem[]) {
	const values: Value[] = []
	let previous: Value | undefined
	for (const { low, high, ghost } of stems) {
		const offset = previous ? difference(low, previous) : [...low]
		const width = difference(high, low)
		previous = [...high]
		if (ghost) {
			width[0] = ghost
			if (ghost === -21) offset[0] = offset[0]! + 21
			else previous[0] = previous[0]! - 20
		}
		values.push(offset, width)
	}
	return values
}

function disjoint(a: Stem, b: Stem) {
	return (
		positive(difference(b.low, a.high)) || positive(difference(a.low, b.high))
	)
}

function planAxis(
	glyph: SimpleGlyph,
	variations: readonly GlyphVariation[],
	reverse: boolean,
	axis: "x" | "y",
	zones: Alignment,
	limit: number,
) {
	const all = edges(glyph, variations, reverse, axis, zones)
	const base: Stem[] = []
	for (const stem of pairs(
		all.filter((e) => !e.slanted),
		axis,
		zones,
		"glyph",
	)) {
		if (base.length === limit) break
		if (!base.length || positive(difference(stem.low, base.at(-1)!.high)))
			base.push(stem)
	}
	const stems = base.slice()
	const byContour: Edge[][] = glyph.contours.map(() => [])
	for (const e of all)
		if (e.high - e.low >= zones.em / 16) byContour[e.contour]!.push(e)
	const active = glyph.contours.map(() => new Set(base))
	// Look for paired edges on the same contour that other contours
	// interleave or obscure. Never switch according to instance coordinates.
	for (const [index, set] of active.entries()) {
		const extra = pairs(byContour[index]!, axis, zones, "contour")
		for (const s of extra) {
			const match = stems.find(
				(b) =>
					!b.ghost &&
					b.low.every((v, i) => s.low[i] === v && s.high[i] === b.high[i]),
			)
			if (match && set.has(match)) continue
			if (!match && stems.length >= limit) continue
			const conflicts = [...set].filter((b) => !disjoint(b, s))
			if (conflicts.some((b) => !base.includes(b))) continue
			for (const b of conflicts) set.delete(b)
			if (!match) stems.push(s)
			set.add(match ?? s)
		}
	}
	const used = stems
		.filter((s) => active.some((a) => a.has(s)))
		.sort((a, b) => a.low[0]! - b.low[0]!)
	return { stems: used, active, values: operands(used), edges: all }
}

function bits(flags: boolean[]) {
	const mask = new Uint8Array(Math.ceil(flags.length / 8))
	for (const [i, set] of flags.entries())
		if (set) mask[i >> 3] = mask[i >> 3]! | (128 >> (i % 8))
	return mask
}

// Only prioritize the two counters of a regular vertical triplet. Grouping
// unrelated horizontal strokes can compress numerators in fractions.
function repeated(stems: Stem[], edges: Edge[], em: number) {
	if (stems.length !== 3) return false
	// A shoulder can split a single stem into multiple straight runs.
	// Require a common sustained span across all six straight edges.
	const sides = stems.flatMap((s) =>
		[s.low, s.high].map((pos, i) =>
			edges.filter(
				(e) =>
					!e.slanted &&
					e.leading === (i === 0) &&
					e.position.every((p, k) => p === pos[k]) &&
					e.high - e.low >= em / 8,
			),
		),
	)
	if (
		!sides
			.flat()
			.some(({ low }) =>
				sides.every((runs) =>
					runs.some((r) => r.low <= low && r.high >= low + em / 8),
				),
			)
	)
		return false
	const similar = (a: Value, b: Value) =>
		positive(
			difference(
				a.map((v) => 1.2 * v),
				b,
			),
			0,
		) &&
		positive(
			difference(
				b.map((v) => 1.2 * v),
				a,
			),
			0,
		)
	const [a, b, c] = stems as [Stem, Stem, Stem]
	const width = (s: Stem) => difference(s.high, s.low)
	return (
		similar(width(a), width(b)) &&
		similar(width(b), width(c)) &&
		similar(width(a), width(c)) &&
		similar(difference(b.low, a.high), difference(c.low, b.high))
	)
}

export function hintPlan(
	glyph: SimpleGlyph,
	variations: readonly GlyphVariation[],
	reverse: boolean,
	zones: Alignment,
	classic = false,
) {
	// Classic Type 2 has only 48 stack entries including an optional width.
	const limit = classic ? 23 : 48
	const h = planAxis(glyph, variations, reverse, "y", zones, limit)
	const v = planAxis(glyph, variations, reverse, "x", zones, limit)
	const sets = h.active.map((a, i) => [
		...h.stems.map((s) => a.has(s)),
		...v.stems.map((s) => v.active[i]!.has(s)),
	])
	const masked = sets.some((flags) => flags.includes(false))
	let previous: Uint8Array | undefined
	const masks = masked
		? sets.map((flags) => {
				const mask = bits(flags)
				if (previous && mask.every((v, i) => previous![i] === v))
					return undefined
				previous = mask
				return mask
			})
		: []
	const counter =
		repeated(v.stems, v.edges, zones.em) && v.active.every((a) => a.size === 3)
			? bits([...h.stems.map(() => false), true, true, true])
			: undefined
	return { horizontal: h.values, vertical: v.values, masks, counter }
}
