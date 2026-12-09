import type {
	FontNamesSource,
	NamedInstanceSource,
	VariationAxisSource,
} from "@create-font/target"

const MAX_POSTSCRIPT_NAME_LENGTH = 63

/**
 * Orders named instances as fvar lists them and names each for PostScript.
 *
 * Applications list fvar instances in table order, so instances are sorted by
 * their coordinates, first axis first. An instance without a PostScript name
 * gets one: the font's own at the default location, and otherwise the font's
 * PostScript family prefix joined to the instance name, as `Family-Name`.
 */
export function fvarInstances(
	names: FontNamesSource,
	axes: readonly VariationAxisSource[],
	instances: readonly NamedInstanceSource[],
): readonly NamedInstanceSource[] {
	const coordinate = (
		instance: NamedInstanceSource,
		axis: VariationAxisSource,
	) => instance.coordinates[axis.tag] ?? axis.default
	const ordered = instances.toSorted((left, right) => {
		for (const axis of axes) {
			const difference = coordinate(left, axis) - coordinate(right, axis)
			if (difference !== 0) return difference
		}
		return 0
	})
	const prefix = names.postScriptName.split("-")[0] ?? names.postScriptName
	return ordered.map((instance) => {
		if (instance.postScriptName !== undefined) return instance
		const atDefault = axes.every(
			(axis) => coordinate(instance, axis) === axis.default,
		)
		const style = instance.name.replaceAll(/[^A-Za-z0-9]/g, "")
		const postScriptName = atDefault
			? names.postScriptName
			: `${prefix}-${style}`.slice(0, MAX_POSTSCRIPT_NAME_LENGTH)
		return style.length === 0 && !atDefault
			? instance
			: { ...instance, postScriptName }
	})
}
