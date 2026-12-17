import { getCubicBounds, isCubicContour } from "./cubic.ts"
import {
	CREATE_CUBIC_FONT_FORMAT,
	type FontNames,
	type GlyphId,
	type NamedInstance,
	type NormalizedLocation,
	type PointSource,
	type SimpleGlyph,
	type VariableFont,
} from "./model.ts"
import { assertVariableFontValidated } from "./proof.ts"
import {
	instantiateGlyph,
	normalizeLocation,
	regionScalar,
} from "./variation.ts"

type Contours = readonly (readonly PointSource[])[]
export interface StaticOtfOptions {
	readonly instance: NamedInstance
	readonly names: Pick<
		import("./model.ts").FontNamesSource,
		"family" | "subfamily" | "uniqueId" | "postScriptName"
	>
	readonly resolveOverlaps: (contours: Contours) => Contours
	readonly hinting?: "auto" | "none"
}

function glyphAt(
	font: VariableFont,
	id: number,
	coords: Record<string, number>,
	resolve: StaticOtfOptions["resolveOverlaps"],
): SimpleGlyph {
	const g = instantiateGlyph(font, id as GlyphId, coords)
	const contours = resolve(g.contours)
	for (const contour of contours) {
		if (
			!isCubicContour(contour) ||
			contour.some(
				(p) =>
					![p.x, p.y].every(
						(v) => Number.isFinite(v) && v >= -32768 && v < 32768,
					),
			)
		)
			throw new RangeError("Invalid cubic path for " + g.name)
	}
	const advanceWidth = Math.round(g.advanceWidth)
	if (advanceWidth < 0 || advanceWidth > 32767)
		throw new RangeError("CFF width out of range for " + g.name)
	return {
		...font.glyphs[id]!,
		variations: [],
		overlap: false,
		contours: contours as SimpleGlyph["contours"],
		advanceWidth: advanceWidth as SimpleGlyph["advanceWidth"],
		leftSideBearing: Math.round(
			getCubicBounds(contours).xMin,
		) as SimpleGlyph["leftSideBearing"],
	}
}

export function staticFace(
	source: VariableFont,
	options: StaticOtfOptions,
): { font: VariableFont; regionScalars: number[] } {
	assertVariableFontValidated(source)
	const { instance, names } = options
	if (
		source.format !== CREATE_CUBIC_FONT_FORMAT ||
		!source.instances.includes(instance)
	)
		throw new TypeError("Expected a named instance of the cubic source.")
	if (
		!/^[!-~]{1,63}$/.test(names.postScriptName) ||
		/[[\](){}<>/%]/.test(names.postScriptName)
	)
		throw new Error("Invalid instance PostScript name.")
	const coords: Record<string, number> = Object.fromEntries(
		source.axes.map((a, i) => [a.tag, instance.coordinates[i]!]),
	)
	const loc = normalizeLocation(source, coords)
	if (!loc.ok) throw new Error("Invalid location for " + instance.name)
	const glyphs = source.glyphs.map((_, id) =>
		glyphAt(source, id, coords, options.resolveOverlaps),
	)
	const weight = Math.max(
		1,
		Math.min(1000, Math.round(coords.wght ?? source.style.weightClass)),
	)
	const width = coords.wdth
	const widthClass =
		width === undefined
			? source.style.widthClass
			: 1 +
				[50, 62.5, 75, 87.5, 100, 112.5, 125, 150, 200].reduce(
					(best, w, i, values) =>
						Math.abs(w - width) < Math.abs(values[best]! - width) ? i : best,
					0,
				)
	const family = source.names.typographicFamily
	const font = Object.assign({}, source, {
		// Retain just this cut's location and style names for STAT.
		instances: [instance],
		names: {
			...source.names,
			...names,
			fullName: family + " " + instance.name,
			typographicSubfamily: instance.name,
		} as FontNames,
		style: {
			...source.style,
			weightClass: weight as VariableFont["style"]["weightClass"],
			widthClass: widthClass as VariableFont["style"]["widthClass"],
			bold: names.subfamily.startsWith("Bold"),
			italic: names.subfamily.endsWith("Italic"),
		},
		glyphs: glyphs as unknown as VariableFont["glyphs"],
		alignmentZones:
			source.alignmentZones?.map((z) => ({
				position: Math.round(
					z.variations.reduce(
						(v, d) => v + d.position * regionScalar(d.region, loc.value),
						z.position,
					),
				),
				overshoot: Math.round(
					z.variations.reduce(
						(v, d) => v + d.overshoot * regionScalar(d.region, loc.value),
						z.overshoot,
					),
				),
				variations: [],
			})) ?? [],
		stemWidths:
			source.stemWidths?.map((s) => ({
				horizontal: s.horizontal,
				width: Math.round(
					s.variations.reduce(
						(v, d) => v + d.width * regionScalar(d.region, loc.value),
						s.width,
					),
				),
				variations: [],
			})) ?? [],
	})
	// Match the F2DOT14 region coordinates in the variable GDEF store.
	const regionScalars = (source.layout?.variationRegions ?? []).map(
		(region) => {
			const tuple = (r: Readonly<Record<string, number>>) =>
				source.axes.map(
					(a) => Math.round((r[a.tag] ?? 0) * 16384) / 16384,
				) as unknown as NormalizedLocation
			const peak = tuple(region.peak)
			return regionScalar(
				region.start
					? {
							kind: "intermediate",
							peak,
							start: tuple(region.start),
							end: tuple(region.end),
						}
					: { kind: "non-intermediate", peak },
				loc.value,
			)
		},
	)
	return { font, regionScalars }
}
