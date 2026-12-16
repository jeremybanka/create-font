import type { AlignmentZone, VariationRegionSource } from "@create-font/target"
import type { VariationModelProjection } from "./state.ts"
import type {
	EditorAlignmentZone,
	EditorFontMetricsSource,
	MasterId,
	ProjectionResult,
} from "./types.ts"
import { solveMasterDeltaVectors } from "./variation-model.ts"
import { resolveVerticalMetricGuides } from "./vertical-metrics.ts"

// Design guides precede the hhea/OS/2 line metric overrides. A master
// inherits each default guide unless it supplies its own coordinates.
export function projectAlignmentZones(
	metrics: EditorFontMetricsSource,
	defaultId: MasterId,
	model: VariationModelProjection,
	read: (id: MasterId) => readonly EditorAlignmentZone[],
): ProjectionResult<readonly AlignmentZone<VariationRegionSource>[]> {
	const defaults = new Map<string, EditorAlignmentZone>()
	for (const line of resolveVerticalMetricGuides(metrics)) {
		if (line.kind !== "line") continue
		const { minY, maxY } = line.overshoot
		defaults.set(line.id, {
			name: line.id,
			position: line.y,
			overshoot: Math.round(line.y === minY ? maxY - minY : minY - maxY),
		})
	}
	for (const z of read(defaultId)) defaults.set(z.name, z)
	const overrides = model.masterIds.map(
		(id) => new Map(read(id).map((z) => [z.name, z])),
	)
	const output: AlignmentZone<VariationRegionSource>[] = []
	for (const { name, position, overshoot } of defaults.values()) {
		const masters = overrides.map((map) => map.get(name))
		if (!overshoot && !masters.some((m) => m?.overshoot) && name !== "baseline")
			continue
		const base = Math.round(position)
		const result = solveMasterDeltaVectors(
			model.scalarMatrix,
			[
				masters.map((z) => Math.round(z?.position ?? position) - base),
				masters.map((z) => (z?.overshoot ?? overshoot) - overshoot),
			],
			"$.metrics.overshoots." + name,
		)
		if (!result.ok) return result
		const variations = model.regions
			.map((region, i) => ({
				region,
				position: result.value[0]![i]!,
				overshoot: result.value[1]![i]!,
			}))
			.filter((d) => d.position || d.overshoot)
		output.push({ position: base, overshoot, variations })
	}
	return { ok: true, value: output, warnings: [] }
}
